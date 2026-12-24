'use strict';
/**
 * lib/person.js — how much of the person's own time a project takes, measured and never guessed.
 *
 * Two hooks feed it (hooks/hooks.json → usage.js hook):
 *   UserPromptSubmit   the person sent a message: when, how long it was (characters `n`, words `w`), what kind. Never its words.
 *   Stop               Claude finished its turn: when. From here the project is waiting on the person.
 *
 * A line is `{k:'said'|'stopped', ts, s, ...}`; `s` is a short hash of the session, so the lines of one sitting can be
 * told from another's and nothing names the session. Lines are appended beside the spool (outside the working tree,
 * so a build never sees them as someone's uncommitted work) and moved by the ledger's flush to
 * `.cohdit/ledger/person/<host>.jsonl`, one file a computer, so two computers never write the same file.
 *
 * What the scorecard reads from them (summary):
 *   minutes   the person's attention: for each message, the time since the line before it in the same session,
 *             counted up to ATTEND_S. Reading what Claude said and typing the answer; a walk to the kettle is not counted.
 *   waited    the hours between Claude stopping and the person's next message, uncounted above ATTEND_S as attention
 *             but counted here whole: how long the work sat still for want of a word.
 *   worked    the time Hatch worked with nobody attending: from a message to the stop that ended its turn, and the part of
 *             a gap between two messages that was not counted as attention. Whole, in or out of the window by its end.
 *   nudges    messages that only keep the work going ("continue", "what's left"): each is a stop Hatch should not have made.
 */
const fs = require('fs');
const path = require('path');
const ml = require('./ledger');

const FILE = 'person.jsonl';
const ATTEND_S = 300;          // the most one message counts for: five minutes of reading and typing
const FIRST_S = 60;            // a message with nothing before it in its session
const NUDGE_MAX = 60;          // a nudge is short

// Words that only keep the work going. Matched on the whole message, so "continue the list on the second page" is not one.
const NUDGE = new RegExp('^\\W*(?:(?:ok(?:ay)?|yes|yep|sure|please|so|and|now|just|then|well)\\W+)*(?:'
  + ['continue', 'carry on', 'keep (?:going|building)', 'go(?: on| ahead)?', 'proceed', 'next', 'resume', 'move (?:on|forward)',
    'let\'?s (?:go|do it|continue|move (?:on|forward))', 'do it', 'yes', 'yep', 'ok(?:ay)?', 'sure', 'done',
    'build(?: (?:it|all|the rest|everything|\\d+))?', 'fix (?:it|all|everything|the bugs?|\\d+ bugs?)',
    'status', 'where are we(?: up to)?', 'what(?:\'?s| is) (?:left|next|done|waiting)(?: (?:here|to build|to do|to fix))?',
    '(?:is there )?anything left(?: to build| to do| for you to build)?', 'why did (?:it|you) stop', 'are you (?:done|finished|stuck)',
  ].join('|') + ')(?:\\W+(?:please|then|now|thanks?|thank you|let\'?s go))*\\W*$', 'i');

/** What kind of message this was, from its shape alone. The text is read here and kept nowhere. */
function kindOf(prompt, attachments) {
  const p = String(prompt || '').trim();
  if (!p) return 'other';
  if (/^(?:\/|<command-|<local-command|<bash-)/.test(p)) return 'command';
  if (p.length <= NUDGE_MAX && NUDGE.test(p)) return 'nudge';
  if ((Array.isArray(attachments) && attachments.length) || /\[Image #\d+\]/.test(p)) return 'shown';   // they showed a picture: a report on what they saw
  return 'other';
}

function sessionKey(session) { return ml.sha1(String(session || 'none')).slice(0, 8); }

function spoolFile(cwd) { return path.join(ml.spoolDir(cwd), FILE); }

/** The unflushed lines of the project a .cohdit folder belongs to, or null when that is not a working copy. */
function spoolOf(cohditDir) {
  const root = path.dirname(path.resolve(cohditDir));
  if (!fs.existsSync(path.join(root, '.git'))) return null;
  try { return spoolFile(root); } catch (e) { return null; }
}

/** The Hatch project a hook's call belongs to: the folder it ran in when that is one, else the one the session is building. */
function projectDir(h, pointed) {
  for (const dir of [h.cwd, pointed]) {
    if (!dir) continue;
    try {
      const root = ml.repoRoot(dir);
      if (fs.existsSync(path.join(root, ml.COHDIT_DIR))) return dir;
    } catch (e) { /* not a git repository */ }
  }
  return null;
}

/** One hook call into one line, or null when it is not about a Hatch project. Never throws for a bad payload. */
function record(h, dir, run) {
  if (!dir) return null;
  const event = h.hook_event_name;
  let rec = null;
  if (event === 'UserPromptSubmit') {
    const kind = kindOf(h.prompt, h.attachments);
    rec = { k: 'said', ts: ml.utcNow(), s: sessionKey(h.session_id), n: String(h.prompt || '').length, w: (String(h.prompt || '').trim().match(/\S+/g) || []).length, kind };
    if (run && run.skill) rec.run = String(run.skill).slice(0, 16);
  } else if (event === 'Stop') {
    rec = { k: 'stopped', ts: ml.utcNow(), s: sessionKey(h.session_id) };
  }
  if (!rec) return null;
  fs.appendFileSync(spoolFile(dir), ml.dumps(rec) + '\n');
  return rec;
}

function committedDir(cohditDir) { return path.join(cohditDir, 'ledger', 'person'); }

/** Move the spooled lines into the project, with the ledger. Returns how many moved. */
function flush(dir, cohditDir) {
  const src = spoolFile(dir);
  if (!fs.existsSync(src)) return 0;
  const part = src + '.flushing.' + process.pid;
  fs.renameSync(src, part);                            // a hook writing now starts a fresh file
  const text = fs.readFileSync(part, 'utf8');
  const n = text.split('\n').filter(Boolean).length;
  if (n) {
    const dst = path.join(committedDir(cohditDir), ml.host() + '.jsonl');
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.appendFileSync(dst, text.endsWith('\n') ? text : text + '\n');
  }
  fs.unlinkSync(part);
  return n;
}

function valid(r) {
  return r && typeof r === 'object' && (r.k === 'said' || r.k === 'stopped') && typeof r.ts === 'string' && typeof r.s === 'string';
}

/** Every line there is: each computer's committed file, then what this one has not flushed yet. */
function read(cohditDir, spool) {
  const files = ml.listFiles(committedDir(cohditDir), '.jsonl');
  if (spool && fs.existsSync(spool)) files.push(spool);
  const out = [];
  const seen = new Set();
  for (const f of files) {
    for (const r of ml.readJsonl(f).recs) {
      if (!valid(r)) continue;
      const id = r.k + '|' + r.ts + '|' + r.s + '|' + (r.n || 0);
      if (seen.has(id)) continue;                      // a line flushed twice counts once
      seen.add(id);
      out.push(r);
    }
  }
  return out.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : a.k === b.k ? 0 : a.k === 'stopped' ? -1 : 1));
}

function median(xs) {
  if (!xs.length) return null;
  const s = xs.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** The person's time between `since` and `until` (Dates), over `done` finished things. null when nothing was recorded. */
function summary(recs, since, until, done) {
  const last = new Map();                              // session → the line before
  let messages = 0, nudges = 0, shown = 0, attend = 0, chars = 0, worked = 0;
  const waits = [];
  const byRun = {};
  for (const r of recs) {
    const t = ml.parseTs(r.ts);
    const prev = last.get(r.s);
    last.set(r.s, { k: r.k, t });
    const inside = t >= since && t < until;
    if (r.k === 'stopped' && inside && prev && prev.k === 'said') worked += Math.max(0, (t.getTime() - prev.t.getTime()) / 1000);
    if (r.k !== 'said' || r.kind === 'command') continue;
    if (!inside) continue;
    const gap = prev ? Math.max(0, (t.getTime() - prev.t.getTime()) / 1000) : FIRST_S;
    const a = Math.min(gap, ATTEND_S);
    if (prev && prev.k === 'said') worked += gap - a;       // a message sent while Hatch was still at work
    messages += 1;
    attend += a;
    chars += r.n || 0;
    if (r.kind === 'nudge') nudges += 1;
    if (r.kind === 'shown') shown += 1;
    const key = r.run || 'between';
    byRun[key] = (byRun[key] || 0) + a;
    if (prev && prev.k === 'stopped') waits.push(gap / 3600);
  }
  if (!messages) return null;
  const minutes = attend / 60;
  const by = {};
  for (const k of Object.keys(byRun).sort()) by[k] = Math.round(byRun[k] / 60 * 10) / 10;
  return {
    messages, nudges, shown, chars,
    minutes: Math.round(minutes * 10) / 10,
    minutes_per_done: done ? Math.round(minutes / done * 10) / 10 : null,
    nudge_share: nudges / messages,
    worked_min: Math.round(worked / 60 * 10) / 10,
    own_share: worked + attend > 0 ? worked / (worked + attend) : null,
    waited_h: Math.round(waits.reduce((s, x) => s + x, 0) * 10) / 10,
    waited_median_h: waits.length ? Math.round(median(waits) * 100) / 100 : null,
    by_run: by,
  };
}

module.exports = { FILE, ATTEND_S, FIRST_S, NUDGE_MAX, kindOf, sessionKey, spoolFile, spoolOf, projectDir, record, flush, read, summary, committedDir };
