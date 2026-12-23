'use strict';
/**
 * lib/local.js — an idea that runs on the person's own computer and is never put online: a tool, a helper, an app.
 *
 * No technology is fixed for it. The first thing built is its setup: the builder chooses what suits the problem
 * (judged by stack.json's criteria, reviewed like any change) and writes `hatch.json` at the project's root:
 *
 *   { "stack": "<what it is built with and why, one line>",
 *     "verify": "<the one command that runs every check>",
 *     "tools": ["<each program the builder may run to build and test, by name>"],
 *     "run": "<what the person types or does to start it>",
 *     "install": "<optional: the command that puts it on this computer for good>" }
 *
 * Custody is by code: while the setup thing is being built the gate runs `verify` from the file; when it is done the
 * script copies the file into .cohdit/config.json (`local`), and from then on the gate runs that copy, so a later
 * change cannot weaken the checks by editing the file. The builder still runs nothing but this script: `build tool
 * <name> …` runs one of the named programs in the project folder, with no shell.
 *
 * What this is and is not. A program the builder may run (a compiler, an interpreter, a package manager) can start
 * any other program, so the list of names is a guard rail against mistakes, not a wall. What the script does hold:
 * the list and the checks come only from a reviewed, committed file once setup is done; a run cannot change Hatch's
 * what Hatch keeps for the idea is put back if a run changed it while it ran; a run is handed none of the person's
 * keys or sign-ins through its environment (files in their home folder stay readable, as for any program they run);
 * nothing is put on the computer for good without the person's yes to the very command shown; and no copy of the
 * project is made online. A program that keeps running after its call ended is outside all of this: only a sandbox
 * from the operating system would hold it, and there is none yet.
 */
const fs = require('fs');
const path = require('path');

const FILE = 'hatch.json';
const SETUP_TITLE = 'It is set up on this computer';
const SETUP_CHECK = 'Run its one check command: every check passes and it says so.';
const TEXT_MAX = 300;
const TOOLS_MAX = 12;
// Never the builder's to run, whatever the file says: the shared copy, the network, the shell, and anything that
// runs another program by name. Committing is the gate's; a shell would undo the one-call rule.
const BANNED = ['git', 'gh', 'vercel', 'sh', 'bash', 'zsh', 'fish', 'dash', 'ksh', 'csh', 'tcsh', 'pwsh', 'powershell', 'cmd', 'sudo', 'doas', 'su', 'env', 'xargs', 'nohup', 'time',
  'rm', 'curl', 'wget', 'ssh', 'scp', 'nc', 'open', 'osascript', 'eval', 'exec', 'kill', 'chmod', 'chown', 'dd', 'mv', 'security',
  'sftp', 'ftp', 'rsync', 'telnet', 'ncat', 'netcat', 'socat', 'nmap', 'aws', 'gcloud', 'az', 'heroku', 'netlify', 'fly', 'firebase', 'wrangler', 'docker', 'kubectl',
  'launchctl', 'crontab', 'at', 'batch', 'defaults', 'systemctl', 'service', 'schtasks', 'reg', 'diskutil', 'shutdown', 'reboot', 'passwd', 'ssh-add', 'ssh-keygen', 'gpg',
  'script', 'expect', 'screen', 'tmux', 'watch', 'timeout', 'nice', 'find', 'tee', 'ln', 'cp', 'install', 'start', 'explorer', 'xdg-open'];
// Never handed to a program the builder starts: the person's keys and sign-ins.
// Only what a build needs is passed on, by name; everything else in the person's environment stays behind.
const ENV_OK = ['PATH', 'Path', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LANGUAGE', 'TERM', 'COLORTERM', 'NO_COLOR', 'FORCE_COLOR', 'TZ', 'TMPDIR', 'TEMP', 'TMP', 'PWD', 'CI',
  'DISPLAY', 'WAYLAND_DISPLAY', 'XAUTHORITY', 'SystemRoot', 'SYSTEMROOT', 'windir', 'ComSpec', 'COMSPEC', 'PATHEXT', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH',
  'ProgramFiles', 'ProgramFiles(x86)', 'ProgramData', 'OS', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'SDKROOT', 'GOPATH', 'GOROOT', 'VIRTUAL_ENV', 'CONDA_PREFIX', 'BUN_INSTALL',
  'SSL_CERT_FILE', 'NODE_EXTRA_CA_CERTS'];
const ENV_OK_SHAPE = /^(LC_[A-Z]+|XDG_(CACHE|DATA|STATE|RUNTIME)_(HOME|DIR)|[A-Z0-9]+_(HOME|ROOT))$/;   // JAVA_HOME, CARGO_HOME, ANDROID_SDK_ROOT …
const ENV_NEVER = /TOKEN|SECRET|PASS|CREDENTIAL|KEY|AUTH|COOKIE|SESSION|AWS|GOOGLE|AZURE|KUBE|DOCKER|NPM_CONFIG/i;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/;   // nothing unseen, nothing that reorders what is shown
const TRIVIAL = /^\s*(true|:|exit(\s+0)?|echo\b.*|printf\b.*|test\b.*|\[.*\])\s*$/i;
const UNSET = 'node -e "console.error(\'hatch.json has no checks yet: write it with a verify command that runs every check\'); process.exit(1)"';

function file(dir) { return path.join(dir, FILE); }

/** The file as written, or null. */
function parse(text) {
  try { const o = JSON.parse(text); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch (e) { return null; }
}
function read(dir) {
  try { return parse(fs.readFileSync(file(dir), 'utf8')); } catch (e) { return null; }
}

/** A name that is never the builder's to run, with or without a program's file ending. */
function banned(t) { return BANNED.includes(String(t).toLowerCase().replace(/\.(exe|cmd|bat|com|ps1|sh)$/, '')); }

/** What is wrong with the file; [] when the setup can count. */
function problems(o) {
  if (!o) return [FILE + ' is missing or is not one JSON object'];
  const out = [];
  const text = (k, need) => {
    const v = o[k];
    if (v === undefined && !need) return;
    if (typeof v !== 'string' || !v.trim()) out.push(FILE + ' needs "' + k + '": one line of text');
    else if (v.length > TEXT_MAX || CONTROL.test(v)) out.push(FILE + ' "' + k + '" is one line, at most ' + TEXT_MAX + ' characters');
  };
  text('stack', true); text('verify', true); text('run', true); text('install', false);
  if (typeof o.verify === 'string' && o.verify.split(/&&|;/).every((p) => TRIVIAL.test(p))) out.push(FILE + ' "verify" runs no checks');
  if (!Array.isArray(o.tools) || !o.tools.length) out.push(FILE + ' needs "tools": the programs you run to build and test, by name');
  else {
    if (o.tools.length > TOOLS_MAX) out.push(FILE + ' "tools" names at most ' + TOOLS_MAX);
    for (const t of o.tools) {
      if (typeof t !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,39}$/.test(t)) out.push(FILE + ' "tools" takes plain program names, no paths: ' + JSON.stringify(t));
      else if (banned(t)) out.push(FILE + ' "tools" cannot name ' + t + ': it is not yours to run');
    }
  }
  return out;
}

/** The checked copy the script keeps: only the known keys. */
function clean(o) {
  const out = { stack: o.stack.trim(), verify: o.verify.trim(), tools: o.tools.slice(), run: o.run.trim() };
  if (o.install) out.install = o.install.trim();
  return out;
}

function isLocal(cfg) { return !!(cfg && cfg.kind === 'local'); }
function isSet(cfg) { return !!(cfg && cfg.local && cfg.local.verify); }

/** The command the gate runs for a local idea: the kept copy once setup is done, the file's own while it is built. */
function verifyFor(dir, cfg) {
  if (isSet(cfg)) return cfg.local.verify;
  const o = read(dir);
  return o && !problems(o).length ? o.verify.trim() : UNSET;
}

function okTool(t) { return typeof t === 'string' && /^[A-Za-z0-9][A-Za-z0-9._+-]{0,39}$/.test(t) && !banned(t); }

/** The programs the builder may run now. Once setup is done, only the kept list: a name added to the file counts
 *  when the thing that added it has passed review and landed (`later`), never before. While the setup thing is
 *  being built there is no kept list yet, so the file's own names. Never a banned one. */
function tools(dir, cfg) {
  const from = isSet(cfg) ? cfg.local.tools : (read(dir) || {}).tools;
  return [...new Set((Array.isArray(from) ? from : []).filter(okTool))].slice(0, TOOLS_MAX);
}

/** The kept copy after a later thing landed: what its reviewed file says, except the checks, which stay as kept. */
function later(kept, o) {
  const c = clean(o);
  c.verify = kept.verify;
  c.tools = [...new Set(kept.tools.concat(c.tools).filter(okTool))].slice(0, TOOLS_MAX);
  return c;
}

/** The environment a program the builder starts is given: the few names a build needs, and nothing else of the person's. */
function env(base, extra) {
  const out = {};
  for (const k of Object.keys(base)) if (ENV_OK.includes(k) || (ENV_OK_SHAPE.test(k) && !ENV_NEVER.test(k))) out[k] = base[k];
  return Object.assign(out, extra || {});
}

/** Run `fn`, then put back what Hatch keeps for a local idea (its kind, its checks, its programs, its install) if the
 *  run changed it. Only those keys: anything else written to the settings meanwhile is left as it is. `back` is true
 *  when something was put back. */
function guarded(cohdit, fn) {
  const f = path.join(cohdit, 'config.json');
  const load = () => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
  const mark = (c) => JSON.stringify(c ? [c.kind, c.local] : null);
  const before = load();
  const out = { back: false };
  try { out.result = fn(); } finally {
    const now = load();
    if (before && mark(now) !== mark(before)) {
      const fixed = Object.assign({}, now || before);
      if (before.kind === undefined) delete fixed.kind; else fixed.kind = before.kind;
      if (before.local === undefined) delete fixed.local; else fixed.local = before.local;
      fs.writeFileSync(f, JSON.stringify(fixed, null, 2) + '\n');
      out.back = true;
    }
  }
  return out;
}

module.exports = { FILE, SETUP_TITLE, SETUP_CHECK, BANNED, UNSET, read, parse, problems, clean, isLocal, isSet, verifyFor, tools, later, env, guarded };
