'use strict';
/**
 * limits.js — how much of the person's weekly Claude limit the work takes, for a person on a Claude plan.
 *
 * Claude Code tells only the status line how far into its limits the account is (`rate_limits.seven_day`
 * and `five_hour`: a percent used and when it resets). Hatch puts a small recorder in front of the
 * person's status line (statusline.js, copied to ~/.cohdit/limits/), which writes each reading here and
 * then runs their own status line unchanged. A reading is a whole percent, too coarse to see one thing,
 * so the rate is calibrated: a whole build moves the week by several points, and Hatch measures every
 * helper's work (tokens, priced at the public list as a work score). Percent per unit of work, over the
 * builds measured so far, turns any thing's work into its share of the week, to a tenth of a percent.
 *
 * Readings only go up within a week; other Claude windows open at the same time move them too, so a
 * build's reading is an upper bound and the calibration drops builds far above the rest.
 *
 *   readings.jsonl  {ts, week, week_reset, five, five_reset}   appended on a change, and every 10 minutes
 *   samples.json    {run: {work, pct, at, v}}                   one per measured build, from any project
 *   wrap.json       {statusLine}                                the person's own status line, run after ours
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const HEARTBEAT_MS = 10 * 60000;    // statusline.js writes a reading at least this often while a window is open
const GRACE_MS = 3 * 60000;         // a reading this soon after a build ends still belongs to it (the plan's count lags)
const DEAD_MS = 25 * 60000;         // a build this long with no reading inside it: the recorder was not running
const OUTLIER = 2.5;                // a build whose rate is this many times the median had other windows busy beside it
const MIN_WORK = 0.5;               // a run under this much work is all rounding; it calibrates nothing
const SAMPLE_V = 2;                 // samples from 0.0.50 counted every idle window's older figure as use; they are ignored

function home() { return path.join(process.env.COHDIT_HOME || os.homedir(), '.cohdit', 'limits'); }
function readingsPath() { return path.join(home(), 'readings.jsonl'); }
function samplesPath() { return path.join(home(), 'samples.json'); }

function readJson(f, dflt) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return dflt; } }

/** Every reading, oldest first. A broken line is skipped. */
function readings() {
  let text = '';
  try { text = fs.readFileSync(readingsPath(), 'utf8'); } catch (e) { return []; }
  const out = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (r && typeof r.ts === 'string' && typeof r.week === 'number') out.push(r);
    } catch (e) { /* a torn line from two windows writing at once */ }
  }
  return out.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
}

const ms = (ts) => Date.parse(ts);

/** How many points of the week went between t0 and t1 (ISO), from the readings, or null when it cannot be told:
 *  no reading before the start in the same week, or none inside a long window (the recorder was not running).
 *  A week that resets inside the window counts what was used after the reset as well. */
function usedBetween(rs, t0, t1) {
  const a = ms(t0), b = ms(t1);
  if (!(a <= b)) return null;
  let st = null, from = null, pct = 0;
  for (const r of rs) {
    const t = ms(r.ts);
    if (t > b + GRACE_MS) break;
    if (t > a && from === null) {                                 // the first reading inside: the week as it stood at the start
      if (!st || (st.reset && st.reset * 1000 <= a)) return null;
      from = st.week;
    }
    const k = step(st, r);
    if (t > a && st) pct += k.week_reset > st.reset ? k.week : k.week - st.week;
    st = { reset: k.week_reset, week: k.week };
  }
  if (from === null) {                                            // nothing inside the window
    if (!st || (st.reset && st.reset * 1000 <= a) || b - a > DEAD_MS) return null;
    return { pct: 0, from: st.week, to: st.week };
  }
  return { pct, from, to: st.week };
}

/** One reading folded into the week so far ({reset, week}): a later week starts again; in the same week only a higher
 *  reading counts, because every open window draws its own status line and an idle one repeats an older, lower figure. */
function step(st, r) {
  const reset = r.week_reset || 0;
  if (!st || reset > st.reset) return { week_reset: reset, week: r.week };
  if (reset === st.reset && r.week > st.week) return { week_reset: reset, week: r.week };
  return { week_reset: st.reset, week: st.week };
}

/** Where the week stands, from every reading: the highest of the latest week, or null; `stale` when it has reset since. */
function latest(rs, nowMs) {
  if (!rs.length) return null;
  let st = null, five = null;
  for (const r of rs) {
    const k = step(st, r);
    st = { reset: k.week_reset, week: k.week };
    if (typeof r.five === 'number') {
      const fr = r.five_reset || 0;
      if (!five || fr > five.reset) five = { reset: fr, v: r.five };
      else if (fr === five.reset && r.five > five.v) five.v = r.five;
    }
  }
  const out = { ts: rs[rs.length - 1].ts, week: st.week, week_reset: st.reset || null, stale: !!(st.reset && st.reset * 1000 <= nowMs) };
  if (five) { out.five = five.v; out.five_reset = five.reset || null; }
  return out;
}

/** The builds measured on this computer, from every project: {run: {work, pct, at}}. */
function samples() { return readJson(samplesPath(), {}) || {}; }

/** Keep one build's measure. `work` is its list-price work score; a run with no readings is not kept. */
function learn(run, t0, t1, work) {
  if (!run || !(work > 0)) return null;
  const used = usedBetween(readings(), t0, t1);
  if (!used) return null;
  const all = samples();
  if (used.pct > 100) return null;                                // no build takes more than a whole week: a bad reading
  all[run] = { work: Math.round(work * 100) / 100, pct: used.pct, from: t0, at: t1, v: SAMPLE_V };
  try {
    fs.mkdirSync(home(), { recursive: true });
    const tmp = samplesPath() + '.' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(all, null, 1) + '\n');
    fs.renameSync(tmp, samplesPath());
  } catch (e) { return null; }
  return all[run];
}

/** Percent of the week per unit of work, from the samples: {mid, lo, hi, n} or null before any build was measured.
 *  Each sample's two readings are whole percents, so each is off by up to one point either way: the range says so.
 *  With three or more, a build far above the median had other windows busy beside it and is left out. */
function rate(all, rs) {
  let list = together(Object.values(all || {}).filter((s) => s && s.v >= SAMPLE_V && s.work >= MIN_WORK && typeof s.pct === 'number' && s.pct >= 0 && s.pct <= 100), rs);
  if (!list.length) return null;
  if (list.length >= 3) {
    const rates = list.map((s) => s.pct / s.work).sort((x, y) => x - y);
    const median = rates[Math.floor(rates.length / 2)];
    if (median > 0) list = list.filter((s) => s.pct / s.work <= median * OUTLIER || s.pct < 2);
  }
  const W = list.reduce((t, s) => t + s.work, 0), P = list.reduce((t, s) => t + s.pct, 0), n = list.length;
  if (P === 0 && n < 2) return null;                         // one quiet build says nothing yet
  return { mid: P / W, lo: Math.max(0, P - n) / W, hi: (P + n) / W, n };
}

/** Builds that ran at the same time (two projects, or two windows) all moved the one week, so each one's window holds the
 *  others' use too. Overlapping ones are measured as one: their work added up, against what the week moved over the
 *  whole stretch from the readings. Without the readings, or a start, a sample stands alone. */
function together(list, rs) {
  if (!rs || !rs.length) return list;
  const timed = list.filter((s) => s.from && s.at).sort((x, y) => (x.from < y.from ? -1 : 1));
  const out = list.filter((s) => !(s.from && s.at));
  let g = null;
  const close = () => {
    if (!g) return;
    if (g.n === 1) { out.push(g.one); return; }
    const used = usedBetween(rs, g.from, g.at);
    if (used && used.pct <= 100) out.push({ work: g.work, pct: used.pct });
  };
  for (const s of timed) {
    if (g && s.from <= g.at) { g.work += s.work; g.n += 1; if (s.at > g.at) g.at = s.at; continue; }
    close();
    g = { from: s.from, at: s.at, work: s.work, n: 1, one: s };
  }
  close();
  return out;
}

/** A share of the week, worded: "0.3%", "3.4%", "12%", "under 0.1%". */
function fmt(p) {
  if (p < 0.1) return 'under 0.1%';
  if (p < 10) return (Math.round(p * 10) / 10) + '%';
  return Math.round(p) + '%';
}

/** What `work` takes of the week at `r`: "about 3.4%" when the range is tight, else "2.8–4.1%". */
function share(r, work) {
  if (!r || !(work >= 0)) return null;
  const mid = r.mid * work, lo = r.lo * work, hi = r.hi * work;
  if (hi < 0.1) return 'under 0.1%';
  if (mid > 0 && (hi - lo <= mid * 0.4 || fmt(lo) === fmt(hi))) return 'about ' + fmt(mid);   // "0.2–0.2%" says nothing a range should
  return fmt(lo).replace('%', '') + '–' + fmt(hi);
}

/** When the week resets, from `nowMs`: "in 3 days", "in 5 hours", "within the hour". No clock or time zone of its own. */
function when(resetSec, nowMs) {
  const h = (resetSec * 1000 - nowMs) / 3600000;
  if (h < 1) return 'within the hour';
  if (h < 36) return 'in ' + Math.round(h) + ' hours';
  return 'in ' + Math.round(h / 24) + ' days';
}

module.exports = { home, readingsPath, samplesPath, readings, usedBetween, latest, samples, learn, rate, fmt, share, when, HEARTBEAT_MS, GRACE_MS };
