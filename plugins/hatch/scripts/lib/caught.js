'use strict';
/**
 * lib/caught.js — who catches each problem, and what the person's messages were missing. Recording only.
 *
 * Seven codes in the one ledger (data/codes.json is their schema; nothing here lists a field's values):
 *   PROBLEM       one each time anything or anyone reports a problem
 *   PROBLEM_WHY   the judgement about one, added later (a bug's cause is known when it is fixed)
 *   PROBLEM_END   how one ended: outcome, what the fix cost, whether it came back
 *   ITEM_SUM      one per thing built: size, checks run and skipped, rounds, tokens by role, the person's time
 *   ESCAPE        a problem a person or a user found after every automatic check had passed
 *   MSG           one per message the person types: fixed picks only, never a word of it
 *   MSG_AFTER     what followed a message: the questions it needed, the rework it led to
 *
 * Append only: a later fact is a new record that names the earlier one by id (`of`).
 * What never goes in: code, names, emails, addresses, app data, the person's words or a summary of them. The one
 * free-text field is a problem's blob, two general sentences written by a model about the fault (never by the person),
 * and `sentence` refuses one that quotes, names the idea, or carries an address, a link or a long number.
 *
 * Recording never stops or slows a build: every entry point here is called through `safe`, which swallows any
 * failure and notes it once in the spool's errors.log.
 */
const fs = require('fs');
const path = require('path');
const ml = require('./ledger');
const cz = require('./codes');
const person = require('./person');

const PENDING = 'caught.jsonl';        // records written with no run open: they join the next run that lands
const SENTENCE_MAX = 160;
const CHECK_NAME = /^[a-z][a-z0-9_-]{0,31}$/;

// --- never in the way ------------------------------------------------------------------------------

let noted = false;
/** Run `fn`; a failure is noted once and the build carries on. Returns fn's value, or `fallback`. */
function safe(dir, fn, fallback) {
  try { return fn(); } catch (e) {
    if (!noted) {
      noted = true;
      try {
        const mark = path.join(ml.spoolDir(dir), 'caught-failed');
        if (!fs.existsSync(mark)) { fs.writeFileSync(mark, ml.utcNow() + '\n'); ml.logError('caught: recording failed, the build carried on: ' + String(e && e.message || e), dir); }
      } catch (e2) { /* nowhere to note it */ }
    }
    return fallback === undefined ? null : fallback;
  }
}

// --- writing ---------------------------------------------------------------------------------------

function pendingFile(dir) { return path.join(ml.spoolDir(dir), PENDING); }

/** Validate and write records. With a run they join its spool; with none they wait beside it and take the next
 *  run's id when it lands (their own id is fixed now, so a later record can already name them). */
function put(dir, run, events) {
  const table = cz.load();
  return events.map(([c, f, i]) => {
    const r = { c, f: cz.coerce(table, c, f), ts: ml.utcNow() };
    if (i) r.i = i;
    if (run) { r.r = run; return ml.appendSpool(r, dir); }
    const s = ml.stamp(r);
    fs.appendFileSync(pendingFile(dir), ml.dumps(s) + '\n');
    return s;
  });
}

/** The waiting records take this run's id and join its spool. Called when a run's records land. */
function drain(dir, run) {
  const file = pendingFile(dir);
  if (!fs.existsSync(file)) return 0;
  const part = file + '.' + process.pid;
  fs.renameSync(file, part);
  const recs = ml.readJsonl(part).recs;
  for (const r of recs) fs.appendFileSync(path.join(ml.spoolDir(dir), 'spool.jsonl'), ml.dumps(Object.assign({}, r, { r: run })) + '\n');
  fs.unlinkSync(part);
  return recs.length;
}

/** Every record there is for a project: the ledger, the spool, and what waits for a run. */
function all(dir) {
  const cohdit = path.join(ml.repoRoot(dir), ml.COHDIT_DIR);
  const seen = new Set(), out = [];
  const lists = [ml.readLedger(cohdit).recs, ml.readSpool(dir), ml.readJsonl(pendingFile(dir)).recs];
  for (const list of lists) for (const r of list) { if (r && r.id && !seen.has(r.id)) { seen.add(r.id); out.push(r); } }
  return out;
}

// --- picks and the one sentence --------------------------------------------------------------------

/** Only the fields of `code` whose value fits its fixed list; anything else is left empty, never refused. */
function picks(code, o, names) {
  const table = cz.load();
  const specs = table.codes[code].fields;
  const out = {};
  for (const k of names) {
    const v = o ? o[k] : undefined;
    if (v === undefined || v === null || v === '' || !(k in specs)) continue;
    const [tname, , en] = cz.typeOf(specs[k]);
    if (en ? en.includes(v) : (table.types[tname] !== undefined && new RegExp(table.types[tname]).test(String(v)))) out[k] = v;
  }
  return out;
}

/** The members of one of the table's fixed sets that `list` names; anything else is dropped. */
function fromSet(name, list) {
  const allowed = (cz.load().sets || {})[name] || [];
  return [...new Set((Array.isArray(list) ? list : []).filter((x) => allowed.includes(x)))];
}

/** One general sentence, or null when it is not one: quoted words, an address, a link, a long number, the idea's
 *  own name, or more than a line. A refused sentence is left out; the record is still written. */
function sentence(text, names) {
  const t = String(text === undefined || text === null ? '' : text).replace(/\s+/g, ' ').trim();
  if (!t || t.length > SENTENCE_MAX) return null;
  if (/["“”«»`]|'[^']{2,}'|@|https?:|www\.|\d{3,}|[\w.-]+[\\/][\w.-]+|\b[\w-]+\.(?:[jt]sx?|json|py|rb|go|css|html?|md|sql|env)\b/.test(t)) return null;
  for (const n of names || []) {
    for (const w of String(n || '').toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length >= 4)) if (t.toLowerCase().includes(w)) return null;
  }
  return t;
}

/** The fault and how it could be made impossible, as one blob, or null when neither passes. */
function words(dir, o, names) {
  const fault = sentence(o && o.fault, names), how = sentence(o && o.how, names);
  if (!fault && !how) return null;
  return ml.writeBlob((fault ? 'Fault: ' + fault : '') + (fault && how ? '\n' : '') + (how ? 'Prevent: ' + how : ''), dir);
}

const JUDGED = ['kind', 'intro', 'intro_item', 'written', 'could', 'missing', 'prevent'];

/** The judgement fields of a problem, from what a model (or the person) said about it. */
function judgement(code, dir, o, who, names) {
  const f = picks(code, o, JUDGED);
  if (f.intro !== undefined) f.intro_who = who;
  if (f.prevent !== undefined) f.prevent_who = who;
  const b = words(dir, o, names);
  if (b) f.blob = b;
  return f;
}

// --- problems --------------------------------------------------------------------------------------

function names(spec) { return spec && spec.name ? [spec.name] : []; }

/** A review or a scan reported: one record per must-fix, and one per nit with its kind alone. Returns the ids. */
function reviewed(dir, run, item, agent, r, stage, spec) {
  const events = [];
  for (const m of r.must_fix || []) events.push(['PROBLEM', Object.assign({ stage, by: 'ai', src: agent, sev: 'must' }, judgement('PROBLEM', dir, m, 'ai', names(spec))), item]);
  const kinds = Array.isArray(r.nit_kinds) ? r.nit_kinds.slice(0, 20) : [];
  for (let n = 0; n < Math.min(r.nits || 0, 20); n++) events.push(['PROBLEM', Object.assign({ stage, by: 'ai', src: agent, sev: 'nit' }, picks('PROBLEM', { kind: kinds[n] }, ['kind'])), item]);
  return put(dir, run, events).map((x) => x.id);
}

/** A fixed rule said no at the gate: the tests, the browser tests, or the gate's own rule. */
function gateFailed(dir, run, item, f) {
  const src = f.e2e_fail ? 'browser_test' : f.cov_short ? 'gate' : 'test';
  const fields = { stage: 'build', by: 'tool', src, sev: 'must' };
  if (src === 'browser_test') fields.kind = 'behaviour';
  return put(dir, run, [['PROBLEM', fields, item]])[0].id;
}

/** Every check that had passed for a thing, from its last summary; with no thing, the checks every built thing passed. */
function passedChecks(recs, item) {
  const sums = recs.filter((r) => r.c === 'ITEM_SUM' && (!item || r.i === item));
  const of = (r) => (r.f.checks || []).filter((c) => /:pass:/.test(c)).map((c) => c.split(':')[0]);
  if (item) return sums.length ? of(sums[sums.length - 1]) : [];
  return sums.length ? of(sums[0]).filter((c) => sums.every((s) => of(s).includes(c))) : [];
}

/** How each problem last ended: id → the newest PROBLEM_END's fields. One with none, or whose newest says `open`, is open. */
function lastEnd(recs) {
  const out = new Map();
  for (const r of recs) if (r.c === 'PROBLEM_END') out.set(r.f.of, r.f);
  return out;
}
function isOpen(ends, id) { const e = ends.get(id); return !e || e.outcome === 'open'; }

/** A person (trying it, filing a bug) or a user (the live app) found a problem. When every automatic check had
 *  passed, that is an escape. `built` is the thing whose checks had passed, when the problem sits on another (a bug). */
function found(dir, run, item, by, src, stage, built) {
  const recs = all(dir);
  const p = put(dir, run, [['PROBLEM', { stage, by, src, sev: 'must' }, item]])[0];
  // Came back: the same thing was marked fixed after a person's earlier problem.
  if (item) {
    const ends = lastEnd(recs);
    const prior = recs.filter((r) => r.c === 'PROBLEM' && r.i === item && (r.f.by === 'person' || r.f.by === 'user') && (ends.get(r.id) || {}).outcome === 'fixed').pop();
    if (prior) put(dir, run, [['PROBLEM_END', { of: prior.id, outcome: 'open', reopened: 1 }, item]]);
  }
  const passed = passedChecks(recs, built === undefined ? item : built);
  if (passed.length) put(dir, run, [['ESCAPE', { of: p.id, passed }, item]]);
  return p.id;
}

/** The problems on a thing that a person or a user found and nobody has ended yet. */
function openFound(recs, item) {
  const ends = lastEnd(recs);
  return recs.filter((r) => r.c === 'PROBLEM' && r.i === item && (r.f.by === 'person' || r.f.by === 'user') && isOpen(ends, r.id));
}

/** The builder that fixed it says where the mistake came from: the judgement joins the problem, the escape learns
 *  whether a fixed rule could have caught it, and a "not what was wanted" traces back to the message that asked. */
function explained(dir, run, item, origin, spec) {
  if (!origin || typeof origin !== 'object') return 0;
  const recs = all(dir);
  const open = openFound(recs, item);
  const events = [];
  for (const p of open) {
    const f = judgement('PROBLEM_WHY', dir, origin, 'ai', names(spec));
    if (Object.keys(f).length) events.push(['PROBLEM_WHY', Object.assign({ of: p.id }, f), item]);
    const esc = recs.filter((r) => r.c === 'ESCAPE' && r.f.of === p.id).pop();
    const e = picks('ESCAPE', origin, ['rule', 'catch']);
    if (esc && Object.keys(e).length) { if (e.rule) e.rule_who = 'ai'; events.push(['ESCAPE', Object.assign({ of: p.id, passed: esc.f.passed }, e), item]); }
    if (f.kind === 'not_wanted') {
      const about = f.intro_item || item;
      const msg = askedFor(recs, about);
      if (msg) events.push(['MSG_AFTER', { of: msg, rework: p.id }]);
    }
  }
  return put(dir, run, events).length;
}

/** The id of the newest message that made or changed a thing, or null. */
function askedFor(recs, item) {
  let hit = null;
  for (const r of recs) {
    if (r.c === 'MSG' && (r.f.items || []).includes(item)) hit = r.id;
    else if (r.c === 'MSG_AFTER' && (r.f.items || []).includes(item)) hit = r.f.of;
  }
  return hit;
}

/** Tokens the run's records hold for a thing since `since` (an ISO time), in all and by role. */
function tokensFor(recs, item, since) {
  const by = {};
  let total = 0;
  for (const r of recs) {
    if (r.c !== 'USAGE' || r.i !== item || (since && r.ts < since)) continue;
    const n = ml.usageTokens(r.f.models || {});
    const role = CHECK_NAME.test(String(r.f.agent || '')) ? r.f.agent : 'other';
    by[role] = (by[role] || 0) + n;
    total += n;
  }
  return { total, by };
}

/** A thing ended: every problem still open on it ends with it. Done → fixed (a nit is left as it is); set aside →
 *  still open. The fix's tokens are the thing's own since the problem was found, shared equally among the problems
 *  one round fixed together (`split`). */
function closed(dir, run, item, done, rounds) {
  const recs = all(dir);
  const ends = lastEnd(recs);
  // Done: everything still open on it. Set aside: only what has no end yet, so a thing set aside twice says so once.
  const mine = recs.filter((r) => r.c === 'PROBLEM' && r.i === item && (done ? isOpen(ends, r.id) : !ends.has(r.id)));
  const groups = new Map();                                        // problems found together are fixed together
  for (const p of mine) if (p.f.sev !== 'nit') groups.set(p.ts, (groups.get(p.ts) || 0) + 1);
  const events = mine.map((p) => {
    if (p.f.sev === 'nit') return ['PROBLEM_END', { of: p.id, outcome: 'left' }, item];
    if (!done) return ['PROBLEM_END', { of: p.id, outcome: 'open' }, item];
    const split = groups.get(p.ts) || 1;
    const f = { of: p.id, outcome: 'fixed', fix_rounds: Math.max(0, rounds || 0), fix_tokens: Math.round(tokensFor(recs, item, p.ts).total / split), split };
    if (p.f.by === 'person' || p.f.by === 'user') { const m = minutesBetween(dir, p.ts, ml.utcNow()); if (m !== null) f.minutes = Math.round(m / split); }
    return ['PROBLEM_END', f, item];
  });
  return put(dir, run, events).length;
}

// --- the thing built -------------------------------------------------------------------------------

/** The person's minutes between two times (person.js: attention, capped per message), or null when none is recorded. */
function minutesBetween(dir, since, until) {
  if (!since || !until) return null;
  const cohdit = path.join(ml.repoRoot(dir), ml.COHDIT_DIR);
  const s = person.summary(person.read(cohdit, person.spoolOf(cohdit)), ml.parseTs(since), new Date(ml.parseTs(until).getTime() + 1000), 0);
  return s ? s.minutes : null;
}

/** One record for a thing that ended, from what the run already recorded and from git. `size` is
 *  {files, added, removed}; `lenses` is every lens there is, so the ones that did not run are named as skipped. */
function itemSum(dir, run, item, result, size, lenses, rounds) {
  const recs = ml.readSpool(dir).concat(ml.readLedger(path.join(ml.repoRoot(dir), ml.COHDIT_DIR)).recs).filter((r) => r.r === run && r.i === item);
  recs.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
  const pick = recs.filter((r) => r.c === 'PICK').pop();
  const start = pick ? pick.ts : (recs[0] || {}).ts || ml.utcNow();
  const end = ml.utcNow();
  const mine = recs.filter((r) => r.ts >= start);
  const checks = [];
  const verify = mine.filter((r) => r.c === 'VERIFY');
  if (verify.length) {
    const bad = verify.filter((r) => r.f.rc !== 0).length;
    checks.push('tests:' + (verify[verify.length - 1].f.rc === 0 ? 'pass' : 'fail') + ':' + bad);
    const e2e = verify.filter((r) => r.f.e2e !== undefined);
    if (e2e.length) checks.push('browser_test:' + (e2e[e2e.length - 1].f.e2e_fail ? 'fail' : 'pass') + ':' + e2e.filter((r) => r.f.e2e_fail).length);
  } else checks.push('tests:skipped:not_run');
  const reviews = new Map();
  for (const r of mine.filter((x) => x.c === 'REVIEW')) {
    const a = r.f.agent || 'checker';
    const was = reviews.get(a) || { n: 0, last: 0 };
    reviews.set(a, { n: was.n + (r.f.must_fix || 0), last: r.f.must_fix || 0 });
  }
  for (const [a, v] of reviews) if (CHECK_NAME.test(a)) checks.push(a + ':' + (v.last ? 'fail' : 'pass') + ':' + v.n);
  const risk = mine.filter((r) => r.c === 'RISK').pop();
  for (const a of ['checker'].concat(lenses || [])) {
    if (reviews.has(a) || !CHECK_NAME.test(a)) continue;
    checks.push(a + ':skipped:' + (!risk ? 'not_reached' : risk.f.tier === 'low' && a === 'checker' ? 'low_risk' : 'no_signal'));
  }
  const gate = mine.filter((r) => r.c === 'GATE').pop();
  checks.push('gate:' + (gate ? gate.f.result + ':' + (gate.f.result === 'pass' ? 0 : 1) : 'skipped:not_reached'));
  const t = tokensFor(mine, item, start);
  const f = { result, start, end, files: size.files || 0, added: size.added || 0, removed: size.removed || 0, checks, n_rounds: Math.max(0, rounds || 0),
    asked: mine.filter((r) => r.c === 'HELD' || r.c === 'ASK').length };
  const tokens = Object.keys(t.by).sort().map((role) => role + ':' + t.by[role]);
  if (tokens.length) f.by_role = tokens;
  const m = minutesBetween(dir, start, end);
  if (m !== null) f.minutes = Math.round(m);
  return put(dir, run, [['ITEM_SUM', f, item]])[0];
}

/** `git diff --shortstat` as numbers. */
function sizeOf(shortstat) {
  const n = (re) => { const m = re.exec(shortstat || ''); return m ? parseInt(m[1], 10) : 0; };
  return { files: n(/(\d+) files? changed/), added: n(/(\d+) insertions?/), removed: n(/(\d+) deletions?/) };
}

// --- messages --------------------------------------------------------------------------------------

function wordCount(text) { return (String(text || '').trim().match(/\S+/g) || []).length; }

const STAGE_OF = { dream: 'dream', mock: 'mock', build: 'build', try: 'try', fix: 'scan', share: 'live', validate: 'dream' };

/** The person's messages nobody has written a record for yet: person.js's own lines (time and length, never words),
 *  newest last. Commands are not messages. */
function unread(dir) {
  const cohdit = path.join(ml.repoRoot(dir), ml.COHDIT_DIR);
  const lines = person.read(cohdit, person.spoolOf(cohdit)).filter((r) => r.k === 'said' && r.kind !== 'command');
  const done = ml.readJson(path.join(ml.spoolDir(dir), 'caught-msg.json'), {}).n || 0;   // how many are written already: a count, so two in one second are two
  const out = lines.slice(Math.min(done, lines.length));
  out.total = lines.length;
  return out;
}

function markRead(dir, n) { fs.writeFileSync(path.join(ml.spoolDir(dir), 'caught-msg.json'), JSON.stringify({ n }) + '\n'); }

/** One record for the message just read. The time and the length come from the hook's own line; the picks come from
 *  whoever read the message (`o`), each checked against its fixed list; earlier messages nobody described are
 *  written with their length alone. The questions Hatch had to ask since the message before are added to that one. */
function said(dir, run, o, stage) {
  const lines = unread(dir);
  const recs = all(dir);
  const events = [];
  const prev = recs.filter((r) => r.c === 'MSG').pop();
  if (prev) {
    const asks = recs.filter((r) => r.c === 'ASK' && r.ts > prev.ts).length;
    const told = recs.filter((r) => r.c === 'MSG_AFTER' && r.f.of === prev.id && r.f.asks !== undefined).reduce((n, r) => n + r.f.asks, 0);
    if (asks > told) events.push(['MSG_AFTER', { of: prev.id, asks: asks - told }]);
  }
  const base = (l) => { const f = { words: l.w || 0 }; const st = STAGE_OF[l.run]; if (st) f.stage = st; return f; };
  for (const l of lines.slice(0, -1)) events.push(['MSG', base(l)]);
  const last = lines[lines.length - 1];
  const f = last ? base(last) : { words: 0 };
  Object.assign(f, picks('MSG', Object.assign({ stage }, o), ['stage', 'type', 'field', 'contra']));
  const risk = fromSet('risk', o && o.risk), unsaid = fromSet('unsaid', o && o.unsaid);
  if (risk.length) f.risk = risk;
  if (unsaid.length) f.unsaid = unsaid;
  const items = (Array.isArray(o && o.items) ? o.items : []).filter((i) => ml.ITEM_RE.test(String(i)));
  if (items.length) f.items = items;
  f.read = 1;
  events.push(['MSG', f]);
  const out = put(dir, run, events);
  if (last) markRead(dir, lines.total);
  return out;
}

/** At a run's close: messages nobody described are still counted, with their length and stage alone. */
function sweep(dir, run) {
  const lines = unread(dir);
  if (!lines.length) return 0;
  put(dir, run, lines.map((l) => { const f = { words: l.w || 0 }; const st = STAGE_OF[l.run]; if (st) f.stage = st; return ['MSG', f]; }));
  markRead(dir, lines.total);
  return lines.length;
}

/** The things a message made or changed, said by the script that wrote them into the idea: a new record that names
 *  the message, so a later "not what was wanted" can be traced to it. */
function touched(dir, run, items) {
  const ids = (items || []).filter((i) => ml.ITEM_RE.test(String(i)));
  if (!ids.length) return null;
  const recs = all(dir);
  const last = recs.filter((r) => r.c === 'MSG' && r.f.read).pop();
  if (!last) return null;
  const have = new Set(last.f.items || []);
  for (const r of recs) if (r.c === 'MSG_AFTER' && r.f.of === last.id) for (const i of r.f.items || []) have.add(i);
  const add = ids.filter((i) => !have.has(i));
  return add.length ? put(dir, run, [['MSG_AFTER', { of: last.id, items: add }]])[0] : null;
}

// --- the four numbers ------------------------------------------------------------------------------

/** The four numbers, from every record: who caught what, the escapes, what could be made impossible, and the
 *  messages that led to rework. A problem's latest judgement wins. */
function summary(recs) {
  const problems = recs.filter((r) => r.c === 'PROBLEM');
  const why = new Map();
  for (const r of recs.filter((x) => x.c === 'PROBLEM_WHY')) why.set(r.f.of, Object.assign(why.get(r.f.of) || {}, r.f));
  const by = { tool: 0, ai: 0, person: 0, user: 0 };
  let prevent = 0, judged = 0;
  for (const p of problems) {
    by[p.f.by] = (by[p.f.by] || 0) + 1;
    const pv = (why.get(p.id) || {}).prevent || p.f.prevent;
    if (pv) { judged += 1; if (pv === 'yes') prevent += 1; }
  }
  const escapes = new Set(recs.filter((r) => r.c === 'ESCAPE').map((r) => r.f.of)).size;
  const msgs = new Set(recs.filter((r) => r.c === 'MSG').map((r) => r.id));
  const led = new Set(recs.filter((r) => r.c === 'MSG_AFTER' && r.f.rework && msgs.has(r.f.of)).map((r) => r.f.of)).size;
  const share = (n, d) => (d ? n / d : null);
  return {
    problems: problems.length, by,
    share: { tool: share(by.tool, problems.length), ai: share(by.ai, problems.length), person: share(by.person, problems.length), user: share(by.user, problems.length) },
    escapes,
    preventable: share(prevent, problems.length), preventable_yes: prevent, preventable_judged: judged,
    messages: msgs.size, rework: led, rework_share: share(led, msgs.size),
  };
}

function pct(x) { return x === null ? 'n/a' : Math.round(x * 100) + '%'; }

/** The four lines the one command prints. */
function report(s) {
  return [
    'caught by       tool ' + pct(s.share.tool) + ' · ai ' + pct(s.share.ai) + ' · person ' + pct(s.share.person) + ' · user ' + pct(s.share.user) + '  (of ' + s.problems + ' problems)',
    'escapes         ' + s.escapes,
    'preventable     ' + pct(s.preventable) + '  (' + s.preventable_yes + ' of ' + s.problems + ' problems; ' + s.preventable_judged + ' judged)',
    'led to rework   ' + pct(s.rework_share) + '  (' + s.rework + ' of ' + s.messages + ' messages)',
  ].join('\n') + '\n';
}

module.exports = {
  PENDING, SENTENCE_MAX, safe, put, drain, all, picks, fromSet, sentence, judgement, reviewed, gateFailed, found, openFound, explained, closed, lastEnd,
  passedChecks, askedFor, tokensFor, itemSum, sizeOf, wordCount, unread, said, sweep, touched, summary, report,
};
