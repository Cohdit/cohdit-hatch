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
  assert.equal(lim.rate({ a: { work: 4, pct: 0, v: 2 } }), null, 'one quiet build says nothing yet');
  const one = lim.rate({ a: { work: 20, pct: 3, v: 2 } });
  assert.equal(one.mid, 0.15);
  assert.equal(lim.share(one, 20), '2–4%', 'whole-percent readings: off by a point either way, said as a range while that is wide');
  assert.equal(lim.share(lim.rate({ a: { work: 20, pct: 6, v: 2 } }), 20), 'about 6%', 'and as one number once it is not');
  const many = lim.rate({ a: { work: 20, pct: 6, v: 2 }, b: { work: 30, pct: 9, v: 2 }, c: { work: 25, pct: 8, v: 2 }, d: { work: 25, pct: 7, v: 2 }, e: { work: 10, pct: 30, v: 2 } });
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
  assert.match(d, /^Each thing:\n  [^\n]+ — [^\n]*\d%\n  [^\n]+ — [^\n]*\d%$/m, 'each thing on its own line, by its share of the work');
  const st = run('status');
  assert.match(st, /^Weekly Claude limit: 46% used, resets in 5 days\.$/m, 'no rate yet: where the week stands, nothing guessed');

  fs.writeFileSync(path.join(dir, 'samples.json'), JSON.stringify({ a: { work: 20, pct: 6, v: 2 }, b: { work: 30, pct: 9, v: 2 }, c: { work: 25, pct: 8, v: 2 } }));
  assert.match(run('status'), /^Weekly Claude limit: 46% used, resets in 5 days; the \d+ things? left take [^\n]+% \([^)]+% a thing so far\)\.$/m);
  assert.match(run('score'), /^That is [^\n]+% of your weekly Claude limit, [^\n]+% a finished thing\.$/m);
});

test('idle windows: each draws its own status line with an older, lower figure; only the highest reading of the week counts', () => {
  const lim = fresh('../scripts/lib/limits');
  // One window answering (51 → 57), two idle ones repeating 49 and 50 the whole time, as a built app's busy night recorded.
  const rs = [R('2026-11-01T08:55:00Z', 51), R('2026-11-01T09:05:00Z', 49), R('2026-11-01T09:06:00Z', 50), R('2026-11-01T09:10:00Z', 53),
    R('2026-11-01T09:11:00Z', 49), R('2026-11-01T09:20:00Z', 57), R('2026-11-01T09:21:00Z', 50), R('2026-11-01T09:22:00Z', 49, RESET - 7 * 86400)];
  assert.deepEqual(lim.usedBetween(rs, '2026-11-01T09:00:00Z', '2026-11-01T09:30:00Z'), { pct: 6, from: 51, to: 57 }, 'not 49 → 57 counted again at every turn');
  const last = lim.latest(rs, Date.parse('2026-11-01T10:00:00Z'));
  assert.equal(last.week, 57, 'where the week stands: the highest, not the last line an idle window wrote');
  assert.equal(last.stale, false);
});

test('the recorder writes only when the highest reading rises, so idle windows add nothing', () => {
  const dir = H.tmpdir();
  fs.copyFileSync(path.join(H.S, 'statusline.js'), path.join(dir, 'statusline.js'));
  const tap = (week, five, reset = RESET) => spawnSync(process.execPath, [path.join(dir, 'statusline.js')], { input: JSON.stringify({ rate_limits: { seven_day: { used_percentage: week, resets_at: reset }, five_hour: { used_percentage: five, resets_at: reset - 3600 } } }), encoding: 'utf8' });
  for (const [w, f] of [[51, 9], [49, 8], [50, 8], [51, 9], [57, 48], [49, 8], [56, 47], [57, 48]]) tap(w, f);
  tap(3, 1, RESET + 7 * 86400);                                    // a new week
  tap(57, 48);                                                     // an idle window still on the old one
  const lines = fs.readFileSync(path.join(dir, 'readings.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => [l.week, l.five]), [[51, 9], [57, 48], [3, 1]]);
});

test('builds measured from 0.0.50 or beyond a whole week are ignored; builds that overlapped are measured together', () => {
  const lim = fresh('../scripts/lib/limits');
  assert.equal(lim.rate({ a: { work: 48, pct: 5779 }, b: { work: 20, pct: 6 } }), null, 'the old samples counted idle windows: none is used');
  assert.equal(lim.rate({ a: { work: 48, pct: 120, v: 2 } }), null);
  // Two projects built at once from 09:00 to 10:00; the week went 40 → 50 over both. Alone, each would claim all ten points.
  const rs = [R('2026-11-01T08:55:00Z', 40), R('2026-11-01T09:30:00Z', 45), R('2026-11-01T10:01:00Z', 50)];
  const all = { a: { work: 30, pct: 10, from: '2026-11-01T09:00:00Z', at: '2026-11-01T10:00:00Z', v: 2 }, b: { work: 20, pct: 10, from: '2026-11-01T09:10:00Z', at: '2026-11-01T09:50:00Z', v: 2 } };
  const r = lim.rate(all, rs);
  assert.equal(r.n, 1);
  assert.equal(r.mid, 10 / 50, 'ten points over both builds\' work, not twenty');
  assert.equal(lim.rate(all).mid, 20 / 50, 'without the readings each stands alone');
});

test('a range whose ends round the same is said as one number', () => {
  const lim = fresh('../scripts/lib/limits');
  assert.equal(lim.share({ mid: 0.1, lo: 0.08, hi: 0.12, n: 1 }, 2), 'about 0.2%');
});

test('memory: the level from the system\'s pressure and a full overflow, in plain words, and the status line warns only when short', () => {
  const memory = fresh('../scripts/lib/memory');
  const at = (r) => { process.env.COHDIT_MEM = JSON.stringify(r); try { return memory.reading(); } finally { process.env.COHDIT_MEM = JSON.stringify({ level: 'ok' }); } };
  assert.equal(at({ level: 'ok' }).level, 'ok');
  const us = [{ what: 'Claude windows', n: 5, gb: 2.1 }, { what: 'app servers and builds', n: 2, gb: 0.9 }];
  const low = memory.report({ totalGb: 16, freePct: 35, swapPct: 93, pressure: 'warning', level: 'low' }, us);
  assert.match(low, /^This computer is nearly out of memory \(its overflow space on disk is 93% full; the system says memory is under some pressure\)/);
  assert.match(low, /close the Claude windows you are not using \(5 open, 2\.1 GB\)/);
  assert.match(memory.report({ totalGb: 16, freePct: 45, swapPct: 10, pressure: 'normal', level: 'ok' }, us), /^Memory is fine: about 45% of 16 GB free\.\nUsing the most: Claude windows \(5\) 2\.1 GB/);
  assert.equal(memory.statusNote({ level: 'ok' }), '');
  const dir = H.tmpdir();
  fs.copyFileSync(path.join(H.S, 'statusline.js'), path.join(dir, 'statusline.js'));
  fs.writeFileSync(path.join(dir, 'wrap.json'), JSON.stringify({ statusLine: { type: 'command', command: 'node -e "process.stdout.write(\'mine\')"' } }));
  const tap = (level) => spawnSync(process.execPath, [path.join(dir, 'statusline.js')], { input: '{}', encoding: 'utf8', env: Object.assign({}, process.env, { COHDIT_MEM: JSON.stringify({ level }) }) }).stdout;
  assert.equal(tap('ok'), 'mine', 'their line as it was while memory is fine');
  assert.equal(tap('tight'), 'mine  ·  Memory tight: Hatch builds one at a time');
  assert.equal(tap('low'), 'mine  ·  ⚠ Memory nearly full: ask Hatch "how\'s my memory"');
});

test('app servers: idle only with nothing connected, no change to the project for hours, no open try; only idle ones are stopped', () => {
  const memory = fresh('../scripts/lib/memory');
  assert.equal(memory.secs('14-09:51:20'), 14 * 86400 + 9 * 3600 + 51 * 60 + 20);
  const base = { pids: [], dir: '/p', port: 3001, days: 14, gb: 6, clients: 0, changedH: 50, tryOpen: false };
  assert.equal(memory.inUse(base), null, 'two weeks old, nothing connected, untouched: idle');
  assert.match(memory.inUse(Object.assign({}, base, { clients: 1 })), /browser tab or client is connected/, 'old, but a tab is open on it');
  assert.match(memory.inUse(Object.assign({}, base, { changedH: 0.5 })), /changed in the last hour/, 'old, but the person is working on it');
  assert.match(memory.inUse(Object.assign({}, base, { tryOpen: true })), /try is open/);
  assert.match(memory.inUse(Object.assign({}, base, { days: 0.02 })), /started in the last hour/, 'too new to call idle');
  const r = { totalGb: 16, freePct: 30, swapPct: 91, pressure: 'warning', level: 'low' };
  const srv = [Object.assign({}, base, { project: 'cohdit-assure' }), Object.assign({}, base, { project: 'shop', port: 3002, clients: 2 })];
  const said = memory.report(r, [], srv);
  assert.match(said, /Idle app servers \(nothing connected, no change for hours\): cohdit-assure on port 3001 \(14 days, 6 GB\)\. Say "stop the idle app servers"/);
  assert.match(said, /In use, left alone: shop on port 3002 \(14 days, 6 GB\): a browser tab or client is connected\./);
  assert.deepEqual(memory.stopIdle(srv).map((x) => x.project), ['cohdit-assure'], 'the one in use is never stopped');
  const dir = H.tmpdir();
  fs.mkdirSync(path.join(dir, 'app'));
  fs.writeFileSync(path.join(dir, 'app', 'page.tsx'), 'x');
  const old = new Date(Date.now() - 5 * 3600000);
  fs.utimesSync(path.join(dir, 'app', 'page.tsx'), old, old);
  fs.mkdirSync(path.join(dir, 'node_modules'));
  fs.writeFileSync(path.join(dir, 'node_modules', 'fresh.js'), 'x');
  assert.ok(Math.abs(memory.hoursSinceChange(dir) - 5) < 0.1, 'packages and build output are not the person\'s work');
});

test('a client connected to a server is seen, from the system, and gone once it disconnects', { skip: process.platform === 'win32' }, async () => {
  const memory = fresh('../scripts/lib/memory');
  const net = require('net');
  const child = require('child_process').spawn(process.execPath, ['-e', "require('http').createServer((q, s) => s.end('ok')).listen(0, '127.0.0.1', function () { console.log(this.address().port); });"], { stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const port = await new Promise((res) => child.stdout.once('data', (d) => res(Number(String(d).trim()))));
    assert.equal(memory.clients([child.pid], port), 0);
    const sock = net.connect(port, '127.0.0.1');
    await new Promise((res) => sock.once('connect', res));
    await new Promise((res) => setTimeout(res, 200));
    assert.equal(memory.clients([child.pid], port), 1, 'an open tab keeps a connection like this one');
    sock.destroy();
    await new Promise((res) => setTimeout(res, 300));
    assert.equal(memory.clients([child.pid], port), 0);
  } finally { child.kill(); }
});

test('an app server is the framework\'s own program run with dev or start: a command that only names the folder is not one', () => {
  const memory = fresh('../scripts/lib/memory');
  assert.equal(memory.isAppServer('/bin/zsh -c cd /Users/p/git-clones/llord-next-gen && npm run build > /dev/null 2>&1'), false, 'once taken for a dev server, which sent the check to another app on port 3000');
  assert.equal(memory.isAppServer('node /p/app/node_modules/.bin/next dev -p 3001'), true);
  assert.equal(memory.isAppServer('next dev'), true);
  assert.equal(memory.isAppServer('node /p/app/node_modules/next/dist/bin/next start -p 3100'), true);
  assert.equal(memory.isAppServer('next-server (v15.5.4)'), false, 'the framework\'s worker is part of its server, not another one');
  assert.equal(memory.isAppServer('npm exec next dev -p 3001'), false, 'the launcher, not the server');
  assert.equal(memory.isAppServer('node /p/app/node_modules/vite/bin/vite.js'), true);
  assert.equal(memory.isAppServer('vite build'), false);
  assert.deepEqual(memory.listening([]), [], 'no process, no port: never a guessed 3000');
});
