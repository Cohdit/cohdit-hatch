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
  'rm', 'curl', 'wget', 'ssh', 'scp', 'nc', 'open', 'osascript', 'eval', 'exec', 'kill', 'chmod', 'chown', 'dd', 'mv', 'security'];
const TRIVIAL = /^\s*(true|:|exit(\s+0)?|echo\b.*|printf\b.*|test\b.*|\[.*\])\s*$/i;
const UNSET = 'node -e "console.error(\'hatch.json has no checks yet: write it with a verify command that runs every check\'); process.exit(1)"';

function file(dir) { return path.join(dir, FILE); }

/** The file as written, or null. */
function read(dir) {
  try { const o = JSON.parse(fs.readFileSync(file(dir), 'utf8')); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch (e) { return null; }
}

/** What is wrong with the file; [] when the setup can count. */
function problems(o) {
  if (!o) return [FILE + ' is missing or is not one JSON object'];
  const out = [];
  const text = (k, need) => {
    const v = o[k];
    if (v === undefined && !need) return;
    if (typeof v !== 'string' || !v.trim()) out.push(FILE + ' needs "' + k + '": one line of text');
    else if (v.length > TEXT_MAX || /[\n\r]/.test(v)) out.push(FILE + ' "' + k + '" is one line, at most ' + TEXT_MAX + ' characters');
  };
  text('stack', true); text('verify', true); text('run', true); text('install', false);
  if (typeof o.verify === 'string' && o.verify.split(/&&|;/).every((p) => TRIVIAL.test(p))) out.push(FILE + ' "verify" runs no checks');
  if (!Array.isArray(o.tools) || !o.tools.length) out.push(FILE + ' needs "tools": the programs you run to build and test, by name');
  else {
    if (o.tools.length > TOOLS_MAX) out.push(FILE + ' "tools" names at most ' + TOOLS_MAX);
    for (const t of o.tools) {
      if (typeof t !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,39}$/.test(t)) out.push(FILE + ' "tools" takes plain program names, no paths: ' + JSON.stringify(t));
      else if (BANNED.includes(t.toLowerCase())) out.push(FILE + ' "tools" cannot name ' + t + ': it is not yours to run');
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

/** The programs the builder may run now: the kept list, and what the file adds (a later thing may need one more;
 *  the reviewer sees the file change). Never a banned one. */
function tools(dir, cfg) {
  const o = read(dir) || {};
  const all = ((cfg && cfg.local && cfg.local.tools) || []).concat(Array.isArray(o.tools) ? o.tools : []);
  return [...new Set(all.filter((t) => typeof t === 'string' && /^[A-Za-z0-9][A-Za-z0-9._+-]{0,39}$/.test(t) && !BANNED.includes(t.toLowerCase())))];
}

module.exports = { FILE, SETUP_TITLE, SETUP_CHECK, BANNED, UNSET, read, problems, clean, isLocal, isSet, verifyFor, tools };
