#!/usr/bin/env node
'use strict';
/**
 * statusline.js — Hatch's recorder in front of the person's status line. Copied to ~/.cohdit/limits/ by setup
 * (lib/limits-install.js) and run by Claude Code every time it draws the status line.
 *
 * Claude Code hands the status line, and only the status line, the account's usage limits. This notes the
 * weekly and 5-hour readings in readings.jsonl beside it (when the highest reading rises, and every 10 minutes so a
 * quiet week is told from a recorder that was not running), then runs the person's own status line, saved in wrap.json,
 * with the same input, and prints what it prints. Without one it prints nothing, as before.
 *
 * Self-contained: it requires nothing of the plugin, whose folder changes with every version. Whatever goes
 * wrong in the recording, the person's own status line still runs.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const HERE = __dirname;
const HEARTBEAT_MS = 10 * 60000;
const WRAPPED_MS = 5000;

function readStdin() {
  try { return fs.readFileSync(0, 'utf8'); } catch (e) { return ''; }
}

function note(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { return; }
  const rl = data && data.rate_limits;
  const week = rl && rl.seven_day;
  if (!week || typeof week.used_percentage !== 'number') return;   // not on a Claude plan, or no answer yet this session
  const five = rl.five_hour && typeof rl.five_hour.used_percentage === 'number' ? rl.five_hour : null;
  const now = new Date();
  const r = { ts: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), week: week.used_percentage, week_reset: week.resets_at || null };
  if (five) { r.five = five.used_percentage; r.five_reset = five.resets_at || null; }
  const lastFile = path.join(HERE, 'last.json');
  let last = null;
  try { last = JSON.parse(fs.readFileSync(lastFile, 'utf8')); } catch (e) { /* first reading */ }
  const m = merge(last, r);
  const same = last && last.week === m.week && last.week_reset === m.week_reset && last.five === m.five && last.five_reset === m.five_reset;
  if (same && now - Date.parse(last.ts) < HEARTBEAT_MS) return;
  fs.appendFileSync(path.join(HERE, 'readings.jsonl'), JSON.stringify(m) + '\n');
  const tmp = lastFile + '.' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(m));
  fs.renameSync(tmp, lastFile);
}

/** Every open Claude window draws its own status line with the limits from its own last answer, so a window left idle
 *  keeps saying an older, lower figure. Within a week the use only goes up: the highest reading is the account's. A
 *  reading from an earlier week, or lower than the highest, is an idle window's and changes nothing. */
function merge(last, r) {
  if (!last) return r;
  const m = { ts: r.ts };
  const rw = r.week_reset || 0, lw = last.week_reset || 0;
  if (rw > lw) { m.week = r.week; m.week_reset = r.week_reset; } else if (rw < lw) { m.week = last.week; m.week_reset = last.week_reset; } else { m.week = Math.max(r.week, last.week); m.week_reset = r.week_reset; }
  const rf = r.five_reset || 0, lf = last.five_reset || 0;
  if (typeof r.five !== 'number' && typeof last.five !== 'number') return m;
  if (typeof r.five !== 'number' || rf < lf) { m.five = last.five; m.five_reset = last.five_reset; } else if (typeof last.five !== 'number' || rf > lf) { m.five = r.five; m.five_reset = r.five_reset; } else { m.five = Math.max(r.five, last.five); m.five_reset = r.five_reset; }
  return m;
}

function main() {
  const input = readStdin();
  try { note(input); } catch (e) { /* recording never stops the status line */ }
  let wrap = null;
  try { wrap = JSON.parse(fs.readFileSync(path.join(HERE, 'wrap.json'), 'utf8')).statusLine; } catch (e) { /* none */ }
  if (!wrap || wrap.type !== 'command' || typeof wrap.command !== 'string' || !wrap.command.trim()) return 0;
  const r = spawnSync(wrap.command, { input, shell: true, encoding: 'utf8', timeout: WRAPPED_MS, env: process.env, maxBuffer: 1024 * 1024 });
  if (r.stdout) process.stdout.write(r.stdout);
  return r.status === null ? 0 : r.status;
}

process.exitCode = main();
