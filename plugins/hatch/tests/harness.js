'use strict';
/**
 * harness.js — shared test plumbing for `node --test`.
 *
 *   run(script, args, opts)   spawn a plugin script with the pinned clock and host; {code, out, err}
 *   mkrepo()                  an empty git repo with one commit; returns its path
 *   spool(repo)               the spool.jsonl path for a repo
 *   lastLine(file)            the last JSON record in a .jsonl file
 *
 * Clock, host and plugin version are pinned so every ledger line is reproducible on any machine.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const T = __dirname;                       // tests/
const P = path.dirname(T);                 // plugin root
const S = path.join(P, 'scripts');         // scripts/
const NOW = '2026-11-01T10:00:00Z';

// Every test reads memory as fine unless it says otherwise: the computer running the tests may be short of it.
if (!process.env.COHDIT_MEM) process.env.COHDIT_MEM = JSON.stringify({ level: 'ok' });

const ENV = Object.assign({}, process.env, {
  COHDIT_MEM_GB: '16',                                     // a 16 GB computer: four lanes at most, on any machine
  COHDIT_HOST: 'testhost', COHDIT_NOW: NOW, COHDIT_PLUGIN_VERSION: '0.0.1', LC_ALL: 'C',
  GIT_AUTHOR_DATE: NOW, GIT_COMMITTER_DATE: NOW,          // git's clock is Hatch's clock, so a claim's age means what it says
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t',
  GIT_CONFIG_GLOBAL: path.join(os.tmpdir(), 'cohdit-no-gitconfig'),
});

const tmps = [];
function tmpdir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hatch-'));
  tmps.push(d);
  return fs.realpathSync(d);
}
/** Every app a test started (a try records its pid in .cohdit/local.json) is stopped before its folder goes: a
 *  started app outlives the test, and twenty of them once held ports 3002 to 3024 for weeks. */
function stopApps(root) {
  const walk = (d, depth) => {
    let list = [];
    try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of list) {
      const p = path.join(d, e.name);
      if (e.isDirectory() && e.name !== 'node_modules' && e.name !== '.git' && depth < 6) walk(p, depth + 1);
      else if (e.name === 'local.json' && path.basename(d) === '.cohdit') {
        try {
          const pid = (JSON.parse(fs.readFileSync(p, 'utf8')).try || {}).pid;
          if (pid) { try { process.kill(-pid, 'SIGTERM'); } catch (x) { try { process.kill(pid, 'SIGTERM'); } catch (y) { /* gone */ } } }
        } catch (x) { /* not ours */ }
      }
    }
  };
  walk(root, 0);
}
process.on('exit', () => {
  for (const d of tmps) { stopApps(d); fs.rmSync(d, { recursive: true, force: true }); }
});

/** Spawn `node scripts/<script> args…` in cwd with stdin input. Returns {code, out, err}. */
function run(script, args, opts = {}) {
  const r = spawnSync(process.execPath, [path.join(S, script), ...args], {
    cwd: opts.cwd, env: Object.assign({}, ENV, opts.env || {}), input: opts.input, encoding: 'utf8',
  });
  return { code: r.status, out: (r.stdout || '').replace(/\n$/, ''), err: r.stderr || '' };
}

function git(args, cwd) {
  const r = spawnSync('git', args, { cwd, env: ENV, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + r.stderr);
  return r.stdout.trim();
}

/** An empty git repo with one commit. */
function mkrepo() {
  const d = tmpdir();
  git(['init', '-q', '-b', 'main'], d);
  fs.writeFileSync(path.join(d, 'README.md'), 'base\n');
  git(['add', 'README.md'], d);
  git(['commit', '-q', '-m', 'base'], d);
  return d;
}

function spool(repo) {
  return path.join(git(['rev-parse', '--path-format=absolute', '--git-common-dir'], repo), 'cohdit', 'spool.jsonl');
}

function lines(file) {
  try {
    return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim());
  } catch (e) {
    return [];
  }
}

function records(file) {
  return lines(file).map((l) => JSON.parse(l));
}

function lastLine(file) {
  const rs = records(file);
  return rs[rs.length - 1];
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function ls(dir) {
  try {
    return fs.readdirSync(dir).sort();
  } catch (e) {
    return [];
  }
}

/** A skill's or agent's playbook from the content folder (HATCH_DEV_DIR); null when the folder does not
 *  hold one, e.g. when it is the plugin itself, whose skills are thin stubs. */
function playbook(kind, name) {
  const d = process.env.HATCH_DEV_DIR;
  if (!d) return null;
  const f = kind === 'skill' ? path.join(d, 'skills', name, 'SKILL.md') : path.join(d, 'agents', name + '.md');
  let text;
  try { text = fs.readFileSync(f, 'utf8'); } catch (e) { return null; }
  const stub = /follow (the printed instructions|it) exactly as if (they were|it were) this file\./i.test(text);
  return stub ? null : text;
}

/** Content for in-process loaders: a no-op with HATCH_DEV_DIR, else fetched with the key (HATCH_KEY). */
/** The landing page's test passed, as `validate status` leaves it at the goal, for tests of what comes after it. */
function validated(dir) {
  const f = path.join(dir, '.cohdit', 'spec.json');
  const spec = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (spec.validate) spec.validate.met = { at: '2026-11-01T08:00:00Z', signups: 20, visits: 60 };
  fs.writeFileSync(f, JSON.stringify(spec, null, 1) + '\n');
}

/** The mock-up signed off, as `mock agree` leaves it, for tests of what comes after it (past the landing page too). */
function mockSignedOff(dir) {
  validated(dir);
  const f = path.join(dir, '.cohdit', 'spec.json');
  const spec = JSON.parse(fs.readFileSync(f, 'utf8'));
  spec.mock = { agreed: '2026-11-01T09:00:00Z', screens: 1, look: 'plain' };
  fs.writeFileSync(f, JSON.stringify(spec, null, 1) + '\n');
}

function ready() { return require('../scripts/lib/api').preloadData(); }

module.exports = { ready, playbook, validated, mockSignedOff, T, P, S, NOW, ENV, tmpdir, run, git, mkrepo, spool, lines, records, lastLine, readJson, ls };
