'use strict';
/**
 * lib/build.js — the unattended run: one fresh maker per item, the gate that decides done, the
 * checker when the change warrants it, every event in the project ledger. `hatch.js build` is the
 * only caller; the maker's only way to change state is through the same verbs (verify, commit, add),
 * so the one permission the person gave covers the whole run and the gate cannot be bypassed.
 *
 * Many sessions, many computers, one idea (Delon, 2026-10-27): the person says "build it" anywhere, as
 * often as they like, and Hatch shares the work. Nothing of that is visible; the mechanisms are:
 *   - a claim is the item's branch on the shared copy (GitHub), opened with a dated start commit and
 *     pushed with a lease: whoever pushes the ref first owns the item; a claim untouched for a day is
 *     taken over, and a pick whose run ended or went quiet for a day gives the item back;
 *   - the gate combines before it merges: fetch, rebase the item onto what others merged, run the
 *     checks again, push main with a lease, retry on a race;
 *   - the ledger is the shared truth of what happened: outcomes are flushed from the spool and
 *     committed the moment they happen; run files are unique per run and blobs per content, so two
 *     sessions' records never conflict. An item's status is derived from the ledger, never edited in
 *     spec.json by the build;
 *   - a second session on the same computer gets its own working copy beside the first
 *     (`<home>/Hatch/.work/<slug>-N`, a git worktree on a main-line branch of its own) with its own
 *     run; the first keeps going; "continue" in that window finds the same copy;
 *   - "build <name>" on a computer that has never seen the idea finds the repository in the
 *     person's GitHub account (topic cohdit-hatch) and fetches it into ~/Hatch.
 *
 * State owned here:
 *   - the active run of this working copy (`lib/ledger.js activeRun`, per working copy):
 *     { run, started, skill, session?, beat, open: {ITEM: {branch, fork, …}}, picked: [], stop? }
 *   - `<home>/.cohdit/active.json` → { path, run }: the working copy that is building, so the usage hook
 *     finds the run when Claude Code was opened in another folder.
 * Events go to the spool (shared by the working copies of one project) and are flushed into
 * `.cohdit/ledger/runs/<run>.jsonl` per run at every outcome and at close, then committed.
 *
 * Caps (docs/CONTRACTS.md § Principles 5) come from .cohdit/config.json, written on the first run.
 * Rulings of 2026-10-27: build touches GitHub only (Vercel belongs to share); "build it" builds the whole
 * first version; words and small choices are the maker's to draft or decide, recorded as Hatch's and
 * shown in try; the gate is `build commit`.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');
const ct = require('./caught');
const ml = require('./ledger');
const cz = require('./codes');
const sp = require('./spec');
const doc = require('./doctor');
const tools = require('./tools');
const ls = require('./lessons');
const ld = require('./leader');
const api = require('./api');
const e2 = require('./e2e');
const mk = require('./mock');

// "build it" takes the next DEFAULT_ITEMS things; "build all" the whole list (hatch.js runWant).
const DEFAULT_ITEMS = 10;
// The cost limits fit a thing of ordinary size built on the strongest model (about 2 to 5 dollars each at list prices,
// measured 2026-11-27), with room to finish; the person may change them (`build limits`).
const DEFAULT_CAPS = { items_per_run: DEFAULT_ITEMS, usd_per_run: 50, rounds_per_item: 3, restarts: 1, usd_per_item: 10, minutes_per_item: 40, lanes: 3 };
const USD_CAPS = ['usd_per_item', 'usd_per_run'];
// Makers at once. Each lane is a whole copy of the app running its own tests, build and browser checks, so the
// computer's memory sets how many fit: one per GB_PER_LANE. LANES_CEILING bounds what memory alone would allow,
// because clashes and the person's usage limit grow with every lane too.
const GB_PER_LANE = 4;
const LANES_CEILING = 8;
/** The most lanes this computer can carry. COHDIT_MEM_GB stands in for its memory (tests pin it). */
function lanesMax() {
  const gb = Number(process.env.COHDIT_MEM_GB) || os.totalmem() / 2 ** 30;
  return Math.max(1, Math.min(LANES_CEILING, Math.floor(gb / GB_PER_LANE)));
}
/** The memory free for a build right now, in GB (lib/memory.js). COHDIT_MEM_GB pins it for tests. */
function availableGb() {
  if (process.env.COHDIT_MEM_GB) return Number(process.env.COHDIT_MEM_GB);
  return require('./memory').reading().availGb;
}

/** This computer's memory in whole GB, for the person to read. */
function memGb() { return Math.round(Number(process.env.COHDIT_MEM_GB) || os.totalmem() / 2 ** 30); }
const DEFAULT_VERIFY = 'npm test && npm run build';
const LONG_MS = 9 * 60000;                       // one verify, one scaffold step: under Claude Code's limit for a call
const NET_MS = 120000;                           // one fetch, one push
const RISK_LOW_CHANGES = ['copy', 'style'];      // docs/CONTRACTS.md § Agents: the one risk rule
const RISK_LOW_FILES = 2;
const RAIL_SIGNALS = { personal_details: 'personal', children: 'personal', payments: 'money', uploads: 'uploads', messaging: 'messaging', user_content: 'content' };
const PAID_PACKAGES = ['stripe', 'resend', '@anthropic-ai/sdk', '@vercel/blob', '@neondatabase/serverless'];
const ROLES = ['architect', 'tester', 'analyst', 'owner', 'security', 'privacy', 'cost'];
const QUESTION_MAX = 600;
const ANSWER_MAX = 1200;
const LIVE_MIN = 60;                             // a run whose last call is younger than this belongs to a session still working
const STALE_CLAIM_H = 24;                        // a claim branch untouched this long is taken over
const TOPIC = 'cohdit-hatch';                    // marks the repositories Hatch made, so another computer can find them
const AGENTS = path.join(ml.PLUGIN, 'agents');
const Invalid = sp.Invalid;
const lc = require('./local');

// --- files --------------------------------------------------------------------------------------

function cohditDir(dir) { return sp.cohditDir(dir); }
function notesDir(dir) { return path.join(cohditDir(dir), 'notes'); }

function readCfg(dir) {
  const cfg = ml.readJson(path.join(cohditDir(dir), 'config.json'), { v: 1 });
  const mine = Object.assign({}, cfg.caps || {});
  // A cost limit in the file counts only when the person set it (`caps_set`); otherwise it is a copy of an older
  // default, and today's default applies.
  if (!cfg.caps_set) for (const k of USD_CAPS) delete mine[k];
  cfg.caps = Object.assign({}, DEFAULT_CAPS, mine);
  if (lc.isLocal(cfg)) cfg.verify = lc.verifyFor(dir, cfg);      // its own checks, never the starter's (lib/local.js)
  else if (!cfg.verify) cfg.verify = DEFAULT_VERIFY;
  return cfg;
}

function saveCfg(dir, cfg) {
  fs.writeFileSync(path.join(cohditDir(dir), 'config.json'), JSON.stringify(cfg, null, 2) + '\n');
}

function level(dir) {
  const cfg = ml.readJson(path.join(cohditDir(dir), 'config.json'), {});
  return cz.LEVELS.includes(cfg.level) ? cfg.level : doc.ensureSettings();
}

/** Long text beside the events: into the spool's blobs, moved to the ledger at flush. Returns the id. */
function blob(dir, text) {
  return ml.writeBlob(String(text).trim() || '(no detail)', dir);
}

/** Validate and spool events. `events` is [[code, fields, item?], …]. Returns the stamped records. */
function emit(dir, run, events) {
  const table = cz.load();
  return events.map(([c, f, i]) => {
    const r = { c, f: cz.coerce(table, c, f), r: run, ts: ml.utcNow() };
    if (i) r.i = i;
    return ml.appendSpool(r, dir);
  });
}

function spoolFile(dir) { return path.join(ml.spoolDir(dir), 'spool.jsonl'); }

/** Move this run's spooled records (and the usage hook's for it) into its run file, with every blob.
 *  Other runs' records stay in the spool: they belong to a session that is still working. */
function flush(dir, run) {
  const file = spoolFile(dir);
  // What was recorded with no run open joins this one; at its end, so do the messages nobody described (lib/caught.js).
  ct.safe(dir, () => { if (ml.readJsonl(file).recs.some((r) => r.r === run && r.c === 'RUN_END')) ct.sweep(dir, run); ct.drain(dir, run); });
  const recs = ml.readJsonl(file).recs;
  const mine = recs.filter((r) => r.r === run);
  const rest = recs.filter((r) => r.r !== run);
  const n = mine.length ? ml.appendRecords(path.join(cohditDir(dir), 'ledger', 'runs', run + '.jsonl'), mine) : 0;
  if (fs.existsSync(file)) {
    if (rest.length) fs.writeFileSync(file, rest.map((r) => ml.dumps(r) + '\n').join(''));
    else fs.unlinkSync(file);
  }
  for (const src of ml.listFiles(path.join(ml.spoolDir(dir), 'blobs'), '.txt')) {
    const dst = path.join(cohditDir(dir), 'ledger', 'blobs', path.basename(src));
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    if (!fs.existsSync(dst)) fs.copyFileSync(src, dst);
  }
  try { require('./person').flush(dir, cohditDir(dir)); } catch (e) { ml.logError('person: ' + String(e && e.message || e), dir); }   // the person's time travels with the ledger
  return n;
}

// --- git ------------------------------------------------------------------------------------------

function git(args, dir, check = true) { return ml.git(args, dir, check); }

/** Git's own folder for this working copy and the one every copy shares (the same folder for the first copy). */
function gitDirs(dir) {
  const own = git(['rev-parse', '--absolute-git-dir'], dir, false);
  const common = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], dir, false);
  return [...new Set([own, common].filter(Boolean))];
}

/** One path as git would meet it: a file's bytes and mode, a folder, or a link with where it points and, when it
 *  points at a file, that file's bytes and mode too (a link someone set up themselves is theirs; what it leads to is
 *  still what git would run). */
function gitSnap(f) {
  try {
    const st = fs.lstatSync(f);
    const file = (x, m) => (m & 0o7777).toString(8) + ':' + fs.readFileSync(x).toString('base64');
    if (st.isSymbolicLink()) {
      let at = null;
      try { const t = fs.statSync(f); at = t.isFile() ? file(f, t.mode) : t.isDirectory() ? 'd' : 'o'; } catch (e) { /* points nowhere */ }
      return 'l:' + JSON.stringify([fs.readlinkSync(f), at]);
    }
    if (st.isFile()) return 'f:' + file(f, st.mode);
    return st.isDirectory() ? 'd' : 'o';
  } catch (e) {
    // Only a path that is not there reads as absent. One that is there and cannot be read is never taken for absent,
    // and never equals what was there before: it reads as changed, and is removed.
    return e && (e.code === 'ENOENT' || e.code === 'ENOTDIR') ? undefined : 'x:' + Math.random();
  }
}

/** Put one path back as gitSnap saw it. The path is removed first and a file is made new, closed to others until its
 *  own mode is set, so nothing is written through a link a run planted. */
function gitPut(f, was) {
  if (was !== undefined && was[0] === 'x') return;               // never read, so never ours to remove (sealed refuses to start on one)
  try { const st = fs.lstatSync(f); if (st.isDirectory()) fs.chmodSync(f, 0o700); } catch (e) { /* not there */ }   // a folder closed against us is opened before it is cleared
  fs.rmSync(f, { recursive: true, force: true });
  if (was === undefined || was === 'o') return;
  const write = (x, v, flag) => { const at = v.indexOf(':'); fs.writeFileSync(x, Buffer.from(v.slice(at + 1), 'base64'), { flag, mode: 0o600 }); fs.chmodSync(x, parseInt(v.slice(0, at), 8)); };
  if (was === 'd') fs.mkdirSync(f, { recursive: true });
  else if (was[0] === 'l') {
    const [to, at] = JSON.parse(was.slice(2));
    fs.symlinkSync(to, f);                                         // the person's own link, as it was
    if (at && at !== 'd' && at !== 'o') write(f, at, 'w');         // and what it led to
  } else write(f, was.slice(2), 'wx');
}

/** Everything git reads its settings and hooks from, as {path: gitSnap}: `config`, `config.worktree`, and `hooks/` and
 *  `info/` with what is in them. A file swapped for a link, or a folder for a link to another, reads as changed. */
function gitFiles(dir, dirs) {
  const out = {};
  const take = (f) => { const v = gitSnap(f); if (v !== undefined) out[f] = v; };
  for (const g of dirs || gitDirs(dir)) {
    take(path.join(g, 'config')); take(path.join(g, 'config.worktree'));
    for (const sub of ['hooks', 'info']) {
      take(path.join(g, sub));
      const v = out[path.join(g, sub)];                            // a folder, or a link the person set up to one: what is in it is what git runs
      if (v !== 'd' && !(v && v[0] === 'l' && JSON.parse(v.slice(2))[1] === 'd')) continue;
      let names = [];
      try { names = fs.readdirSync(path.join(g, sub)); } catch (e) { out[path.join(g, sub)] = 'x:' + Math.random(); }   // a folder that cannot be listed reads as changed
      for (const n of names) take(path.join(g, sub, n));
    }
  }
  return out;
}

/** Every branch and tag and where each points, with what this copy has checked out. */
function gitRefs(dir) {
  const refs = {};
  for (const line of (git(['for-each-ref', '--format=%(refname) %(objectname)'], dir, false) || '').split('\n')) {
    const at = line.lastIndexOf(' ');
    if (at > 0) refs[line.slice(0, at)] = line.slice(at + 1);
  }
  return { refs, on: git(['symbolic-ref', '-q', 'HEAD'], dir, false), head: git(['rev-parse', 'HEAD'], dir, false) };
}

/** Run a program the builder chose (`fn`), then look at what only Hatch may change: git's settings and hooks, and
 *  where the branches point. Settings and hooks are always put back. A moved branch is put back too, unless
 *  `expected(name, was, is)` says the move is another lane's own work (laneMoves). Returns {result, tampered: [files], moved: [refs]}; a caller fails the run when either is
 *  not empty. */
function sealed(dir, fn, expected) {
  // Git's folders are found once, before the program runs: afterwards git itself may be what it changed, and a
  // folder that cannot be found then would hide a planted hook. With none found, nothing runs.
  const dirs = gitDirs(dir);
  if (!dirs.length) throw new Invalid('git\'s own folder could not be found here, so nothing was run');
  const files = gitFiles(dir, dirs), was = gitRefs(dir);
  // A settings file or hook that cannot be read now could not be put back later: nothing runs until it can be.
  const unread = Object.keys(files).filter((f) => files[f][0] === 'x');
  if (unread.length) throw new Invalid('git\'s own ' + path.basename(unread[0]) + ' could not be read here, so nothing was run');
  // The files that say where git's folder is: one swapped for another would point every later git call somewhere else.
  const pointers = [path.join(dir, '.git')].concat(...dirs.map((g) => [path.join(g, 'commondir'), path.join(g, 'gitdir')]));
  const readPtr = (f) => { try { const st = fs.lstatSync(f); return st.isFile() ? fs.readFileSync(f).toString('base64') : st.isDirectory() ? 'dir' : 'other'; } catch (e) { return undefined; } };
  const ptrWas = pointers.map(readPtr);
  const out = { tampered: [], moved: [] };
  try { out.result = fn(); } finally {
    pointers.forEach((f, n) => {                                   // before any git call below
      if (readPtr(f) === ptrWas[n]) return;
      out.tampered.push(f);
      if (ptrWas[n] === 'dir' || ptrWas[n] === 'other') return;    // a folder replaced cannot be put back from here: the run fails, and says which
      try { fs.rmSync(f, { recursive: true, force: true }); if (ptrWas[n] !== undefined) fs.writeFileSync(f, Buffer.from(ptrWas[n], 'base64')); } catch (e) { /* the run fails either way */ }
    });
    const dirsNow = gitDirs(dir);
    if (dirsNow.length !== dirs.length || dirsNow.some((g, n) => g !== dirs[n])) out.tampered.push(path.join(dir, '.git'));
    // Settings first, so the git calls below run with the settings from before; then hooks and the rest.
    for (const g of dirs) for (const n of ['config', 'config.worktree']) {
      const f = path.join(g, n);
      if (gitSnap(f) === files[f]) continue;
      out.tampered.push(f);
      try { gitPut(f, files[f]); } catch (e) { /* the run fails either way */ }
    }
    // Folders before what is in them (shortest path first); a second look catches what a restored folder then lacks.
    for (let pass = 0; pass < 2; pass++) {
      const now = gitFiles(dir, dirs);
      for (const f of [...new Set(Object.keys(files).concat(Object.keys(now)))].sort((x, y) => x.length - y.length)) {
        if (files[f] === now[f]) continue;
        if (!out.tampered.includes(f)) out.tampered.push(f);
        try { gitPut(f, files[f]); } catch (e) { /* said below: the run fails either way */ }
      }
    }
    const is = gitRefs(dir);
    for (const name of new Set(Object.keys(was.refs).concat(Object.keys(is.refs)))) {
      if (was.refs[name] === is.refs[name] || (expected && name !== was.on && expected(name, was.refs[name], is.refs[name]))) continue;
      out.moved.push(name);
      if (was.refs[name] === undefined) git(['update-ref', '-d', name], dir, false); else git(['update-ref', name, was.refs[name]], dir, false);
    }
    if (is.on !== was.on || is.head !== was.head) {
      if (!out.moved.length) out.moved.push('HEAD');
      if (was.on) git(['symbolic-ref', 'HEAD', was.on], dir, false); else if (was.head) git(['update-ref', '--no-deref', 'HEAD', was.head], dir, false);
    }
  }
  return out;
}

/** With several lanes at work, the moves a run may see that are not its own doing: another lane's thing or side copy,
 *  the copy of the shared repository, and main going forward by a finished thing. null with one lane: nothing moves. */
function laneMoves(dir, cur) {
  if (laneGroup(dir, cur).length < 2) return null;
  const main = 'refs/heads/' + mainBranch(dir);
  return (name, was, is) => /^refs\/(?:heads\/(?:item|hatch)\/|remotes\/)/.test(name)
    || (name === main && !!was && !!is && landedOnly(dir, was, is, allRecords(homeDir(dir, cur))));
}

/** Whether main went from `from` to `to` only by Hatch's own hand: each commit between is part of a finished thing
 *  (at or under a recorded DONE) or touches nothing but Hatch's own records. */
function landedOnly(dir, from, to, recs) {
  if (git(['merge-base', '--is-ancestor', from, to], dir, false) === null) return false;
  const heads = [...new Set((recs || []).filter((r) => r.c === 'DONE' && r.f && r.f.head).map((r) => r.f.head))];
  for (const c of (git(['rev-list', from + '..' + to], dir, false) || '').split('\n').filter(Boolean)) {
    if (heads.some((h) => git(['merge-base', '--is-ancestor', c, h], dir, false) !== null)) continue;
    const names = (git(['diff-tree', '--no-commit-id', '--name-only', '-r', '-m', '--root', c], dir, false) || '').split('\n').filter(Boolean);
    if (names.length && names.every((n) => n.startsWith(ml.COHDIT_DIR + '/'))) continue;
    return false;
  }
  return true;
}

/** The project exactly as one commit has it, written into `dest` (emptied first): no file git ignores, nothing left
 *  lying in the folder. Leaves the project's own checkout and index untouched. */
function exportTree(dir, sha, dest) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  const index = path.join(ml.spoolDir(dir), 'export-index.' + process.pid);
  const env = Object.assign({}, process.env, { GIT_INDEX_FILE: index });
  try {
    execFileSync('git', ['read-tree', sha], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
    execFileSync('git', ['checkout-index', '-a', '-f', '--prefix=' + dest.split(path.sep).join('/') + '/'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
  } finally { fs.rmSync(index, { force: true }); }
  return dest;
}

/** git with a network timeout and the installers' PATH; {code, out, err}. Never throws. */
function gitNet(args, dir) {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8', timeout: NET_MS, env: Object.assign({}, process.env, { PATH: tools.pathWithExtras(), GIT_TERMINAL_PROMPT: '0' }) });
  return { code: r.status === null ? -1 : r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

function hasRemote(dir) { return git(['remote', 'get-url', 'origin'], dir, false) !== null; }
function headSha(dir, ref) { return git(['rev-parse', '--short=8', ref || 'HEAD'], dir, false); }
function fullSha(dir, ref) { return git(['rev-parse', ref || 'HEAD'], dir, false); }
function currentBranch(dir) { return git(['rev-parse', '--abbrev-ref', 'HEAD'], dir, false); }

/** Is this the repository's primary working copy (where `main` may be checked out)? */
function isPrimary(dir) {
  const top = git(['rev-parse', '--show-toplevel'], dir, false);
  return !!top && path.resolve(top) === path.resolve(ml.repoRoot(dir));
}

/** Paths with uncommitted changes outside .cohdit/ — the person's own work, which Hatch never builds over. */
function dirtyPaths(dir) {
  const r = spawnSync('git', ['status', '--porcelain', '--untracked-files=all', '-z'], { cwd: dir, encoding: 'utf8' });
  return String(r.stdout || '').split('\0').filter(Boolean).map((l) => l.slice(3)).filter((p) => p && !p.startsWith(ml.COHDIT_DIR + '/'));
}

function fetch(dir) {
  if (!hasRemote(dir)) return false;
  return gitNet(['fetch', '-q', '--prune', 'origin'], dir).code === 0;
}

/** The sha of main as the shared copy has it, or null without a remote. */
function remoteMain(dir) { return hasRemote(dir) ? fullSha(dir, 'refs/remotes/origin/main') : null; }

/** The branch this working copy keeps its main line on: `main` in the primary copy, a branch of its
 *  own in a side copy (git lets one branch be checked out in one working copy only). */
function mainBranch(dir) {
  if (isPrimary(dir)) return 'main';
  return 'hatch/' + path.basename(git(['rev-parse', '--show-toplevel'], dir));
}

/** Everything the maker left uncommitted, outside .cohdit/, is thrown away: the next thing starts
 *  from a clean tree, and the person is never told Hatch's half work is theirs. */
function resetTree(dir) {
  if (fullSha(dir, 'HEAD') === null) return;
  git(['checkout', '-q', '--', '.', ':(exclude)' + ml.COHDIT_DIR], dir, false);
  git(['clean', '-qfd', '-e', ml.COHDIT_DIR], dir, false);
}

/** Stand on this copy's main line, replaying onto the shared main whatever a push lost the race on,
 *  so an outcome committed here is never orphaned. */
function toMain(dir) {
  if (fullSha(dir, 'main') === null && remoteMain(dir) === null) return;            // no commit yet
  const mb = mainBranch(dir);
  if (currentBranch(dir) !== mb) {
    if (fullSha(dir, mb) === null) git(['branch', '-q', mb, remoteMain(dir) || 'main'], dir);
    git(['checkout', '-q', mb], dir);
  }
  const rm = remoteMain(dir);
  if (rm && fullSha(dir, mb) !== rm) rebaseOnto(dir, 'origin/main', mb);
}

/** Rebase `branch` onto `upstream`, carrying uncommitted ledger changes along. A conflict in the
 *  commits aborts (false). A conflict in the carried changes lets the shared copy win: the tree is reset
 *  to the rebased commit and the carried changes are dropped, so no marker ever reaches the ledger. */
function rebaseOnto(dir, upstream, branch) {
  if (git(['rebase', '-q', '--autostash', upstream, branch], dir, false) === null) {
    git(['rebase', '--abort'], dir, false);
    return false;
  }
  if (git(['diff', '--name-only', '--diff-filter=U'], dir, false)) {
    git(['reset', '-q', '--hard'], dir, false);
    git(['stash', 'drop', '-q'], dir, false);
  }
  return true;
}

/** Is `sha` a fast-forward of the shared main as we last saw it? Main is only ever advanced. */
function fastForward(dir, sha) {
  const rm = remoteMain(dir);
  return !rm || git(['merge-base', '--is-ancestor', rm, sha], dir, false) !== null;
}

/** The sha main should be built from: the shared copy's main after a fetch, else the local one. */
function baseSha(dir) {
  fetch(dir);
  return remoteMain(dir) || fullSha(dir, 'main');
}

/** Where a new item starts: this copy's main line, after taking in the shared main. Commits the person
 *  made here and never pushed (a reshaped list, say) are pushed first, so the build never starts from an
 *  older copy than the one on this computer. A main line that cannot be combined with the shared one
 *  falls back to the shared main. Returns { base, push } where push is the PUSH result or null. */
function startBase(dir) {
  fetch(dir);
  toMain(dir);
  const mb = mainBranch(dir);
  const local = fullSha(dir, mb), rm = remoteMain(dir);
  if (!local) return { base: rm, push: null };
  if (!rm) return { base: local, push: null };
  if (local === rm || !fastForward(dir, local)) return { base: rm, push: null };
  const push = landMain(dir);
  return { base: fullSha(dir, mb), push };
}

/** Advance the shared main to `sha`, a fast-forward only: a lease would let a non-fast-forward through and
 *  throw away what others merged. Returns 'ok' | 'rejected' (someone else got there first, or `sha` is not
 *  ahead of main: trying again helps) | 'refused' (the shared copy turned it away for a reason trying again never
 *  fixes; `pushMain.why` says what) | 'no_remote'. */
function pushMain(dir, sha, expected) {
  pushMain.why = null;
  if (!hasRemote(dir)) return 'no_remote';
  if (!fastForward(dir, sha)) return 'rejected';
  const lease = expected ? 'refs/heads/main:' + expected : 'refs/heads/main';
  const r = gitNet(['push', '-q', 'origin', sha + ':refs/heads/main', '--force-with-lease=' + lease], dir);
  if (r.code === 0) { fetch(dir); return 'ok'; }
  const why = refusal(r.err);
  if (why) { pushMain.why = why; return 'refused'; }
  return 'rejected';
}

/** Why the shared copy turned a push away for good, in plain words with what fixes it, or null when it was a race
 *  (another change got there first) or the network. A built app's thing was rebuilt on every "build all" for a day,
 *  each time set aside as "the shared copy kept changing", when GitHub was refusing its automation file. */
function refusal(err) {
  const e = String(err || '');
  if (/\bworkflow\b.*scope|without .?workflow.? scope|refusing to allow .* to create or update workflow/i.test(e)) {
    return 'GitHub refused it: this thing changes the project\'s GitHub automation (.github/workflows), and the GitHub sign-in on this computer is not allowed to. Sign in to GitHub again allowing workflow changes (say "connect github again"), then ask to try it again.';
  }
  if (/protected branch|GH006|required status check|branch is protected/i.test(e)) return 'GitHub refused it: the main line is protected there, so only a reviewed pull request may change it. Turn that protection off for this project, or ask for the change to go in by hand.';
  if (/permission .*denied|403|not allowed to push|write access .*not granted|Authentication failed|could not read Username/i.test(e)) return 'GitHub refused it: the account signed in on this computer may not change this project. Sign in with the account that owns it (say "connect github again").';
  if (/\[remote rejected\]|pre-receive hook declined|file .* exceeds|large files/i.test(e)) return 'GitHub refused it: ' + e.split('\n').map((l) => l.trim()).filter((l) => /rejected|declined|exceeds|error/i.test(l)).slice(0, 2).join(' ').slice(0, 300);
  return null;
}

/** Commit everything under .cohdit/ on this copy's main line and push it: fetch, replay onto the shared
 *  main, push, three tries when main keeps moving. Never fails the run: what did not land stays on the
 *  main line for the next landing. Returns the PUSH result or null when nothing changed. */
function commitLedger(dir, message) {
  toMain(dir);
  git(['add', '-A', '--', '.cohdit'], dir, false);
  if (!(git(['status', '--porcelain', '--', '.cohdit'], dir, false) || '').trim()) return null;
  git(['commit', '-q', '-m', message], dir);
  return landMain(dir);
}

/** Push this copy's main line to the shared main. 'ok' | 'rejected' | 'no_remote'. */
function landMain(dir) {
  if (!hasRemote(dir)) return 'no_remote';
  for (let attempt = 0; attempt < 3; attempt++) {
    fetch(dir);
    toMain(dir);
    if (pushMain(dir, fullSha(dir, mainBranch(dir)), remoteMain(dir)) === 'ok') return 'ok';
  }
  return 'rejected';
}

/** Outcome bookkeeping shared by build and try: the run's records into the ledger, committed on the
 *  shared main; the result of that push is itself an event for the next flush. `cur` is the active
 *  run; `said_no_remote` on it keeps "not saved online" to one line per run. */
function land(dir, cur, message) {
  if (cur.lead) return;                                          // a lane: its records wait in the shared spool; the lead lands them
  flush(dir, cur.run);
  const result = commitLedger(dir, message);
  if (result && result !== 'no_remote') emit(dir, cur.run, [['PUSH', { branch: 'main', result }]]);
  else if (result === 'no_remote' && !cur.said_no_remote) { emit(dir, cur.run, [['PUSH', { branch: 'main', result }]]); cur.said_no_remote = true; }
}

function agentModel(name) {
  try {
    const m = /^model:\s*(\S+)/m.exec(fs.readFileSync(path.join(AGENTS, name + '.md'), 'utf8'));
    return m ? m[1] : 'inherit';
  } catch (e) { return 'inherit'; }
}

// --- the run -----------------------------------------------------------------------------------

function active(dir) {
  try { return ml.activeRun(dir); } catch (e) { return null; }
}

function saveActive(dir, cur) {
  cur.beat = ml.utcNow();
  ml.setActiveRun(cur, dir);
}

/** Does this run belong to a session that is still at work? */
function isLive(cur) {
  const last = ml.parseTs(cur.beat || cur.started).getTime();
  return (ml.parseTs(ml.utcNow()).getTime() - last) / 60000 < LIVE_MIN;   // Hatch's clock, which tests pin
}

/** The usage hook finds the working copy that is building by the session that made the call, so two
 *  sessions on one computer each pay for their own run; the plain pointer serves a call with no session. */
function setPointer(dir, run, session) {
  fs.mkdirSync(path.dirname(ml.pointerPath()), { recursive: true });
  const body = JSON.stringify({ path: dir, run, session: session || undefined }) + '\n';
  fs.writeFileSync(ml.pointerPath(), body);
  if (session) fs.writeFileSync(ml.pointerPath(session), body);
}

function clearPointer(dir, session) {
  for (const file of [ml.pointerPath()].concat(session ? [ml.pointerPath(session)] : [])) {
    try {
      const p = ml.readJson(file, null);
      if (!p || !dir || p.path === dir) fs.unlinkSync(file);
    } catch (e) { /* already gone */ }
  }
}

/** A run id unique across sessions and computers: `<UTC>-<host>-<6hex>`, the hex counting this
 *  ledger's runs (file order is run order) followed by two random digits, so two computers with one
 *  hostname starting in the same second never share a run file. */
function newRunId(dir) {
  const runsDir = path.join(cohditDir(dir), 'ledger', 'runs');
  const now = ml.utcNow();
  const known = new Set(ml.listFiles(runsDir, '.jsonl').map((f) => path.basename(f, '.jsonl')));
  for (const r of ml.readJsonl(spoolFile(dir)).recs) known.add(r.r);
  let seq = known.size + 1, run;
  do {
    const hex = (seq++).toString(16).padStart(4, '0').slice(-4) + require('crypto').randomBytes(1).toString('hex');
    run = now.replace(/[-:]/g, '') + '-' + ml.host() + '-' + hex;
  } while (known.has(run));
  return run;
}

function runStart(base, skill) {
  const f = { skill: skill || 'build', plugin: ml.pluginVersion(), host: ml.host(), os: ml.osName() };
  if (base) f.base = base;
  const pricesDate = ml.loadPrices().date;
  if (pricesDate) f.prices = pricesDate;
  return f;
}

/** A run that only records why it could not start, for build (default), try or share. `lead` is any
 *  records that explain the stop (a CHECK), placed before it. Written straight to the ledger; the caller
 *  flushes the spool's blobs and commits when the blob must be readable later. */
function stopBefore(dir, cause, extra, skill, lead) {
  const run = newRunId(dir);
  const table = cz.load();
  const recs = [['RUN_START', runStart(null, skill)]].concat(lead || [], [['STOP', Object.assign({ cause }, extra || {})], ['RUN_END', { outcome: 'stopped' }]])
    .map(([c, f]) => ml.stamp({ c, f: cz.coerce(table, c, f), r: run, ts: ml.utcNow() }));
  ml.appendRecords(path.join(cohditDir(dir), 'ledger', 'runs', run + '.jsonl'), recs);
  return { run, stop: recs.find((r) => r.c === 'STOP'), recs };
}

/** A build run that was abandoned (no call for a day): closed as crashed in the ledger, its picks given
 *  back, its claims released. The caller resets the tree, which is Hatch's. */
function abandon(dir, cur) {
  emit(dir, cur.run, [['RUN_END', { outcome: 'crashed' }]]);
  flush(dir, cur.run);
  for (const o of Object.values(cur.open || {})) releaseClaim(dir, o.branch);
  for (const d of cur.lanes || []) {                             // its lanes go with it, their work kept
    const c = active(d);
    if (!c || c.run !== cur.run) continue;
    for (const o of Object.values(c.open || {})) { keepWork(d, o); releaseClaim(d, o.branch); }
    ml.clearActiveRun(d);
    removeSideCopy(d);
  }
  ml.clearActiveRun(dir);
}

// --- items: what the ledger says, what the shared copy says -----------------------------------------

const TERMINAL = ml.SETTLED;

/** Every record of this project: the committed ledger plus the spool (a live run's records). */
function allRecords(dir) {
  return ml.readLedger(cohditDir(dir)).recs.concat(ml.readJsonl(spoolFile(dir)).recs).filter(Boolean);
}

/** Every item's status from the ledger (every run, every session) plus the spool, by the one rule in
 *  lib/ledger.js: a pick holds the item only while its run is alive; a failed try queues it again. */
function itemStatus(dir, spec) {
  return ml.itemStatus(allRecords(dir), spec.items, ml.utcNow());
}

/** What the person saw the last time this thing did not work, or null. The brief carries it. */
/** How a retried thing's earlier stop is marked, so a brief can tell it from the person's own words at a try. */
const TRIED_AGAIN = 'Tried again. What stopped it last time: ';
function failSection(tried, tail) {
  if (tried.startsWith(TRIED_AGAIN)) {
    return ['## What stopped it last time', 'An earlier builder worked on this thing and it was set aside. This is a fresh start from the main line; none of that work is here. What stopped it:',
      tried.slice(TRIED_AGAIN.length), 'Do not repeat that. If the same thing stops you, say so plainly in your report.'];
  }
  return ['## When they tried it', 'The person tried this thing and said, in their words: ' + tried, tail];
}

function lastFailNote(dir, item) {
  const fails = allRecords(dir).filter((r) => r.c === 'TRY_RESULT' && r.i === item && r.f && r.f.result === 'fail' && r.f.blob)
    .sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
  if (!fails.length) return null;
  const text = ml.readBlob(cohditDir(dir), fails[fails.length - 1].f.blob, dir);
  return text ? text.trim() : null;
}

function branchFor(it) {
  return 'item/' + it.id.slice(-3) + '-' + sp.slugify(it.title).slice(0, 30).replace(/-+$/, '');
}

/** Claims on the shared copy: item branch → {sha, age_h}. Empty without a remote. */
function remoteClaims(dir) {
  const out = new Map();
  if (!hasRemote(dir)) return out;
  const lines = (git(['for-each-ref', '--format=%(refname:short) %(objectname) %(committerdate:iso-strict)', 'refs/remotes/origin/item/'], dir, false) || '').split('\n').filter(Boolean);
  for (const l of lines) {
    const [ref, sha, date] = l.split(' ');
    out.set(ref.replace(/^origin\//, ''), { sha, age_h: ml.hoursBetween(ml.parseTs(ml.utcNow()), ml.parseTs(date)) });
  }
  return out;
}

/** The items build may dispatch now: queued or set aside by nobody, not a device check, dependencies
 *  done, and not claimed by a live session elsewhere. */
function candidates(dir, spec, status, claims) {
  const st = status || itemStatus(dir, spec);
  const cl = claims || remoteClaims(dir);
  const done = new Set([...st.entries()].filter(([, s]) => s === 'done' || s === 'tried').map(([id]) => id));
  const ready = spec.items.filter((i) => {
    if (st.get(i.id) !== 'queued' || i.device) return false;
    if (!(i.depends || []).every((d) => done.has(d))) return false;
    const c = cl.get(branchFor(i));
    return !c || c.age_h >= STALE_CLAIM_H;
  });
  const w = waiting(spec.items);
  return ready.map((i, n) => [i, n]).sort((a, b) => (w.get(b[0].id) - w.get(a[0].id)) || (a[1] - b[1])).map(([i]) => i);
}

/** For each thing, how many other things wait on it, directly or through others. The picker builds the thing that
 *  opens the most work first, so lanes do not sit idle behind a long chain (list order breaks ties). */
function waiting(items) {
  const after = new Map(items.map((i) => [i.id, []]));
  for (const i of items) for (const d of i.depends || []) if (after.has(d)) after.get(d).push(i.id);
  const out = new Map();
  for (const i of items) {
    const seen = new Set(), todo = [...after.get(i.id)];
    while (todo.length) { const x = todo.pop(); if (seen.has(x)) continue; seen.add(x); todo.push(...(after.get(x) || [])); }
    out.set(i.id, seen.size);
  }
  return out;
}

/** The item's branch, on `base`, opened with a dated start commit: the claim's age is the age of that
 *  commit, not of main's tip, and every `build commit` refreshes it. Returns the start commit's sha. */
function startItem(dir, branch, base, item) {
  git(['checkout', '-q', '-B', branch, base], dir);
  git(['commit', '-q', '--allow-empty', '-m', 'Hatch: ' + item + ' started'], dir);
  return fullSha(dir, 'HEAD');
}

/** Claim an item on the shared copy: push its branch with a lease. 'ok' | 'taken' (someone else holds
 *  it) | 'failed' (the shared copy could not be reached) | 'no_remote'. */
function claim(dir, branch, stale) {
  if (!hasRemote(dir)) return 'no_remote';
  const lease = 'refs/heads/' + branch + ':' + (stale ? stale.sha : '');
  // Lanes push to the same remote at the same moment; a push that fails on that is tried again before the shared
  // copy is called out of reach. A refusal because someone holds the thing is final.
  const waits = [0, 600, 1800];
  let r;
  for (const ms of waits) {
    if (ms) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    r = gitNet(['push', '-q', 'origin', 'refs/heads/' + branch + ':refs/heads/' + branch, '--force-with-lease=' + lease], dir);
    if (r.code === 0) return 'ok';
    if (/\[rejected\]|stale info|fetch first/i.test(r.err)) return 'taken';   // "[remote rejected]" is the server refusing: failed
  }
  process.stderr.write('hatch: the shared copy refused the claim: ' + String(r.err || '').trim().split('\n').slice(-2).join(' ').slice(0, 300) + '\n');
  return 'failed';
}

/** Work committed on an item that is set aside is kept, never deleted: its branch is saved as
 *  `kept/<name>` here and on the shared copy (outside `item/`, so it is never read as a claim).
 *  Returns that name, or null when nothing was committed past the start mark. */
function keepWork(dir, o) {
  const from = o.start || o.base;
  if (!from || !fullSha(dir, o.branch)) return null;
  const n = git(['rev-list', '--count', from + '..' + o.branch], dir, false);
  if (!n || n === '0') return null;
  const name = 'kept/' + o.branch.replace(/^item\//, '');
  git(['branch', '-q', '-f', name, o.branch], dir, false);
  if (hasRemote(dir)) gitNet(['push', '-q', '-f', 'origin', 'refs/heads/' + name + ':refs/heads/' + name], dir);
  return name;
}

function releaseClaim(dir, branch) {
  if (hasRemote(dir)) gitNet(['push', '-q', 'origin', '--delete', branch], dir);
}

/** The maker's note for the try checklist, one file per item so sessions never collide. */
function writeNote(dir, item, text) {
  fs.mkdirSync(notesDir(dir), { recursive: true });
  fs.writeFileSync(path.join(notesDir(dir), item + '.txt'), String(text).trim() + '\n');
}

/** The maker wrote wording the person should read: the checklist names the item once, at its end. */
function markWords(dir, item) {
  fs.mkdirSync(notesDir(dir), { recursive: true });
  fs.writeFileSync(path.join(notesDir(dir), item + '.words'), '');
}

/** What the maker measured on a list screen (what, rows, kb), kept beside the notes for the scorecard. */
function writeMeasured(dir, item, list) {
  fs.mkdirSync(notesDir(dir), { recursive: true });
  fs.writeFileSync(path.join(notesDir(dir), item + '.measured.json'), JSON.stringify(list) + '\n');
}

function readNote(dir, item) {
  try { return fs.readFileSync(path.join(notesDir(dir), item + '.txt'), 'utf8').trim() || null; } catch (e) { return null; }
}

// --- what this project has taught --------------------------------------------------------------

const LEARNED_KEEP = 8;
/** The project's own short lessons: why a thing was set aside, in the words the script recorded. The next
 *  makers read them in their brief, so one project's mistake is made once. The newest eight; no model writes them. */
function learnedFile(dir) { return path.join(cohditDir(dir), 'learned.json'); }
function learned(dir) {
  const v = ml.readJson(learnedFile(dir), []);
  return Array.isArray(v) ? v.filter((x) => x && typeof x.text === 'string') : [];
}
function noteSetAside(dir, spec, item, reason, text) {
  const first = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).join(' ').slice(0, 260);
  if (!first || /^the report was not one valid JSON/.test(first) || reason === 'dependency' && /conflicts|combining|merged|shared copy/.test(first)) return false;
  const it = (spec.items || []).find((i) => i.id === item);
  const line = { item, title: it ? it.title : item, reason, text: first };
  const all = learned(dir).filter((x) => !(x.item === item && x.text === first));
  all.push(line);
  fs.mkdirSync(path.dirname(learnedFile(dir)), { recursive: true });
  fs.writeFileSync(learnedFile(dir), JSON.stringify(all.slice(-LEARNED_KEEP), null, 2) + '\n');
  return true;
}

// --- scaffold and the shared copy ---------------------------------------------------------------

// The tests' stand-in for the browser runner. A test file says what it needs in comments: `// needs: <path>` is
// one test that passes when that file exists; `// flaky` and `// skip` are one test each with that outcome.
const FAKE_E2E = `const fs = require('fs'), path = require('path');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dir = path.join(process.cwd(), 'e2e');
const files = args.length ? args : (fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => /\\.spec\\./.test(n)).map((n) => 'e2e/' + n) : []);
const suites = []; let bad = 0;
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  const specs = [];
  for (const line of fs.readFileSync(f, 'utf8').split('\\n')) {
    const need = /^\\/\\/ needs: (.+)$/.exec(line.trim());
    let status = null, title = line.trim().slice(3);
    if (need) status = fs.existsSync(need[1].trim()) ? 'expected' : 'unexpected';
    else if (line.trim() === '// flaky') status = 'flaky';
    else if (line.trim() === '// skip') status = 'skipped';
    if (!status) continue;
    if (status !== 'expected') bad = 1;
    specs.push({ title, file: f, ok: status === 'expected', tests: [{ status, results: [status === 'unexpected' ? { status: 'failed', error: { message: 'expected ' + need[1].trim() + ' to be there' } } : { status: 'passed' }] }] });
  }
  suites.push({ file: f, specs, suites: [] });
}
fs.writeFileSync(process.env.PLAYWRIGHT_JSON_OUTPUT_FILE, JSON.stringify({ suites }));
process.exit(bad);
`;

/** The first version's skeleton, from stack.json's scaffold entry; COHDIT_FAKE_SCAFFOLD writes a stub
 *  so tests never touch the network. Returns true when it ran. */
function scaffold(dir, spec, cfg) {
  if (fs.existsSync(path.join(dir, 'package.json'))) return false;
  const sc = sp.loadStack().scaffold || {};
  if (process.env.COHDIT_FAKE_SCAFFOLD) {
    fs.mkdirSync(path.join(dir, 'app'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: spec.slug, private: true, scripts: { test: 'node -e 0', build: 'node -e 0', dev: 'node server.js' } }, null, 2) + '\n');
    fs.writeFileSync(path.join(dir, 'app', 'page.tsx'), 'export default function Page() { return null; }\n');
    // a stand-in for the framework's dev server: answers on the port and host it is given
    fs.writeFileSync(path.join(dir, 'server.js'), "const a = process.argv; const port = Number(a[a.indexOf('-p') + 1]); const host = a[a.indexOf('-H') + 1];\n"
      + "if (process.env.COHDIT_FAKE_DEV === 'die') process.exit(1);\n"
      + "setTimeout(() => process.exit(0), 10 * 60000);\n"   // a stand-in never outlives its test by long, whoever forgets it
      + "require('http').createServer((q, s) => s.end('ok')).listen(port, host, () => console.log('ready on ' + host + ':' + port));\n");
    if (process.env.COHDIT_FAKE_E2E) {                           // a stand-in for the browser runner, see FAKE_E2E below
      fs.writeFileSync(path.join(dir, 'e2e-fake.js'), FAKE_E2E);
      cfg.e2e = { command: 'node e2e-fake.js', build: 'node -e 0' };
    }
  } else {
    // staged beside the project, on the same volume, so the move into place is a rename and never a copy
    const tmp = fs.mkdtempSync(path.join(path.dirname(dir), '.hatch-scaffold-'));
    const args = (sc.args || []).map((a) => a.replace('{name}', 'app'));
    let r;
    try {
      r = doc.realRun(sc.command || 'npx', args, { cwd: tmp, timeout: LONG_MS });
      if (r.code !== 0) throw new Invalid('scaffold failed: ' + (r.err || r.out).trim().split('\n').slice(-3).join(' '));
      const src = path.join(tmp, 'app');
      for (const name of fs.readdirSync(src)) {
        if (name === '.git') continue;
        const from = path.join(src, name), to = path.join(dir, name);
        if (name === '.gitignore' && fs.existsSync(to)) { fs.appendFileSync(to, fs.readFileSync(from, 'utf8')); continue; }
        if (fs.existsSync(to)) fs.rmSync(to, { recursive: true, force: true });
        fs.renameSync(from, to);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
    const installs = [['--save-dev', sc.test_packages || []], ['--save', sc.packages || []]].filter(([, list]) => list.length);
    for (const [flag, list] of installs) {
      const i = doc.realRun('npm', ['install', flag, '--no-audit', '--no-fund'].concat(list), { cwd: dir, timeout: LONG_MS });
      if (i.code !== 0) throw new Invalid('installing the packages failed: ' + (i.err || '').trim().split('\n').slice(-2).join(' '));
    }
    const pkgFile = path.join(dir, 'package.json');
    const pkg = ml.readJson(pkgFile, {});
    pkg.scripts = Object.assign({}, pkg.scripts, sc.scripts || {});
    fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
    for (const f of Object.keys(sc.files || {})) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), sc.files[f].split('{name}').join(spec.name));
    }
    const gi = path.join(dir, '.gitignore');
    const have = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
    const missing = (sc.gitignore || []).filter((l) => !have.split('\n').includes(l));
    if (missing.length) fs.appendFileSync(gi, (have && !have.endsWith('\n') ? '\n' : '') + missing.join('\n') + '\n');
    if (sc.e2e && sc.e2e.command) {                              // the browser the checks run in; without it the idea builds as before
      const ins = sc.e2e.install;
      const got = !ins || doc.realRun(ins.command, ins.args || [], { cwd: dir, timeout: LONG_MS });
      if (got === true || got.code === 0) cfg.e2e = { command: sc.e2e.command, build: sc.e2e.build || 'npm run build' };
      else process.stderr.write('hatch: the browser for the checks could not be set up; this idea builds without browser checks\n');
    }
  }
  if (sc.coverage_min) cfg.coverage_min = sc.coverage_min;
  cfg.verify = cfg.verify || DEFAULT_VERIFY;
  cfg.caps = Object.assign({}, DEFAULT_CAPS, cfg.caps || {});
  if (!cfg.caps_set) for (const k of USD_CAPS) delete cfg.caps[k];   // the defaults apply until the person sets one
  saveCfg(dir, cfg);
  git(['add', '-A'], dir);
  git(['commit', '-q', '-m', 'Hatch: the first version, skeleton'], dir);
  return true;
}

/** A private repository in the person's own GitHub account, named after the idea and marked with the
 *  Hatch topic; a taken name gets -2, -3 … Returns 'ok' | 'rejected' | 'no_remote', or null when there
 *  already was a shared copy (nothing to say). */
function ensureRepo(dir, spec, cfg, run) {
  if (hasRemote(dir)) return null;
  const r = run || doc.runner();
  if (doc.probe('gh_auth', r) !== 'ok') return 'no_remote';
  const login = doc.who('gh_auth', r);
  if (!login) return 'no_remote';
  let name = spec.slug, n = 2;
  while (r(doc.gh(), ['repo', 'view', login + '/' + name]).code === 0) name = spec.slug + '-' + n++;
  const c = r(doc.gh(), ['repo', 'create', login + '/' + name, '--private', '--source=.', '--remote=origin', '--push'], { cwd: dir, timeout: LONG_MS });
  if (c.code !== 0) return 'rejected';
  r(doc.gh(), ['repo', 'edit', login + '/' + name, '--add-topic', TOPIC], { cwd: dir, timeout: NET_MS });
  cfg.connectors = Object.assign({}, cfg.connectors, { github: { repo: login + '/' + name } });
  saveCfg(dir, cfg);
  const reg = sp.registry();
  for (const p of reg.projects) if (p.path === dir) p.repo = login + '/' + name;
  sp.saveRegistry(reg);
  return 'ok';
}

/** An idea this computer has never seen: find its repository in the person's account by name and
 *  fetch it into ~/Hatch. Returns the folder, or null when nothing matches. */
function fetchIdea(name, run) {
  const r = run || doc.runner();
  if (doc.probe('gh_auth', r) !== 'ok') return null;
  const login = doc.who('gh_auth', r);
  const list = r(doc.gh(), ['repo', 'list', login, '--topic', TOPIC, '--json', 'name,nameWithOwner,url', '--limit', '200'], { timeout: NET_MS });
  if (list.code !== 0) return null;
  let repos;
  try { repos = JSON.parse(list.out); } catch (e) { return null; }
  const want = sp.slugify(name);
  const hit = repos.find((x) => x.name === want);
  if (!hit) return null;
  const dir = path.join(sp.homeDir(), 'Hatch', hit.name);
  if (!fs.existsSync(dir)) {
    const c = gitNet(['clone', '-q', hit.url, dir], path.join(sp.homeDir()));
    if (c.code !== 0) throw new Invalid('could not fetch ' + hit.nameWithOwner + ': ' + c.err.split('\n').pop());
  }
  const spec = ml.readJson(sp.specPath(dir), null);
  if (!spec) throw new Invalid(hit.nameWithOwner + ' holds no idea');
  const reg = sp.registry();
  reg.projects = reg.projects.filter((p) => p.path !== dir);
  reg.projects.push({ name: spec.name, slug: spec.slug, path: dir, repo: hit.nameWithOwner, created: ml.utcNow() });
  sp.saveRegistry(reg);
  return dir;
}

function workDir() { return path.join(sp.homeDir(), 'Hatch', '.work'); }

/** A second session on this computer: its own working copy of the same idea, beside the first, on a
 *  main-line branch of its own. */
function sideCopy(primary, spec) {
  fs.mkdirSync(workDir(), { recursive: true });
  let n = 2, dir;
  do { dir = path.join(workDir(), spec.slug + '-' + n++); } while (fs.existsSync(dir));
  fetch(primary);
  const at = remoteMain(primary) || fullSha(primary, 'main');
  git(['worktree', 'prune'], primary, false);                     // a copy deleted by hand is forgotten first
  git(['worktree', 'add', '-q', '-B', 'hatch/' + path.basename(dir), dir, at], primary);
  linkSettings(primary, dir);
  return dir;
}

/** The app's own settings files (`.env`, `.env.local`, …) are kept out of git, so a fresh side copy has none and its
 *  sign-in and paid-service checks fail where the person's copy passes. Each one the person's copy holds is linked in,
 *  never copied: there is still one file, theirs, and Hatch never reads it. One git already carries, or one git would
 *  not ignore (a link that could be committed), is left alone. */
const SETTINGS_FILE = /^\.env(\.[\w.-]+)?$/;
function linkSettings(primary, dir) {
  let names = [];
  try { names = fs.readdirSync(primary); } catch (e) { return []; }
  const linked = [];
  for (const name of names.filter((n) => SETTINGS_FILE.test(n))) {
    const to = path.join(dir, name);
    if (fs.existsSync(to)) continue;
    if (git(['check-ignore', '-q', name], dir, false) === null) continue;   // not ignored here: a link could be committed
    try { fs.symlinkSync(path.join(primary, name), to); linked.push(name); } catch (e) { /* a lane without it is no worse than before */ }
  }
  return linked;
}

/** Side copies whose run is over but whose last landing did not reach the shared main (the connection
 *  was down at close): land them now from the primary, then remove them. Never throws. */
function sweepSideCopies(primary, spec) {
  let names = [];
  try { names = fs.readdirSync(workDir()); } catch (e) { return; }
  for (const name of names) {
    if (!name.startsWith(spec.slug + '-')) continue;
    const dir = path.join(workDir(), name);
    try {
      if (ml.repoRoot(dir) !== ml.repoRoot(primary)) continue;
      const cur = active(dir);
      if (cur) {                                                 // a run still open here: alive, or abandoned long ago
        if (ml.hoursBetween(ml.parseTs(ml.utcNow()), ml.parseTs(cur.started)) <= ml.STALE_RUN_H) continue;
        if (cur.lead) {                                          // a lane: its run is the lead's, which ends it
          for (const o of Object.values(cur.open || {})) { keepWork(dir, o); releaseClaim(dir, o.branch); }
          ml.clearActiveRun(dir);
          removeSideCopy(dir);
          continue;
        }
        emit(dir, cur.run, [['RUN_END', { outcome: 'crashed' }]]);
        flush(dir, cur.run);
        for (const o of Object.values(cur.open || {})) releaseClaim(dir, o.branch);
        ml.clearActiveRun(dir);
        git(['add', '-A', '--', ml.COHDIT_DIR], dir, false);
        git(['commit', '-q', '-m', 'Hatch: ledger'], dir, false);
      }
      if (landMain(dir) === 'rejected') continue;                // still unreachable: another day
      removeSideCopy(dir);
    } catch (e) { /* not a working copy of this idea */ }
  }
}

/** The side copy this session was already building in, so "continue" in a second window finds its own
 *  run instead of opening a third copy. Null when there is none. */
function findSideCopy(spec, session) {
  if (!session) return null;
  let names = [];
  try { names = fs.readdirSync(workDir()); } catch (e) { return null; }
  for (const name of names) {
    if (!name.startsWith(spec.slug + '-')) continue;
    const dir = path.join(workDir(), name);
    const cur = active(dir);
    if (cur && cur.skill === 'build' && cur.session === session) return dir;
  }
  return null;
}

/** A side copy's job is over: the working copy and its main-line branch go. */
function removeSideCopy(dir) {
  const root = ml.repoRoot(dir);
  const mb = mainBranch(dir);
  git(['worktree', 'remove', '--force', dir], root, false);
  git(['branch', '-q', '-D', mb], root, false);
}

// --- lanes: one run, up to lanesMax() makers at once --------------------------------------------------
//
// The lead is the working copy `build open` was called in; each other lane is a side copy beside it
// with an active run of its own that shares the lead's run id. All lanes write to the one spool (it
// sits in the shared git folder), only the lead lands the ledger, and every finished thing reaches the
// shared main one at a time through the gate's fast-forward push. Lanes need the shared copy.

/** How many lanes this run may use: the cap, at most what this computer carries, and never more than there is to build. */
function laneCount(cfg, spec, status, want) {
  // What is free now, not what the computer has; and one at a time whenever memory is not comfortable (lib/memory.js).
  const mem = process.env.COHDIT_MEM_GB ? { level: 'ok' } : require('./memory').reading();
  const fits = mem.level === 'ok' ? Math.floor(availableGb() / GB_PER_LANE) : 1;
  const cap = Math.max(1, Math.min(lanesMax(), fits, Number((cfg.caps || {}).lanes) || 1));
  const left = spec.items.filter((i) => !i.device && status.get(i.id) === 'queued' && wanted(want, i)).length;
  const asked = want && want.items ? want.items : Infinity;
  return Math.max(1, Math.min(cap, left, asked));
}

/** Whether a run that asked for `want` (runWant) takes this thing: "fix all" takes bugs only. */
function wanted(want, item) {
  if (!want || !want.only) return true;
  return want.only === 'bugs' ? item.kind === 'bug' : item.kind !== 'bug';
}

/** The packages a fresh side copy needs before its checks can run. Throws Invalid when they fail. */
function installDeps(dir) {
  if (process.env.COHDIT_FAKE_SCAFFOLD || !fs.existsSync(path.join(dir, 'package.json')) || fs.existsSync(path.join(dir, 'node_modules'))) return;
  const lock = fs.existsSync(path.join(dir, 'package-lock.json'));
  const r = doc.realRun('npm', [lock ? 'ci' : 'install', '--no-audit', '--no-fund'], { cwd: dir, timeout: LONG_MS });
  if (r.code !== 0) throw new Invalid('installing the packages in a lane failed: ' + (r.err || r.out || '').trim().split('\n').slice(-2).join(' '));
}

/** Open lanes 2..n for the lead's run. Returns the lane folders now open (existing ones kept). */
function openLanes(dir, cur, spec, cfg, session, n) {
  const live = (cur.lanes || []).filter((d) => { const c = active(d); return c && c.run === cur.run && c.lead === dir; });
  cur.lanes = live;
  for (const d of live) linkSettings(ml.repoRoot(dir), d);    // a lane opened before its settings were linked
  for (let k = live.length + 2; k <= n; k++) {
    const lane = sideCopy(ml.repoRoot(dir), spec);
    try {
      installDeps(lane);
    } catch (e) {
      removeSideCopy(lane);
      break;                                                     // fewer lanes, never a failed run
    }
    saveActive(lane, { run: cur.run, started: cur.started, skill: 'build', session: (session || cur.session || 'lead') + '#' + k, lead: dir, lane: k, base: cur.base, open: {}, picked: [], remote: true });
    cur.lanes.push(lane);
  }
  saveActive(dir, cur);
  return cur.lanes;
}

/** The lead and every lane of a run, as [{dir, cur}], the lead first. Works from any lane. */
function laneGroup(dir, cur) {
  const leadDir = cur.lead || dir;
  const lead = cur.lead ? active(leadDir) : cur;
  const out = [{ dir: leadDir, cur: lead || cur }];
  for (const d of ((lead || {}).lanes || [])) {
    if (path.resolve(d) === path.resolve(dir)) { out.push({ dir, cur }); continue; }
    const c = active(d);
    if (c && c.run === cur.run) out.push({ dir: d, cur: c });
  }
  return out;
}

/** The folder the ledger and notes live in for this run: the lead's. */
function homeDir(dir, cur) { return cur.lead || dir; }

// --- the brief the maker reads -------------------------------------------------------------------

/** The clause from docs/CONTRACTS.md § Refusals, carried in rails.json so an installed plugin has it
 *  (check.sh asserts the two are identical). */
function refusalClause() {
  return cz.loadRails().refusal_clause || 'Cohdit does not build apps in a refused category. State the refusal once, in the fixed sentence, and stop.';
}

/** The baseline rules the idea's reviewers will check: the ones that always apply, and those whose gate the person answered yes
 *  (spec.rails). The maker is told them up front, so the review is a check and not the first time it hears of them. A baseline that
 *  cannot be read leaves the section out; a build never fails for it. */
function baselineFor(spec) {
  try {
    const gates = new Set(spec.rails || []);
    return (api.dataJson('baseline').rules || []).filter((r) => r && r.id && typeof r.build === 'string' && r.build.trim() && (r.applies === 'always' || gates.has(r.applies)));
  } catch (e) { return []; }
}

/** The technology section for an idea that runs on the person's own computer: chosen to suit the problem at its
 *  setup, kept to after that (lib/local.js). */
function localSection(dir, it, cfg, stack) {
  const out = ['', '## Technology'];
  const judged = (stack.criteria || []).map((c) => '- ' + c);
  if (it.setup || !lc.isSet(cfg)) {
    out.push('This idea runs on the person\'s own computer and is never put online. No technology is fixed for it: choose what suits this problem, not what is familiar. Read every thing on the list below first, and choose for the hardest one: if one of them needs something only the computer\'s own system offers, the choice must reach it.',
      'Your choice is judged by these, in this order:', ...judged,
      '- as few moving parts as the whole list needs: one language unless a thing cannot be done in it',
      '- nothing the person must pay for, sign up to or keep running');
    if (it.setup) {
      out.push('', '## What setting it up means', 'Make the project from nothing in this folder: its layout, its test runner, and one real test that passes. Build none of the other things.',
        'Then write `' + lc.FILE + '` at the top of the folder, one JSON object:',
        '- `stack`: what it is built with and why that suits this idea, in one line.',
        '- `verify`: the one command that runs every check and fails when any fails. It is run from this folder through a shell; the gate runs it before every commit, for this thing and every later one.',
        '- `tools`: the programs you and later builders run to build and test, by name only (the compiler, the package tool, the test runner). The shared copy, the network and the shell are never among them.',
        '- `run`: what the person types or does to start it, exactly.',
        '- `install`: optional; the command that puts it on this computer for good. It runs in a clean copy of the finished project (only committed files, nothing git ignores), so it builds or fetches whatever it needs itself.',
        'The gate refuses a commit until the file is complete. Once this thing is done the file\'s `verify` is kept by Hatch and cannot be weakened later, so make it the whole truth now.',
        'Leave the person\'s own files in this folder as they are; add the usual ignore lines for what the tools produce.');
    }
  } else {
    out.push('Chosen when this project was set up: ' + cfg.local.stack, 'Stay with it. Something new (a library, a second language) comes in only when this thing cannot be built without it; say what and why in `findings`, and add its program to `' + lc.FILE + '` "tools" if a later thing must run it: a new name counts once this thing has passed review, not before. The reviewer judges it by:', ...judged);
  }
  return out;
}

/** Who might misuse the idea and what must never happen (spec.threats), for whoever builds or reviews a thing. */
function threatSection(spec) {
  const ts = (spec && spec.threats) || [];
  if (!ts.length) return [];
  return ['', '## Who might misuse it, and what must never happen', 'Written before anything was built. Each line holds for every thing: build so it cannot happen, and say in your return which line a choice of yours was made for.']
    .concat(ts.map((t, i) => (i + 1) + '. ' + t.who + ': ' + t.never));
}

function hatchCmd() { return 'node "' + path.join(ml.SCRIPTS, 'hatch.js') + '"'; }

function brief(dir, spec, item, cfg, notes, status, advice, check) {
  const it = spec.items.find((i) => i.id === item);
  const rails = cz.loadRails().rule || {};
  const stack = sp.loadStack();
  const st = status || itemStatus(dir, spec);
  const H = hatchCmd() + ' build';
  const bug = it.kind === 'bug';
  const out = [];
  out.push('# ' + (bug ? 'Fix one bug' : 'Build one thing') + ': "' + it.title + '" (' + it.id + ')', '');
  out.push('Folder: ' + dir, 'You are on the branch for this thing. Edit files in that folder only.', '');
  out.push('## The idea', spec.name + (spec.for ? ' — for ' + spec.for : '') + (spec.anchor ? '. Worked: ' + spec.anchor : '') + '.');
  if (spec.pitch) out.push(spec.pitch);
  out.push('', bug ? '## The bug, and what must be true once it is fixed' : '## This thing, and how the person will check it');
  for (const c of it.criteria || []) out.push('- ' + c);
  if (bug) out.push('(' + (it.source === 'report' ? 'The person using the app reported this.' : 'The ' + (it.by || 'review') + ' found this on a scan.') + ' Write the failing test first; the fix is the minimum that makes it pass.)');
  if (it.source === 'inferred') out.push('(Hatch inferred this thing from what the person said; keep it minimal.)');
  const tried = lastFailNote(dir, item);
  if (tried) out.push('', ...failSection(tried, 'Make that true as well as the checks above; it is what they will look for first.'));
  out.push('', '## The whole first version (for context; build only the thing above)');
  for (const o of spec.items) out.push('- ' + o.id + ' ' + o.title + (st.get(o.id) !== 'queued' ? ' (' + st.get(o.id) + ')' : '') + (o.device ? ' (a device check, not built)' : ''));
  if ((spec.out || []).length) out.push('', 'Not in the first version: ' + spec.out.join(', ') + '.');
  if ((spec.rails || []).length) {
    out.push('', '## Rules attached to this idea');
    for (const r of spec.rails) if (rails[r]) out.push('- ' + r + ': ' + rails[r].build);
  }
  out.push(...threatSection(spec));
  const built = baselineFor(spec);
  if (built.length) {
    out.push('', '## Built in from the start', 'Your reviewers check these, by these ids. Build each in the first time: it is cheaper than a review round.');
    for (const r of built) out.push('- ' + r.id + ': ' + r.build);
  }
  const about = [it.title].concat(it.criteria || [], spec.rails || [], [spec.pitch || '', spec.name || '', tried || '']).join(' ');
  out.push(...expertSections(spec, about));
  const bank = ls.load();
  const forMaker = ls.select(bank, 'maker', about);
  const forChecker = ls.select(bank, 'checker', about);
  const count = (s) => s.matched.length + s.general.length;
  if (count(forMaker) + count(forChecker)) {
    out.push('', '## Lessons', 'How Cohdit builds. Each one holds like a rule attached.');
    out.push(...ls.lines(forMaker));
    if (count(forChecker)) out.push('', 'For the review (the checker judges these):', ...ls.lines(forChecker));
  }
  const lessonsHere = learned(dir).filter((x) => x.item !== item);
  if (lessonsHere.length) {
    out.push('', '## Learned on this project', 'Things set aside earlier, and why. Do not make the same mistake.');
    for (const x of lessonsHere) out.push('- "' + x.title + '" (' + x.reason + '): ' + x.text);
  }
  const local = lc.isLocal(cfg);
  if (local) {
    out.push(...localSection(dir, it, cfg, stack));
  } else {
    out.push('', '## Technology', 'Only what is on this list. Anything else is a decision you do not take: leave it out and say so in `findings`.');
    for (const cap of Object.keys(stack.capabilities || {})) {
      for (const k of Object.keys(stack.capabilities[cap].options || {})) {
        const o = stack.capabilities[cap].options[k];
        out.push('- ' + cap + ': ' + o.name + (o.npm && o.npm.length ? ' (packages: ' + o.npm.join(', ') + ')' : '') + (o.note ? ' — ' + o.note : ''));
      }
    }
  }
  out.push('', '## The only commands you run', 'Everything else you do is reading and editing files. Run each exactly as written, on its own: no `cd` before it, nothing after it, no redirect.');
  out.push('- `' + H + ' verify --dir "' + dir + '"` runs the checks: ' + cfg.verify);
  out.push('- `' + H + ' commit --dir "' + dir + '" -m "<what changed>"` runs the checks and commits only when they pass. This is the only way to commit.');
  if (local) out.push('- `' + H + ' tool --dir "' + dir + '" -- <program> <arguments>` runs one of this project\'s own programs in its folder (' + (lc.tools(dir, cfg).join(', ') || 'none named yet: ' + lc.FILE + ' "tools" names them') + '). No shell: one program, its arguments, nothing else.');
  else out.push('- `' + H + ' add <package> --dir "' + dir + '"` installs a package from the list above. Nothing else can be installed.');
  out.push('', '## Proof', 'Every check is proved by a test you can name in `criteria[].test`: a unit test where one fits, an integration test through the route or the data when the check crosses them. The gate refuses a commit under ' + (cfg.coverage_min || 0) + '% coverage' + (cfg.coverage_min ? '' : ' (not measured on this project)') + '.' + (local ? ' There is no browser to check this for you, so check your own work the way the person will meet it: for each check, one test that starts the finished program as they start it (`run` in ' + lc.FILE + '), gives it what they would give it, and reads what it shows or writes. Name that test in `criteria[].test`. Tests of the parts are extra, never instead.' : '') + (local ? ' A check that needs the person\'s own hand (a finger on a sensor, a key pressed in another app) cannot be run by a test: prove everything up to that hand with tests, keep the part that needs it as thin as you can, and name it in `findings` so the person tries it.' : ' A problem-report page lives at /report (components/ReportLink.tsx links it); keep the link reachable from every page you add.'));
  if (check && check.spec) {
    out.push('', '## The browser check', 'A test of this thing in a real browser was written from the checks above before you started. You cannot see it and it is not yours to change. `verify` and `commit` run it, with the test of every thing finished before, against the built app, and print what did not pass: the check, what the browser saw, and what you may touch.',
      '- Never create or edit anything under `e2e/` or `playwright.config.*`: the change is put back and the commit refused.',
      '- Make the app do what the check says for any input. Never detect the test or special-case the values it uses.',
      '- If you are sure the test asks for something the checks above do not, return `blocked` with reason `other` and text that starts `test:` and says what is wrong. That is a correct outcome, not a failure: the tester looks at the test again and either rewrites it or tells you why it stands, and you carry on. If you still disagree after that, the person decides.',
      '- The same when a finished thing\'s browser test fails because this thing\'s checks change what the person wants (a press-and-hold where an earlier one tapped): return `blocked`, text starting `test:`, and name that test\'s file (`e2e/item-NNN.spec.ts`). Its tester may bring it up to date.');
  } else if (check && check.none) {
    out.push('', '## The browser check', 'No browser test was written for this thing (' + check.none + '). Your own tests are its only proof; the person is told to try it by hand.');
  }
  const mockPart = mk.makerSection(dir, item);
  if (mockPart) out.push('', mockPart);
  out.push('', '## Deciding', 'A choice where every option passes the check is yours: take the simplest, record it in `decisions`. Words the person must write: draft them, and say so in `try_note` so they read them when they try it. Block only on a fact about the idea you cannot know, or something you cannot reach.');
  out.push('', '## Asking a colleague', 'Once per thing, when a design question would otherwise be a guess, return `verdict: consult` with `consult: {role, question}`; the role is one of ' + ROLES.join(', ') + '. The answer comes back in this brief and you carry on where you were. Never for a fact only the person knows: that is `blocked`.');
  if (advice) out.push('', '## The ' + advice.role + "'s answer", 'You asked: ' + advice.question, '', advice.answer);
  out.push('', '## Never', refusalClause());
  if (notes && notes.length) {
    out.push('', '## The review asked for these changes');
    for (const n of notes) out.push('- ' + n);
  }
  out.push('', '## Return', 'Your final message is exactly one fenced JSON block, nothing else (docs/CONTRACTS.md § Agents):',
    '```json', '{"verdict":"done|blocked|refused|consult","change":"copy|style|docs|test-only|logic|config|mixed",',
    ' "criteria":[{"n":1,"met":true,"ref":"app/page.tsx:41","test":"app/page.test.tsx:9"}],', ' "blocked":null,', ' "refused":null,', ' "consult":null,',
    ' "decisions":[{"type":"design","choice":"fox_for_x"}],', ' "try_note":null,', ' "measured":[{"what":"the list the screen loads","rows":200,"kb":42}],',
    ' "cases":{"tested":["normal","empty"],"na":["speed"]},', ' "findings":[{"scope":"in|out","sev":"low|medium|high|critical","text":"…"}]}', '```',
    'Limits the script enforces: `decisions[].choice` is a short slug of letters, digits and `. _ / : @ -`, at most 96 characters, no spaces or punctuation (the detail goes in `findings` or `try_note`). `criteria[].test` is exactly one test file path, optionally `:line`; other files go in `ref`. `measured` is for a thing with a list screen: what its test measured (the size in KB of what the list sends, at that many rows); leave it empty otherwise. `cases` is which kinds of case your tests cover (' + CASE_KINDS.join(', ') + '): `tested` only the ones a test you wrote or one already there really runs, `na` the ones that cannot apply to this thing (no list: no `speed`). Be exact: the reviewer checks it.');
  return out.join('\n') + '\n';
}

/** What the tester reads: the thing in the person's words and the rules a browser test is held to. It is told
 *  nothing about how the thing will be built, because nothing has been. */
function testerBrief(dir, spec, item, status, retest) {
  const it = spec.items.find((i) => i.id === item);
  const st = status || itemStatus(dir, spec);
  const file = e2.specName(item);
  const bug = it.kind === 'bug';
  const out = ['# Write the browser test for one ' + (bug ? 'bug' : 'thing') + ': "' + it.title + '" (' + it.id + ')', '', 'Folder: ' + dir,
    (bug ? 'The bug is not fixed yet.' : 'The thing is not built yet.') + ' You write the test that says whether it works, from the person\'s own words below. A builder who never sees your file then builds until it passes.', ''];
  out.push('## The idea', spec.name + (spec.for ? ' — for ' + spec.for : '') + (spec.anchor ? '. Worked: ' + spec.anchor : '') + '.');
  if (spec.pitch) out.push(spec.pitch);
  out.push('', bug ? '## The bug, and what must be true once it is fixed' : '## This thing, and how the person will check it');
  for (const c of it.criteria || []) out.push('- ' + c);
  const tried = lastFailNote(dir, item);
  if (tried) out.push('', ...failSection(tried, 'Test for that as well.'));
  if (retest) {
    out.push('', retest.review ? '## A reviewer questioned your test' : '## The builder questioned your test', 'You wrote this thing\'s test earlier; it is in the folder at `' + file + '`. '
      + (retest.review ? 'The thing is built now. A reviewer read your test beside the change and says:' : 'The builder, who cannot see it, was shown what it looked for and says:'), '',
      '> ' + String(retest.objection).replace(/\n/g, '\n> '), '',
      'Judge the test against the person\'s checks above, and nothing else: not against what was built.',
      '- If it asks for more than they checked, or for something else, rewrite the file so it asks for exactly what they checked, and return `written`.',
      '- If it asks for exactly what they checked, change nothing and return `{"verdict":"stands","reason":"one sentence the builder will read: why the test is right"}`.',
      'If the builder questions it again after this, the person decides.');
    if ((retest.also || []).length) {
      out.push('', '## Finished tests the builder says this thing contradicts', 'They are in the folder: ' + retest.also.map((f) => '`' + f + '`').join(', ') + '. Read each beside this thing\'s checks above.',
        '- When this thing\'s checks change what the person wants there (the newer wish wins), rewrite only the steps the newer check changes, and keep each test\'s title and everything else. List each file you changed in `also`.',
        '- When they do not contradict it, change none of them.');
    }
  }
  const mockPart = mk.testerSection(dir, item);
  if (mockPart) out.push('', mockPart);
  out.push('', '## The whole first version (for context; test only the thing above)');
  for (const o of spec.items) out.push('- ' + o.id + ' ' + o.title + (st.get(o.id) !== 'queued' ? ' (' + st.get(o.id) + ')' : '') + (o.device ? ' (a device check, not built)' : ''));
  out.push('', '## What you write', 'Exactly one file: `' + file + '`. Any other change in the folder is thrown away and you are asked again. You run nothing.',
    '- One `test(` for each check above, titled with that check word for word (the script matches them), importing only `test` and `expect` from `@playwright/test`.',
    '- Each test starts where a person starts (`await page.goto("/")`) and does what the check says, step by step.',
    '- Find things the way a person does: `getByRole`, `getByLabel`, `getByText`, `getByPlaceholder`. Use the person\'s own words for names; the builder is told what your test looked for when it does not pass.',
    '- Assert what the person would see, with assertions that wait: `await expect(...).toBeVisible()`, `toHaveText`, `toHaveURL`.',
    spec.memory
      ? '- This idea remembers things between visits. When the check keeps something (adds, saves, signs in), reload the page or open it again and assert it is still there. A screen that only looks right is the commonest false pass.'
      : '- The person agreed this idea remembers nothing between visits. Never reload or reopen the page inside a test, and never assert that something is still there afterwards: that would be a requirement nobody asked for.',
    '- A test makes what it needs through the app itself. It never relies on another test having run first.',
    '- Another company\'s page (a payment form, signing in through another service) is never driven: stop where the app hands over, and name it in `stand_ins`.',
    '- Go the way a person goes. Where the check passes through an outside service (an email, an AI, a payment) and the project\'s tests use a stand-in for it (a test route, a stand-in model), name that service in `stand_ins`: the person is told to try that part for real. Never reach a fallback the person would not get (an app with its AI switched off).',
    '- The person\'s examples show the shape of what they want, not data the app holds. Expect an example value only when your test entered it itself; otherwise assert what must be true of any real answer.',
    '- Read the project to learn which pages and words exist today. Where this thing\'s own do not exist yet, the check\'s words are your guide.',
    '- Never: skip, fixme or only; fixed waits; CSS or XPath selectors; `page.route`, `page.evaluate` or anything that fakes the app; timeouts or retries of your own.',
    '', retest
      ? 'The script reads your file and refuses one that breaks a rule above. Part of the thing may be built by now, so it need not fail today.'
      : 'The script reads your file, refuses one that breaks a rule above, and runs it against the app as it is now: it must fail, because the ' + (bug ? 'bug is still there' : 'thing does not exist yet') + '. A test that passes already tests nothing.');
  out.push('', '## Return', 'Your final message is exactly one fenced JSON block, nothing else:', '```json', '{"verdict":"written","stand_ins":[]' + (retest && (retest.also || []).length ? ',"also":[]' : '') + '}', '```',
    'or, only when nothing on any screen changes because of this thing, so a browser cannot check it: `{"verdict":"none","reason":"one sentence saying why"}`. The person is then told to try it by hand.');
  return out.join('\n') + '\n';
}

/** The whole-project brief every lens reads on a scan: no diff, the project as it stands. */
function scanBrief(dir, spec, cfg) {
  const out = ['# Scan the whole project: "' + spec.name + '"', '', 'Folder: ' + dir, 'There is no diff. Read the project as it stands and judge it through your lens alone.', ''];
  out.push('## The idea', spec.name + (spec.pitch ? ' — ' + spec.pitch : ''), '');
  out.push('## The things it is made of');
  for (const o of spec.items) out.push('- ' + o.id + ' ' + o.title + (o.kind === 'bug' ? ' (a bug already queued)' : ''));
  out.push('', '## Rules attached to this idea');
  const rails = cz.loadRails().rule || {};
  for (const r of spec.rails || []) if (rails[r]) out.push('- ' + r + ': ' + rails[r].build);
  if (!(spec.rails || []).length) out.push('(none)');
  out.push(...threatSection(spec));
  out.push('', '## Return', 'Exactly one fenced JSON block in the checker\'s shape: `{"verdict":"pass|fail","must_fix":[{"n":0,"ref":"path:line","text":"…"}],"nits":0}`.',
    'Each must_fix becomes one bug in the queue, in the words you write: say where, what is wrong, and what fixed looks like, in one sentence a builder can act on. Name only what you would refuse to ship; everything else is a nit.');
  return out.join('\n') + '\n';
}

function testerPath(dir, item) { return path.join(ml.spoolDir(dir), 'tester-' + item + '.md'); }
function briefPath(dir, item) { return path.join(ml.spoolDir(dir), 'brief-' + item + '.md'); }
function diffPath(dir, item) { return path.join(ml.spoolDir(dir), 'diff-' + item + '.patch'); }
function consultPath(dir, item) { return path.join(ml.spoolDir(dir), 'consult-' + item + '.md'); }
function scanPath(dir) { return path.join(ml.spoolDir(dir), 'scan.md'); }
function rolePath(dir, name) { return path.join(ml.spoolDir(dir), 'agent-' + name + '.md'); }

// The rules each read-only agent checks, appended to its instructions.
const AGENT_RULES = { checker: 'baseline', 'lens-security': 'baseline', 'lens-privacy': 'baseline', 'lens-cost': 'baseline', 'lens-compliance': 'domains' };

/** A read-only agent has no Bash to fetch its instructions, so they are written next to the brief:
 *  agent-{name}.md holds its body from Cohdit and the rules file it checks. */
/** What one thing's words are, for matching lessons and agents' rules. */
function itemAbout(spec, it, tried) {
  return [it.title].concat(it.criteria || [], spec.rails || [], [spec.pitch || '', spec.name || '', tried || '']).join(' ');
}

/** The brief's part from the agents the idea uses: each one's values and calls (how it decides; when a choice
 *  is the maker's, it is made this way and the review judges by it too), then the rules that match this thing
 *  (12 at most across all of them). Nothing when the idea uses none: the build goes on with the person's own model. */
function expertSections(spec, about) {
  const packs = ld.used(spec);
  if (!packs.length) return [];
  const hit = ld.matched(packs, about, 12);
  const out = [];
  for (const p of packs) {
    const how = ld.core(p);
    const g = hit.find((h) => h.pack === p);
    if (!how.length && !g) continue;
    out.push('', '## What ' + p.name + ' knows about this business');
    if (how.length) out.push('When a choice is yours, make it this way; the review judges by it too.', ...how);
    if (g) out.push((how.length ? '\n' : '') + 'Rules for this thing:', ...ld.ruleLines(g.rules));
  }
  return out;
}

/** The role file for a read-only agent. Each agent the idea uses is carried: the advisor whole, the others
 *  by its core and the rules of their own areas; `item`, when there is one, lets the checker carry the rules
 *  that match that thing as well. */
function writeRole(dir, name, item) {
  const parts = [api.agentText(name).split('${CLAUDE_PLUGIN_ROOT}').join(ml.PLUGIN).trim()];
  const rules = AGENT_RULES[name];
  if (rules) parts.push('## The rules (' + rules + '.json)', '```json\n' + api.dataText(rules).trim() + '\n```');
  let spec = null;
  try { spec = sp.load(dir); } catch (e) { spec = null; }
  const packs = spec ? ld.used(spec) : [];
  for (const p of packs) {
    const known = ld.forReader(p, name === 'advisor' ? 'all' : name);
    if (known) parts.push('## ' + p.name, known);
  }
  const it = item && spec ? (spec.items || []).find((i) => i.id === item) : null;
  if (packs.length && name === 'checker' && it) {
    for (const g of ld.matched(packs, itemAbout(spec, it, lastFailNote(dir, item)), 12)) parts.push('## ' + g.pack.name + '\'s rules for this thing', ld.ruleLines(g.rules).join('\n'));
  }
  fs.writeFileSync(rolePath(dir, name), parts.join('\n\n') + '\n');
  return rolePath(dir, name);
}

/** What the advisor reads: the role, the one question, where the brief is. */
function writeConsult(dir, item, consult) {
  fs.writeFileSync(consultPath(dir, item), ['# A question for the ' + consult.role, '', 'Project: ' + dir, 'Brief: ' + briefPath(dir, item), '', '## The question', consult.question, '',
    '## Return', 'Exactly one fenced JSON block: `{"answer":"…"}`, under ' + ANSWER_MAX + ' characters.'].join('\n') + '\n');
  return consultPath(dir, item);
}

// --- validating what the agents return -----------------------------------------------------------

function parseReturn(text) {
  let t = String(text || '').trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(t);
  if (fence) t = fence[1].trim();
  try { return JSON.parse(t); } catch (e) { throw new Invalid('the report is not one JSON block: ' + e.message); }
}

// A test path is one file, optionally :line. Brackets and parentheses are Next.js routes ([id], (group)).
const TEST_PATH = /^[\w./@+\[\]()-]+(:\d+)?$/;
const CHOICE = /^[A-Za-z0-9._/:@-]{1,96}$/;

/** A maker that listed several files gets the first; the rest belong in `ref`. */
function firstTestPath(v) {
  return String(v).trim().split(/\s*[;,]\s*/)[0] || '';
}

/** A decision choice is a short slug; a sentence is squeezed into one rather than refused. */
function choiceSlug(v) {
  const t = String(v).trim();
  if (CHOICE.test(t)) return t;
  return t.replace(/[^A-Za-z0-9._/:@-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 96).replace(/_+$/, '');
}

/** Text cut to `max` at the end of a sentence when there is one in its second half, else at a word. */
function clip(text, max) {
  const cut = String(text).slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return end > max / 2 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + '…';
}

function makerReturn(text) {
  const r = parseReturn(text);
  const codes = cz.load().codes;
  const verdicts = ['done', 'blocked', 'refused', 'consult'];
  if (!r || typeof r !== 'object' || !verdicts.includes(r.verdict)) throw new Invalid('verdict must be one of ' + verdicts.join(', '));
  const changes = ['copy', 'style', 'docs', 'test-only', 'logic', 'config', 'mixed'];
  if (r.verdict === 'done' && !changes.includes(r.change)) throw new Invalid('change must be one of ' + changes.join(', '));
  // Side notes (a test path, findings, decisions) never cost the thing: one that does not fit is dropped
  // and named in `dropped`. Only what decides the outcome (verdict, change, the checks) is refused.
  r.dropped = [];
  if (r.criteria !== undefined && !Array.isArray(r.criteria)) throw new Invalid('criteria must be a list');
  for (const c of r.criteria || []) {
    if (!c || !Number.isInteger(c.n) || typeof c.met !== 'boolean') throw new Invalid('each criterion needs n (int) and met (bool)');
    if (c.test !== undefined && c.test !== null) {
      const t = firstTestPath(c.test);
      if (TEST_PATH.test(t)) c.test = t;
      else { r.dropped.push('criterion ' + c.n + ' test (one file path, optionally :line)'); delete c.test; }
    }
  }
  if (r.verdict === 'consult') {
    const q = r.consult || {};
    if (!ROLES.includes(q.role)) throw new Invalid('consult needs role (' + ROLES.join(', ') + ')');
    if (typeof q.question !== 'string' || !q.question.trim()) throw new Invalid('consult needs a question');
    // Too long is cut at a sentence, never refused: a refusal cost a whole thing twice in measured runs.
    if (q.question.length > QUESTION_MAX) { q.question = clip(q.question, QUESTION_MAX); r.dropped.push('the end of the consult question (over ' + QUESTION_MAX + ' characters)'); }
  }
  if (r.verdict === 'blocked') {
    const reasons = codes.BLOCKED.fields.reason.enum;
    // What stopped it is what matters. Said without a reason, or as plain text, it is kept and the reason is `other`:
    // a refusal here set aside things whose only fault was the shape of the report.
    if (typeof r.blocked === 'string' && r.blocked.trim()) r.blocked = { text: r.blocked };
    if (r.blocked && typeof r.blocked.text !== 'string' && typeof r.blocked.reason === 'string' && !reasons.includes(r.blocked.reason) && r.blocked.reason.trim().length > 20) r.blocked = { text: r.blocked.reason };
    if (r.blocked && typeof r.blocked.text === 'string' && r.blocked.text.trim() && !reasons.includes(r.blocked.reason)) { r.blocked.reason = 'other'; r.dropped.push('blocked.reason (one of ' + reasons.join(', ') + '); taken as other'); }
    if (!r.blocked || !reasons.includes(r.blocked.reason) || typeof r.blocked.text !== 'string') throw new Invalid('blocked needs reason (' + reasons.join(', ') + ') and text');
  }
  if (r.verdict === 'refused') {
    const cats = Object.keys(cz.loadRails().refuse || {});
    if (!cats.includes(r.refused)) throw new Invalid('refused must name the category: ' + cats.join(', '));
  }
  const scopes = codes.FINDING.fields.scope.enum, sevs = codes.FINDING.fields.sev.enum;
  r.findings = (Array.isArray(r.findings) ? r.findings : []).filter((f, i) => {
    if (f && typeof f.text === 'string' && f.text.trim()) {
      if (!scopes.includes(f.scope)) f.scope = 'in';
      if (!sevs.includes(f.sev)) f.sev = 'medium';
      return true;
    }
    r.dropped.push('finding ' + (i + 1) + ' (it needs text)');
    return false;
  });
  const types = codes.DECIDE.fields.type.enum.filter((t) => !['terms', 'hosting', 'scope', 'publish', 'stack'].includes(t));
  r.decisions = (Array.isArray(r.decisions) ? r.decisions : []).filter((d, i) => {
    if (d && types.includes(d.type) && typeof d.choice === 'string') {
      d.choice = choiceSlug(d.choice);
      if (CHOICE.test(d.choice)) return true;
    }
    r.dropped.push('decision ' + (i + 1) + ' (type one of ' + types.join(', ') + '; choice in letters, digits and . _ / : @ -)');
    return false;
  });
  if (r.try_note !== undefined && r.try_note !== null && typeof r.try_note !== 'string') { r.dropped.push('try_note (it must be text)'); delete r.try_note; }
  r.measured = (Array.isArray(r.measured) ? r.measured : []).filter((m, i) => {
    if (m && typeof m.what === 'string' && m.what.trim() && Number.isInteger(m.rows) && m.rows > 0 && typeof m.kb === 'number' && m.kb >= 0) { m.what = m.what.trim().slice(0, 60); return true; }
    r.dropped.push('measured ' + (i + 1) + ' (what, rows as a whole number, kb as a number)');
    return false;
  });
  if (r.words !== undefined && r.words !== null && typeof r.words !== 'boolean') { r.dropped.push('words (true or false)'); delete r.words; }
  if (r.cases && typeof r.cases === 'object' && !Array.isArray(r.cases)) {
    const na = caseKinds(r.cases.na, 'cases.na', r.dropped);
    r.cases = { tested: caseKinds(r.cases.tested, 'cases.tested', r.dropped).filter((k) => !na.includes(k)), na };
  } else {
    if (r.cases !== undefined && r.cases !== null) r.dropped.push('cases (an object with tested and na)');
    r.cases = null;
  }
  return r;
}

function checkerReturn(text) {
  const r = parseReturn(text);
  if (!r || !['pass', 'fail'].includes(r.verdict)) throw new Invalid('verdict must be pass or fail');
  if (!Array.isArray(r.must_fix)) throw new Invalid('must_fix must be a list');
  for (const m of r.must_fix) {
    if (!m || typeof m.text !== 'string') throw new Invalid('each must_fix needs text');
    if (m.n !== undefined && !Number.isInteger(m.n)) throw new Invalid('must_fix n is the number of the check');
    if (m.ref !== undefined && m.ref !== null && typeof m.ref !== 'string') throw new Invalid('must_fix ref is text');
  }
  if (!Number.isInteger(r.nits) || r.nits < 0) throw new Invalid('nits must be a count');
  r.unproved = caseKinds(r.cases_unproved, 'cases_unproved', []);       // kinds the maker tagged that its tests do not prove
  if (r.verdict === 'fail' && !r.must_fix.length) throw new Invalid('a fail needs at least one must_fix');
  return r;
}

function advisorReturn(text) {
  const r = parseReturn(text);
  if (!r || typeof r.answer !== 'string' || !r.answer.trim()) throw new Invalid('the advisor returns {"answer": "…"}');
  // An answer that runs long is cut at a sentence, not refused: refusing it threw away the whole attempt.
  let a = r.answer.trim();
  if (a.length > ANSWER_MAX) {
    const cut = a.slice(0, ANSWER_MAX);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
    a = (end > ANSWER_MAX / 2 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + '…');
  }
  return { answer: a };
}

/** The one risk rule: low when the change is copy or style in a couple of files; high when it reaches
 *  dependencies or an attached rule; standard otherwise. The signals also say which lenses look
 *  (data/lenses.json): the rule keys attached, paid packages, secrets, the network. */
function risk(change, files, spec, diff, deps) {
  const signals = new Set([change]);
  if (files.some((f) => /(^|\/)package(-lock)?\.json$/.test(f))) signals.add('deps');
  if ((spec.rails || []).length) signals.add('rails');
  for (const r of spec.rails || []) if (RAIL_SIGNALS[r]) signals.add(RAIL_SIGNALS[r]);
  const added = String(diff || '').split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n');
  if (/process\.env\b/.test(added) || files.some((f) => /(^|\/)\.env/.test(f))) signals.add('env');
  if (/\bfetch\(/.test(added)) signals.add('net');
  if ((deps || []).some((d) => PAID_PACKAGES.includes(d)) || /\b(setInterval|cron)\b/.test(added)) signals.add('paid');
  let tier = 'standard';
  if (RISK_LOW_CHANGES.includes(change) && files.length <= RISK_LOW_FILES && !signals.has('deps')) tier = 'low';
  else if (signals.has('deps') || signals.has('rails')) tier = 'high';
  return { tier, signals: [...signals] };
}

function loadLenses() { return api.dataJson('lenses').lenses || {}; }

/** The lenses a change of this risk goes through, in the data file's order. A low-risk change (words or
 *  style in a couple of files) goes straight to the gate; the scan covers it later. */
function lensesFor(r) {
  if (r.tier === 'low') return [];
  const L = loadLenses();
  return Object.keys(L).filter((name) => (L[name].tiers || []).includes(r.tier) || (L[name].signals || []).some((s) => r.signals.includes(s)));
}

/** The names in the project's package.json dependencies. */
function dependencies(dir) {
  const pkg = ml.readJson(path.join(dir, 'package.json'), {});
  return Object.keys(pkg.dependencies || {});
}

/** The lowest of line and branch coverage from the test run's summary, or null when none was written. */
function coverage(dir) {
  const s = ml.readJson(path.join(dir, 'coverage', 'coverage-summary.json'), null);
  const t = s && s.total;
  if (!t || !t.lines) return null;
  const pcts = [t.lines, t.branches].filter((k) => k && typeof k.pct === 'number').map((k) => k.pct);
  return pcts.length ? Math.floor(Math.min(...pcts)) : null;
}

/** The kinds of case a finished thing is asked about (the maker tags what its tests cover; the checker takes
 *  off what they do not prove). `na` is what does not apply to this thing, so a small change is not marked down. */
const CASE_KINDS = ['normal', 'empty', 'limits', 'invalid', 'failure', 'speed'];
function caseKinds(list, what, dropped) {
  const out = [];
  for (const k of Array.isArray(list) ? list : []) {
    const kind = k && typeof k === 'object' ? k.kind : k;
    if (CASE_KINDS.includes(kind)) { if (!out.includes(kind)) out.push(kind); }
    else dropped.push(what + ' ' + JSON.stringify(kind) + ' (one of ' + CASE_KINDS.join(', ') + ')');
  }
  return out;
}

const TEST_FILE = /(^|\/)(__tests__|tests?)\/|\.(test|spec)\.[cm]?[jt]sx?$/;
const TEST_CASE = /^\+\s*(it|test)(\.(only|concurrent|each))?\s*[(`]/;

/** What proves one finished thing, from its own change and the coverage the last full test run wrote (every
 *  test, old and new, counts toward it): `tests` is the test cases the change added (a test file's new
 *  `it(`/`test(` lines); `cov` is the share of the lines the change wrote that the tests ran, as a whole
 *  percent: each added line of a source file that holds a statement, hit or not, from coverage-final.json.
 *  `cov` is null when it cannot be told (no line report, or the change wrote no statement a report lists). */
function proof(dir, base, branch, files) {
  const tests = (files || []).filter((f) => TEST_FILE.test(f));
  let n = 0;
  for (const f of tests) {
    const d = git(['diff', '-U0', base + '..' + branch, '--', f], dir, false) || '';
    n += d.split('\n').filter((l) => TEST_CASE.test(l)).length;
  }
  let cov = null;
  const rep = ml.readJson(path.join(dir, 'coverage', 'coverage-final.json'), null);
  if (rep) {
    let total = 0, hit = 0;
    for (const f of (files || []).filter((x) => !TEST_FILE.test(x))) {
      const e = rep[path.resolve(dir, f)];
      if (!e || !e.statementMap || !e.s) continue;
      const best = new Map();                                    // line → the most any statement starting there was run
      for (const id of Object.keys(e.statementMap)) {
        const ln = e.statementMap[id].start.line;
        best.set(ln, Math.max(best.get(ln) || 0, e.s[id] || 0));
      }
      const d = git(['diff', '-U0', base + '..' + branch, '--', f], dir, false) || '';
      for (const m of d.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
        const from = Number(m[1]), len = m[2] === undefined ? 1 : Number(m[2]);
        for (let ln = from; ln < from + len; ln++) if (best.has(ln)) { total++; if (best.get(ln) > 0) hit++; }
      }
    }
    if (total > 0) cov = Math.floor((hit / total) * 100);
  }
  return { tests: n, cov };
}

/** A project made before Hatch read which lines the tests run: its coverage report lists only per-file totals.
 *  Add the line report to the scaffold's own reporter list, once, and commit it (on main, with nothing else
 *  waiting). Returns true when it changed the file. */
function ensureLineCoverage(dir) {
  const f = path.join(dir, 'vitest.config.ts');
  if (!fs.existsSync(f)) return false;
  const text = fs.readFileSync(f, 'utf8');
  const old = 'reporter: ["text-summary", "json-summary"]';
  if (!text.includes(old) || currentBranch(dir) !== mainBranch(dir)) return false;
  if ((git(['status', '--porcelain', '--untracked-files=no'], dir, false) || '').trim()) return false;
  fs.writeFileSync(f, text.replace(old, 'reporter: ["text-summary", "json-summary", "json"]'));
  git(['add', 'vitest.config.ts'], dir);
  git(['commit', '-q', '-m', 'Hatch: record which lines the tests run'], dir);
  return true;
}

module.exports = {
  gitFiles, gitRefs, sealed, laneMoves, landedOnly, exportTree,
  CASE_KINDS, ensureLineCoverage, proof, noteSetAside, learned,
  Invalid, DEFAULT_ITEMS, DEFAULT_CAPS, USD_CAPS, wanted, DEFAULT_VERIFY, LONG_MS, NET_MS, LIVE_MIN, STALE_CLAIM_H, TOPIC, AGENTS, TERMINAL,
  cohditDir, notesDir, readCfg, saveCfg, level, blob, emit, spoolFile, flush,
  git, gitNet, hasRemote, headSha, fullSha, currentBranch, isPrimary, mainBranch, resetTree, dirtyPaths, fetch, remoteMain, toMain, rebaseOnto, fastForward, baseSha, startBase, keepWork, pushMain, refusal, commitLedger, landMain, land, agentModel,
  active, saveActive, isLive, setPointer, clearPointer, newRunId, runStart, stopBefore, abandon,
  linkSettings, allRecords, itemStatus, lastFailNote, TRIED_AGAIN, branchFor, remoteClaims, candidates, waiting, startItem, claim, releaseClaim, writeNote, writeMeasured, markWords, readNote,
  scaffold, ensureRepo, fetchIdea, workDir, sideCopy, laneCount, installDeps, openLanes, laneGroup, homeDir, lanesMax, memGb, availableGb, GB_PER_LANE, findSideCopy, removeSideCopy, sweepSideCopies, brief, threatSection, testerBrief, testerPath, baselineFor, expertSections, itemAbout, scanBrief, briefPath, diffPath, consultPath, scanPath, rolePath, writeRole, writeConsult, hatchCmd, refusalClause,
  parseReturn, makerReturn, checkerReturn, advisorReturn, risk, loadLenses, lensesFor, dependencies, coverage, ROLES,
};
