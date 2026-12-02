'use strict';
// limits.test.js — the share of the weekly Claude limit: the recorder in front of the status line, the window a build
// took, the rate calibrated from whole builds, setup putting the recorder in and taking it out, and the lines a
// person reads.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const H = require('./harness');

const fresh = (mod) => { delete require.cache[require.resolve(mod)]; return require(mod); };
const RESET = Date.parse('2026-11-06T00:00:00Z') / 1000;
const R = (ts, week, reset = RESET) => ({ ts, week, week_reset: reset });

test('a window: what the week moved from the reading before it to the last inside it, across a reset too', () => {
  const lim = fresh('../scripts/lib/limits');
  const rs = [R('2026-11-01T08:50:00Z', 40), R('2026-11-01T09:10:00Z', 42), R('2026-11-01T09:30:00Z', 45), R('2026-11-01T09:37:00Z', 46)];
  assert.deepEqual(lim.usedBetween(rs, '2026-11-01T09:00:00Z', '2026-11-01T09:36:00Z'), { pct: 6, from: 40, to: 46 }, 'a reading just after the end still counts');
  assert.equal(lim.usedBetween(rs, '2026-11-01T08:00:00Z', '2026-11-01T09:36:00Z'), null, 'no reading before the start');
  assert.equal(lim.usedBetween([R('2026-11-01T08:50:00Z', 40)], '2026-11-01T09:00:00Z', '2026-11-01T10:00:00Z'), null, 'a long build with no reading: the recorder was off');
  assert.deepEqual(lim.usedBetween([R('2026-11-01T08:50:00Z', 40)], '2026-11-01T09:00:00Z', '2026-11-01T09:10:00Z'), { pct: 0, from: 40, to: 40 }, 'a short quiet one moved nothing');
  const next = RESET + 7 * 86400;
  const over = [R('2026-11-05T22:00:00Z', 97), R('2026-11-05T23:30:00Z', 99), R('2026-11-06T00:20:00Z', 2, next)];
  assert.deepEqual(lim.usedBetween(over, '2026-11-05T22:30:00Z', '2026-11-06T00:30:00Z'), { pct: 4, from: 97, to: 2 }, 'two before the reset, two after it');
});

test('the rate: percent per unit of work over the builds measured, a range while it is rough, a busy build left out', () => {
  const lim = fresh('../scripts/lib/limits');
  assert.equal(lim.rate({}), null);
  assert.equal(lim.rate({ a: { work: 4, pct: 0 } }), null, 'one quiet build says nothing yet');
  const one = lim.rate({ a: { work: 20, pct: 3 } });
  assert.equal(one.mid, 0.15);
  assert.equal(lim.share(one, 20), '2–4%', 'whole-percent readings: off by a point either way, said as a range while that is wide');
  assert.equal(lim.share(lim.rate({ a: { work: 20, pct: 6 } }), 20), 'about 6%', 'and as one number once it is not');
  const many = lim.rate({ a: { work: 20, pct: 6 }, b: { work: 30, pct: 9 }, c: { work: 25, pct: 8 }, d: { work: 25, pct: 7 }, e: { work: 10, pct: 30 } });
  assert.equal(many.n, 4, 'the build with other windows busy beside it is left out');
  assert.equal(lim.share(many, 10), 'about 3%');
  assert.equal(lim.share(many, 1), 'about 0.3%');
  assert.equal(lim.share(many, 0.1), 'under 0.1%');
  assert.equal(lim.fmt(12.4), '12%');
  assert.equal(lim.when(RESET, Date.parse('2026-11-03T00:00:00Z')), 'in 3 days');
  assert.equal(lim.when(RESET, Date.parse('2026-11-05T19:00:00Z')), 'in 5 hours');
});

test('the recorder: notes a reading on a change and every ten minutes, then runs the person\'s own status line', () => {
  const dir = H.tmpdir();
  fs.copyFileSync(path.join(H.S, 'statusline.js'), path.join(dir, 'statusline.js'));
  const tap = (input) => spawnSync(process.execPath, [path.join(dir, 'statusline.js')], { input, encoding: 'utf8' });
  const data = (week, five) => JSON.stringify({ model: { id: 'x' }, rate_limits: { seven_day: { used_percentage: week, resets_at: RESET }, five_hour: { used_percentage: five, resets_at: RESET - 3600 } } });
  let r = tap(data(40, 10));
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '', 'with no status line of their own, nothing is drawn, as before');
  tap(data(40, 10));
  tap('not json');
  tap(JSON.stringify({ model: { id: 'x' } }));                   // an API user: no limits, nothing noted
  tap(data(41, 12));
  const lines = fs.readFileSync(path.join(dir, 'readings.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => [l.week, l.five]), [[40, 10], [41, 12]], 'the same reading is not written twice');
  fs.writeFileSync(path.join(dir, 'wrap.json'), JSON.stringify({ statusLine: { type: 'command', command: 'node -e "process.stdin.on(\'data\',d=>process.stdout.write(\'mine:\'+JSON.parse(d).model.id))"' } }));
  r = tap(data(41, 12));
  assert.equal(r.stdout, 'mine:x', 'their own status line gets the same input and is drawn');
  fs.writeFileSync(path.join(dir, 'readings.jsonl'), '');
  fs.chmodSync(dir, 0o500);                                      // a recording that fails never stops their line
  try { assert.equal(tap(data(50, 20)).stdout, 'mine:x'); } finally { fs.chmodSync(dir, 0o700); }
});

test('setup puts the recorder in front of the status line, keeps theirs and every other setting, and takes it out again', () => {
  const home = H.tmpdir();
  process.env.COHDIT_HOME = home;
  try {
    const doc = fresh('../scripts/lib/doctor');
    const f = doc.claudeSettingsPath();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const theirs = { type: 'command', command: 'python3 ~/my-line.py', refreshInterval: 15 };
    fs.writeFileSync(f, JSON.stringify({ model: 'opus', statusLine: theirs }));
    assert.equal(doc.limitsInstalled(), false);
    assert.equal(doc.installLimits(), 'added');
    const s = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.equal(s.model, 'opus');
    assert.equal(s.statusLine.refreshInterval, 15);
    assert.ok(s.statusLine.command.includes(doc.tapPath()));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home, '.cohdit', 'limits', 'wrap.json'), 'utf8')).statusLine, theirs);
    assert.ok(doc.limitsInstalled());
    assert.equal(doc.installLimits(), 'ok', 'twice changes nothing');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home, '.cohdit', 'limits', 'wrap.json'), 'utf8')).statusLine, theirs, 'theirs is never replaced by ours');
    assert.equal(doc.removeLimits(), 'removed');
    assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), { model: 'opus', statusLine: theirs });
    fs.writeFileSync(f, '{ not json');
    assert.equal(doc.installLimits(), 'unreadable');
    assert.equal(fs.readFileSync(f, 'utf8'), '{ not json', 'a file it cannot read is left alone');
    fs.rmSync(f);
    assert.equal(doc.installLimits(), 'added', 'no settings yet: one is made with only the recorder');
    assert.equal(doc.removeLimits(), 'removed');
    assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), {});
  } finally { delete process.env.COHDIT_HOME; }
});

test('the person reads it: a build\'s share and each thing\'s, the week in status, the things left, the scorecard', () => {
  const home = H.tmpdir();
  const dir = path.join(home, '.cohdit', 'limits');
  fs.mkdirSync(dir, { recursive: true });
  const proj = path.join(H.T, 'fixtures', 'happy');
  const run = (view, extra = []) => H.run('render.js', [view, '--level', 'plain', '--cohdit', proj, '--now', H.NOW, ...extra], { env: { COHDIT_HOME: home } }).out;
  const before = run('digest', ['--run', '20261101T090000Z-delons-laptop-0001']);
  assert.doesNotMatch(before, /weekly/, 'without readings it reads as before');

  // The build ran 09:00 to 09:36; the week went from 40% to 46% across it.
  fs.writeFileSync(path.join(dir, 'readings.jsonl'), [R('2026-11-01T08:55:00Z', 40), R('2026-11-01T09:20:00Z', 43), R('2026-11-01T09:37:00Z', 46)].map((x) => JSON.stringify(x)).join('\n') + '\n');
  const d = run('digest', ['--run', '20261101T090000Z-delons-laptop-0001']);
  assert.match(d, /^This build used about 6% of your weekly Claude limit \(40% → 46%\)\.$/m);
  assert.match(d, /^Each thing: [^\n]+\d%, [^\n]+%\.$/m, 'each thing, by its share of the work');
  const st = run('status');
  assert.match(st, /^Weekly Claude limit: 46% used, resets in 5 days\.$/m, 'no rate yet: where the week stands, nothing guessed');

  fs.writeFileSync(path.join(dir, 'samples.json'), JSON.stringify({ a: { work: 20, pct: 6 }, b: { work: 30, pct: 9 }, c: { work: 25, pct: 8 } }));
  assert.match(run('status'), /^Weekly Claude limit: 46% used, resets in 5 days; the \d+ things? left take [^\n]+% \([^)]+% a thing so far\)\.$/m);
  assert.match(run('score'), /^That is [^\n]+% of your weekly Claude limit, [^\n]+% a finished thing\.$/m);
});
