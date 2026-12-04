'use strict';
/**
 * lib/memory.js — how close this computer is to running out of memory, in the person's words, and what is using it.
 *
 * Free memory alone misleads: a computer with 41% "free" had its overflow on disk (swap) 93% full and was at the system's
 * warning level, minutes from the "out of application memory" message. So the level comes from the system's own
 * pressure signal and how full swap is, then free memory:
 *
 *   ok     normal pressure, swap under 90%, 20% or more free                 build as usual
 *   tight  the system's warning level, or swap 90% full, or under 20% free   one thing at a time, say so
 *   low    critical pressure, or a full swap under pressure, or under 10%    one at a time, say what to close
 *
 * COHDIT_MEM stands in for a reading in tests ({"level":"tight",...} as JSON).
 */
const os = require('os');
const fs = require('fs');
const { spawnSync } = require('child_process');

const sh = (cmd, args) => { try { return spawnSync(cmd, args, { encoding: 'utf8', timeout: 4000 }).stdout || ''; } catch (e) { return ''; } };

/** {totalGb, freePct, swapPct, pressure, level, availGb}. Never throws. */
function reading() {
  if (process.env.COHDIT_MEM) { try { return Object.assign({ totalGb: 16, freePct: 50, swapPct: 0, pressure: 'normal', level: 'ok', availGb: 8 }, JSON.parse(process.env.COHDIT_MEM)); } catch (e) { /* fall through */ } }
  const totalGb = os.totalmem() / 2 ** 30;
  let freePct = Math.round(os.freemem() / os.totalmem() * 100), swapPct = 0, pressure = 'normal';
  if (process.platform === 'darwin') {
    const fp = Number((/free percentage:\s*(\d+)%/.exec(sh('memory_pressure', [])) || [])[1]);
    if (fp) freePct = fp;
    const sw = /total = ([\d.]+)M\s+used = ([\d.]+)M/.exec(sh('sysctl', ['vm.swapusage']));
    if (sw && Number(sw[1]) > 0) swapPct = Math.round(Number(sw[2]) / Number(sw[1]) * 100);
    const lvl = Number(sh('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level']).trim());
    pressure = lvl >= 4 ? 'critical' : lvl === 2 ? 'warning' : 'normal';
  } else if (process.platform === 'linux') {
    try {
      const mi = fs.readFileSync('/proc/meminfo', 'utf8');
      const kb = (k) => Number((new RegExp(k + ':\\s+(\\d+)').exec(mi) || [])[1]) || 0;
      if (kb('MemTotal')) freePct = Math.round(kb('MemAvailable') / kb('MemTotal') * 100);
      if (kb('SwapTotal')) swapPct = Math.round((kb('SwapTotal') - kb('SwapFree')) / kb('SwapTotal') * 100);
    } catch (e) { /* the defaults */ }
  }
  // A full swap is held until a restart, so on its own it only makes memory tight; with the system under pressure
  // as well, the next big app is what tips it over.
  const level = pressure === 'critical' || (swapPct >= 90 && pressure !== 'normal') || freePct < 10 ? 'low'
    : pressure === 'warning' || swapPct >= 90 || freePct < 20 ? 'tight' : 'ok';
  return { totalGb: Math.round(totalGb), freePct, swapPct, pressure, level, availGb: totalGb * freePct / 100 };
}

/** What is using memory, grouped the way a person thinks of it, biggest first: [{what, n, gb}]. */
function users() {
  if (process.platform === 'win32') return [];
  const groups = new Map();
  const add = (what, kb) => { const g = groups.get(what) || { what, n: 0, gb: 0 }; g.n += 1; g.gb += kb / 2 ** 20; groups.set(what, g); };
  for (const line of sh('ps', ['-axo', 'rss=,command=']).split('\n')) {
    const m = /^\s*(\d+)\s+(.*)$/.exec(line);
    if (!m) continue;
    const kb = Number(m[1]), c = m[2];
    if (kb < 20000) continue;
    if (/(^|\/)claude(\s|$)/.test(c)) add('Claude windows', kb);
    else if (/next-server|next dev|next start|next build|\bnode\b.*\bnext\b/.test(c)) add('app servers and builds', kb);
    else if (/Chrom(e|ium).*(--headless|playwright)|headless_shell|playwright/i.test(c)) add('test browsers', kb);
    else if (/Google Chrome|Safari|Firefox|Arc\.app|Brave/.test(c)) add('your web browser', kb);
    else if (/Docker|Virtualization|com\.apple\.Virtualization/.test(c)) add('Docker and virtual machines', kb);
  }
  return [...groups.values()].filter((g) => g.gb >= 0.3).sort((a, b) => b.gb - a.gb);
}

/** Is this command line an app's development or production server itself: the framework's program run with dev or
 *  start (`node …/.bin/next dev -p 3001`, `next dev`, `vite`), judged by the program and its arguments, never by words
 *  anywhere in it. A builder's own shell command in "llord-next-gen … > /dev/null" was once taken for a server. */
function isAppServer(cmd) {
  const a = String(cmd || '').trim().split(/\s+/);
  const base = (s) => String(s || '').split('/').pop();
  let i = 0;
  if (base(a[0]) === 'node' || base(a[0]) === 'bun') i = 1;                // node <script> …
  const prog = a[i] || '';
  const isNext = base(prog) === 'next' || /\/next\/dist\/bin\/next$/.test(prog);
  if (isNext) return a[i + 1] === 'dev' || a[i + 1] === 'start';
  if (base(prog) === 'vite' || /\/vite\/bin\/vite\.js$/.test(prog)) return !['build', 'preview', 'optimize'].includes(a[i + 1]);
  return false;
}

/** The ports a process or its children listen on, from the system, never guessed from its command line. */
function listening(pids) {
  if (!pids.length || process.platform === 'win32') return [];
  const out = sh('lsof', ['-a', '-p', pids.join(','), '-iTCP', '-sTCP:LISTEN', '-P', '-n', '-Fn']);
  return [...new Set(out.split('\n').filter((l) => l.startsWith('n')).map((l) => Number((/:(\d+)$/.exec(l) || [])[1])).filter(Boolean))].sort((x, y) => x - y);
}

/** Seconds from ps's elapsed time ("[[DD-]HH:]MM:SS"). */
function secs(etime) {
  const m = /^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/.exec(String(etime).trim());
  return m ? (Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3]) * 60 + Number(m[4])) : 0;
}

/**
 * Every app server running on this computer, whoever started it: [{pids, project, dir, port, days, gb}], oldest first.
 * A development server left behind by a window that closed keeps running and holding memory unseen: two of them held
 * about 900 MB for two weeks. Hatch names them; it stops one only when the person says so (stopOld).
 */
function servers() {
  if (process.platform === 'win32') return [];
  const rows = [];
  for (const line of sh('ps', ['-axo', 'pid=,ppid=,etime=,rss=,command=']).split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\d+)\s+(.*)$/.exec(line);
    if (m) rows.push({ pid: Number(m[1]), ppid: Number(m[2]), age: secs(m[3]), kb: Number(m[4]), cmd: m[5] });
  }
  const kids = (pid) => rows.filter((r) => r.ppid === pid);
  const out = [];
  for (const r of rows) {
    if (!isAppServer(r.cmd)) continue;
    const tree = [r].concat(kids(r.pid)).concat(kids(r.pid).flatMap((k) => kids(k.pid)));
    const parent = rows.find((x) => x.pid === r.ppid && /\bnpm\b|\bnpx\b/.test(x.cmd));
    if (parent) tree.push(parent);
    let dir = null;
    const l = sh('lsof', ['-a', '-p', String(r.pid), '-d', 'cwd', '-Fn']).split('\n').find((x) => x.startsWith('n'));
    if (l) dir = l.slice(1);
    const port = listening(tree.map((x) => x.pid))[0] || null;           // where it really answers, if anywhere
    out.push({ pids: tree.map((x) => x.pid), project: dir ? require('path').basename(dir) : 'an app', dir, port, days: r.age / 86400, gb: tree.reduce((s, x) => s + heldKb(x.pid, x.kb), 0) / 2 ** 20 });
  }
  return out.sort((a, b) => b.days - a.days);
}

/** All the memory a process holds, in KB: on this system's own measure (footprint) it counts what was pushed out to
 *  disk or compressed, which resident size leaves out; a development server two weeks old showed 400 MB resident and
 *  held 6 GB. Resident size where that measure is missing. */
function heldKb(pid, rssKb) {
  if (process.platform === 'darwin') {
    const m = /phys_footprint:\s*([\d.]+)\s*(KB|MB|GB)/.exec(sh('footprint', [String(pid)]));
    if (m) return Number(m[1]) * (m[2] === 'GB' ? 2 ** 20 : m[2] === 'MB' ? 1024 : 1);
  }
  return rssKb;
}

/** Stop the app servers running longer than a day (on the person's word). Returns what was stopped. */
function stopOld(list) {
  const old = (list || servers()).filter((s) => s.days >= 1);
  for (const s of old) for (const pid of s.pids) { try { process.kill(pid, 'SIGTERM'); } catch (e) { /* gone */ } }
  return old;
}

const age = (d) => (d >= 2 ? Math.floor(d) + ' days' : d >= 1 ? 'a day' : Math.max(1, Math.round(d * 24)) + ' hours');

const gb = (n) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10) + ' GB';

/** The plain answer to "how's my memory?": where it stands, what uses it, what to do. */
function report(r, us, srv) {
  const head = r.level === 'ok' ? 'Memory is fine: about ' + r.freePct + '% of ' + r.totalGb + ' GB free.'
    : r.level === 'tight' ? 'Memory is getting tight on this computer (' + why(r) + '). Builds go one thing at a time until it eases.'
      : 'This computer is nearly out of memory (' + why(r) + '). Close something now, or the computer will start asking you to quit apps.';
  const out = [head];
  if (us.length) out.push('Using the most: ' + us.slice(0, 4).map((g) => g.what + (g.n > 1 ? ' (' + g.n + ')' : '') + ' ' + gb(g.gb)).join(', ') + '.');
  const old = (srv || []).filter((s) => s.days >= 1);
  if (old.length) {
    out.push('App servers still running: ' + old.map((s) => s.project + (s.port ? ' on port ' + s.port : '') + ' (' + age(s.days) + ', ' + gb(s.gb) + ')').join(', ') + '. '
      + 'Say "stop the old app servers" to stop the ones running more than a day; "let me try it" starts a project\'s again when you want it.');
  }
  if (r.level !== 'ok') out.push(old.length ? 'Then close the Claude windows you are not using.' : advice(us));
  return out.join('\n');
}

function why(r) {
  const parts = [];
  if (r.swapPct >= 90) parts.push('its overflow space on disk is ' + r.swapPct + '% full');
  if (r.pressure !== 'normal') parts.push('the system says memory is under ' + (r.pressure === 'critical' ? 'heavy' : 'some') + ' pressure');
  if (r.freePct < 20) parts.push('only ' + r.freePct + '% free');
  return parts.join('; ') || 'about ' + r.freePct + '% free';
}

function advice(us) {
  const claude = us.find((g) => g.what === 'Claude windows');
  if (claude && claude.n > 2) return 'The quickest win: close the Claude windows you are not using (' + claude.n + ' open, ' + gb(claude.gb) + ').';
  const apps = us.find((g) => g.what === 'app servers and builds');
  if (apps) return 'The quickest win: stop app servers you are not trying right now (' + gb(apps.gb) + ').';
  return 'Close apps and windows you are not using; restarting the computer also clears the overflow space.';
}

/** The short warning for the status line, or '' when memory is fine. */
function statusNote(r) {
  if (r.level === 'ok') return '';
  return r.level === 'low' ? '⚠ Memory nearly full: ask Hatch "how\'s my memory"' : 'Memory tight: Hatch builds one at a time';
}

module.exports = { reading, users, servers, stopOld, secs, isAppServer, listening, report, statusNote, why };
