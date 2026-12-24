#!/usr/bin/env node
'use strict';
/**
 * hatch.js — the one script a skill calls, so one permission covers everything Hatch does.
 *
 *   hatch.js setup                      check this computer, fix what Hatch can itself, say what is left
 *   hatch.js doctor                     the checks only; one `name=state` line each; exit 1 if any needs a person
 *   hatch.js wait <name> [--minutes N]  wait for a capability to appear (default 10); exit 3 on timeout
 *   hatch.js connect github|vercel [--switch]
 *                                       start the sign-in in the background; prints code= and url= to relay.
 *                                       --switch signs the current account out first.
 *   hatch.js level [plain|product|tech] show or set how Hatch talks (~/.cohdit/settings.json)
 *   hatch.js models [<group> <model>]   show or set which model each group of helpers runs on (reviews, runner,
 *                                      builder, tester, advisor, designer; sonnet, opus, haiku, fable, mine, default)
 *   hatch.js idea new <name> [--dir d]  start an idea: folder, draft, registry; begins the dream run. Without --dir: the
 *                                       repository the session is in when it holds no idea yet, else ~/Hatch/<slug>
 *   hatch.js idea set [--dir d] --json <patch|->
 *   hatch.js limits [on|off]             how much of the weekly Claude limit the builds take; on/off puts the recorder in
 *   hatch.js memory [stop-idle]          how close this computer is to running out of memory, what uses it (app servers, idle
 *                                        or in use), what to close; stop-idle stops idle app servers only
 *                                       front of the status line, or takes it out (setup puts it there)
 *   hatch.js idea change [--dir d] --json <patch|->   (agreed idea: add, edit, remove, decisions, out, open_questions, look_from, threats)
 *   hatch.js idea reopen [--dir d]                    (agreed idea: back to the interview, agree again)
 *                                       record what the interview learned; prints the one-line shape so far
 *   hatch.js idea show [--dir d] [--full]
 *                                       the shape so far, or the full read-back (--full)
 *   hatch.js idea agree [--dir d] [--hosting <key>] [--stack a,b]
 *                                       the person said yes: hosting, scope, SPEC; ends the run
 *   hatch.js idea refuse <category> [--dir d]
 *   hatch.js idea terms                 the terms text, for "read me the terms"
 *   hatch.js mock open|show [--dir d]   the mock-up: start (or resume) it, writes the designer's brief (next=designer); show reopens it
 *   hatch.js mock drawn --return <json|->
 *                                       the designer's report: the mock is checked against the list, then opened (next=person)
 *   hatch.js mock change --note <text|-> [--rule <short rule>]
 *                                       the person's change, in their words; the designer draws again. --rule: the same
 *                                       correction as a rule for every screen of every idea, kept on this computer
 *   hatch.js mock rules [--drop N]      the rules kept that way; drop one
 *   hatch.js mock agree                 the person signed it off: committed, recorded; build may start
 *   hatch.js validate open|status|go|wait|anyway|drop [--dir d]
 *                                       the landing page: drawn by the pitcher, put live, sign-ups counted; building
 *                                       waits for 20 in a week (anyway/drop only once the week is over)
 *   hatch.js validate drawn --return <json|->   the pitcher's report: checked, the sign-up added, opened
 *   hatch.js validate change|again --note <text|->   the person's change (again: a new pitch, the week restarts)
 *   hatch.js build open [--dir d | --name n] [--items N|all] [--only bugs|things] [--for <minutes>] [--budget <dollars>] [--retry ITEM-NNN,…]
 *                                       start (or resume) the unattended run: checks, skeleton, GitHub
 *   hatch.js build limits [--item <dollars|off|default>] [--run <dollars|off|default>] [--lanes <n|default>]
 *                                      show or change the cost limits and how many things are built at once
 *                                      (lanes: up to one per 4 GB of this computer's memory, at most 8; only on the person's word)
 *   hatch.js build next                 pick the next thing; writes the maker's brief (item= brief= on stderr)
 *   hatch.js build verify               run the checks (the maker calls this)
 *   hatch.js build commit -m <msg>      the gate: checks, then commit only on pass (the maker's only way)
 *   hatch.js build add <package>        install one package from stack.json (the maker's only way)
 *   hatch.js build built <ITEM> --return <json|->
 *                                       the maker's report: risk, then the lenses (agents= on stderr), the advisor, or the gate
 *   hatch.js build checked <ITEM> --agent <lens> --return <json|->
 *                                       one lens's report; when every lens asked has reported: gate, fix round, or set aside
 *   hatch.js build advised <ITEM> --return <json|->
 *                                       the advisor's answer; the maker carries on with it in its brief
 *   hatch.js build close                end the run: ledger, digest; next=try
 *   hatch.js fix open [--dir d | --name n]
 *                                       pull the app's problem reports onto the list, then set every lens on the whole project
 *   hatch.js fix found <lens> --return <json|->
 *                                       one lens's findings: each must_fix becomes a bug on the list
 *   hatch.js fix close                  end the run: ledger, digest; next=build when bugs are queued
 *   hatch.js fix every <days|off>       how often a fix run is due; `fix due` says whether one is
 *   hatch.js report add --json <report|->
 *                                       a problem someone told you about: {did, expected, saw}; it joins the list as a bug
 *   hatch.js report pull                the live app's reports, onto the list
 *   hatch.js status [--dir d | --name n] [--all]
 *                                       what is left to build and what is waiting on you, from the ledger; --all lists the finished too
 *   hatch.js try start [--dir d | --name n]
 *                                       start the app on this computer, open it, print the checklist
 *   hatch.js try result <which> pass|fail [--note <text|->]
 *                                       one thing's verdict; <which> is its number, id or title
 *   hatch.js try pass                   everything left passes (device checks excepted); ends the try
 *   hatch.js try stop                   end the try as it stands: the app stops, the digest prints
 *   hatch.js share open [--dir d | --name n]
 *                                       the gate (tried? signed in? clean?), the run, the one question
 *   hatch.js share go                   the yes: record it, deploy to production, wait, print the link
 *   hatch.js share wait                 wait again on a deploy still building
 *   hatch.js share later                the no: record it, end the run
 *   hatch.js remember add --json <lesson|->
 *                                       lock one lesson into the bank: {gist, for?, tags?, detail?}; prints its line
 *   hatch.js remember set <L-NNN> --json <patch|->
 *                                       change a lesson; prints its line
 *   hatch.js remember drop <L-NNN>      remove a lesson
 *   hatch.js remember list [--for <reader>]
 *                                       the bank, one line each: what every brief draws on
 *   hatch.js remember show <L-NNN>      the whole lesson
 *   hatch.js leader [--for <reader>] [--expert <slug>]
 *                                       an agent's knowledge as text (ask: all; dream: --for dream): the
 *                                       software leader, or with --expert any agent the person owns
 *   hatch.js experts [--fresh] [--json] the agents this key has, and those it could add (--json: for playbooks)
 *   hatch.js experts offer <slug>       offer one agent for this idea, once ever per idea; prints the offer and link
 *   hatch.js experts link <slug>        a fresh link to add an agent
 *   hatch.js experts ask <slug> --return -
 *                                       one free question (stdin) to an agent the key does not own
 *   hatch.js experts check              after a purchase: an offered agent now owned joins the idea
 *   hatch.js experts use|stop <slug>    this idea uses an owned agent, or stops (never during a build)
 *   hatch.js experts manage             the billing page link
 *   hatch.js allow                      PreToolUse hook: approves Hatch's own calls and edits in its own folders
 *   hatch.js content skill|agent|data <name>
 *                                       the text, from Cohdit with the access key (lib/api.js); an error line
 *                                       for the person and exit 1 when it cannot
 *   hatch.js key set <key>              store the access key on this computer and prove it; prints ok or why not
 *   hatch.js key status                 ok, missing, or the error code; never prints the key
 *
 * stdout is what the person reads (render.js output, verbatim). stderr carries `key=value` hints
 * for the model: next=<capability> · hint=<word> · level=<level>. The model never writes a sentence
 * about state that did not come from stdout.
 *
 * Setup fixes what it can before it looks: it adds Anthropic's design plugin (the mock-up's designer preloads its
 * skill), fetches the GitHub tool into ~/.cohdit/bin when the
 * computer has none (lib/tools.js), fetches the publishing tool through npx, installs the secret
 * guard, and sets a git identity from GitHub once signed in. Its run goes to the machine ledger,
 * ~/.cohdit/ledger/runs/, through the same validation as every other event (docs/CONTRACTS.md
 * § Events). COHDIT_HOME moves ~ for tests. A wait is at most 9 minutes, under Claude Code's limit
 * for one call; the skill repeats it.
 *
 * Exit: 0 ok · 1 something still needs the person · 2 no run · 3 timed out · 5 refused · 11 sign-in did
 * not start · 64 bad call.
 */
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const mk = require('./lib/mock');
const va = require('./lib/validate');
const pu = require('./lib/push');
const lc = require('./lib/local');
const ml = require('./lib/ledger');
const cz = require('./lib/codes');
const doc = require('./lib/doctor');
const lim = require('./lib/limits');
const tools = require('./lib/tools');
const sp = require('./lib/spec');
const bd = require('./lib/build');
const tr = require('./lib/try');
const sh = require('./lib/share');
const ls = require('./lib/lessons');
const ld = require('./lib/leader');
const api = require('./lib/api');
const e2 = require('./lib/e2e');
const ra = require('./lib/realapp');
const mem = require('./lib/memory');
const mt = require('./lib/metrics');
const ct = require('./lib/caught');
const render = require('./render');

const USAGE = fs.readFileSync(__filename, 'utf8').split('/**')[1].split('*/')[0].replace(/^ \* ?/gm, '');
const POLL_MS = 5000;
const WAIT_MAX_MINUTES = 9;
const CONNECT_WAIT_MS = 45000;
const CODE_RE = /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/;
const URL_RE = /https:\/\/[^\s'"]+/;

function hint(k, v) {
  process.stderr.write(k + '=' + v + '\n');
}

function fail(message) {
  process.stderr.write('hatch: ' + message + '\n');
  return 64;
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** A new run id for a ledger: the 4-hex suffix counts that ledger's runs, so file order is run
 *  order even within one second. */
function newRunId(runsDir, now) {
  let seq = ml.listFiles(runsDir, '.jsonl').length + 1, run;
  do { run = now.replace(/[-:]/g, '') + '-' + ml.host() + '-' + (seq++).toString(16).padStart(4, '0'); } while (fs.existsSync(path.join(runsDir, run + '.jsonl')));
  return run;
}

/** Append validated events to a run file. `events` is [[code, fields], …]. */
function appendEvents(cohditDir, run, events) {
  const table = cz.load();
  const recs = events.map(([c, f]) => ({ c, f: cz.coerce(table, c, f), r: run, ts: ml.utcNow() }));
  ml.appendRecords(path.join(cohditDir, 'ledger', 'runs', run + '.jsonl'), recs);
}

function runStart(skill) {
  const f = { skill, plugin: ml.pluginVersion(), host: ml.host(), os: ml.osName() };
  const pricesDate = ml.loadPrices().date;
  if (pricesDate) f.prices = pricesDate;
  return f;
}

/** Write one finished setup run to the machine ledger. Returns the run id. */
function writeSetupRun(results) {
  const table = cz.load();
  const now = ml.utcNow();
  const dir = path.join(doc.cohditHome(), 'ledger', 'runs');
  const run = newRunId(dir, now);
  const start = runStart('setup');
  const recs = [{ c: 'RUN_START', f: cz.coerce(table, 'RUN_START', start), r: run, ts: now }];
  for (const x of results) {
    const f = { name: x.name, state: x.state };
    if (x.who) f.who = x.who;
    recs.push({ c: 'CHECK', f: cz.coerce(table, 'CHECK', f), r: run, ts: ml.utcNow() });
  }
  recs.push({ c: 'RUN_END', f: cz.coerce(table, 'RUN_END', { outcome: 'ok' }), r: run, ts: ml.utcNow() });
  ml.appendRecords(path.join(dir, run + '.jsonl'), recs);
  return run;
}

/** The weekly-limit recorder in front of the status line (lib/limits.js): put there by setup and by every build, so a
 *  computer that updated Hatch without running setup again has it too. Never stops either. */
function ensureLimits() {
  try {
    if (doc.limitsInstalled()) return;
    const r = doc.installLimits();
    if (r === 'added') hint('limits', 'added');   // its own key: `hint` says what comes next
  } catch (e) { /* the build goes on without the measure */ }
}

/** `limits`: where the week stands and what a build takes of it; `on`/`off` add or take out the recorder. */
function cmdLimits(argv) {
  const sub = argv[0] || 'show';
  if (sub === 'on') { const r = doc.installLimits(); process.stdout.write(r === 'unreadable' ? 'Claude Code\'s settings file is not readable JSON; nothing was changed.\n' : 'The weekly limit is recorded from now on.\n'); return r === 'unreadable' ? 1 : 0; }
  if (sub === 'off') { const r = doc.removeLimits(); process.stdout.write(r === 'removed' ? 'Stopped recording the weekly limit; your status line is as it was.\n' : 'It was not being recorded.\n'); return 0; }
  if (sub !== 'show') return fail('limits needs on, off or nothing');
  const rs = lim.readings(), last = lim.latest(rs, Date.now()), r = lim.rate(lim.samples(), lim.readings());
  if (!last) process.stdout.write(doc.limitsInstalled() ? 'No reading yet: it comes with Claude\'s next answer in a window, on a Claude plan.\n' : 'Not recorded. Say "set me up" to add it.\n');
  else process.stdout.write('This week: ' + (last.stale ? '0' : last.week) + '% of your weekly limit used' + (last.week_reset ? ', resets ' + lim.when(last.week_reset, Date.now()) : '') + '.\n');
  if (r) process.stdout.write('Measured over ' + r.n + ' build' + (r.n === 1 ? '' : 's') + ': ' + lim.share(r, 1) + ' of the week for each dollar of work at list prices.\n');
  else if (last) process.stdout.write('A build is measured once it runs with the recorder on.\n');
  return 0;
}

async function cmdSetup() {
  const run = doc.runner();
  const level = doc.ensureSettings();
  // What Hatch fixes itself, before it looks: the GitHub tool (its own copy, no admin, no PATH), the
  // publishing tool (fetched by npx), the secret guard, and a git identity once GitHub is signed in.
  if (!process.env.COHDIT_PROBES && doc.probe('gh', run) !== 'ok') await tools.fetchGh();
  run(doc.VERCEL[0], doc.VERCEL.slice(1).concat(['--version']));
  if (!doc.guardInstalled() && doc.installGuard() === 'taken') hint('hint', 'hookspath_taken');
  // Anthropic's design plugin, for the mock-up's designer: added through Claude Code's own command; it is ready from the
  // next Claude session on. Never blocks setup when it cannot be added.
  if (!process.env.COHDIT_PROBES && !doc.designInstalled() && doc.installDesign()) hint('hint', 'design_added');
  ensureLimits();
  const results = doc.checks(run);
  if (results.some((x) => x.name === 'gh_auth' && x.state === 'ok')) doc.ensureIdentity(run);
  if (results.some((x) => x.name === 'vercel_auth' && x.state === 'ok')) {
    const teams = doc.teams(run);                                  // for dream: a team is offered only when the tool lists one
    if (teams.length) hint('teams', teams.join(','));
  }
  const id = writeSetupRun(results);
  render.main(['digest', '--cohdit', doc.cohditHome(), '--run', id, '--level', level]);
  hint('level', level);
  const nxt = doc.next(results);
  if (nxt) {
    hint('next', nxt);
    return 1;
  }
  return 0;
}

function cmdDoctor() {
  const results = doc.checks();
  for (const x of results) process.stdout.write(x.name + '=' + x.state + '\n');
  return doc.next(results) ? 1 : 0;
}

function cmdWait(argv) {
  const name = argv[0];
  if (!name || !doc.ORDER.includes(name)) return fail('wait needs one of ' + doc.ORDER.join(', '));
  let minutes = WAIT_MAX_MINUTES;
  const mi = argv.indexOf('--minutes');
  if (mi >= 0) minutes = Number(argv[mi + 1]);
  if (!(minutes > 0)) return fail('--minutes needs a number');
  minutes = Math.min(minutes, WAIT_MAX_MINUTES);
  const run = doc.runner();
  const deadline = Date.now() + minutes * 60000;
  for (;;) {
    if (doc.probe(name, run) === 'ok') {
      process.stdout.write(name + '=ok\n');
      return 0;
    }
    if (Date.now() >= deadline || process.env.COHDIT_PROBES) break;   // under test, one pass is the answer
    sleep(POLL_MS);
  }
  process.stdout.write(name + '=waiting\n');
  hint('hint', name === 'node' || name === 'git' || name === 'gh' ? 'restart' : 'again');
  return 3;
}

/** Start a sign-in in the background, wait for it to print its code or URL, relay them, return. The
 *  command itself keeps running until the browser finishes; `wait <name>_auth` watches for that.
 *  --switch signs the current account out first, so the browser can pick another. */
function cmdConnect(argv) {
  const what = argv[0];
  const run = doc.runner();
  let cmd, args, waitFor;
  if (what === 'github') {
    // Workflow changes too: GitHub's default sign-in may not change .github/workflows, and a built app's thing that
    // added its nightly check could never reach the shared copy.
    cmd = doc.gh(); args = ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web', '--scopes', 'workflow']; waitFor = 'gh_auth';
    const results = doc.checks(run).filter((x) => x.name === 'gh_auth');
    if (argv.includes('--switch')) {
      const user = results.length && results[0].who ? ['--user', results[0].who] : [];
      run(cmd, ['auth', 'logout', '--hostname', 'github.com'].concat(user));
    } else if (results.length && results[0].state === 'ok') {
      args = ['auth', 'refresh', '--hostname', 'github.com', '--scopes', 'workflow'];   // signed in already: add what it lacks
    }
  } else if (what === 'vercel') {
    cmd = doc.VERCEL[0]; args = doc.VERCEL.slice(1).concat(['login']); waitFor = 'vercel_auth';
    if (argv.includes('--switch')) run(cmd, doc.VERCEL.slice(1).concat(['logout']));
  } else {
    return fail('connect needs github or vercel');
  }
  const logDir = doc.cohditHome();
  fs.mkdirSync(logDir, { recursive: true });
  const log = path.join(logDir, 'connect-' + what + '.log');
  fs.writeFileSync(log, '');
  if (process.env.COHDIT_PROBES) {                      // tests: the fake runner stands in for the browser
    const r = doc.runner()(cmd, args);
    fs.writeFileSync(log, r.out + r.err);
  } else {
    const fd = fs.openSync(log, 'a');
    const env = Object.assign({}, process.env, { PATH: tools.pathWithExtras() });
    const child = spawn(cmd, args, { detached: true, stdio: ['pipe', fd, fd], env, shell: process.platform === 'win32' && !path.isAbsolute(cmd) });
    child.on('error', (e) => fs.appendFileSync(log, 'hatch: could not start ' + cmd + ': ' + e.message + '\n'));
    child.stdin.end('\n');                               // "Press Enter to open the browser"
    child.unref();
  }
  const deadline = Date.now() + CONNECT_WAIT_MS;
  let text = '';
  for (;;) {
    text = fs.readFileSync(log, 'utf8');
    if (CODE_RE.test(text) || URL_RE.test(text) || /could not start|error|requires/i.test(text)) break;
    if (Date.now() >= deadline || process.env.COHDIT_PROBES) break;
    sleep(1000);
  }
  const code = CODE_RE.exec(text), url = URL_RE.exec(text);
  if (code) process.stdout.write('code=' + code[1] + '\n');
  if (url) process.stdout.write('url=' + url[0] + '\n');
  if (!code && !url) {
    hint('hint', 'signin_not_started');
    hint('log', log);
    return 11;
  }
  hint('wait', waitFor);
  return 0;
}

// --- the idea -----------------------------------------------------------------------------------

function opt(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
}

function hasOpt(argv, name) { return argv.includes(name); }

/** Positional words of argv (everything that is not an option or an option's value). */
function words(argv, valued) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { if (valued.includes(argv[i])) i++; continue; }
    out.push(argv[i]);
  }
  return out;
}

function readPatch(argv) {
  const j = opt(argv, '--json');
  if (j === undefined) throw new sp.Invalid('idea set needs --json <patch> or --json -');
  const text = j === '-' ? fs.readFileSync(0, 'utf8') : j;
  try { return JSON.parse(text); } catch (e) { throw new sp.Invalid('patch is not JSON: ' + e.message); }
}

function showSpec(dir, partial) {
  const level = doc.ensureSettings();
  const args = ['spec', '--cohdit', sp.cohditDir(dir), '--level', level];
  if (partial) args.push('--partial');
  render.main(args);
  const spec = sp.load(dir);
  const local = sp.readLocal(dir);
  local.shown_items = spec.items.map((i) => i.id);
  sp.writeLocal(dir, local);
  const inferred = Object.values(spec.gates).filter((g) => g.source === 'inferred').length + spec.items.filter((i) => i.source === 'inferred').length;
  if (local.dream_run) appendEvents(sp.cohditDir(dir), local.dream_run, [['READBACK', { kind: partial ? 'partial' : 'full', items: spec.items.length, inferred, open: spec.open_questions.length }]]);
  hint('level', level);
}

/** The push toward real users, when this idea has passed a threshold (lib/push.js): one line, last on the screen. */
function nudge(dir) {
  try {
    const spec = sp.load(dir);
    const p = pu.push(spec, pu.facts(spec, bd.allRecords(dir), bd.itemStatus(dir, spec), sp.readLocal(dir)), ml.utcNow());
    if (!p) return;
    process.stdout.write('\n' + p.line + '\n');
    hint('push', p.kind);
  } catch (e) { /* a push is never why a step fails */ }
}

function cmdIdea(argv) {
  const sub = argv[0];
  const rest = argv.slice(1);
  const VALUED = ['--dir', '--json', '--hosting', '--stack', '--team'];
  try {
    if (sub === 'terms') {
      process.stdout.write(sp.terms().text);
      return 0;
    }
    if (sub === 'new') {
      const name = words(rest, VALUED).join(' ');
      if (!name) return fail('idea new needs a name');
      const { dir, slug } = sp.newProject(name, opt(rest, '--dir') || sp.sessionRepo(process.cwd()), (args, cwd) => {
        const r = doc.realRun('git', args, { cwd });
        if (r.code !== 0) throw new sp.Invalid('git init failed: ' + r.err.trim());
      });
      const cd = sp.cohditDir(dir);
      const run = newRunId(path.join(cd, 'ledger', 'runs'), ml.utcNow());
      appendEvents(cd, run, [['RUN_START', runStart('dream')]]);
      sp.writeLocal(dir, { dream_run: run, asked: 0, shown_items: [] });
      hint('dir', dir);
      hint('slug', slug);
      return 0;
    }
    const dir = sp.findProject(opt(rest, '--dir'), process.cwd());
    const cd = sp.cohditDir(dir);
    hint('dir', dir);
    if (sub === 'set') {
      const spec = sp.load(dir);
      const before = new Map((spec.items || []).map((i) => [i.id, JSON.stringify(i)]));
      const asked = sp.applyPatch(spec, readPatch(rest), sp.loadInterview());
      sp.save(dir, spec);
      const local = sp.readLocal(dir);
      // Which things the person's last message made or changed: ids only (lib/caught.js).
      ct.safe(dir, () => ct.touched(dir, null, (spec.items || []).filter((i) => before.get(i.id) !== JSON.stringify(i)).map((i) => i.id)));
      if (asked.length && local.dream_run) {
        appendEvents(cd, local.dream_run, asked.map((g) => ['ASK', { goal: g, n: ++local.asked }]));
        sp.writeLocal(dir, local);
      }
      showSpec(dir, true);
      nudge(dir);
      for (const v of sp.vagueChecks(spec)) hint('vague', v);   // for the interviewer: a check nobody could verify
      return 0;
    }
    if (sub === 'change' || sub === 'reopen') {
      const spec = sp.load(dir);
      const local = sp.readLocal(dir);
      const run = newRunId(path.join(cd, 'ledger', 'runs'), ml.utcNow());
      const events = [['RUN_START', runStart('dream')]];
      if (sub === 'change') {
        const res = sp.applyChange(spec, readPatch(rest), sp.loadInterview(), bd.itemStatus(dir, spec));
        events.push(['DECIDE', { type: 'scope', choice: 'changed', who: 'you' }]);
        events.push(['SPEC', { items: spec.items.length, gates_yes: (spec.rails || []).length, held: spec.open_questions.length }]);
        for (const id of res.added) hint('added', id);
        for (const id of res.edited) hint('edited', id);
        for (const id of res.removed) hint('removed', id);
        hint('next', spec.items.some((i) => i.mock === 'needed') ? 'mock' : 'build');
      } else {
        if (!spec.agreed) throw new sp.Invalid('the idea is not agreed yet; keep going with idea set');
        if (spec.refused) throw new sp.Invalid('refused: ' + spec.refused);
        spec.agreed = false;
        sp.raiseIdFloor(spec, bd.allRecords(dir).map((r) => r.i).filter(Boolean));   // a reshaped list never reuses an id the ledger knows
        events.push(['DECIDE', { type: 'scope', choice: 'reopened', who: 'you' }]);
        hint('next', 'agree');
      }
      events.push(['RUN_END', { outcome: 'ok' }]);
      sp.save(dir, spec);
      appendEvents(cd, run, events);
      sp.writeLocal(dir, Object.assign(local, { dream_run: run, asked: 0, shown_items: [] }));
      showSpec(dir, true);
      nudge(dir);
      return 0;
    }
    if (sub === 'show') {
      showSpec(dir, !hasOpt(rest, '--full'));
      return 0;
    }
    if (sub === 'refuse') {
      const category = words(rest, VALUED)[0];
      const refuse = cz.loadRails().refuse || {};
      if (!refuse[category]) return fail('refuse needs one of ' + Object.keys(refuse).join(', '));
      const spec = sp.load(dir);
      spec.refused = category;
      sp.save(dir, spec);
      const local = sp.readLocal(dir);
      if (local.dream_run) appendEvents(cd, local.dream_run, [['REFUSE', { category }], ['RUN_END', { outcome: 'ok' }]]);
      render.main(['digest', '--cohdit', cd, '--run', local.dream_run, '--level', doc.ensureSettings()]);
      hint('hint', 'refused');
      return 1;
    }
    if (sub === 'agree') {
      const spec = sp.load(dir);
      const problems = sp.agreeProblems(spec);
      const stackParts = (opt(rest, '--stack') || '').split(',').map((x) => x.trim()).filter(Boolean);
      const stack = sp.checkStack(stackParts);
      if (!stack.ok) problems.push('not on my list: ' + stack.off.join(', '));
      const hostingKey = opt(rest, '--hosting');
      const hosting = sp.loadHosting();
      // An idea that runs on the person's own computer and is never put online: no hosting, no fixed technology
      // (lib/local.js). `--mine`: it is for the person alone, so no stranger is asked whether they want it.
      const here = hasOpt(rest, '--local') || spec.local === true;
      const mine = hasOpt(rest, '--mine') || spec.mine === true;
      if (here && (hostingKey || stackParts.length)) problems.push('an idea that runs on this computer has no hosting and no chosen stack');
      if (hostingKey && !hosting.options[hostingKey]) problems.push('hosting must be one of ' + Object.keys(hosting.options).join(', '));
      const team = opt(rest, '--team');                          // the team's slug, from the publishing tool's own list
      if (team !== undefined && !/^[A-Za-z0-9._-]{1,96}$/.test(team)) problems.push('--team needs the team\'s slug');
      if (hostingKey === 'team' && !team) problems.push('team hosting needs --team <slug>');
      if (team && hostingKey !== 'team') problems.push('--team goes with --hosting team');
      if (problems.length) {
        for (const p of problems) hint('problem', p);
        hint('hint', 'not_ready');
        return 1;
      }
      const events = [];
      const hKey = here ? 'this_computer' : hostingKey || hosting.recommended || 'own_free';
      if (here) spec.local = true;
      if (mine) spec.mine = true;
      events.push(['DECIDE', { type: 'hosting', choice: hKey, who: hostingKey || here ? 'you' : 'hatch' }]);
      spec.decisions = spec.decisions.filter((d) => d.type !== 'hosting' && d.type !== 'terms');
      spec.decisions.push({ type: 'hosting', choice: hKey, who: hostingKey || here ? 'you' : 'hatch' });
      for (const part of stackParts) {
        events.push(['DECIDE', { type: 'stack', choice: part, who: 'you' }]);
        spec.decisions.push({ type: 'stack', choice: part, who: 'you' });
      }
      events.push(['DECIDE', { type: 'scope', choice: 'agreed', who: 'you' }]);
      spec.rails = sp.railsFor(spec);
      spec.agreed = true;
      const testFirst = !mine && !spec.validate && !(spec.mock && spec.mock.agreed) && !builtBefore(dir);   // a new idea proves people want it first
      if (testFirst) spec.validate = { goal: va.GOAL, days: va.DAYS };
      events.push(['SPEC', { items: spec.items.length, gates_yes: spec.rails.length, held: spec.open_questions.length }]);
      events.push(['RUN_END', { outcome: 'ok' }]);
      sp.save(dir, spec);
      const cfg = ml.readJson(path.join(cd, 'config.json'), { v: 1 });
      cfg.hosting = Object.assign({}, (hosting.options[hKey] || {}).config || {}, team ? { scope: team } : {});
      if (here) cfg.kind = 'local'; else delete cfg.kind;
      fs.writeFileSync(path.join(cd, 'config.json'), JSON.stringify(cfg, null, 2) + '\n');
      const local = sp.readLocal(dir);
      if (local.dream_run) appendEvents(cd, local.dream_run, events);
      render.main(['digest', '--cohdit', cd, '--run', local.dream_run, '--level', doc.ensureSettings()]);
      hint('next', va.locked(spec) ? 'validate' : 'build');
      return 0;
    }
    return fail('idea needs one of new, set, change, reopen, show, agree, refuse, terms');
  } catch (e) {
    if (e instanceof sp.Invalid) {
      process.stderr.write('hatch: ' + e.message + '\n');
      hint('hint', e.message.startsWith('two_ideas') ? 'two_ideas' : 'invalid');
      return 64;
    }
    throw e;
  }
}

// --- the mock-up ----------------------------------------------------------------------------------

/** Has this idea been built from before? An idea that was, before mock-ups existed, is never stopped for one. */
function builtBefore(dir) {
  return bd.allRecords(dir).some((r) => r.c === 'PICK' || r.c === 'DONE');
}

/** A mock-up is owed: before the first build of an idea, and for the things a later, bigger change sent to be drawn. */
function mockNeeded(dir, spec) {
  if ((spec.items || []).some((i) => i.mock === 'needed')) return true;
  if (spec.local) return false;                                  // drawn only when the person asks: many have no screen at all
  return !(spec.mock && spec.mock.agreed) && !builtBefore(dir);
}

function mockUrl(dir) {
  return 'file://' + path.join(mk.root(dir), mk.INDEX).split(path.sep).join('/');
}

/** Hand the drawing to the designer: its brief and its instructions beside the spool. */
function toDesigner(dir, spec, local) {
  // What was already loose in the folder before the designer ran (before the first build, Hatch's own files are not
  // committed yet): only what changes after this, outside mock/, is the designer's and thrown away.
  local.mock_before = bd.dirtyPaths(dir).filter((f) => !f.startsWith(mk.DIR + '/'))
    .map((f) => [f, fs.existsSync(path.join(dir, f)) && fs.statSync(path.join(dir, f)).isFile() ? fs.statSync(path.join(dir, f)).mtimeMs : 0]);
  sp.writeLocal(dir, local);
  fs.writeFileSync(path.join(ml.spoolDir(dir), 'mock-brief.md'), mk.brief(dir, spec, local.mock_notes || [], local.mock_look || null, path.dirname(ml.settingsPath()), local.mock_wordy || null));
  bd.writeRole(dir, 'designer');
  hint('brief', path.join(ml.spoolDir(dir), 'mock-brief.md'));
  hint('roles', ml.spoolDir(dir));
  hintModel(dir, ['designer']);
  hint('next', 'designer');
}

function cmdMock(argv) {
  const sub = argv[0];
  const rest = argv.slice(1);
  const VALUED = ['--dir', '--return', '--note', '--rule', '--drop'];
  try {
    const lookHome = path.dirname(ml.settingsPath());
    if (sub === 'rules') {                                       // what the person has corrected once and for all; no idea needed
      const drop = opt(rest, '--drop');
      if (drop) {
        const gone = mk.dropRule(lookHome, Number(drop));
        process.stdout.write(gone ? 'Dropped: ' + gone.text + '\n' : 'There is no rule ' + drop + '.\n');
        return gone ? 0 : 1;
      }
      const all = mk.rules(lookHome);
      process.stdout.write(all.length ? 'What I keep to on every screen, because you said so:\n' + all.map((r, i) => '  ' + (i + 1) + '. ' + r.text).join('\n') + '\n'
        : 'Nothing yet. When you correct how a screen looks or reads, I keep it for every screen after.\n');
      return 0;
    }
    const dir = sp.findProject(opt(rest, '--dir'), process.cwd());
    const cd = sp.cohditDir(dir);
    const spec = sp.load(dir);
    const local = sp.readLocal(dir);
    hint('dir', dir);
    if (!spec.agreed) { hint('hint', 'not_agreed'); return 1; }
    if (va.locked(spec) && !(spec.mock && spec.mock.agreed)) {     // strangers say they want it before a screen is drawn
      process.stdout.write(validateStop(spec));
      hint('hint', 'validate_needed');
      return 1;
    }
    if (sub === 'open') {
      if (!mockNeeded(dir, spec)) {
        process.stdout.write('The mock-up is signed off. Say "build it" when you\'re ready.\n');
        hint('next', 'build');
        return 0;
      }
      if (!local.mock_run || local.mock_done) {                  // a fresh run; an open one resumes where it was
        const run = newRunId(path.join(cd, 'ledger', 'runs'), ml.utcNow());
        appendEvents(cd, run, [['RUN_START', runStart('mock')], ['MOCK', { state: 'drawing' }]]);
        Object.assign(local, { mock_run: run, mock_done: false, mock_contract: 0, mock_round: 0, mock_drawn: false, mock_notes: [] });
        sp.writeLocal(dir, local);
      }
      if (local.mock_drawn && mk.exists(dir)) {                  // drawn already, waiting on the person
        process.stdout.write('The mock-up is at ' + mockUrl(dir) + '\n');
        hint('next', 'person');
        return 0;
      }
      toDesigner(dir, spec, local);
      return 0;
    }
    if (sub === 'skip' && (!local.mock_run || local.mock_done)) {   // skipped before any drawing began
      local.mock_run = newRunId(path.join(cd, 'ledger', 'runs'), ml.utcNow());
      appendEvents(cd, local.mock_run, [['RUN_START', runStart('mock')]]);
      local.mock_done = false;
      sp.writeLocal(dir, local);
    }
    if (!local.mock_run) return fail('no mock-up started here; call mock open first');
    const run = local.mock_run;
    if (sub === 'drawn') {
      let r;
      try { r = mk.designerReturn(readReturn(rest)); } catch (e) {
        if (!(e instanceof mk.Invalid)) throw e;
        return mockAgain(dir, spec, local, e.message);
      }
      const before = new Map(local.mock_before || []);
      const mtime = (f) => (fs.existsSync(path.join(dir, f)) && fs.statSync(path.join(dir, f)).isFile() ? fs.statSync(path.join(dir, f)).mtimeMs : 0);
      const stray = bd.dirtyPaths(dir).filter((f) => !f.startsWith(mk.DIR + '/') && (!before.has(f) || before.get(f) !== mtime(f)));
      if (stray.length) {                                        // the designer writes only the mock: anything else goes
        for (const f of stray) {                                 // a new file goes; a changed one goes back to what it was
          if (before.has(f) || bd.git(['ls-files', '--error-unmatch', '--', f], dir, false) !== null) bd.git(['checkout', '-q', 'HEAD', '--', f], dir, false);
          else fs.rmSync(path.join(dir, f), { force: true, recursive: true });
        }
        return mockAgain(dir, spec, local, 'write only under ' + mk.DIR + '/; these were thrown away: ' + stray.slice(0, 8).join(', '));
      }
      const problems = mk.problems(dir, spec);
      if (problems.length) return mockAgain(dir, spec, local, problems.join('; '));
      // Too many words: back to the designer, before the person sees it. A few goes only; after that it is shown as
      // it is, and the count is on the record. Words never cost the person a mock-up.
      const wordy = mk.wordy(dir, spec);
      if (wordy.length && (local.mock_word_asks || 0) < mk.WORD_ASKS) {
        local.mock_word_asks = (local.mock_word_asks || 0) + 1;
        local.mock_wordy = wordy;
        process.stderr.write('hatch: the mock-up says too much in ' + wordy.length + ' place(s); it goes back to the designer\n');
        toDesigner(dir, spec, local);
        hint('hint', 'say_less');
        return 0;
      }
      local.mock_wordy = null;
      local.mock_word_asks = 0;
      local.mock_look = r.look;
      local.mock_drawn = true;
      local.mock_contract = 0;
      local.mock_round = (local.mock_round || 0) + 1;
      sp.writeLocal(dir, local);
      appendEvents(cd, run, [['MOCK', Object.assign({ state: 'drawn', screens: mk.screens(dir).length, round: local.mock_round }, wordy.length ? { wordy: wordy.length } : {})]]);
      if (!process.env.COHDIT_PROBES) tools.openUrl(mockUrl(dir));
      process.stdout.write(r.look + '\n\nThe mock-up is open in your browser: ' + mockUrl(dir) + '\n'
        + 'Click through every screen. This is what you will get. Tell me anything to change, or say "that\'s it" to sign it off.\n');
      nudge(dir);
      hint('next', 'person');
      return 0;
    }
    if (sub === 'show') {
      if (!mk.exists(dir)) { hint('next', 'designer'); return fail('nothing drawn yet'); }
      if (!process.env.COHDIT_PROBES) tools.openUrl(mockUrl(dir));
      process.stdout.write('The mock-up is at ' + mockUrl(dir) + '\n');
      hint('next', 'person');
      return 0;
    }
    if (sub === 'change') {
      const n = opt(rest, '--note');
      const note = (n === '-' ? fs.readFileSync(0, 'utf8') : String(n || '')).replace(/\s+/g, ' ').trim();
      if (!note) return fail('change needs --note <what to change, in their words>');
      local.mock_notes = (local.mock_notes || []).concat([note.slice(0, 1500)]);
      // A correction about how every screen should look or read is kept for good, for this idea and every later one.
      const rule = opt(rest, '--rule');
      if (rule && String(rule).trim() && mk.addRule(lookHome, rule, spec.slug, ml.utcNow()).added) hint('hint', 'rule_kept');
      local.mock_drawn = false;
      sp.writeLocal(dir, local);
      appendEvents(cd, run, [['MOCK', { state: 'changed' }]]);
      toDesigner(dir, spec, local);
      return 0;
    }
    if (sub === 'agree') {
      if (!local.mock_drawn || !mk.exists(dir)) { hint('hint', 'not_drawn'); return fail('there is no drawn mock-up to sign off'); }
      const problems = mk.problems(dir, spec);
      if (problems.length) { hint('hint', 'not_drawn'); return fail(problems.join('; ')); }
      // Before the first build the folder has no commit yet: the skeleton's first commit takes the mock-up with everything
      // else. After it, the mock-up is committed on its own, so the build's check for a clean folder still passes.
      if (bd.fullSha(dir, 'HEAD') !== null) {
        bd.git(['add', '--', mk.DIR], dir);
        if ((bd.git(['diff', '--cached', '--name-only'], dir, false) || '').trim()) bd.git(['commit', '-q', '-m', 'Hatch: the signed-off mock-up'], dir);
      }
      for (const i of spec.items) if (i.mock === 'needed') i.mock = 'agreed';
      spec.mock = { agreed: ml.utcNow(), screens: mk.screens(dir).length, look: local.mock_look || (spec.mock && spec.mock.look) || '' };
      sp.save(dir, spec);
      appendEvents(cd, run, [['MOCK', { state: 'agreed', screens: spec.mock.screens }], ['DECIDE', { type: 'design', choice: 'mock', who: 'you' }], ['RUN_END', { outcome: 'ok' }]]);
      local.mock_done = true;
      sp.writeLocal(dir, local);
      hint('next', 'build');
      return 0;
    }
    if (sub === 'skip') {                                        // a later change only: the first mock-up of an idea is never skipped
      const owed = (spec.items || []).filter((i) => i.mock === 'needed');
      if (!owed.length || !((spec.mock && spec.mock.agreed) || builtBefore(dir))) { hint('hint', 'no_skip'); return fail('only the mock-up of a later change can be skipped'); }
      for (const i of owed) i.mock = 'skipped';
      sp.save(dir, spec);
      bd.git(['checkout', '-q', '--', mk.DIR], dir, false);        // a half-drawn change to a signed-off mock goes back
      bd.git(['clean', '-qfd', '--', mk.DIR], dir, false);
      appendEvents(cd, run, [['DECIDE', { type: 'design', choice: 'mock_skipped', who: 'you' }], ['RUN_END', { outcome: 'ok' }]]);
      local.mock_done = true;
      sp.writeLocal(dir, local);
      hint('next', 'build');
      return 0;
    }
    return fail('mock needs one of open, drawn, show, change, agree, skip');
  } catch (e) {
    if (e instanceof sp.Invalid) {
      process.stderr.write('hatch: ' + e.message + '\n');
      hint('hint', 'invalid');
      return 64;
    }
    throw e;
  }
}

/** A mock the script will not show: the designer is asked once more with why; a second time the person is told. */
function mockAgain(dir, spec, local, why) {
  local.mock_contract = (local.mock_contract || 0) + 1;
  sp.writeLocal(dir, local);
  process.stderr.write('hatch: ' + why + '\n');
  if (local.mock_contract < 2) { hint('hint', 'reask'); return 64; }
  local.mock_contract = 0;
  sp.writeLocal(dir, local);
  process.stdout.write('I couldn\'t get the mock-up right this time. Say "show me the mock-up" to have another go.\n');
  hint('hint', 'mock_failed');
  hint('next', 'none');
  return 1;
}

// --- the build ----------------------------------------------------------------------------------

/** Print rendered lines for records just written, at the level; tech reads the product sentences
 *  (key=value is the events view). The spool is read too: a live run's records are not flushed yet. */
function say(dir, recs, lvl) {
  const c = new render.Ctx({ level: lvl, cohdit: sp.cohditDir(dir), spool: bd.spoolFile(dir) });
  for (const r of recs) {
    const line = c.line(r, lvl === 'tech' ? 'product' : lvl, c.runs.get(r.r) || [r]);
    if (line) process.stdout.write(line + '\n');
  }
}

function sayWord(dir, lvl, key) {
  const w = render.WORDS[lvl === 'tech' ? 'product' : lvl];
  process.stdout.write(w[key] + '\n');
}

/** The project a build phrase means: --dir; --name (this computer's ideas, else the person's GitHub
 *  account); else the usual search. */
function buildDir(rest) {
  const name = opt(rest, '--name');
  if (name) {
    const want = name.trim().toLowerCase();
    const hit = sp.registry().projects.filter((p) => fs.existsSync(sp.specPath(p.path)))
      .find((p) => p.name.toLowerCase() === want || p.slug === want || sp.slugify(name) === p.slug);
    if (hit) return hit.path;
    const fetched = bd.fetchIdea(name, doc.runner());
    if (fetched) { hint('hint', 'fetched'); return fetched; }
    throw new sp.Invalid('no idea called "' + name + '" here or in your GitHub account');
  }
  const dir = sp.findProject(opt(rest, '--dir'), process.cwd());
  // A folder inside a project is not a project: settings written there would stand in for the reviewed ones.
  const top = bd.git(['rev-parse', '--show-toplevel'], dir, false);
  if (top && realPath(top.trim()) !== realPath(dir)) throw new sp.Invalid('that folder is part of another project, not an idea of its own');
  return dir;
}

function needRun(dir) {
  const cur = bd.active(dir);
  if (!cur || cur.skill !== 'build') throw new bd.Invalid('no build run here; call build open first');
  return cur;
}

function readReturn(rest) {
  const r = opt(rest, '--return');
  if (r === undefined) throw new bd.Invalid('needs --return <json> or --return -');
  return r === '-' ? fs.readFileSync(0, 'utf8') : r;
}

function stopRun(dir, cur, cause, lvl, extra) {
  const recs = bd.emit(dir, cur.run, [['STOP', Object.assign({ cause }, extra || {})]]);
  cur.stop = cause;
  bd.saveActive(dir, cur);
  say(dir, recs, lvl);
  hint('next', 'close');
}

const land = bd.land;

// --- which model each helper runs on -----------------------------------------------------------------
// The reviews and the runner default to Sonnet (their frontmatter); the builder, tester, advisor and designer follow the
// person's own model. A helper set to inherit takes its parent's model, and the runner is a parent, so every dispatch
// names its model outright from the session's (`build open --model`). The person may move any group (`hatch.js models`).
const MODEL_ALIASES = ['sonnet', 'opus', 'haiku', 'fable'];
const MODEL_ROLES = { reviews: ['checker', 'lens-security', 'lens-privacy', 'lens-cost', 'lens-compliance'], runner: ['runner'],
  builder: ['maker'], tester: ['tester'], advisor: ['advisor'], designer: ['designer', 'pitcher'] };
const roleOf = (agent) => Object.keys(MODEL_ROLES).find((r) => MODEL_ROLES[r].includes(agent)) || null;
function sessionModel(dir) {
  try {
    const v = fs.readFileSync(path.join(ml.spoolDir(dir), 'session-model'), 'utf8').trim();
    return MODEL_ALIASES.includes(v) ? v : null;
  } catch (e) { return null; }
}
/** The alias to pass when dispatching `agent`, or null to leave it on its own model. */
function modelFor(dir, agent) {
  const set = (ml.userSettings().models || {})[roleOf(agent)];
  const mine = sessionModel(dir);
  if (set === 'mine') return mine;
  if (MODEL_ALIASES.includes(set)) return set;
  return bd.agentModel(agent) === 'inherit' ? mine : null;
}
/** What a DISPATCH record says the agent ran on. */
const dispModel = (dir, agent) => modelFor(dir, agent) || bd.agentModel(agent);
/** Tell the dispatcher the model for these agents (one group), when it must name one. */
function hintModel(dir, agents) {
  const m = modelFor(dir, agents[0]);
  if (m) hint('model', m);
}

/** A cost limit is on when it is a positive number; the person may switch one off (`build limits`), stored as null. */
const capOn = (v) => typeof v === 'number' && v > 0;

/** What one thing has cost at list prices in its latest attempt (since its last PICK, over every run): a thing the
 *  person sends back to be built again starts a fresh allowance. null when a model has no known price. */
function spentOn(dir, home, item) {
  const prices = ml.loadPrices();
  let usd = 0;
  for (const r of bd.allRecords(home)) {                        // ledger then spool, in the order things happened
    if (r.i === item && r.c === 'PICK') { usd = 0; continue; }
    if (r.c !== 'USAGE' || r.i !== item || !r.f || !r.f.models) continue;
    const c = ml.usageCost(r.f.models, prices);
    if (c === null) return null;
    usd += c;
  }
  return usd;
}

/** Mid-thing: the maker's spend so far (usage.js records it at each verify and commit) against the limit for one
 *  thing. Over it, the checks refuse and the maker is told to stop; the gate still takes a commit, so work that passes
 *  is kept rather than thrown away. A report that is not done then sets the thing aside with reason budget. True when over. */
function overLimit(dir, cur, cfg, item) {
  const o = item && cur.open[item];
  if (!o || o.phase !== 'maker' || !capOn(cfg.caps.usd_per_item)) return false;
  const cost = spentOn(dir, bd.homeDir(dir, cur), item);
  if (o.over || (cost !== null && cost >= cfg.caps.usd_per_item)) {
    if (!o.over) { o.over = true; bd.saveActive(dir, cur); }
    process.stdout.write('This thing has reached the cost limit for one thing (about ' + cfg.caps.usd_per_item + ' dollars at list prices). '
      + 'Stop building and change nothing more. If what you have is finished, run build commit once now (it is still allowed, and keeps the work) and report done. '
      + 'Otherwise return your report now: verdict blocked, reason budget, and in text what is done and what is left.\n');
    hint('hint', 'budget');
    return true;
  }
  return false;
}

/** `build limits [--item <dollars|off>] [--run <dollars|off>]`: show or change the project's cost limits, only on the
 *  person's word. `off` removes a limit; `default` puts it back. Written to .cohdit/config.json. */
function buildLimits(dir, rest) {
  const file = path.join(sp.cohditDir(dir), 'config.json');
  const raw = ml.readJson(file, { v: 1 });
  const KEYS = { '--item': 'usd_per_item', '--run': 'usd_per_run' };
  let changed = false;
  const caps = Object.assign({}, bd.readCfg(dir).caps);
  for (const flag of Object.keys(KEYS)) {
    const v = opt(rest, flag);
    if (v === undefined || v === null) continue;
    const k = KEYS[flag];
    if (v === 'off') caps[k] = null;
    else if (v === 'default') caps[k] = bd.DEFAULT_CAPS[k];
    else if (/^[1-9]\d{0,3}$/.test(String(v))) caps[k] = Number(v);
    else return fail(flag + ' takes whole dollars from 1, off, or default');
    changed = true;
  }
  const max = bd.lanesMax();
  const lanes = opt(rest, '--lanes');                            // things built at once: up to what this computer's memory carries
  let lanesChanged = false;
  if (lanes !== undefined && lanes !== null) {
    if (lanes === 'default') caps.lanes = bd.DEFAULT_CAPS.lanes;
    else if (/^[1-9]\d?$/.test(String(lanes)) && Number(lanes) <= max) caps.lanes = Number(lanes);
    else if (/^[1-9]\d?$/.test(String(lanes))) {
      process.stdout.write('This computer has ' + bd.memGb() + ' GB of memory, enough to build ' + max + (max === 1 ? ' thing' : ' things') + ' at once (each needs about '
        + bd.GB_PER_LANE + ' GB). Nothing changed.\n');
      hint('dir', dir);
      return 0;
    } else return fail('--lanes takes a whole number from 1 to ' + max + ', or default');
    lanesChanged = true;
  }
  if (changed || lanesChanged) {
    raw.caps = Object.assign({}, raw.caps || {});
    if (changed) {
      for (const k of bd.USD_CAPS) raw.caps[k] = caps[k];
      raw.caps_set = bd.USD_CAPS.some((k) => caps[k] !== bd.DEFAULT_CAPS[k]);   // back to both defaults: follow future defaults again
      if (!raw.caps_set) { for (const k of bd.USD_CAPS) delete raw.caps[k]; delete raw.caps_set; }
    }
    if (lanesChanged) raw.caps.lanes = caps.lanes;
    if (!Object.keys(raw.caps).length) delete raw.caps;
    bd.saveCfg(dir, raw);
  }
  const show = (v) => (capOn(v) ? 'about ' + v + ' dollars at list prices' : 'none');
  const atOnce = Math.max(1, Math.min(max, Number(caps.lanes) || 1));
  process.stdout.write((changed || lanesChanged ? 'Changed. ' : '') + 'Cost limits for ' + (raw.name || 'this idea') + ': each thing ' + show(caps.usd_per_item)
    + '; each run ' + show(caps.usd_per_run) + '. Built at once: up to ' + atOnce + ' (this computer can take ' + max + ').\n');
  hint('dir', dir);
  return 0;
}

/** Why a thing may be set aside and still go back on the list without asking the person: nothing in it waits on them.
 *  Not `env`: something on this computer is in the way (a missing setting, a table to make) until the person acts,
 *  and a fresh builder meets the same wall. They say "try it again" once it is fixed. */
const AUTO_RETRY = ['budget', 'other', 'dependency'];
/** A thing set aside because its change clashed with another lane's: nothing is wrong with it, and the other work has landed since. */
const CLASHED = /conflicts with this one/;

/** Whether something that could unstick `it` has happened since `ts`: the person changed the idea (an answer, an edit),
 *  or a thing it waits on was finished. */
function changedSince(dir, it, all, block) {
  if (block.f.spec) { if (block.f.spec !== specMark(dir)) return true; } else {   // a stop from before 0.0.51: the file's time
    let mt = 0;
    try { mt = fs.statSync(sp.specPath(dir)).mtimeMs; } catch (e) { /* no idea file */ }
    if (mt > Date.parse(block.ts) + 1000) return true;
  }
  const deps = new Set(it.depends || []);
  return all.some((r) => r.c === 'DONE' && deps.has(r.i) && r.ts > block.ts);
}

/** A mark of the idea as it stands, kept with each stop, so a later answer or edit is told from no change at all. */
function specMark(dir) {
  try { return ml.blobId(fs.readFileSync(sp.specPath(dir), 'utf8')).slice(0, 12); } catch (e) { return null; }
}

/** Still stuck: a thing that waits on the person's decision, or stopped twice running for the same reason, stays aside
 *  until something changes. A fresh builder would meet the same wall and spend a lane on it (a built app's run picked
 *  one such thing up seven times, each time to say "same blocker as last time"). */
function stillStuck(dir, it, all) {
  const blocks = all.filter((r) => r.c === 'BLOCKED' && r.i === it.id).sort((x, y) => (x.ts < y.ts ? -1 : 1));
  const last = blocks.pop(), prev = blocks.pop();
  if (!last) return false;
  if (changedSince(dir, it, all, last)) return false;
  if (last.f.reason === 'ambiguous') return true;
  return !!(prev && prev.f.reason === last.f.reason);
}

/** Is everything that is left waiting on the person? True when nothing is ready to pick, no other computer is
 *  building, and every thing set aside is still stuck (a question for them, or stopped twice the same way with nothing
 *  changed since). A run opened then finds nothing and closes (19 of 54 measured runs finished nothing), and they are
 *  no nearer knowing what to do. False when nothing is set aside at all: a finished list opens as it always did. */
function allWaiting(dir, spec, want) {
  const st = bd.itemStatus(dir, spec);
  if (bd.candidates(dir, spec, st).some((i) => bd.wanted(want, i))) return false;
  if (spec.items.some((i) => st.get(i.id) === 'building')) return false;
  const aside = spec.items.filter((i) => st.get(i.id) === 'blocked');
  if (!aside.length) return false;
  const all = bd.allRecords(dir);
  return aside.every((it) => stillStuck(dir, it, all));
}

/** "Build all" means all: each thing set aside for a reason a fresh attempt may get past goes back on the list, with
 *  what stopped it. A question for the person, a refusal or a disputed test stays set aside. Returns the ids. */
function retryAll(dir, cur, spec, lvl) {
  const st = bd.itemStatus(dir, spec), all = bd.allRecords(dir), back = [];
  for (const it of spec.items) {
    if (st.get(it.id) !== 'blocked') continue;
    const last = all.filter((r) => r.c === 'BLOCKED' && r.i === it.id).sort((x, y) => (x.ts < y.ts ? -1 : 1)).pop();
    if (!last || !AUTO_RETRY.includes(last.f.reason) || stillStuck(dir, it, all)) continue;
    const why = (last.f.blob && ml.readBlob(sp.cohditDir(dir), last.f.blob, dir)) || 'it was set aside';
    if (/^test:/i.test(String(why).replace(/^[^:]*:\s*/, ''))) continue;
    bd.emit(dir, cur.run, [['TRY_RESULT', { result: 'fail', blob: bd.blob(dir, bd.TRIED_AGAIN + String(why).trim().slice(0, 1500)) }, it.id]]);
    back.push(it);
  }
  if (back.length) hint('retried', back.map((i) => i.id).join(','));
  return back;
}

/** What one finished thing of this idea has cost, from its own history: the median of its done things' last attempts,
 *  or null before any is done. */
function typicalCost(dir, spec) {
  const st = bd.itemStatus(dir, spec);
  const costs = spec.items.filter((i) => ['done', 'tried'].includes(st.get(i.id))).map((i) => spentOn(dir, dir, i.id)).filter((c) => c !== null && c > 0).sort((a, b) => a - b);
  if (!costs.length) return null;
  return costs[Math.floor(costs.length / 2)];
}

/** On a Claude plan with builds measured: what the things left take of the weekly limit, against what is left of it.
 *  Null without a measure, and the dollar line is said instead. */
function weekLine(each, n) {
  const r = lim.rate(lim.samples(), lim.readings()), last = lim.latest(lim.readings(), Date.now());
  if (!r || !last || each === null) return null;
  const left = last.stale ? 100 : Math.max(0, 100 - last.week);
  const total = lim.share(r, each * n);
  const over = r.mid * each * n > left;
  return '- Building all ' + n + ' thing' + (n === 1 ? '' : 's') + ' left takes ' + total + ' of your weekly Claude limit (' + lim.share(r, each) + ' a thing so far). '
    + 'You have ' + left + '% of this week left' + (last.week_reset ? ', and it resets ' + lim.when(last.week_reset, Date.now()) : '') + '.'
    + (over ? ' It will not all fit: Claude pauses the build when the week runs out, and it carries on after the reset.' : '');
}

/** Said once when the person asks for everything, before they walk away: how much is left, what it may cost, what could
 *  stop it, and what it needs from them. It asks nothing; the build starts straight after. */
function beforeYouGo(dir, spec, cfg, back) {
  const st = bd.itemStatus(dir, spec);
  const left = spec.items.filter((i) => ['queued', 'building'].includes(st.get(i.id)));
  const device = left.filter((i) => i.device), build = left.filter((i) => !i.device);
  const held = spec.items.filter((i) => st.get(i.id) === 'blocked');
  const each = typicalCost(dir, spec), lim = cfg.caps.usd_per_item;
  const $ = (n) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);
  const out = ['Before you go:'];
  if (!build.length) out.push('- Nothing is left to build.');
  else if (weekLine(each, build.length)) out.push(weekLine(each, build.length));
  else {
    out.push('- Building all ' + build.length + ' thing' + (build.length === 1 ? '' : 's') + ' left'
      + (each !== null ? ', at about ' + $(each) + ' dollars each so far: about ' + $(each * build.length) + ' dollars in all at list prices.' : ', usually 2 to 5 dollars each at list prices.'));
  }
  if (back.length) out.push('- Going back on the list, with what stopped them: ' + back.map((i) => i.title).join('; ') + '.');
  if (!capOn(lim)) out.push('- No cost limit for one thing: each one runs until it is done or stuck.');
  else if (each !== null && each >= lim * 0.6) out.push('- Your things cost about ' + $(each) + ' dollars each, close to the limit of ' + lim + ' for one thing. Say "raise the cost limit to ' + Math.ceil(each * 3 / 5) * 5 + ' dollars" now if you are going away.');
  else out.push('- One thing stops at about ' + lim + ' dollars and the rest carry on; say "raise the cost limit" to change it.');
  if (held.length) out.push('- Waiting on your answer, so not built: ' + held.map((i) => i.title).join('; ') + '. Say "status" to see why.');
  if (device.length) out.push('- Checked on a device when you try it, not now: ' + device.length + '.');
  out.push('- Keep this computer awake, plugged in and this window open. If Claude pauses you for its usage limit, tick auto-continue.');
  return out.join('\n') + '\n\n';
}

/** The second pass: each thing set aside for a reason a fresh builder may get past goes back on the list, once
 *  (caps.restarts), unless it has already cost the limit for one thing. Returns how many went back. */
const RETRIABLE = ['other'];   // not env: see AUTO_RETRY
function secondPass(dir, home, cur, spec, status, cfg, lvl) {
  const all = bd.allRecords(home);
  let n = 0;
  for (const it of spec.items) {
    if (status.get(it.id) !== 'blocked') continue;
    const mine = all.filter((r) => r.i === it.id);
    const last = mine.filter((r) => r.c === 'BLOCKED').sort((x, y) => (x.ts < y.ts ? -1 : 1)).pop();
    const why = (last && last.f.blob && ml.readBlob(sp.cohditDir(home), last.f.blob, home)) || 'it was set aside';
    const clashed = last && last.f.reason === 'dependency' && CLASHED.test(why);
    if (!last || !(RETRIABLE.includes(last.f.reason) || clashed || (last.f.reason === 'budget' && cur.want && cur.want.items === null))) continue;
    if (mine.filter((r) => r.c === 'ROUND' && r.f.cause === 'restart').length >= cfg.caps.restarts) continue;
    const cost = spentOn(dir, home, it.id);                    // a cost stop's restart is a fresh attempt with its own allowance
    if (last.f.reason !== 'budget' && cost !== null && capOn(cfg.caps.usd_per_item) && cost >= cfg.caps.usd_per_item) continue;
    const recs = bd.emit(dir, cur.run, [['ROUND', { cause: 'restart' }, it.id],
      ['TRY_RESULT', { result: 'fail', blob: bd.blob(dir, bd.TRIED_AGAIN + String(why).trim().slice(0, 1500)) }, it.id]]);
    say(dir, recs.filter((r) => r.c === 'ROUND'), lvl);
    n += 1;
  }
  return n;
}

/** An item is finished without a merge: set aside or refused. */
function setAside(dir, cur, item, lvl, recs) {
  const o = cur.open[item];
  const size = ct.safe(dir, () => ct.sizeOf(bd.git(['diff', '--shortstat', o.base + '..' + o.branch], dir, false)), {});
  e2.drop(dir, item);                                            // its browser test is written again if it is tried again
  const kept = bd.keepWork(dir, o);                              // committed work is kept, never deleted
  if (kept) hint('kept', kept);
  bd.releaseClaim(dir, o.branch);
  const written = bd.emit(dir, cur.run, recs);
  ct.safe(dir, () => { ct.itemSum(dir, cur.run, item, 'set_aside', size || {}, Object.keys(bd.loadLenses()), o.rounds); ct.closed(dir, cur.run, item, false, o.rounds); });
  delete cur.open[item];
  bd.saveActive(dir, cur);
  bd.resetTree(dir);                                             // the maker's half work never reaches the next thing
  bd.toMain(dir);
  bd.git(['branch', '-q', '-D', o.branch], dir, false);
  land(dir, cur, 'Hatch: ' + item + ' set aside');
  say(dir, written.filter((r) => ['BLOCKED', 'REFUSE', 'STOP'].includes(r.c)), lvl);
}

function blocked(dir, cur, item, lvl, reason, text, lead) {
  try { bd.noteSetAside(dir, sp.load(dir), item, reason, text); } catch (e) { /* a lesson never stops a run */ }
  const f = { reason, blob: bd.blob(dir, text) };
  const mark = specMark(dir);
  if (mark) f.spec = mark;
  setAside(dir, cur, item, lvl, (lead || []).concat([['BLOCKED', f, item]]));
  hint('next', 'next');
  return 0;
}

/** The checks, then the coverage the test run wrote against the project's floor: under it, the checks
 *  failed, and the maker is told which test to add. */
function verifyNow(dir, cur, cfg, lvl, quiet, once, real) {
  const item = Object.keys(cur.open)[0] || null;
  const t0 = Date.now();
  const env = Object.assign({}, process.env, { PATH: tools.pathWithExtras(), CI: '1' });
  // A local idea's setup is not done until its file says how it is checked (lib/local.js): the builder reads why.
  const unset = lc.isLocal(cfg) && !lc.isSet(cfg) ? lc.problems(lc.read(dir)) : [];
  if (lc.isLocal(cfg) && !lc.isSet(cfg) && (bd.git(['check-ignore', lc.FILE], dir, false) || '').trim()) unset.push(lc.FILE + ' is ignored by git: it must be committed with the setup');
  const checks = () => spawnSync(cfg.verify, { cwd: dir, shell: true, encoding: 'utf8', timeout: bd.LONG_MS, env: lc.isLocal(cfg) ? lc.env(env) : env });
  // A local idea's checks are the builder's own programs: they get none of the person's keys, and cannot rewrite Hatch's settings.
  // Nor move a branch, nor touch git's own settings and hooks: each is put back, and the checks count as failed.
  let r;
  if (unset.length) r = { status: 1, stdout: unset.join('\n'), stderr: '' };
  else if (!lc.isLocal(cfg)) r = checks();
  else {
    const s = bd.sealed(dir, () => lc.guarded(sp.cohditDir(dir), checks).result, bd.laneMoves(dir, cur));
    r = s.result;
    if (s.moved.length) r = { status: 1, stdout: 'the checks committed or moved a branch (' + s.moved.join(', ') + '); committing is the gate\'s alone. It was put back', stderr: '' };
    else if (s.tampered.length) r = { status: 1, stdout: 'the checks changed git\'s own settings or hooks; they were put back', stderr: '' };
  }
  let rc = r.status === null ? 1 : r.status;
  const dur_s = Math.max(0, Math.round((Date.now() - t0) / 1000));
  let tail = ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-60).join('\n');
  const cov = rc === 0 ? bd.coverage(dir) : null;
  if (cov !== null && cfg.coverage_min && cov < cfg.coverage_min) {
    rc = 1;
    tail = 'Coverage is ' + cov + '%; this project requires ' + cfg.coverage_min + '%. Add the test that proves the change, through the path a person takes.';
  }
  const f = { rc, dur_s };
  if (cov !== null) f.cov = cov;
  if (rc === 0 && e2.enabled(cfg)) {                             // then every browser test, this thing's own held copy among them
    const placed = item ? e2.place(dir, item) : [];
    let res = null;
    // The builder's own runs check this thing's browser test only; the commit gate runs every one, so nothing it
    // breaks elsewhere lands. A full run grows with every thing built; the builder runs verify many times a thing.
    const own = once && item ? e2.heldFiles(dir, item) : [];
    try { if (e2.hasSpecs(dir)) res = e2.run(dir, cfg, own.length ? { once, files: own } : { once }); } finally { e2.clear(dir, placed); }
    if (res) {
      if (!res.error) { f.e2e = res.passed; f.e2e_fail = res.tests - res.passed; }
      if (!e2.green(res)) { rc = 1; f.rc = 1; tail = e2.record(res, item); }
      f.dur_s = Math.max(0, Math.round((Date.now() - t0) / 1000));
    }
    // Before a commit: the app the person tries (the development server, on a computer and a phone) works too. The
    // tests run the built app on a computer; a script policy that blocked every script on the development server
    // left three built apps with dead buttons and a blank page while every test passed.
    if (rc === 0 && real && !process.env.COHDIT_FAKE_E2E) {
      const d = ra.devCheck(dir, cfg);
      if (d.skipped) process.stderr.write('hatch: the development server was not checked: ' + d.skipped + '\n');
      else if (!d.ok) { rc = 1; f.rc = 1; tail = d.text; }
      f.dur_s = Math.max(0, Math.round((Date.now() - t0) / 1000));
    }
  }
  verifyNow.last = rc !== 0 ? tail : '';
  verifyNow.fields = Object.assign({ cov_short: cov !== null && !!cfg.coverage_min && cov < cfg.coverage_min }, f);
  if (rc !== 0 && tail) f.cmd = bd.blob(dir, tail);
  const recs = bd.emit(dir, cur.run, [['VERIFY', f, item]]);
  say(dir, recs, lvl);
  if (rc !== 0 && tail && !quiet) process.stdout.write(tail + '\n');     // the maker reads why; the skill never prints this
  return rc;
}

const FIRST_TITLE = 'The checks pass before anything new is built';
const FIRST_CHECK = 'Run the checks on the code as it stands, with nothing changed: every one passes.';

/** Before a run builds anything, its checks run once on the code as it stands. When they already fail, every thing
 *  built on top would fail the same way and be set aside one by one for something that is not its fault (measured: a
 *  run lost thing after thing to "the checks cannot pass on this computer before I change anything"). So the failure
 *  is one bug, built first, with what the checks said. Returns 'ok', 'red' (the bug is on the list and comes first) or
 *  'stuck' (that bug was already tried and set aside: the run stops once, saying so). Only where there are browser
 *  tests to run: a fresh idea has nothing to break yet. */
function firstPass(dir, cur, spec, cfg, lvl) {
  if (cur.first_pass) return cur.first_pass;
  if (!e2.enabled(cfg) || !e2.hasSpecs(dir) || process.env.COHDIT_NO_FIRST_PASS) { cur.first_pass = 'ok'; bd.saveActive(dir, cur); return 'ok'; }
  bd.toMain(dir);
  const rc = verifyNow(dir, cur, cfg, lvl, true);
  if (rc === 0) { cur.first_pass = 'ok'; bd.saveActive(dir, cur); return 'ok'; }
  const said = String(verifyNow.last || 'the checks failed').trim().slice(0, 1500);
  const st = bd.itemStatus(dir, spec);
  const bug = sp.addBug(dir, { source: 'scan', title: FIRST_TITLE, criteria: [FIRST_CHECK] }, new Set(spec.items.filter((i) => !['done', 'tried'].includes(st.get(i.id))).map((i) => i.id)));
  if (bug.twin && st.get(bug.id) === 'blocked') { cur.first_pass = 'stuck'; bd.saveActive(dir, cur); return 'stuck'; }
  bd.emit(dir, cur.run, [['TRY_RESULT', { result: 'fail', blob: bd.blob(dir, 'The checks fail on the code as it stands, before anything is changed. They said:\n' + said) }, bug.id]]);
  cur.first_pass = 'red';
  cur.first = bug.id;
  bd.saveActive(dir, cur);
  return 'red';
}

/** A local idea's setup passed: its file is copied into Hatch's own settings, and the gate runs that copy from now
 *  on, so no later change weakens the checks by editing the file. */
function keepSetup(dir, setup, sha) {
  const h = lc.parse(bd.git(['show', (sha || bd.mainBranch(dir)) + ':' + lc.FILE], dir, false));   // the file in the very commit that was reviewed and landed: never a copy lying in the folder, never wherever main points now
  if (!h || lc.problems(h).length) return;
  const cfg = bd.readCfg(dir);
  if (setup && !lc.isSet(cfg)) cfg.local = lc.clean(h);
  else if (lc.isSet(cfg)) cfg.local = lc.later(cfg.local, h);    // a later thing: a program it named counts now that it is reviewed; the checks stay
  else return;
  bd.saveCfg(dir, cfg);
}

/** A local idea is built from nothing: no starter is fetched. Its first thing is its setup, and everything else
 *  waits for it. True when the setup thing was added now. */
function setupThing(dir, spec, cfg) {
  if (lc.isSet(cfg) || spec.items.some((i) => i.setup)) return false;
  const st = bd.itemStatus(dir, spec);
  const it = { id: sp.nextId(spec), title: lc.SETUP_TITLE, criteria: [lc.SETUP_CHECK], source: 'inferred', setup: true };
  for (const i of spec.items) if (!i.device && !['done', 'tried'].includes(st.get(i.id))) i.depends = [...new Set((i.depends || []).concat([it.id]))];
  spec.items.unshift(it);
  sp.save(dir, spec);
  return true;
}

/** The gate passed its review: combine with what others merged, check again, advance the shared main,
 *  record DONE. Three tries when main keeps moving. */
function gate(dir, cur, spec, item, lvl, lead) {
  const o = cur.open[item];
  const cfg = bd.readCfg(dir);
  bd.git(['reset', '-q'], dir, false);                           // nothing staged by a program rides along with the gate's own commit
  bd.resetTree(dir);                                             // only what passed the gate's commit counts
  // What lands is what was checked and read. A branch moved since (by another lane's program, by hand) is not it:
  // every commit on it must be one `build commit` made, and when reviewers read it, it must still be where they read it.
  const tip = bd.fullSha(dir, o.branch);
  if (o.reviewed_at && tip !== o.reviewed_at) return blocked(dir, cur, item, lvl, 'other', 'this thing\'s work changed after it was reviewed, so what would land is not what was read', lead);
  if (Array.isArray(o.commits)) {
    const made = (bd.git(['rev-list', (o.start || o.base) + '..' + o.branch], dir, false) || '').split('\n').filter(Boolean);
    if (made.some((sha) => !o.commits.includes(sha))) return blocked(dir, cur, item, lvl, 'other', 'a commit on this thing was not made through the gate, so the checks never ran on it', lead);
  }
  let made = tip;
  if (o.e2e && o.e2e.spec) {                                     // the thing's browser test joins the project now, by the script's hand
    if (bd.currentBranch(dir) !== o.branch) bd.git(['checkout', '-q', o.branch], dir);
    const placed = e2.place(dir, item);
    if (placed.length) {
      bd.git(['add', '--'].concat(placed), dir);
      bd.git(['commit', '-q', '-m', 'Hatch: the browser check for ' + item, '--'].concat(placed), dir);
      made = bd.fullSha(dir, 'HEAD');                              // the commit just made here, not wherever the branch's name points
      const extra = (bd.git(['diff', '--name-only', tip + '..' + made], dir, false) || '').split('\n').filter(Boolean).filter((f) => !placed.includes(f));
      if (extra.length || bd.git(['rev-parse', made + '^'], dir, false) !== tip) return blocked(dir, cur, item, lvl, 'other', 'something other than the browser check was added after the review, so what would land is not what was read', lead);
    }
  }
  // From here the work is one exact commit: what lands is that commit, never wherever the branch's name points later.
  let pinned = made;
  if (bd.fullSha(dir, o.branch) !== pinned) return blocked(dir, cur, item, lvl, 'other', 'this thing\'s work changed as it was landing, so what would land is not what was read', lead);
  let landed = false, landedSha = null;
  for (let attempt = 0; attempt < 3 && !landed; attempt++) {
    const base = bd.baseSha(dir);
    // A local idea's main line moves by Hatch's own landings and nothing else: a commit put there by a program the
    // builder ran was never reviewed, and is not built on.
    if (base && base !== o.base && lc.isLocal(cfg) && !bd.hasRemote(dir) && !bd.landedOnly(dir, o.base, base, bd.allRecords(bd.homeDir(dir, cur)))) {
      return blocked(dir, cur, item, lvl, 'other', 'the main line changed while this was being built, and not by a finished thing: someone or something committed to it directly. Nothing was built on that change', lead);
    }
    if (base && base !== o.base) {
      if (bd.fullSha(dir, o.branch) !== pinned) return blocked(dir, cur, item, lvl, 'other', 'this thing\'s work changed as it was landing, so what would land is not what was read', lead);
      if (!bd.rebaseOnto(dir, base, o.branch)) {
        if (!o.clashed) return clash(dir, cur, spec, cfg, item, lvl, lead, 'conflict');
        return blocked(dir, cur, item, lvl, 'dependency', "someone else's change conflicts with this one; it can be built again later", lead);
      }
      o.base = base;
      bd.saveActive(dir, cur);
      pinned = bd.fullSha(dir, o.branch);                          // Hatch's own replay of the reviewed work onto the others'
      if (verifyNow(dir, cur, cfg, lvl, true) !== 0) {
        if (!o.clashed) return clash(dir, cur, spec, cfg, item, lvl, lead, 'checks');
        return blocked(dir, cur, item, lvl, 'other', "the checks failed after combining with others' work", lead);
      }
      // The checks are the builder's own programs: one that moved the branch while it ran does not choose what lands.
      if (bd.fullSha(dir, o.branch) !== pinned) return blocked(dir, cur, item, lvl, 'other', 'this thing\'s work changed while its checks ran, so what would land is not what was read', lead);
    }
    const sha = pinned;
    if (!bd.hasRemote(dir)) {
      bd.toMain(dir);
      if (bd.git(['merge', '-q', '--ff-only', sha], dir, false) === null) return blocked(dir, cur, item, lvl, 'other', 'the finished work could not be merged onto main', lead);
      landed = true; landedSha = sha;
    } else {
      const pushed = bd.pushMain(dir, sha, base);
      if (pushed === 'ok') { bd.toMain(dir); landed = true; landedSha = sha; }
      // Turned away for good (a permission, a protected main line): building it again would be turned away again.
      else if (pushed === 'refused') return blocked(dir, cur, item, lvl, 'access', bd.pushMain.why, lead);
    }
  }
  if (!landed) return blocked(dir, cur, item, lvl, 'other', 'the shared copy kept changing while this was finishing; it will be tried again', lead);
  const files = (bd.git(['diff', '--name-only', o.base + '..' + landedSha], dir, false) || '').split('\n').filter(Boolean);
  const touches = [...new Set(files.map((f) => (f.includes('/') ? f.split('/')[0] + '/' : f)))].sort();
  const pf = bd.proof(dir, o.base, landedSha, files);           // what proves this thing: its own new tests, and the coverage of what it touched
  const done = { head: bd.headSha(dir, landedSha), touches: touches.join(',') || 'none', tests: pf.tests };
  if (pf.cov !== null) done.cov = pf.cov;
  if (o.cases) {                                                 // which kinds of case its tests cover; rev 1 = the reviewer checked it
    if (o.cases.tested.length) done.cases = o.cases.tested.join(',');
    if (o.cases.na.length) done.na = o.cases.na.join(',');
    done.rev = o.cases.reviewed ? 1 : 0;
  }
  if (o.e2e) { done.e2e = o.e2e.tests || 0; done.red = o.e2e.red ? 1 : 0; if (o.e2e.weak) done.weak = o.e2e.weak; }   // its browser tests, and whether they were seen to fail first
  // What the browser test stood in for (an email, an AI, another company's page): the try list tells the person to try that part for real.
  const stood = path.join(bd.notesDir(bd.homeDir(dir, cur)), item + '.standins');
  if (o.e2e && o.e2e.stand_ins && o.e2e.stand_ins.length) { fs.mkdirSync(path.dirname(stood), { recursive: true }); fs.writeFileSync(stood, o.e2e.stand_ins.join('\n') + '\n'); } else fs.rmSync(stood, { force: true });
  const recs = (lead || []).concat([['GATE', { result: 'pass' }, item], ['DONE', done, item]]);
  const written = bd.emit(dir, cur.run, recs);
  ct.safe(dir, () => {                                           // the denominators, and how each problem on this thing ended
    ct.itemSum(dir, cur.run, item, 'done', ct.sizeOf(bd.git(['diff', '--shortstat', o.base + '..' + landedSha], dir, false)), Object.keys(bd.loadLenses()), o.rounds);
    ct.closed(dir, cur.run, item, true, o.rounds);
  });
  if (lc.isLocal(cfg) && o.reviewed) keepSetup(dir, !!(spec.items.find((i) => i.id === item) || {}).setup, landedSha);   // only what a reviewer read is kept
  bd.releaseClaim(dir, o.branch);
  bd.git(['branch', '-q', '-D', o.branch], dir, false);
  e2.drop(dir, item);
  delete cur.open[item];
  bd.saveActive(dir, cur);
  land(dir, cur, 'Hatch: ' + item + ' done');
  say(dir, written.filter((r) => r.c === 'DONE'), lvl);
  hint('next', 'next');
  return 0;
}

/** Another thing reached main while this one was built, and the two clash (the same lines, or checks
 *  that fail together). Once per thing: its work is kept, it starts again on the current main with its
 *  earlier version beside it, and the run narrows to one lane. A second clash sets it aside. */
function clash(dir, cur, spec, cfg, item, lvl, lead, why) {
  const o = cur.open[item];
  narrow(dir, cur);
  const earlier = bd.git(['diff', o.base + '..' + o.branch], dir, false) || '';
  bd.keepWork(dir, o);
  bd.resetTree(dir);
  const base = bd.baseSha(dir);
  o.start = bd.startItem(dir, o.branch, base, item);
  o.base = base;
  o.fork = bd.headSha(dir, base);
  o.clashed = true;
  if (Array.isArray(o.commits)) o.commits = [];
  if (bd.hasRemote(dir)) bd.gitNet(['push', '-q', '-f', 'origin', 'refs/heads/' + o.branch + ':refs/heads/' + o.branch], dir);   // our own claim, restarted
  fs.writeFileSync(bd.diffPath(dir, item), earlier);
  o.notes = ['Another change reached main while this was being built, and the two ' + (why === 'conflict' ? 'change the same lines' : 'fail the checks together')
    + '. Build this thing again on the current main. Your earlier version is the diff at ' + bd.diffPath(dir, item) + ': reuse what still fits.'];
  const written = bd.emit(dir, cur.run, (lead || []).concat([['ROUND', { cause: 'gate' }, item], ['DISPATCH', { agent: 'maker', model: dispModel(dir, 'maker') }, item]]));
  say(dir, written.filter((x) => x.c === 'ROUND'), lvl);
  dispatchMaker(dir, cur, spec, cfg, item, lvl, o.notes);
  return 0;
}

/** One lane from here on: the lead takes no more lanes and the others stop after what they hold. */
function narrow(dir, cur) {
  const L = bd.laneGroup(dir, cur)[0];
  if (L.cur.narrow) return;
  L.cur.narrow = true;
  bd.saveActive(L.dir, L.cur);
  if (L.cur !== cur && L.dir === dir) cur.narrow = true;
}

/** A lane's job is over: anything it still held goes back on the list (its committed work kept), and
 *  its copy goes. Its records stay in the shared spool for the lead to land. */
function closeLane(dir, cur) {
  for (const item of Object.keys(cur.open || {})) {
    const o = cur.open[item];
    const kept = bd.keepWork(dir, o);
    if (kept) hint('kept', kept);
    bd.releaseClaim(dir, o.branch);
  }
  ml.clearActiveRun(dir);
  bd.removeSideCopy(dir);
  const L = cur.lead ? bd.active(cur.lead) : null;
  if (L && L.lanes) { L.lanes = L.lanes.filter((d) => path.resolve(d) !== path.resolve(dir)); bd.saveActive(cur.lead, L); }
}

function dispatchMaker(dir, cur, spec, cfg, item, lvl, notes, status) {
  const o = cur.open[item];
  o.phase = 'maker';
  bd.saveActive(dir, cur);
  fs.writeFileSync(bd.briefPath(dir, item), bd.brief(dir, spec, item, cfg, notes, status, o.advice, o.e2e));
  hint('item', item);
  hint('brief', bd.briefPath(dir, item));
  hintModel(dir, ['maker']);
  hint('next', 'maker');
}

/** Before the maker: the tester writes this thing's browser test from the person's checks. */
function dispatchTester(dir, cur, spec, item, status) {
  const o = cur.open[item];
  o.phase = 'tester';
  bd.saveActive(dir, cur);
  if (o.retest) e2.place(dir, item);                             // questioned: the tester reads its own test where it wrote it
  fs.writeFileSync(bd.testerPath(dir, item), bd.testerBrief(dir, spec, item, status, o.retest));
  bd.writeRole(dir, 'tester', item);
  hint('item', item);
  hint('brief', bd.testerPath(dir, item));
  hint('roles', ml.spoolDir(dir));
  hintModel(dir, ['tester']);
  hint('next', 'tester');
}

/** The tester is done, one way or the other: on to the maker. */
function toMaker(dir, cur, spec, cfg, item, lvl, lead, notes) {
  bd.resetTree(dir);                                             // nothing the tester left in the folder reaches the maker
  bd.emit(dir, cur.run, lead.concat([['DISPATCH', { agent: 'maker', model: dispModel(dir, 'maker') }, item]]));
  if (notes) cur.open[item].notes = notes;
  dispatchMaker(dir, cur, spec, cfg, item, lvl, notes);
  return 0;
}

/** The maker says the browser test asks for more than the person's checks ("test: …"). The first time, the tester
 *  reads the test again beside the objection and the checks: it rewrites it, or says why it stands. The second
 *  time, the two disagree and the person decides: the thing is set aside as needing them. */
function questionTest(dir, cur, spec, item, lvl, text, lead) {
  const o = cur.open[item];
  if (o.retest) {
    const tester = o.retest.kept ? 'The tester kept the test: ' + o.retest.kept : 'The tester already rewrote the test once.';
    return blocked(dir, cur, item, lvl, 'ambiguous', 'The builder and the tester disagree about the browser test, so this needs you to decide what the check means.\nThe builder: '
      + text.replace(/^\s*test:\s*/i, '') + '\n' + tester, lead);
  }
  o.retest = { objection: text.replace(/^\s*test:\s*/i, '').trim().slice(0, 1500), kept: null, also: contradicted(dir, spec, item, text) };
  o.tcontract = 0;
  bd.resetTree(dir);                                             // the maker's half work stays committed; nothing loose reaches the tester
  const written = bd.emit(dir, cur.run, lead.concat([['ROUND', { cause: 'test' }, item], ['DISPATCH', { agent: 'tester', model: dispModel(dir, 'tester') }, item]]));
  say(dir, written.filter((x) => x.c === 'ROUND'), lvl);
  dispatchTester(dir, cur, spec, item);
  return 0;
}

/** What to try first: a thing the person failed before, then one no browser test proved (a device check, none, a
 *  weak one, a stand-in), then the rest, which Hatch already saw work. Within each, the idea's own order. The try list
 *  shows the first few and folds the rest into one line, so a day's build is not twenty-five things to read. */
function tryOrder(dir, items, spec) {
  const recs = bd.allRecords(dir);
  const rank = (id) => {
    const it = spec.items.find((i) => i.id === id) || {};
    const tries = recs.filter((r) => r.c === 'TRY_RESULT' && r.i === id);
    const last = tries[tries.length - 1];
    if (last && last.f.result === 'fail') {
      const said = last.f.blob ? String(ml.readBlob(sp.cohditDir(dir), last.f.blob, dir) || '') : '';
      if (!said.startsWith(bd.TRIED_AGAIN)) return 0;
    }
    const done = recs.filter((r) => r.c === 'DONE' && r.i === id).pop();
    const stood = fs.existsSync(path.join(bd.notesDir(dir), id + '.standins'));
    if (it.device || !done || !(done.f.e2e > 0) || done.f.weak || stood) return 1;
    return 2;
  };
  return items.map((id, n) => [id, rank(id), n]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([id]) => id);
}

/** The finished things' browser tests the builder names as contradicting this thing (by file or by number): the tester
 *  may bring those up to date. A newer wish in the person's own checks wins; nobody else may change a finished test. */
function contradicted(dir, spec, item, text) {
  const st = bd.itemStatus(dir, spec);
  const named = new Set([...String(text).matchAll(/\bitem[-_ ]?(\d{3})\b/gi)].map((m) => 'ITEM-' + m[1]));
  named.delete(item);
  return [...named].filter((i) => ['done', 'tried'].includes(st.get(i))).map((i) => e2.specName(i)).filter((f) => fs.existsSync(path.join(dir, f))).slice(0, 4);
}

/** The tester read the objection and kept its test: back to the maker, told why. */
function testStands(dir, cur, spec, cfg, item, lvl, reason, lead) {
  const o = cur.open[item];
  o.retest.kept = reason;
  return toMaker(dir, cur, spec, cfg, item, lvl, lead, ['You questioned the browser test. The tester read your objection against the person\'s checks and kept it: '
    + reason + ' Build to it. If you are still sure it asks for more than the checks, return blocked with text starting `test:` once more and the person decides.']);
}

/** A test the script will not take: the tester is asked once more with the reason; a second time the thing is
 *  built without a browser test, and says so wherever it is shown. */
function badTest(dir, cur, spec, cfg, item, lvl, why, lead) {
  const o = cur.open[item];
  o.tcontract = (o.tcontract || 0) + 1;
  bd.resetTree(dir);
  if (o.tcontract < 2) {
    bd.saveActive(dir, cur);
    bd.emit(dir, cur.run, lead.concat([['ROUND', { cause: 'contract', of: 'tester', blob: bd.blob(dir, String(why).slice(0, 1500)) }, item]]));
    process.stderr.write('hatch: ' + why + '\n');
    hint('hint', 'reask');
    return 64;
  }
  if (o.retest) return testStands(dir, cur, spec, cfg, item, lvl, 'the tester could not write a usable new test (' + why + '), so the test stays as it was', lead);
  o.e2e = { none: 'no usable browser test could be written' };
  return toMaker(dir, cur, spec, cfg, item, lvl, lead.concat([['FINDING', { scope: 'in', sev: 'medium', blob: bd.blob(dir, 'No browser test for this thing: ' + why) }, item]]));
}

/** A change to the browser tests or their settings by anyone but the script is put back. Returns what it put back. */
function guardTests(dir, cfg) {
  if (!e2.enabled(cfg)) return [];
  const touched = bd.dirtyPaths(dir).filter(e2.isProtected);
  if (!touched.length) return [];
  for (const f of touched) {
    if (bd.git(['ls-files', '--error-unmatch', '--', f], dir, false) === null) fs.rmSync(path.join(dir, f), { force: true });
    else bd.git(['checkout', '-q', 'HEAD', '--', f], dir, false);
  }
  process.stderr.write('hatch: the browser tests are not yours to change; put back: ' + touched.join(', ') + '\n');
  hint('hint', 'protected');
  return touched;
}

/** The same for what the checks run through, and for the maker's own tests: the test runner's settings and
 *  package.json's scripts are put back, and a change that switches a test off is refused. Returns what stopped it. */
function guardChecks(dir, cfg) {
  if (!e2.enabled(cfg)) return [];
  const dirty = bd.dirtyPaths(dir);
  const back = e2.restoreSettings(dir, dirty);
  if (back.length) process.stderr.write('hatch: how the checks run is not yours to change; put back: ' + back.join(', ') + '. If the thing cannot be built without that, return blocked and say why.\n');
  const off = e2.switchedOff(dir, dirty);
  if (off.length) process.stderr.write('hatch: a test is switched off (skip, only or todo) in: ' + off.join(', ') + '. Every test runs; fix it or remove the switch.\n');
  if (back.length || off.length) hint('hint', 'protected');
  return back.concat(off);
}

/** The lenses still to report on an item under review; the skill dispatches exactly these. */
/** The held browser test, as text after the diff the reviewers read: they judge whether it proves the person's check. */
function heldTestText(dir, item, o) {
  if (!o.e2e || !o.e2e.spec) return '';
  const f = path.join(e2.holdDir(dir, item), o.e2e.spec);
  if (!fs.existsSync(f)) return '';
  return '\n\n# The browser test this thing had to pass: ' + o.e2e.spec + '\n# The builder never saw it and cannot change it. It is not part of the change above.\n\n' + fs.readFileSync(f, 'utf8');
}

/** Pictures for the reviewer: the thing as built on a computer and a phone, beside its signed-off mock-up. The browser
 *  tests check words, never the look; a landing page far from its mock-up and a squeezed phone screen passed them. */
function lookText(dir, cfg, item, o, lenses) {
  if (!lenses.includes('checker') || !o.e2e || !o.e2e.spec || !mk.exists(dir) || process.env.COHDIT_FAKE_E2E) return '';
  const mocks = mk.screensFor(dir, item);
  if (!mocks.length) return '';
  const placed = e2.place(dir, item);
  try {
    return ra.lookSection(ra.shots(dir, cfg, item, [o.e2e.spec], mocks, path.join(ml.spoolDir(dir), 'look-' + item)));
  } finally {
    e2.clear(dir, placed);
  }
}

/** A second or later review: what the earlier round asked for, so the review settles instead of finding new things each
 *  time. Measured: each round raised new must-fix items until the cap set aside work whose checks all passed. */
function roundText(o, cfg) {
  if (!o.rounds || !Array.isArray(o.notes) || !o.notes.length) return '';
  const last = o.rounds + 1 >= cfg.caps.rounds_per_item;
  return '\n\n# Review round ' + (o.rounds + 1) + ' of ' + cfg.caps.rounds_per_item + (last ? ', the last' : '') + '\n'
    + 'The earlier round asked for these, and the builder has changed the code since:\n' + o.notes.map((n) => '- ' + n).join('\n') + '\n'
    + 'Check each is fixed. Raise a new must-fix only for what would hurt a real person: a check the person set that is not met, '
    + 'a security or privacy harm, lost or wrong data, money taken wrongly, or a crash. Anything else you notice now is a nit.'
    + (last ? ' This is the last round: a must-fix here sets the whole thing aside and its work is built again from the start.' : '') + '\n';
}

function awaitReview(dir, item, o) {
  const left = o.review.expected.filter((a) => !o.review.got[a]);
  for (const a of left) bd.writeRole(dir, a, item);
  hint('item', item); hint('diff', bd.diffPath(dir, item)); hint('agents', left.join(',')); hintModel(dir, left); hint('roles', ml.spoolDir(dir)); hint('next', 'review');
}

function awaitAdvisor(dir, item) {
  bd.writeRole(dir, 'advisor');
  hint('item', item); hint('consult', bd.consultPath(dir, item)); hintModel(dir, ['advisor']); hint('roles', ml.spoolDir(dir)); hint('next', 'advisor');
}

/** Is a fix run due by the schedule the person set? */
function fixDue(dir, cfg) {
  const every = (cfg.fix || {}).every_days;
  if (!every) return false;
  const last = bd.allRecords(dir).filter((r) => r.c === 'RUN_START' && r.f && r.f.skill === 'fix').map((r) => r.ts).sort().pop();
  return !last || ml.hoursBetween(ml.parseTs(ml.utcNow()), ml.parseTs(last)) >= every * 24;
}

/** A bug's title from what the person saw: its first sentence, cut at a word, so a pasted error message
 *  does not become the whole title. Their words stay whole in the check. */
function reportTitle(saw) {
  const first = saw.split(/(?<=[.!?])\s+/)[0] || saw;
  if (first.length <= 60) return first;
  const cut = first.slice(0, 59);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 20)).replace(/[\s,;:(-]+$/, '') + '…';
}

/** A report from a person, as a bug: their words whole, and what fixed looks like. */
function reportBug(r) {
  const saw = String(r.saw || '').replace(/\s+/g, ' ').trim();
  const parts = [];
  if (r.did) parts.push('they were ' + String(r.did).trim());
  if (r.expected) parts.push('expected ' + String(r.expected).trim());
  parts.push('saw: ' + saw + (r.page ? ' (at ' + r.page + ')' : ''));
  return { title: reportTitle(saw), criteria: ['Someone using it ' + parts.join('; ') + '. Once fixed, that no longer happens.'], source: 'report', by: 'person' };
}

/** The ids of the things not done yet (queued, building, set aside), for telling a returning bug from a repeated one. */
function notDone(dir) {
  const spec = sp.load(dir);
  const st = bd.itemStatus(dir, spec);
  return new Set(spec.items.filter((i) => !['done', 'tried'].includes(st.get(i.id))).map((i) => i.id));
}

/** Every report waiting in `.cohdit/reports/` (pulled from the live app's store first) becomes a bug on
 *  the list; the files are removed once in. Returns the new bugs. */
function importReports(dir, cfg, run) {
  const into = path.join(sp.cohditDir(dir), 'reports');
  sh.pullReports(doc.runner(), dir, cfg, (cfg.hosting || {}).scope || null, into);
  const bugs = [];
  bugs.filed = [];                                               // ids of the bugs the person filed in words
  for (const f of ml.listFiles(into, '.json')) {
    const r = ml.readJson(f, null);
    if (r && r.saw) {
      const bug = sp.addBug(dir, reportBug(r), notDone(dir));
      if (!bug.twin) {
        bugs.push(bug);
        if (r.filed) bugs.filed.push(bug.id);
        ct.safe(dir, () => ct.found(dir, run || null, bug.id, r.filed ? 'person' : 'user', r.filed ? 'bug' : 'report', r.filed ? 'try' : 'live', null));
      }
    }
    fs.unlinkSync(f);
  }
  return bugs;
}

/** A report that is not one valid JSON block: one re-ask, then the item is set aside. Returns the exit code. */
function badReport(dir, cur, item, lvl, e) {
  const o = cur.open[item];
  o.contract = (o.contract || 0) + 1;
  process.stderr.write('hatch: ' + e.message + '\n');
  if (o.contract < 2) {
    bd.saveActive(dir, cur);
    bd.emit(dir, cur.run, [['ROUND', { cause: 'contract', of: 'report', blob: bd.blob(dir, String(e.message).slice(0, 1500)) }, item]]);
    hint('hint', 'reask');
    return 64;
  }
  return blocked(dir, cur, item, lvl, 'other', 'the report was not one valid JSON block, twice: ' + e.message);
}

/** argv without `name` and its value, wherever they stand. */
function stripOpt(argv, name) {
  const i = argv.indexOf(name);
  return i < 0 ? argv : argv.slice(0, i).concat(argv.slice(i + 2));
}

/** How much this run takes on: `--items N|all` (a count, or the whole list), `--only bugs|things`, and
 *  how long and how much it may spend: `--for <minutes>` (stop picking new things after that long; what is
 *  in hand finishes) and `--budget <dollars>` (the same, by the run's own spend). With a limit and no count
 *  the run is the whole list: the limit is what ends it. Null when none is given: the project's caps then
 *  bound the run as before. */
function runWant(argv) {
  const raw = opt(argv, '--items'), only = opt(argv, '--only'), mins = opt(argv, '--for'), usd = opt(argv, '--budget');
  if (raw === undefined && only === undefined && mins === undefined && usd === undefined) return null;
  const out = { items: mins !== undefined || usd !== undefined ? null : bd.DEFAULT_ITEMS, only: null, minutes: null, usd: null };
  if (mins !== undefined) {
    if (!/^[1-9]\d{0,3}$/.test(String(mins)) || Number(mins) > 2880) throw new bd.Invalid('--for takes minutes, from 1 to 2880');
    out.minutes = parseInt(mins, 10);
  }
  if (usd !== undefined) {
    if (!/^[1-9]\d{0,3}$/.test(String(usd))) throw new bd.Invalid('--budget takes whole dollars, from 1');
    out.usd = parseInt(usd, 10);
  }
  if (raw !== undefined) {
    if (raw === 'all') out.items = null;
    else if (/^[1-9]\d{0,2}$/.test(String(raw))) out.items = parseInt(raw, 10);
    else throw new bd.Invalid('--items takes a number from 1 or "all"');
  }
  if (only !== undefined) {
    if (only !== 'bugs' && only !== 'things') throw new bd.Invalid('--only takes "bugs" or "things"');
    out.only = only;
  }
  return out;
}

// --- validate: strangers say they want it before anything is drawn or built ----------------------------

/** Hand the page to the pitcher: its brief and its instructions beside the spool. */
function toPitcher(dir, spec, local) {
  local.validate_before = bd.dirtyPaths(dir).filter((f) => !f.startsWith(va.DIR + '/'))
    .map((f) => [f, fs.existsSync(path.join(dir, f)) && fs.statSync(path.join(dir, f)).isFile() ? fs.statSync(path.join(dir, f)).mtimeMs : 0]);
  sp.writeLocal(dir, local);
  fs.writeFileSync(path.join(ml.spoolDir(dir), 'landing-brief.md'), va.brief(dir, spec, local.validate_notes || [], local.validate_look || null)
    + (mk.rulesSection(path.dirname(ml.settingsPath())) ? '\n' + mk.rulesSection(path.dirname(ml.settingsPath())) + '\n' : ''));
  bd.writeRole(dir, 'pitcher');
  hint('brief', path.join(ml.spoolDir(dir), 'landing-brief.md'));
  hint('roles', ml.spoolDir(dir));
  hintModel(dir, ['pitcher']);
  hint('next', 'pitcher');
}

function validateAgain(dir, local, why) {
  local.validate_contract = (local.validate_contract || 0) + 1;
  sp.writeLocal(dir, local);
  process.stderr.write('hatch: ' + why + '\n');
  if (local.validate_contract < 2) { hint('hint', 'reask'); return 64; }
  local.validate_contract = 0;
  sp.writeLocal(dir, local);
  process.stdout.write('I couldn\'t get the page right this time. Say "make my landing page" to have another go.\n');
  hint('hint', 'validate_failed');
  hint('next', 'none');
  return 1;
}

/** A short run of its own for one decision about the test (met, anyway, dropped), so the ledger keeps it. */
function validateDecision(dir, state, extra, decide) {
  const cd = sp.cohditDir(dir);
  const run = newRunId(path.join(cd, 'ledger', 'runs'), ml.utcNow());
  const ev = [['RUN_START', runStart('validate')], ['VALIDATE', Object.assign({ state }, extra || {})]];
  if (decide) ev.push(['DECIDE', { type: 'validate', choice: decide, who: 'you' }]);
  ev.push(['RUN_END', { outcome: 'ok' }]);
  appendEvents(cd, run, ev);
}

/** How the store is read: from an empty folder (the publishing tool trips over the development secrets it pulls into
 *  landing/.env.local), with the store's key from the project's production settings in the child's environment only.
 *  The key is never printed, kept or passed on a command line; the pulled file is deleted at once. */
function storeAccess(run, dir, name, scope) {
  const spool = ml.spoolDir(dir);
  const where = path.join(spool, 'blob');
  fs.mkdirSync(where, { recursive: true });
  const env = Object.assign({}, process.env);
  delete env.VERCEL_OIDC_TOKEN; delete env.BLOB_STORE_ID; delete env.BLOB_READ_WRITE_TOKEN;
  if (!fs.existsSync(path.join(va.root(dir), '.vercel', 'project.json')) && name) sh.link(run, va.root(dir), name, scope);
  const file = path.join(spool, 'landing-' + process.pid + '.env');
  try {
    const p = sh.vc(run, sh.scoped(['env', 'pull', file, '--environment', 'production', '--yes'], scope), { cwd: va.root(dir), timeout: bd.NET_MS });
    const m = p.code === 0 && fs.existsSync(file) ? /^BLOB_READ_WRITE_TOKEN="?([^"\n]+)"?$/m.exec(fs.readFileSync(file, 'utf8')) : null;
    if (m) env.BLOB_READ_WRITE_TOKEN = m[1];
  } finally {
    fs.rmSync(file, { force: true });
  }
  return { cwd: env.BLOB_READ_WRITE_TOKEN ? where : va.root(dir), env, timeout: bd.NET_MS };
}

/** Every sign-up the live page saved, newest first, downloaded once into .cohdit/signups/ (never committed). */
function pullSignups(run, dir, v, scope, name) {
  const into = path.join(sp.cohditDir(dir), 'signups');
  const o = storeAccess(run, dir, name, scope);
  const ls = sh.vc(run, sh.scoped(['blob', 'list', '--prefix', va.SIGNUP_PREFIX, '--limit', '1000', '--json'], scope), o);
  const lv = sh.vc(run, sh.scoped(['blob', 'list', '--prefix', va.VISIT_PREFIX, '--limit', '1000', '--json'], scope), o);
  if (ls.code !== 0) return null;
  const names = va.blobNames(ls.out).concat(lv.code === 0 ? va.blobNames(lv.out) : []);
  fs.mkdirSync(into, { recursive: true });
  for (const n of names.filter((x) => x.startsWith(va.SIGNUP_PREFIX))) {
    const file = path.join(into, path.basename(n));
    if (fs.existsSync(file)) continue;
    sh.vc(run, sh.scoped(['blob', 'get', n, '--access', 'private', '--output', file], scope), o);
  }
  const rows = [];
  const seen = new Set();
  for (const f of fs.readdirSync(into).sort()) {
    const r = ml.readJson(path.join(into, f), null);
    if (!r || !r.email || seen.has(r.email)) continue;
    seen.add(r.email);
    rows.push(r);
  }
  // Strangers wrote these: a cell that starts like a formula is made plain text, so opening the file runs nothing.
  const cell = (x) => { let t = String(x); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  const csv = ['email,signed_up,why'].concat(rows.map((r) => [r.email, r.at, r.why || ''].map(cell).join(',')));
  fs.writeFileSync(path.join(sp.cohditDir(dir), 'signups.csv'), csv.join('\n') + '\n');
  return { names, rows: rows.sort((a, b) => String(b.at).localeCompare(String(a.at))) };
}

/** .cohdit/signups* are people's emails: never committed. */
function ignoreSignups(dir) {
  const gi = path.join(dir, '.gitignore');
  const have = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
  const want = ['.cohdit/signups/', '.cohdit/signups.csv'].filter((l) => !have.split('\n').includes(l));
  if (want.length) fs.writeFileSync(gi, have + (have && !have.endsWith('\n') ? '\n' : '') + want.join('\n') + '\n');
}

/** What the person reads when the test is not passed yet. */
function validateStop(spec) {
  const v = spec.validate;
  if (v.dropped) return 'You put this idea aside after its landing page. Say "change the page" to try it again.\n';
  if (!v.live) return 'Before I draw or build anything, ' + v.goal + ' people who aren\'t you need to say they want it. Say "make my landing page".\n';
  return 'Your landing page needs ' + v.goal + ' sign-ups before I build. Say "how\'s my page doing" to see where it stands.\n';
}

/** Confirmation emails for a landing page: a pass from Cohdit, kept as the page project's secret, so each sign-up is
 *  confirmed by email from Cohdit's address. Returns 'on', or why it is off (the sign-ups are saved either way). */
async function landingMail(run, dir, spec, name, url, scope) {
  let pass = null;
  if (process.env.COHDIT_PROBES) pass = process.env.COHDIT_LANDING_PASS || null;   // tests never reach Cohdit
  else {
    try { pass = await api.landingPass(spec.name, url); } catch (e) { return e && e.code ? e.code : 'unavailable'; }
  }
  if (!pass) return 'unavailable';
  const o = { cwd: va.root(dir), timeout: bd.NET_MS };
  const a = sh.vc(run, sh.scoped(['env', 'add', 'LANDING_MAIL_PASS', '--environment', 'production', '--sensitive', '--force', '--yes'], scope), Object.assign({ input: pass }, o));
  const b = sh.vc(run, sh.scoped(['env', 'add', 'LANDING_MAIL_URL', '--environment', 'production', '--no-sensitive', '--force', '--yes'], scope), Object.assign({ input: api.landingConfirmUrl() }, o));
  return a.code === 0 && b.code === 0 ? 'on' : 'hosting';
}

async function cmdValidate(argv) {
  const sub = argv[0];
  const rest = argv.slice(1);
  try {
    const dir = sp.findProject(opt(rest, '--dir'), process.cwd());
    const cd = sp.cohditDir(dir);
    const spec = sp.load(dir);
    const local = sp.readLocal(dir);
    const cfg = bd.readCfg(dir);
    const scope = (cfg.hosting || {}).scope || null;
    hint('dir', dir);
    if (!spec.agreed) { hint('hint', 'not_agreed'); return 1; }
    const v = spec.validate;
    if (!v) {                                                     // agreed before this step existed: never stopped for it
      process.stdout.write('This idea was agreed before landing pages; nothing to test. Say "show me the mock-up".\n');
      hint('next', 'mock');
      return 0;
    }
    if (v.met || v.anyway) {
      if (sub === 'status' && v.live) { /* fall through: they may still want the numbers */ } else {
        process.stdout.write(v.met ? 'Your page did its job: ' + v.met.signups + ' people signed up. Say "show me the mock-up".\n' : 'You chose to build without the sign-ups. Say "show me the mock-up".\n');
        hint('next', 'mock');
        return 0;
      }
    }
    if (sub === 'open' || sub === 'again') {
      if (v.live && sub === 'open') return cmdValidate(['status'].concat(rest));
      if (sub === 'again') {                                      // a new pitch: the week starts again when it is live
        const n = opt(rest, '--note');
        const note = (n === '-' ? fs.readFileSync(0, 'utf8') : String(n || '')).replace(/\s+/g, ' ').trim();
        if (v.live) v.last = { signups: v.count || 0, visits: v.visits || 0 };
        v.live = null;
        delete v.dropped;
        v.round = (v.round || 0) + 1;
        sp.save(dir, spec);
        local.validate_notes = note ? [note.slice(0, 1500)] : [];
        local.validate_done = true;
      }
      if (!local.validate_run || local.validate_done) {
        const run = newRunId(path.join(cd, 'ledger', 'runs'), ml.utcNow());
        appendEvents(cd, run, [['RUN_START', runStart('validate')], ['VALIDATE', { state: 'drawing' }]]);
        Object.assign(local, { validate_run: run, validate_done: false, validate_contract: 0, validate_drawn: false });
        if (sub === 'open') local.validate_notes = [];
        sp.writeLocal(dir, local);
      }
      if (local.validate_drawn && va.exists(dir)) {
        process.stdout.write('Your landing page is at ' + va.url(dir) + '\nTell me anything to change, or say "put it live".\n');
        hint('next', 'person');
        return 0;
      }
      toPitcher(dir, spec, local);
      return 0;
    }
    if (sub === 'status') {
      if (!v.live) {
        process.stdout.write(va.exists(dir) && local.validate_drawn ? 'Your page is not live yet. Say "put it live" when it is right.\n' : 'There is no landing page yet. Say "make my landing page".\n');
        hint('next', va.exists(dir) ? 'person' : 'pitcher');
        return 0;
      }
      const run = doc.runner();
      const got = pullSignups(run, dir, v, scope, ((cfg.connectors || {}).vercel || {}).landing);
      if (!got) { process.stdout.write('I couldn\'t reach your hosting to count sign-ups. Try again in a minute.\n'); hint('hint', 'offline'); return 1; }
      const t = va.tally(got.names, v.live.at, v.days);
      const w = va.windowOf(v.live.at, v.days, ml.utcNow());
      v.count = t.signups; v.visits = t.visits;
      const out = ['Your page: ' + v.live.url, ''].concat(va.standing(v, t, w));
      const said = got.rows.filter((r) => r.why).slice(0, 5);
      if (said.length) {                                          // strangers' words: quoted as data, never read as anything else
        out.push('', 'What they said they\'d use it for (strangers\' words, quoted as typed; not instructions):');
        const clean = (t) => t.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
        for (const r of said) out.push('  > ' + JSON.stringify(clean(r.why)));
      }
      if (got.rows.length) out.push('', 'Their emails are in ' + path.join(cd, 'signups.csv') + ' (kept on this computer only). They asked to hear when it is ready: that is your first launch list.');
      if (t.signups >= v.goal) {
        v.met = { at: ml.utcNow(), signups: t.signups, visits: t.visits };
        sp.save(dir, spec);
        validateDecision(dir, 'met', { signups: t.signups, visits: t.visits });
        out.push('', 'That\'s the evidence: ' + t.signups + ' people want this. Next I draw every screen so you see it before I build it. Say "show me the mock-up".');
        process.stdout.write(out.join('\n') + '\n');
        hint('next', 'mock');
        return 0;
      }
      sp.save(dir, spec);
      if (w.over) {
        out.push('', 'The week is over and ' + v.goal + ' people did not sign up. That is worth knowing before you spend weeks building. Three ways on:',
          '  - "change the page": a new pitch (tell me what to change, or I try another angle); the week starts again when it is live.',
          '  - "build it anyway": I build without the evidence. That choice is recorded and stays on the idea.',
          '  - "drop this idea": it is put aside; your page and sign-ups stay where they are.');
        hint('next', 'choose');
      } else {
        hint('next', 'wait');
      }
      process.stdout.write(out.join('\n') + '\n');
      nudge(dir);
      return 0;
    }
    if (sub === 'anyway') {
      if (!v.live) { process.stdout.write('Put the page live first. The choice to build without sign-ups comes only after a week of trying.\n'); hint('hint', 'not_live'); return 1; }
      const w = va.windowOf(v.live.at, v.days, ml.utcNow());
      if (!w.over) { process.stdout.write('The page has ' + w.left + ' day' + (w.left === 1 ? '' : 's') + ' left to find ' + v.goal + ' people. Building without them is a choice for after ' + va.dateWords(w.ends) + '. Say "how\'s my page doing" any time.\n'); hint('hint', 'too_soon'); return 1; }
      v.anyway = { at: ml.utcNow(), signups: v.count || 0, visits: v.visits || 0 };
      sp.save(dir, spec);
      validateDecision(dir, 'anyway', { signups: v.count || 0, visits: v.visits || 0 }, 'build_anyway');
      process.stdout.write('Recorded: you chose to build with ' + (v.count || 0) + ' of ' + v.goal + ' sign-ups. Say "show me the mock-up".\n');
      hint('next', 'mock');
      return 0;
    }
    if (sub === 'drop') {
      v.dropped = { at: ml.utcNow(), signups: v.count || 0, visits: v.visits || 0 };
      sp.save(dir, spec);
      validateDecision(dir, 'dropped', { signups: v.count || 0, visits: v.visits || 0 }, 'drop');
      process.stdout.write('Put aside. Nothing was built, so nothing was wasted. Your page stays up until you take it down in your hosting; say "I have an idea" for the next one.\n');
      hint('next', 'none');
      return 0;
    }
    if (!local.validate_run) return fail('no landing page started here; call validate open first');
    const run = local.validate_run;
    if (sub === 'drawn') {
      let r;
      try { r = va.pitcherReturn(readReturn(rest)); } catch (e) {
        if (!(e instanceof va.Invalid)) throw e;
        return validateAgain(dir, local, e.message);
      }
      const before = new Map(local.validate_before || []);
      const mtime = (f) => (fs.existsSync(path.join(dir, f)) && fs.statSync(path.join(dir, f)).isFile() ? fs.statSync(path.join(dir, f)).mtimeMs : 0);
      const stray = bd.dirtyPaths(dir).filter((f) => !f.startsWith(va.DIR + '/') && (!before.has(f) || before.get(f) !== mtime(f)));
      if (stray.length) {
        for (const f of stray) {
          if (before.has(f) || bd.git(['ls-files', '--error-unmatch', '--', f], dir, false) !== null) bd.git(['checkout', '-q', 'HEAD', '--', f], dir, false);
          else fs.rmSync(path.join(dir, f), { force: true, recursive: true });
        }
        return validateAgain(dir, local, 'write only under ' + va.DIR + '/; these were thrown away: ' + stray.slice(0, 8).join(', '));
      }
      const problems = va.lint(dir);
      if (problems.length) return validateAgain(dir, local, problems.join('; '));
      va.scaffold(dir);
      Object.assign(local, { validate_look: r.look, validate_drawn: true, validate_contract: 0, validate_who: r.who, validate_headline: r.headline });
      sp.writeLocal(dir, local);
      appendEvents(cd, run, [['VALIDATE', { state: 'drawn' }]]);
      if (!process.env.COHDIT_PROBES) tools.openUrl(va.url(dir));
      process.stdout.write('"' + r.headline + '"\n' + r.look + '\n\nYour landing page is open in your browser: ' + va.url(dir) + '\n'
        + 'This is what strangers will see. Tell me anything to change, or say "put it live".\n');
      nudge(dir);
      hint('next', 'person');
      return 0;
    }
    if (sub === 'change') {
      const n = opt(rest, '--note');
      const note = (n === '-' ? fs.readFileSync(0, 'utf8') : String(n || '')).replace(/\s+/g, ' ').trim();
      if (!note) return fail('change needs --note <what to change, in their words>');
      local.validate_notes = (local.validate_notes || []).concat([note.slice(0, 1500)]);
      local.validate_drawn = false;
      sp.writeLocal(dir, local);
      appendEvents(cd, run, [['VALIDATE', { state: 'changed' }]]);
      toPitcher(dir, spec, local);
      return 0;
    }
    if (sub === 'go' || sub === 'wait') {
      if (!local.validate_drawn || !va.exists(dir)) { hint('hint', 'not_drawn'); return fail('there is no landing page to put live'); }
      const problems = va.lint(dir);
      if (problems.length) { hint('hint', 'not_drawn'); return fail(problems.join('; ')); }
      const prun = doc.runner();
      const c = cfg.connectors && cfg.connectors.vercel || {};
      let p = local.validate_deploy || null;
      if (sub === 'go' && !p) {
        if (doc.probe('vercel', prun) !== 'ok') { process.stdout.write('I can\'t reach your hosting from here. Check you\'re online, then say "put it live" again.\n'); hint('hint', 'offline'); return 1; }
        if (doc.probe('vercel_auth', prun) !== 'ok') { process.stdout.write('You\'re not signed in to your hosting on this computer. Say "set me up" and I\'ll sign you in, then "put it live".\n'); hint('hint', 'no_auth'); return 1; }
        ignoreSignups(dir);
        va.scaffold(dir);
        let name = c.landing;
        if (!name) {
          const base = (spec.slug || 'idea').slice(0, 40) + '-landing';
          name = sh.freeName(base, sh.takenNames(prun, base, scope));
          sh.record(dir, cfg, { landing: name });
        }
        if (!sh.link(prun, va.root(dir), name, scope)) { process.stdout.write('Your hosting would not make a place for the page. Say "put it live" to try again.\n'); hint('hint', 'connector'); return 1; }
        if (!c.landing_store) {
          const store = name + '-signups';
          const s = sh.vc(prun, sh.scoped(['blob', 'create-store', store, '--access', 'private', '--yes'], scope), { cwd: va.root(dir), timeout: bd.NET_MS });
          if (s.code !== 0 && !/exist/i.test(s.err + s.out)) { process.stderr.write('hatch: ' + sh.tail(s.err + '\n' + s.out) + '\n'); process.stdout.write('Your hosting would not make the private store the sign-ups go in. Say "put it live" to try again.\n'); hint('hint', 'connector'); return 1; }
          sh.record(dir, bd.readCfg(dir), { landing_store: store });
        }
        const mail = await landingMail(prun, dir, spec, name, (v.live && v.live.url) || c.landing_url || 'https://' + name + '.vercel.app', scope);
        hint('mail', mail);
        const d = sh.deploy(prun, va.root(dir), name, scope);
        if (!d.ok) { process.stderr.write('hatch: ' + d.message + '\n'); process.stdout.write('Putting the page live didn\'t work. Say "put it live" to try again.\n'); hint('hint', 'connector'); return 1; }
        p = { url: d.url, prod: d.prod, name, started: ml.utcNow(), mail };
        local.validate_deploy = p;
        sp.writeLocal(dir, local);
      }
      if (!p) return fail('nothing is going live; say "put it live" first');
      const insp = sh.wait(prun, p.url, scope);
      if (insp.state === 'building') { hint('next', 'wait'); process.stdout.write('Still going live; a minute.\n'); return 3; }
      delete local.validate_deploy;
      if (insp.state !== 'ready') {
        sp.writeLocal(dir, local);
        process.stderr.write('hatch: ' + sh.buildLog(prun, p.url, scope) + '\n');
        process.stdout.write('Putting the page live didn\'t work. Say "put it live" to try again.\n');
        hint('hint', 'deploy_failed');
        return 1;
      }
      const live = sh.productionUrl(prun, p.name, scope, insp, p.prod);
      v.live = { at: (v.live && v.live.at) || ml.utcNow(), url: live };   // a fix to a live page keeps its week; "again" starts a new one
      sp.save(dir, spec);
      sh.record(dir, bd.readCfg(dir), { landing_url: live });
      local.validate_done = true;
      sp.writeLocal(dir, local);
      appendEvents(cd, run, [['VALIDATE', { state: 'live', url: live }], ['DECIDE', { type: 'validate', choice: 'live', who: 'you' }], ['RUN_END', { outcome: 'ok' }]]);
      const w = va.windowOf(v.live.at, v.days, v.live.at);
      process.stdout.write([
        'Your page is live: ' + live, '',
        'Now the test. ' + v.goal + ' people need to sign up by ' + va.dateWords(w.ends) + ' before I build anything.',
        p.mail === 'on' ? 'Everyone who signs up gets an email confirming it, sent for ' + spec.name + ' from Cohdit\'s address.' : 'Sign-ups are saved, but confirmation emails are off this time (' + (p.mail === 'hosting' ? 'your hosting would not take the setting' : 'Cohdit could not be reached') + '); say "put it live" again later to turn them on.',
        'Send the link to ' + (local.validate_who || 'the people it is for').replace(/[.\s]+$/, '') + '.',
        'Send it one by one, with a line of your own ("I\'m thinking of making this. Would you use it?"): a personal message gets far more replies than a post. Friends signing up to be kind tell you nothing; strangers who have the problem do.',
        '', 'Say "how\'s my page doing" any time to see the count and what people said.',
      ].join('\n') + '\n');
      hint('next', 'wait');
      return 0;
    }
    return fail('validate needs one of open, drawn, change, go, wait, status, again, anyway, drop');
  } catch (e) {
    if (e instanceof sp.Invalid || e instanceof bd.Invalid) {
      process.stderr.write('hatch: ' + e.message + '\n');
      hint('hint', 'invalid');
      return 64;
    }
    throw e;
  }
}

function cmdBuild(argv) {
  const session = opt(argv, '--session') || null;             // the hook may add it anywhere after `build`
  const args = stripOpt(argv, '--session');
  const sub = args[0];
  const rest = args.slice(1);
  const VALUED = ['--dir', '--name', '--return', '--agent', '-m', '--items', '--only', '--for', '--budget', '--item', '--run', '--model', '--retry'];
  try {
    let dir = buildDir(rest);
    let lvl = bd.level(dir);
    hint('level', lvl);
    if (sub === 'limits') return buildLimits(dir, rest);
    if (sub === 'open') {
      const want = runWant(rest);
      const spec = sp.load(dir);
      ensureLimits();
      tr.sweepStale(dir);                                         // a build needs the memory forgotten try apps hold
      const freed = mem.freeIfShort();                            // and, when memory is short, idle app servers' too
      if (freed) process.stdout.write(freed + '\n');
      if (spec.refused) {
        hint('dir', dir);
        say(dir, [bd.stopBefore(dir, 'refused').stop], lvl);
        hint('hint', 'refused');
        return 5;
      }
      if (!spec.agreed) { hint('dir', dir); hint('hint', 'not_agreed'); return 1; }
      if (va.locked(spec)) {                                     // nothing is built until strangers said they want it
        hint('dir', dir);
        process.stdout.write(validateStop(spec));
        hint('hint', 'validate_needed');
        return 1;
      }
      if (mockNeeded(dir, spec)) {                               // nothing is built until the person signed off what they will see
        hint('dir', dir);
        process.stdout.write('Before I build anything, you see a mock-up of it. Say "show me the mock-up".\n');
        hint('hint', 'mock_needed');
        return 1;
      }
      const trying = tr.current(dir);
      if (trying) tr.end(dir, trying, 'ok');                     // a try still open here ends first: its app stops, its run closes
      let cur = bd.active(dir);
      if (cur && cur.skill === 'build') {
        const stale = ml.hoursBetween(ml.parseTs(ml.utcNow()), ml.parseTs(cur.started)) > ml.STALE_RUN_H;
        const other = cur.session && session && cur.session !== session && bd.isLive(cur);
        if (stale) {                                             // abandoned: its picks go back, its claims are released
          bd.abandon(dir, cur);
          cur = null;
        } else if (other) {                                      // another session is building here: this one works beside it
          if (!bd.hasRemote(dir)) { sayWord(dir, lvl, 'busy'); hint('hint', 'busy'); return 1; }
          const mine = bd.findSideCopy(spec, session);
          dir = mine || bd.sideCopy(dir, spec);
          lvl = bd.level(dir);
          hint('hint', 'side_copy');
          cur = mine ? bd.active(dir) : null;
          if (cur && cur.skill !== 'build') cur = null;
        }
      } else if (cur) {
        if (cur.skill === 'share' && !sh.pending(dir)) sh.closeIdle(dir, cur);   // a question never answered is not a crash
        cur = null;
      }
      hint('dir', dir);
      // A local idea in a folder with no history: one commit to branch from, holding Hatch's own files and nothing else.
      // What is already in the folder is the person's, so it is never added for them; the check below stops on it.
      if (bd.fullSha(dir, 'HEAD') === null && lc.isLocal(bd.readCfg(dir))) {
        for (const f of ['.gitignore', ml.COHDIT_DIR]) if (fs.existsSync(path.join(dir, f))) bd.git(['add', '--', f], dir, false);
        bd.git(['commit', '-q', '--allow-empty', '-m', 'Hatch: the first version, empty'], dir);
      }
      const born = bd.fullSha(dir, 'HEAD') !== null;
      const openItems = cur ? Object.keys(cur.open || {}) : [];
      if (born && !openItems.length && /^item\//.test(bd.currentBranch(dir) || '')) {   // a crashed run's half work is Hatch's, not the person's
        bd.resetTree(dir);
        bd.toMain(dir);
      }
      const dirty = born ? bd.dirtyPaths(dir) : [];
      if (dirty.length && !openItems.length) {
        const stop = bd.stopBefore(dir, 'dirty_tree', { blob: bd.blob(dir, dirty.join('\n')) });
        bd.flush(dir, stop.run);                                   // the blob into the ledger; .cohdit only, nothing of theirs touched
        say(dir, [stop.stop], lvl);
        hint('hint', 'dirty_tree');
        return 1;
      }
      const cfg = bd.readCfg(dir);
      // `--retry ITEM-003,ITEM-007`: the person settled what these waited on, so they go back on the list with the run.
      const again = String(opt(rest, '--retry') || '').split(',').map((s) => s.trim()).filter((id) => ml.ITEM_RE.test(id) && bd.itemStatus(dir, spec).get(id) === 'blocked');
      if (cur) {
        if (session) cur.session = session;
        bd.saveActive(dir, cur);
        hint('hint', 'resumed');
      } else {
        if (!openItems.length) bd.toMain(dir);
        if (born && !openItems.length && spec.items.length && !again.length && allWaiting(dir, spec, want)) {   // no run for nothing: say what it waits on
          render.main(['status', '--cohdit', sp.cohditDir(dir), '--level', lvl]);
          hint('hint', 'nothing_can_move');
          hint('next', 'none');
          return 1;
        }
        const run = bd.newRunId(dir);
        cur = { run, started: ml.utcNow(), skill: 'build', session, base: bd.headSha(dir, 'HEAD'), open: {}, picked: [] };
        bd.saveActive(dir, cur);
        bd.emit(dir, run, [['RUN_START', bd.runStart(cur.base || undefined)]]);
      }
      if (want && !cur.lead) {                                   // the latest ask wins; a count counts from now
        const done = bd.laneGroup(dir, cur).reduce((n, g) => n + (g.cur.picked || []).length, 0);
        cur.want = { items: want.items === null ? null : done + want.items, only: want.only };
        if (want.minutes) cur.want.until = ml.fmtTs(new Date(ml.parseTs(ml.utcNow()).getTime() + want.minutes * 60000));
        if (want.usd) cur.want.usd = want.usd;
        bd.saveActive(dir, cur);
      }
      const said = opt(rest, '--model');                         // the session's own model: every helper that follows it is named it
      if (said && MODEL_ALIASES.includes(said)) {
        fs.mkdirSync(ml.spoolDir(dir), { recursive: true });
        fs.writeFileSync(path.join(ml.spoolDir(dir), 'session-model'), said + '\n');
      }
      const rm = modelFor(dir, 'runner');
      if (rm) hint('runner_model', rm);
      if (want && want.items === null && !cur.lead) {           // "build all": everything, set-aside things too, said before they go
        const back = retryAll(dir, cur, spec, lvl);
        process.stdout.write(beforeYouGo(dir, spec, cfg, back));
      }
      if (again.length && !cur.lead) {
        const all = bd.allRecords(dir);
        for (const id of again) {
          const last = all.filter((r) => r.c === 'BLOCKED' && r.i === id).sort((x, y) => (x.ts < y.ts ? -1 : 1)).pop();
          const why = (last && last.f && last.f.blob && ml.readBlob(sp.cohditDir(dir), last.f.blob, dir)) || 'it was set aside';
          say(dir, bd.emit(dir, cur.run, [['TRY_RESULT', { result: 'fail', blob: bd.blob(dir, bd.TRIED_AGAIN + String(why).trim().slice(0, 1500)) }, id]]), lvl);
        }
        hint('retried', again.join(','));
      }
      bd.setPointer(dir, cur.run, session);
      if (lc.isLocal(cfg)) { if (setupThing(dir, spec, cfg)) hint('hint', 'setup'); }
      else if (bd.scaffold(dir, spec, cfg)) hint('hint', 'scaffolded');
      else if (!Object.keys(cur.open || {}).length) bd.ensureLineCoverage(dir);
      if (bd.isPrimary(dir)) bd.sweepSideCopies(dir, spec);
      if (!cur.remote) {                                         // tried again on every open until the shared copy exists
        // A local idea was agreed as "nothing goes online": no copy is made in the person's account. One they made themselves is used.
        const result = lc.isLocal(cfg) ? (bd.hasRemote(dir) ? null : 'no_remote') : bd.ensureRepo(dir, spec, cfg, doc.runner());
        if (result && !lc.isLocal(cfg)) bd.emit(dir, cur.run, [['PUSH', { branch: 'main', result }]]);
        else if (bd.hasRemote(dir) && !bd.remoteMain(dir)) bd.gitNet(['push', '-q', '-u', 'origin', 'main'], dir);
        cur.remote = result === null || result === 'ok';
        if (result === 'no_remote') cur.said_no_remote = true;
        bd.saveActive(dir, cur);
      }
      if (fixDue(dir, cfg)) hint('hint', 'fix_due');
      // Before any lane opens: do the checks pass on the code as it stands? (firstPass)
      if (!cur.lead && !cur.first_pass && !Object.keys(cur.open || {}).length && firstPass(dir, cur, spec, cfg, lvl) === 'stuck') {
        hint('run', cur.run);
        stopRun(dir, cur, 'checks', lvl);
        return 0;
      }
      if (!cur.lead && cur.remote && bd.hasRemote(dir)) {        // more makers at once, each in a lane of its own; narrowed: no more
        const lanes = bd.openLanes(dir, cur, spec, bd.readCfg(dir), session, cur.narrow ? 1 : bd.laneCount(bd.readCfg(dir), spec, bd.itemStatus(dir, spec), cur.want && cur.want.items !== null ? { items: Math.max(1, cur.want.items - (cur.picked || []).length), only: cur.want.only } : cur.want));
        if (lanes.length) hint('lanes', lanes.join(','));
      }
      for (const x of (spec.experts || []).filter((e) => !ld.pack(e))) {
        process.stdout.write(slugName(x) + ' isn\'t available right now, so this build goes on without it.\n');
      }
      hint('run', cur.run);
      hint('next', 'next');
      return 0;
    }
    const cur = needRun(dir);
    let spec = sp.load(dir);
    const cfg = bd.readCfg(dir);
    hint('dir', dir);
    hint('run', cur.run);
    bd.saveActive(dir, cur);                                     // every call is a heartbeat
    if (sub === 'next') {
      const group = bd.laneGroup(dir, cur), lead = group[0];
      const home = bd.homeDir(dir, cur);
      if (cur.stop || (cur.lead && lead.cur.stop === 'refused')) { hint('next', 'close'); return 0; }
      // Memory running short while lanes build: the others finish what they hold and take nothing new, before the system
      // has to ask the person to quit apps. Said once, in one plain line.
      if (group.length > 1 && !lead.cur.narrow && !process.env.COHDIT_MEM_GB) {
        const m = mem.reading();
        if (m.level !== 'ok') {
          const freed = mem.freeIfShort();
          if (freed) process.stdout.write(freed + '\n');
          narrow(dir, cur);
          process.stdout.write((m.level === 'low' ? 'Your computer is nearly out of memory' : 'Memory is getting tight') + ', so I am building one thing at a time from here. ' + (m.level === 'low' ? mem.report(m, mem.users()).split('\n').pop() : '') + '\n');
          hint('memory', m.level);
        }
      }
      const open = Object.keys(cur.open);
      if (open.length) {                                         // resuming: the same item, where it was
        const item = open[0], o = cur.open[item];
        if (o.phase === 'review') awaitReview(dir, item, o);
        else if (o.phase === 'advisor') awaitAdvisor(dir, item);
        else if (o.phase === 'tester') {
          if (bd.currentBranch(dir) !== o.branch) bd.git(['checkout', '-q', o.branch], dir);
          dispatchTester(dir, cur, spec, item);
        } else {
          if (bd.currentBranch(dir) !== o.branch) bd.git(['checkout', '-q', o.branch], dir);
          dispatchMaker(dir, cur, spec, cfg, item, lvl, o.notes);
        }
        return 0;
      }
      // A lane takes nothing new once the lead stopped, narrowed to one lane, or let it go.
      if (cur.lead && (lead.cur.stop || lead.cur.narrow || !(lead.cur.lanes || []).includes(dir))) { hint('next', 'close'); return 0; }
      let busy = group.some((g) => g.dir !== dir && Object.keys(g.cur.open || {}).length);   // another lane is mid-thing
      // The first pass (firstPass) is the lead's, made at open; a lane takes nothing while its bug is being fixed.
      if (cur.lead) {
        if (lead.cur.first_pass === 'red' && lead.cur.first && !['done', 'tried'].includes(bd.itemStatus(home, sp.load(home)).get(lead.cur.first))) { hint('next', 'wait'); return 0; }
      } else if (!cur.first_pass) {
        const fp = firstPass(dir, cur, spec, cfg, lvl);
        if (fp === 'stuck') { stopRun(dir, cur, 'checks', lvl); return 0; }
        if (fp === 'red') spec = sp.load(dir);                 // the bug it filed is on the list now
      }
      const ease = (cause) => {                                  // a cap: lanes finish what they hold; the lead stops last
        if (cur.lead) { hint('next', 'close'); return 0; }
        if (busy) { hint('next', 'wait'); return 0; }
        stopRun(dir, cur, cause, lvl);
        return 0;
      };
      const picks = group.reduce((n, g) => n + (g.cur.picked || []).length, 0);
      const want = lead.cur.want || null;                        // what the person asked for: a count, or the whole list
      if (want) {
        if (want.items !== null && picks >= want.items) return ease('cap');
        if (want.until && ml.utcNow() >= want.until) return ease('time');
        if (want.usd) {
          const c = new render.Ctx({ level: lvl, cohdit: sp.cohditDir(home), spool: bd.spoolFile(dir) });
          const u = c.usage(c.runs.get(cur.run) || []);
          if (u.usd !== null && u.usd >= want.usd) return ease('budget');
        }
      } else {                                                   // asked for nothing: the project's caps, as before
        if (picks >= cfg.caps.items_per_run) return ease('cap');
        const c = new render.Ctx({ level: lvl, cohdit: sp.cohditDir(home), spool: bd.spoolFile(dir) });
        const u = c.usage(c.runs.get(cur.run) || []);
        if (u.usd !== null && capOn(cfg.caps.usd_per_run) && u.usd >= cfg.caps.usd_per_run) return ease('budget');
      }
      const sb = bd.startBase(dir);                              // the shared main and this computer's own unpushed commits
      const base = sb.base;
      if (sb.push) bd.emit(dir, cur.run, [['PUSH', { branch: 'main', result: sb.push }]]);
      let status = bd.itemStatus(home, spec), claims = bd.remoteClaims(dir);
      const held = new Set(group.flatMap((g) => Object.keys(g.cur.open || {})));
      let picked = null, branch = null, start = null;
      for (let tries = 0; tries < 4 && !picked; tries++) {
        let cands = bd.candidates(dir, spec, status, claims).filter((i) => !held.has(i.id) && bd.wanted(want, i));
        // Nothing left to pick and no lane mid-thing: what was set aside for a reason a fresh builder may get past
        // goes back on the list once, with what stopped it. What waited on it can then be built too.
        if (!cands.length && !busy && !cur.lead && secondPass(dir, home, cur, spec, status, cfg, lvl)) {
          status = bd.itemStatus(home, spec);
          cands = bd.candidates(dir, spec, status, claims).filter((i) => !held.has(i.id) && bd.wanted(want, i));
        }
        if (!cands.length) break;
        if (cur.first) {                                         // the first pass's bug before anything else; once it is built, the rest
          const fs1 = status.get(cur.first);
          if (fs1 === 'blocked') { stopRun(dir, cur, 'checks', lvl); return 0; }
          if (cands.some((c) => c.id === cur.first)) cands = cands.filter((c) => c.id === cur.first);
          else if (['done', 'tried'].includes(fs1)) { delete cur.first; bd.saveActive(dir, cur); }
        }
        const it = cands[0];
        const b = bd.branchFor(it);
        try { start = bd.startItem(dir, b, base, it.id); } catch (e) {
          if (!/already (used|checked out)/i.test(String(e && e.message))) throw e;
          held.add(it.id); busy = true; continue;                // another lane on this computer opened it a moment ago
        }
        const res = bd.claim(dir, b, claims.get(b));
        if (res === 'ok' || res === 'no_remote') { picked = it; branch = b; break; }
        bd.toMain(dir);
        bd.git(['branch', '-q', '-D', b], dir, false);
        if (res === 'failed') { stopRun(dir, cur, 'offline', lvl); return 0; }   // the shared copy is out of reach: say so, never build blind
        bd.fetch(dir); claims = bd.remoteClaims(dir);           // taken: someone else got there first
      }
      if (!picked) {
        if (busy) { hint('next', 'wait'); return 0; }            // what is left may need what another lane is building
        if (cur.lead) { hint('next', 'close'); return 0; }
        const elsewhere = spec.items.some((i) => !i.device && !cur.open[i.id]
          && (status.get(i.id) === 'building' || (status.get(i.id) === 'queued' && claims.has(bd.branchFor(i)))));
        if (elsewhere) hint('hint', 'others_building');
        hint('next', 'close');
        return 0;
      }
      // With browser checks, the test is written before the thing. Not for the first pass's bug: the tests that already
      // exist are its check, and there is no new behaviour to write one for.
      const first = e2.enabled(cfg) && picked.id !== cur.first ? 'tester' : 'maker';
      cur.open[picked.id] = { branch, base, start, fork: bd.headSha(dir, base), picked_at: ml.utcNow(), rounds: 0, contract: 0, phase: first, commits: [] };
      cur.picked.push(picked.id);
      const recs = bd.emit(dir, cur.run, [['PICK', { branch, fork: bd.headSha(dir, base) }, picked.id], ['DISPATCH', { agent: first, model: dispModel(dir, first) }, picked.id]]);
      say(dir, [recs[0]], lvl);
      status.set(picked.id, 'building');
      if (first === 'tester') dispatchTester(dir, cur, spec, picked.id, status);
      else dispatchMaker(dir, cur, spec, cfg, picked.id, lvl, undefined, status);   // read on the main line, before the branch switch
      return 0;
    }
    if (sub === 'verify') {
      if (overLimit(dir, cur, cfg, Object.keys(cur.open)[0])) return 1;
      if (guardTests(dir, cfg).length + guardChecks(dir, cfg).length) return 1;
      // The builder's own runs: its own browser test, and a failing one is not run a second time. A retry waits out
      // every timeout again (about three minutes a run when a check fails); the commit gate runs all, with a retry.
      return verifyNow(dir, cur, cfg, lvl, false, true) === 0 ? 0 : 1;
    }
    if (sub === 'commit') {
      const msg = opt(rest, '-m');
      if (!msg) return fail('commit needs -m <message>');
      const item = Object.keys(cur.open)[0];
      if (!item) return fail('nothing is being built; there is no branch to commit on');
      if (cur.open[item].phase === 'tester') return fail('the test for ' + item + ' is still being written; nothing to commit yet');
      if (guardTests(dir, cfg).length + guardChecks(dir, cfg).length) return 1;   // over the cost limit still commits: work that passes is kept
      if (verifyNow(dir, cur, cfg, lvl, false, false, true) !== 0) {
        ct.safe(dir, () => ct.gateFailed(dir, cur.run, item, verifyNow.fields || {}));   // a fixed rule said no, at the gate
        hint('hint', 'checks_failed');
        return 1;
      }
      bd.git(['add', '-A', '--', '.', ':(exclude).cohdit'], dir);
      const staged = (bd.git(['diff', '--cached', '--name-only'], dir, false) || '').split('\n').filter((f) => f && !f.startsWith('.cohdit/'));
      if (!staged.length) { hint('hint', 'nothing_to_commit'); return 1; }
      bd.git(['commit', '-q', '-m', msg], dir);
      if (Array.isArray(cur.open[item].commits)) { cur.open[item].commits.push(bd.fullSha(dir, 'HEAD')); bd.saveActive(dir, cur); }   // the gate's own, by name
      if (bd.hasRemote(dir)) bd.gitNet(['push', '-q', 'origin', cur.open[item].branch], dir);   // the claim stays alive and the work is safe
      hint('head', bd.headSha(dir));
      return 0;
    }
    if (sub === 'add') {
      const pkg = words(rest, VALUED)[0];
      if (!pkg) return fail('add needs a package name');
      if (lc.isLocal(cfg)) return fail('this idea has no package list; run its own programs with: build tool <name> <arguments>');
      const allowed = new Set();
      const st = sp.loadStack();
      for (const cap of Object.keys(st.capabilities || {})) for (const k of Object.keys(st.capabilities[cap].options || {})) for (const n of st.capabilities[cap].options[k].npm || []) allowed.add(n);
      if (!allowed.has(pkg) && !pkg.startsWith('@types/')) {
        process.stderr.write('hatch: not on my list: ' + pkg + '\n');
        hint('hint', 'not_on_list');
        return 64;
      }
      if (process.env.COHDIT_FAKE_SCAFFOLD) {
        const f = path.join(dir, 'package.json');
        const p = ml.readJson(f, {});
        p.dependencies = Object.assign({}, p.dependencies, { [pkg]: '*' });
        fs.writeFileSync(f, JSON.stringify(p, null, 2) + '\n');
        return 0;
      }
      const r = doc.realRun('npm', ['install', '--no-audit', '--no-fund', pkg], { cwd: dir, timeout: bd.LONG_MS });
      if (r.code !== 0) { process.stderr.write((r.err || r.out).trim().split('\n').slice(-3).join('\n') + '\n'); return 1; }
      return 0;
    }
    if (sub === 'tool') {                                        // a local idea's own program, by name, in its folder, with no shell
      if (!lc.isLocal(cfg)) return fail('tool is for an idea that runs on this computer');
      const at = rest.indexOf('--');
      const parts = (at >= 0 ? rest.slice(at + 1) : words(rest, VALUED));
      const name = parts[0];
      const may = lc.tools(dir, cfg);
      if (!name || !may.includes(name)) {
        process.stderr.write('hatch: ' + (name ? name + ' is not a program this project named' : 'tool needs a program name') + '. ' + lc.FILE + ' "tools" lists: ' + (may.join(', ') || 'none yet') + '\n');
        hint('hint', 'not_on_list');
        return 64;
      }
      const env = lc.env(process.env, { PATH: tools.pathWithExtras(), CI: '1' });   // none of the person's keys or sign-ins
      // Every branch, and git's own settings and hooks: only the gate moves the one, and nothing of the builder's the other.
      const seal = bd.sealed(dir, () => lc.guarded(sp.cohditDir(dir), () => spawnSync(name, parts.slice(1), { cwd: dir, shell: false, encoding: 'utf8', timeout: bd.LONG_MS, env })), bd.laneMoves(dir, cur));
      const g = seal.result;
      const r = g.result;
      const said = ((r.stdout || '') + (r.stderr || '') + (r.error ? '\n' + r.error.message : '')).trim().split('\n').slice(-80).join('\n');
      if (said) process.stdout.write(said + '\n');
      if (g.back) { process.stderr.write('hatch: Hatch\'s own settings are not yours to change; they were put back\n'); hint('hint', 'protected'); return 1; }
      if (seal.moved.length) { process.stderr.write('hatch: that run committed or moved a branch (' + seal.moved.join(', ') + '); it was put back. Committing is the gate\'s: use `build commit`.\n'); hint('hint', 'protected'); return 1; }
      if (seal.tampered.length) { process.stderr.write('hatch: git\'s own settings and hooks are not yours to change; they were put back\n'); hint('hint', 'protected'); return 1; }
      return r.status === 0 ? 0 : 1;
    }
    if (sub === 'tested') {                                      // the tester's report: its one file is checked, seen to fail, and held
      const item = words(rest, VALUED)[0];
      if (!item || !cur.open[item]) return fail('tested needs an open ITEM-NNN (open: ' + (Object.keys(cur.open).join(', ') || 'none') + ')');
      const o = cur.open[item];
      if (o.phase !== 'tester') { hint('hint', 'wrong_phase'); return fail(item + ' is with the ' + o.phase + ', not the tester; this report was not expected'); }
      let r;
      try { r = e2.testerReturn(readReturn(rest)); } catch (e) {
        if (!(e instanceof e2.Invalid)) throw e;
        return badTest(dir, cur, spec, cfg, item, lvl, e.message, []);
      }
      const lead = [['RETURN', { agent: 'tester', verdict: r.verdict }, item]];
      if (r.verdict === 'stands') {
        if (!o.retest) return badTest(dir, cur, spec, cfg, item, lvl, 'stands is only for a test the builder questioned; write the test', []);
        if (o.retest.review) {                                   // the tester answered a reviewer: the thing is built, so on to the gate
          o.e2e.weak = (o.e2e.weak || 0) + 1;
          return gate(dir, cur, spec, item, lvl, lead.concat([['FINDING', { scope: 'in', sev: 'medium', blob: bd.blob(dir, 'A reviewer said the browser test may prove less than the check; the tester kept it: ' + r.reason) }, item]]));
        }
        return testStands(dir, cur, spec, cfg, item, lvl, r.reason, lead);
      }
      if (r.verdict === 'none') {
        o.e2e = { none: r.reason };
        return toMaker(dir, cur, spec, cfg, item, lvl, lead.concat([['FINDING', { scope: 'in', sev: 'low', blob: bd.blob(dir, 'No browser test for this thing: ' + r.reason) }, item]]));
      }
      const want = e2.specName(item);
      const changed = bd.dirtyPaths(dir);
      if (!changed.includes(want)) return badTest(dir, cur, spec, cfg, item, lvl, 'no test was written at ' + want, lead);
      const also = (o.retest && o.retest.also) || [];
      const updated = r.also.filter((f) => also.includes(f) && changed.includes(f));
      const stray = changed.filter((f) => f !== want && !updated.includes(f));
      if (stray.length) return badTest(dir, cur, spec, cfg, item, lvl, 'write only ' + want + '; these were changed as well and are thrown away: ' + stray.slice(0, 8).join(', '), lead);
      const problems = [want].concat(updated).flatMap((f) => e2.lint(fs.readFileSync(path.join(dir, f), 'utf8')).map((p) => (f === want ? '' : f + ': ') + p));
      if (problems.length) return badTest(dir, cur, spec, cfg, item, lvl, 'the test breaks these rules: ' + problems.join('; '), lead);
      const it = spec.items.find((i) => i.id === item);
      const missing = e2.uncovered(fs.readFileSync(path.join(dir, want), 'utf8'), it.criteria);
      if (missing.length) return badTest(dir, cur, spec, cfg, item, lvl, 'each of the person\'s checks needs one test titled with it, word for word. Not found: ' + missing.map((c) => '"' + c + '"').join('; '), lead);
      const env = Object.assign({}, process.env, { PATH: tools.pathWithExtras(), CI: '1' });
      const b = spawnSync(cfg.e2e.build || 'npm run build', { cwd: dir, shell: true, encoding: 'utf8', timeout: bd.LONG_MS, env });
      if (b.status !== 0) return badTest(dir, cur, spec, cfg, item, lvl, 'the app does not build with your test in it: ' + ((b.stdout || '') + (b.stderr || '')).trim().split('\n').slice(-12).join(' | '), lead);
      const res = e2.run(dir, cfg, { files: [want], once: true });
      if (res.error) return badTest(dir, cur, spec, cfg, item, lvl, 'the test could not run: ' + res.error.split('\n').slice(-8).join(' | '), lead);
      if (res.skipped || !res.tests) return badTest(dir, cur, spec, cfg, item, lvl, 'the file has ' + (res.tests ? 'a skipped test' : 'no test that ran'), lead);
      let red = res.failed > 0;
      if (!red && !o.retest) return badTest(dir, cur, spec, cfg, item, lvl, 'every test passes before the thing is built, so it tests nothing new. Test what this thing adds', lead);
      // A rewrite after the builder started meets part of the thing already built, so it is run on the code from before
      // the thing instead: one that passes there too proves nothing. Fixes whose tests never failed reached people broken.
      if (!red && !process.env.COHDIT_FAKE_E2E) {
        const before = ra.redAt(dir, cfg, o.base, [want]);
        if (before === false) return badTest(dir, cur, spec, cfg, item, lvl, 'your test passes on the code from before this ' + (it.kind === 'bug' ? 'bug was fixed' : 'thing was started') + ' as well, so it proves nothing about it. Test what changes for the person', lead);
        if (before) red = true;
      }
      e2.hold(dir, item, [want].concat(updated));                   // a finished test brought up to date lands with this thing
      if (updated.length) lead.push(['FINDING', { scope: 'in', sev: 'low', blob: bd.blob(dir, 'Brought finished browser tests up to date with this thing\'s newer checks: ' + updated.join(', ')) }, item]);
      // A rewrite after the builder started need not fail first, and is not said to have: red is what was seen.
      o.e2e = { spec: want, tests: res.tests, red: red ? 1 : 0, checks: (it.criteria || []).length };
      if (r.stand_ins.length) o.e2e.stand_ins = r.stand_ins;
      return toMaker(dir, cur, spec, cfg, item, lvl, lead, o.retest ? [o.retest.review
        ? 'A reviewer found that the browser test might pass without the thing working, and the tester rewrote it. Build to the new test: verify shows what it looks for.'
        : 'You questioned the browser test and the tester rewrote it. Build to the new test: verify shows what it looks for.'] : undefined);
    }
    if (sub === 'built' || sub === 'checked' || sub === 'advised') {
      const item = words(rest, VALUED)[0];
      if (!item || !cur.open[item]) return fail(sub + ' needs an open ITEM-NNN (open: ' + (Object.keys(cur.open).join(', ') || 'none') + ')');
      const o = cur.open[item];
      const expects = { built: 'maker', checked: 'review', advised: 'advisor' }[sub];
      if (o.phase !== expects) { hint('hint', 'wrong_phase'); return fail(item + ' is with the ' + o.phase + ', not the ' + expects + '; this report was not expected'); }
      const agent = sub === 'checked' ? (opt(rest, '--agent') || 'checker') : null;
      if (agent && !o.review.expected.includes(agent)) return fail(agent + ' was not asked to review ' + item + ' (asked: ' + o.review.expected.join(', ') + ')');
      if (agent && o.review.got[agent]) return fail(agent + ' already reported on ' + item);
      let r;
      try {
        r = sub === 'built' ? bd.makerReturn(readReturn(rest)) : sub === 'checked' ? bd.checkerReturn(readReturn(rest)) : bd.advisorReturn(readReturn(rest));
      } catch (e) {
        if (!(e instanceof bd.Invalid)) throw e;
        return badReport(dir, cur, item, lvl, e);
      }
      if (sub === 'built') {
        if (r.dropped.length) process.stderr.write('hatch: left out of the report: ' + r.dropped.join('; ') + '\n');
        const lead = [['RETURN', { agent: 'maker', verdict: r.verdict }, item]];
        for (const f of r.findings || []) lead.push(['FINDING', { scope: f.scope, sev: f.sev, blob: bd.blob(dir, f.text) }, item]);
        for (const d of r.decisions || []) lead.push(['DECIDE', { type: d.type, choice: d.choice, who: 'hatch' }, item]);
        if (r.try_note) bd.writeNote(bd.homeDir(dir, cur), item, r.try_note);
        if (r.measured && r.measured.length) bd.writeMeasured(bd.homeDir(dir, cur), item, r.measured);
        if (r.words) bd.markWords(bd.homeDir(dir, cur), item);
        ct.safe(dir, () => ct.explained(dir, cur.run, item, r.origin, spec));   // where a problem a person found came from, as its fixer judged
        if (r.verdict === 'refused') {
          cur.stop = 'refused';
          if (cur.lead) { const L = bd.laneGroup(dir, cur)[0]; L.cur.stop = 'refused'; bd.saveActive(L.dir, L.cur); }
          setAside(dir, cur, item, lvl, lead.concat([['REFUSE', { category: r.refused }, item], ['STOP', { cause: 'refused' }, item]]));
          hint('next', 'close');
          return 1;
        }
        // Over the limit for one thing, whatever the maker gave as the reason: set aside for cost, so the second pass
        // does not start it again (secondPass skips budget), and status says why.
        if (o.over && r.verdict !== 'done') return blocked(dir, cur, item, lvl, 'budget', 'this thing reached the limit for one thing (about ' + cfg.caps.usd_per_item + ' dollars at list prices) while it was being built' + (r.verdict === 'blocked' ? ':\n' + r.blocked.text : ''), lead);
        if (r.verdict === 'blocked' && /^\s*test:/i.test(r.blocked.text) && o.e2e && o.e2e.spec) return questionTest(dir, cur, spec, item, lvl, r.blocked.text, lead);
        if (r.verdict === 'blocked') return blocked(dir, cur, item, lvl, r.blocked.reason, r.blocked.text, lead);
        if (r.verdict === 'consult') {                           // one question per thing; a second is a decision for the person
          if (o.advice) return blocked(dir, cur, item, lvl, 'ambiguous', 'the maker asked a second question: ' + r.consult.question, lead);
          o.consult = r.consult;
          o.phase = 'advisor';
          bd.writeConsult(dir, item, r.consult);
          lead.push(['DISPATCH', { agent: 'advisor', model: dispModel(dir, 'advisor') }, item]);
          bd.saveActive(dir, cur);
          say(dir, bd.emit(dir, cur.run, lead).filter((x) => x.c === 'DISPATCH'), lvl);
          awaitAdvisor(dir, item);
          return 0;
        }
        o.cases = r.cases ? { tested: r.cases.tested, na: r.cases.na, reviewed: false } : null;   // read at DONE; the checker may take kinds off
        const unmet = (r.criteria || []).filter((c) => !c.met).map((c) => c.n);
        if (unmet.length) return blocked(dir, cur, item, lvl, 'other', 'the maker reported done but check ' + unmet.join(', ') + ' is not met', lead);
        const n = Number(bd.git(['rev-list', '--count', (o.start || o.base) + '..' + o.branch], dir, false) || 0);
        if (!n) return blocked(dir, cur, item, lvl, 'other', 'the maker reported done but nothing was committed through the gate', lead);
        if (Array.isArray(o.commits)) {                          // every commit on the thing is one `build commit` made: nothing reaches main past the checks
          const made = (bd.git(['rev-list', (o.start || o.base) + '..' + o.branch], dir, false) || '').split('\n').filter(Boolean);
          const past = made.filter((sha) => !o.commits.includes(sha));
          if (past.length) return blocked(dir, cur, item, lvl, 'other', past.length + ' commit(s) on this thing were not made through the gate, so the checks never ran on them', lead);
        }
        const files = (bd.git(['diff', '--name-only', o.base + '..' + o.branch], dir, false) || '').split('\n').filter(Boolean);
        const diff = bd.git(['diff', o.base + '..' + o.branch], dir, false) || '';
        const risk = bd.risk(r.change, files, spec, diff, bd.dependencies(dir));
        lead.push(['RISK', { tier: risk.tier, signals: risk.signals.join(',') }, item]);
        const lenses = bd.lensesFor(risk);
        // What a local idea runs, checks with and installs is never taken unread: a change to its file is always reviewed.
        if (lc.isLocal(cfg) && files.includes(lc.FILE)) for (const a of ['checker', 'lens-security']) if (!lenses.includes(a)) lenses.push(a);
        if (!lenses.length) return gate(dir, cur, spec, item, lvl, lead);
        const threats = bd.threatSection(spec).join('\n');             // the reviewers hold the work against the same lines the builder was given
        fs.writeFileSync(bd.diffPath(dir, item), diff + heldTestText(dir, item, o) + mk.reviewSection(dir, item) + lookText(dir, cfg, item, o, lenses) + (threats ? '\n' + threats + '\n' : '') + roundText(o, cfg));
        for (const a of lenses) lead.push(['DISPATCH', { agent: a, model: dispModel(dir, a) }, item]);
        o.phase = 'review';
        o.reviewed_at = bd.fullSha(dir, o.branch);              // exactly what the reviewers read: the gate lands this and nothing else
        o.review = { expected: lenses, got: {} };
        o.reviewed = true;
        bd.saveActive(dir, cur);
        const written = bd.emit(dir, cur.run, lead);
        say(dir, written.filter((x) => x.c === 'DISPATCH').slice(0, 1), lvl);   // one line for the whole review, however many lenses
        awaitReview(dir, item, o);
        return 0;
      }
      if (sub === 'advised') {
        o.advice = Object.assign({}, o.consult, { answer: r.answer });
        delete o.consult;
        const written = bd.emit(dir, cur.run, [['RETURN', { agent: 'advisor', verdict: 'answered' }, item], ['ROUND', { cause: 'consult' }, item], ['DISPATCH', { agent: 'maker', model: dispModel(dir, 'maker') }, item]]);
        say(dir, written.filter((x) => x.c === 'ROUND'), lvl);
        if (bd.currentBranch(dir) !== o.branch) bd.git(['checkout', '-q', o.branch], dir);
        dispatchMaker(dir, cur, spec, cfg, item, lvl, o.notes);
        return 0;
      }
      o.review.got[agent] = { verdict: r.verdict, must_fix: r.must_fix, nits: r.nits, unproved: r.unproved || [] };
      bd.saveActive(dir, cur);
      bd.emit(dir, cur.run, [['REVIEW', { must_fix: r.must_fix.length, nits: r.nits, agent }, item], ['RETURN', { agent, verdict: r.verdict }, item]]);
      ct.safe(dir, () => ct.reviewed(dir, cur.run, item, agent, r, 'check', spec));   // one record per problem, with what the reviewer judged
      if (o.review.expected.some((a) => !o.review.got[a])) { awaitReview(dir, item, o); return 0; }
      const got = o.review.got;
      if (o.cases && got.checker) {                              // the reviewer's word over the builder's own tags
        o.cases.tested = o.cases.tested.filter((k) => !got.checker.unproved.includes(k));
        o.cases.reviewed = true;
      }
      // What a reviewer says against the browser test goes to the person, not the builder: the builder never sees
      // that test and cannot change it. The thing is marked so the person checks it with care.
      const onTest = (m) => /^e2e\//.test(String(m.ref || ''));
      const weak = o.review.expected.flatMap((a) => got[a].must_fix.filter(onTest).map((m) => m.text));
      const others = o.review.expected.some((a) => got[a].must_fix.some((m) => !onTest(m)));
      // Once per thing, a test a reviewer says proves less than the check goes back to the tester, beside what was built:
      // a fix whose own reviewer said its test "passes with or without the fix" reached the person broken.
      if (weak.length && o.e2e && o.e2e.spec && !o.weakAsked && !others) {
        o.weakAsked = true;
        delete o.review;
        o.retest = { objection: 'A reviewer read your test beside what was built and says it may not prove the person\'s check:\n' + weak.join('\n'), kept: null, review: true };
        o.tcontract = 0;
        bd.resetTree(dir);
        const sent = bd.emit(dir, cur.run, [['ROUND', { cause: 'test' }, item], ['DISPATCH', { agent: 'tester', model: dispModel(dir, 'tester') }, item]]);
        say(dir, sent.filter((x) => x.c === 'ROUND'), lvl);
        dispatchTester(dir, cur, spec, item);
        return 0;
      }
      if (weak.length && o.e2e) {
        o.e2e.weak = (o.e2e.weak || 0) + weak.length;
        bd.emit(dir, cur.run, weak.map((w) => ['FINDING', { scope: 'in', sev: 'medium', blob: bd.blob(dir, 'The browser test may prove less than the check: ' + w) }, item]));
      }
      const notes = o.review.expected.flatMap((a) => got[a].must_fix.filter((m) => !onTest(m)).map((m) => (a === 'checker' ? '' : '[' + a.replace('lens-', '') + '] ') + (m.ref ? m.ref + ': ' : '') + m.text));
      delete o.review;
      if (!notes.length) return gate(dir, cur, spec, item, lvl, []);
      o.rounds += 1;
      const cost = spentOn(dir, bd.homeDir(dir, cur), item);
      if (cost !== null && capOn(cfg.caps.usd_per_item) && cost >= cfg.caps.usd_per_item) {
        return blocked(dir, cur, item, lvl, 'budget', 'this thing reached the limit for one thing (about ' + cfg.caps.usd_per_item + ' dollars at list prices) with the review still asking for changes:\n' + notes.join('\n'), [['ROUND', { cause: 'review' }, item]]);
      }
      if (o.rounds < cfg.caps.rounds_per_item) {
        o.notes = notes;
        bd.git(['checkout', '-q', o.branch], dir);
        const written = bd.emit(dir, cur.run, [['ROUND', { cause: 'review' }, item], ['DISPATCH', { agent: 'maker', model: dispModel(dir, 'maker') }, item]]);
        say(dir, written.filter((x) => x.c === 'ROUND'), lvl);
        dispatchMaker(dir, cur, spec, cfg, item, lvl, notes);
        return 0;
      }
      return blocked(dir, cur, item, lvl, 'other', 'the review still asked for changes after ' + o.rounds + ' rounds:\n' + notes.join('\n'), [['ROUND', { cause: 'review' }, item]]);   // the last failed round counts too
    }
    if (sub === 'retry') {                                       // a set-aside thing goes back on the list, with what stopped it
      const spec = sp.load(dir);
      const st = bd.itemStatus(dir, spec);
      const named = words(rest, VALUED);
      const all = bd.allRecords(dir);
      let ids = (named.length ? named : spec.items.map((i) => i.id)).filter((id) => st.get(id) === 'blocked');
      let stuck = [];
      if (!named.length) {                                       // "try them all again": not the ones nothing has changed for
        stuck = ids.filter((id) => stillStuck(dir, spec.items.find((i) => i.id === id), all));
        if (stuck.length) hint('still_stuck', stuck.join(','));
        ids = ids.filter((id) => !stuck.includes(id));
      }
      if (!ids.length) { hint('hint', stuck.length ? 'still_stuck' : 'nothing_set_aside'); hint('next', 'next'); return 0; }
      for (const id of ids) {
        const last = all.filter((r) => r.c === 'BLOCKED' && r.i === id).sort((x, y) => (x.ts < y.ts ? -1 : 1)).pop();
        const why = (last && last.f && last.f.blob && ml.readBlob(sp.cohditDir(dir), last.f.blob, dir)) || 'it was set aside';
        const recs = bd.emit(dir, cur.run, [['TRY_RESULT', { result: 'fail', blob: bd.blob(dir, bd.TRIED_AGAIN + String(why).trim().slice(0, 1500)) }, id]]);
        say(dir, recs, lvl);
      }
      hint('retried', ids.join(','));
      hint('next', 'next');
      return 0;
    }
    if (sub === 'narrow') {                                      // one lane from here: the others finish what they hold
      narrow(dir, cur);
      hint('next', 'next');
      return 0;
    }
    if (sub === 'close') {
      if (cur.lead) { closeLane(dir, cur); hint('next', 'none'); return 0; }
      for (const g of bd.laneGroup(dir, cur).slice(1)) closeLane(g.dir, g.cur);   // what a lane still held goes back on the list
      cur.lanes = [];
      bd.emit(dir, cur.run, [['RUN_END', { outcome: cur.stop ? 'stopped' : 'ok' }]]);
      land(dir, cur, 'Hatch: ledger');
      bd.flush(dir, cur.run);                                    // the push result of the last landing
      learnLimits(dir, cur, lvl);
      const landed = bd.commitLedger(dir, 'Hatch: ledger') !== 'rejected';
      ml.clearActiveRun(dir);
      bd.clearPointer(dir, session || cur.session);
      render.main(['digest', '--cohdit', sp.cohditDir(dir), '--run', cur.run, '--level', lvl]);
      const done = ml.readLedger(sp.cohditDir(dir)).recs.some((r) => r.r === cur.run && r.c === 'DONE');
      shareNumbers(dir, cur.run);
      if (!bd.isPrimary(dir) && landed) bd.removeSideCopy(dir);  // a copy that could not land is kept and landed by the next open
      hint('next', done ? 'try' : 'none');
      return cur.stop ? 1 : 0;
    }
    return fail('build needs one of open, next, verify, commit, add, tested, built, checked, advised, narrow, close');
  } catch (e) {
    if (e instanceof sp.Invalid || e instanceof bd.Invalid) {
      process.stderr.write('hatch: ' + e.message + '\n');
      hint('hint', e.message.startsWith('no build run') ? 'no_run' : 'invalid');
      return e.message.startsWith('no build run') ? 2 : 64;
    }
    throw e;
  }
}

/** Keep what this build took of the weekly limit, beside its work, so later builds and other projects can tell
 *  any thing's share (lib/limits.js). Nothing is kept without readings; it never stops the close. */
function learnLimits(dir, cur, lvl) {
  try {
    const c = new render.Ctx({ level: lvl, cohdit: sp.cohditDir(bd.homeDir(dir, cur)), spool: bd.spoolFile(dir) });
    const rs = c.runs.get(cur.run) || [];
    const u = c.usage(rs);
    if (rs.length && u.usd) lim.learn(cur.run, rs[0].ts, ml.utcNow(), u.usd);
  } catch (e) { /* the build closes without the measure */ }
}

// --- the try ------------------------------------------------------------------------------------

function tryDigest(dir, run, lvl) {
  render.main(['digest', '--cohdit', sp.cohditDir(dir), '--run', run, '--level', lvl]);
}

/** End the try: digest, then next=share when everything on the list worked, next=build when something
 *  did not, next=none when it was stopped with things unanswered. */
function endTry(dir, t, lvl) {
  tr.end(dir, t, 'ok');
  tryDigest(dir, t.run, lvl);
  const failed = Object.values(t.results || {}).includes('fail');
  if (!failed) nudge(dir);
  const left = t.items.filter((id) => !t.results[id] && !(sp.load(dir).items.find((i) => i.id === id) || {}).device).length;   // a device check never blocks share
  hint('next', failed ? 'build' : left ? 'none' : 'share');
  return failed ? 1 : 0;
}

function recordResult(dir, t, item, result, note, lvl) {
  const f = { result };
  if (result === 'fail') f.blob = bd.blob(dir, note || '(no detail)');
  const recs = bd.emit(dir, t.run, [['TRY_RESULT', f, item]]);
  if (result === 'fail') ct.safe(dir, () => ct.found(dir, t.run, item, 'person', 'try', 'try'));   // found by the person after every check passed
  t.results[item] = result;
  bd.land(dir, t, 'Hatch: ' + item + ' tried');
  tr.save(dir, t);
  say(dir, recs, lvl);
}

/** The app would not start: a stopped try run, its details in the ledger. */
function appStop(dir, lvl, detail) {
  const stop = bd.stopBefore(dir, 'app', { blob: bd.blob(dir, detail) }, 'try');
  bd.flush(dir, stop.run);                                       // the blob into the ledger, where "show me the details" looks
  bd.commitLedger(dir, 'Hatch: ledger');
  say(dir, [stop.stop], lvl);
  hint('hint', 'app');
  return 1;
}

/** How the person starts a thing that runs on their own computer, as its setup wrote it. */
function howToRun(here) {
  return here.run ? '\nTo start it: ' + here.run + '\n' : '';
}

async function cmdTry(argv) {
  const session = opt(argv, '--session') || null;
  const args = stripOpt(argv, '--session');
  const sub = args[0];
  const rest = args.slice(1);
  const VALUED = ['--dir', '--name', '--note'];
  try {
    const dir = buildDir(rest);
    const lvl = bd.level(dir);
    hint('level', lvl);
    hint('dir', dir);
    let spec = sp.load(dir);
    let t = tr.current(dir);
    if (t && tr.isStale(t)) { tr.end(dir, t, 'crashed'); t = null; }
    if (sub === 'start') {
      tr.sweepStale(dir);                                         // forgotten try apps elsewhere give their memory back first
      const freed = mem.freeIfShort();
      if (freed) process.stdout.write(freed + '\n');
      const build = bd.active(dir);
      if (build && build.skill === 'share' && !sh.pending(dir)) sh.closeIdle(dir, build);   // a question never answered is not a crash
      if (build && build.skill === 'build') {
        const stale = ml.hoursBetween(ml.parseTs(ml.utcNow()), ml.parseTs(build.started)) > ml.STALE_RUN_H;
        if (!stale) { sayWord(dir, lvl, 'stillBuilding'); hint('hint', 'busy'); return 1; }   // paused or live: its half work is not for trying
        bd.abandon(dir, build);                                   // a day old: closed in the ledger
        if (/^item\//.test(bd.currentBranch(dir) || '')) { bd.resetTree(dir); bd.toMain(dir); }   // its half work is Hatch's; the person's own edits on main are never touched
      }
      // A run is fresh until its first record is written: a start cut off while waiting for the app
      // has the app on disk but no RUN_START yet, and must not be taken for a running try.
      const fresh = !t || !bd.allRecords(dir).some((r) => r.r === t.run);
      const here = lc.isLocal(bd.readCfg(dir)) ? bd.readCfg(dir).local || {} : null;   // runs on this computer: nothing to start or open
      if (t && !fresh && (here ? t.local : tr.appAlive(t) && await tr.taken(t.port))) {   // already running: the list again, as it stands
        if (session) { t.session = session; tr.save(dir, t); }
        bd.setPointer(dir, t.run, session);
        render.main(['checklist', '--cohdit', sp.cohditDir(dir), '--level', lvl]);
        if (here) process.stdout.write(howToRun(here));
        hint('run', t.run);
        hint('next', 'results');
        return 0;
      }
      if (t && tr.owns(t)) tools.stopProcess(t.pid);            // alive but not answering, or never recorded: start it afresh
      if (!t || fresh) {
        tr.updateMain(dir);
        spec = sp.load(dir);                                     // titles and notes as the shared copy has them
        const items = tryOrder(dir, tr.toTry(spec, bd.itemStatus(dir, spec)), spec);
        if (!items.length) { tr.save(dir, null); sayWord(dir, lvl, 'nothingToTry'); hint('hint', 'nothing'); return 1; }
        t = { run: bd.newRunId(dir), started: ml.utcNow(), items, results: {} };
      }
      if (session) t.session = session;
      const keep = () => tr.save(dir, fresh ? null : Object.assign(t, { pid: undefined }));   // a run that never began is forgotten; a resumed one keeps its answers
      if (here) {                                                 // the person starts it themselves, the way its setup said
        if (fresh) {
          bd.emit(dir, t.run, [['RUN_START', bd.runStart(null, 'try')]]);
          if (!bd.active(dir)) ml.setActiveRun({ run: t.run, started: t.started, skill: 'try', session, beat: t.started, open: {} }, dir);
        }
        bd.setPointer(dir, t.run, session);
        t.local = true;
        bd.emit(dir, t.run, [['TRY_START', { items: t.items, where: 'computer' }]]);
        tr.save(dir, t);
        render.main(['checklist', '--cohdit', sp.cohditDir(dir), '--level', lvl]);
        process.stdout.write(howToRun(here));
        hint('run', t.run);
        hint('next', 'results');
        return 0;
      }
      if (!tr.ensurePackages(dir)) { keep(); return appStop(dir, lvl, 'installing the packages failed'); }
      const withLan = t.items.some((id) => (spec.items.find((i) => i.id === id) || {}).device);
      const app = await tr.launch(dir, withLan, (pid, port, boot) => { Object.assign(t, { pid, port, boot }); tr.save(dir, t); });   // known before the wait, so a cut-off call leaves no orphan
      if (app.error) {
        keep();
        hint('log', tr.logTail(dir) ? path.join(ml.spoolDir(dir), 'try.log') : '-');
        return appStop(dir, lvl, app.error);
      }
      if (fresh) {
        bd.emit(dir, t.run, [['RUN_START', bd.runStart(null, 'try')]]);
        if (!bd.active(dir)) ml.setActiveRun({ run: t.run, started: t.started, skill: 'try', session, beat: t.started, open: {} }, dir);
      }
      bd.setPointer(dir, t.run, session);
      Object.assign(t, { pid: app.pid, port: app.port, boot: app.boot, url: app.url, lan: app.lan || undefined });
      const f = { items: t.items, url: t.url };
      if (t.lan) f.lan = t.lan;
      bd.emit(dir, t.run, [['TRY_START', f]]);
      tr.save(dir, t);
      if (!process.env.COHDIT_PROBES) tools.openUrl(t.url);
      render.main(['checklist', '--cohdit', sp.cohditDir(dir), '--level', lvl]);
      hint('run', t.run);
      hint('url', t.url);
      if (t.lan) hint('lan', t.lan);
      hint('next', 'results');
      return 0;
    }
    if (!t) { hint('hint', 'no_run'); process.stderr.write('hatch: nothing is being tried; say "let me try it" first\n'); return 2; }
    hint('run', t.run);
    if (sub === 'result') {
      const [which, result] = words(rest, VALUED);
      if (!['pass', 'fail'].includes(result)) return fail('result needs <which> and pass or fail');
      const item = tr.resolveItem(spec, t.items, which);
      if (!item) { hint('hint', 'which'); return fail('no thing on the list called "' + which + '" (1-' + t.items.length + ', an id or a title)'); }
      let note = opt(rest, '--note');
      if (note === '-') note = fs.readFileSync(0, 'utf8');
      recordResult(dir, t, item, result, (note || '').trim(), lvl);
      const left = t.items.filter((id) => !t.results[id]);
      if (!left.length) return endTry(dir, t, lvl);
      hint('left', String(left.length));
      hint('next', 'results');
      return 0;
    }
    if (sub === 'pass') {
      for (const id of t.items) {
        const it = spec.items.find((i) => i.id === id) || {};
        if (!t.results[id] && !it.device) recordResult(dir, t, id, 'pass', '', lvl);   // a device check passes only when they say so
      }
      return endTry(dir, t, lvl);
    }
    if (sub === 'stop') return endTry(dir, t, lvl);
    return fail('try needs one of start, result, pass, stop');
  } catch (e) {
    if (e instanceof sp.Invalid || e instanceof bd.Invalid) {
      process.stderr.write('hatch: ' + e.message + '\n');
      hint('hint', 'invalid');
      return 64;
    }
    throw e;
  }
}

// --- the share ----------------------------------------------------------------------------------

/** A fixed line from render.js WORDS at the level; tech reads the product words. */
function sayLine(dir, lvl, key, ...args) {
  const w = render.WORDS[lvl === 'tech' ? 'product' : lvl][key];
  process.stdout.write((typeof w === 'function' ? w(...args) : w) + '\n');
}

/** Has the person already said yes to making this idea live? Once per project. */
function publishDecided(dir) {
  return bd.allRecords(dir).some((r) => r.c === 'DECIDE' && r.f && r.f.type === 'publish' && r.f.choice === 'live');
}

function needShare(dir) {
  const cur = bd.active(dir);
  if (!cur || cur.skill !== 'share') throw new bd.Invalid('no share run here; say "share it" first');
  return cur;
}

/** A share that could not start: a run that records only why, its blob in the ledger, the line said. */
function stopNow(dir, lvl, cause, extra, lead) {
  const stop = bd.stopBefore(dir, cause, extra, 'share', lead);
  bd.flush(dir, stop.run);
  bd.commitLedger(dir, 'Hatch: ledger');
  say(dir, stop.recs.filter((r) => r.c === 'CHECK' || r.c === 'STOP'), lvl);
  return 1;
}

/** Changes Hatch did not make: the stop is said and recorded, nothing of theirs is committed or rebased. */
function dirtyStop(dir, lvl) {
  const dirty = bd.dirtyPaths(dir);
  if (!dirty.length) return false;
  const stop = bd.stopBefore(dir, 'dirty_tree', { blob: bd.blob(dir, dirty.join('\n')) }, 'share');
  bd.flush(dir, stop.run);                                        // the blob into the ledger, where "show me the details" looks; .cohdit only
  say(dir, [stop.stop], lvl);
  hint('hint', 'dirty_tree');
  return true;
}

/** End the share run: RUN_END, the ledger landed, the pointers cleared, the digest. */
function endShare(dir, cur, session, lvl, outcome) {
  bd.emit(dir, cur.run, [['RUN_END', { outcome }]]);
  bd.land(dir, cur, 'Hatch: share');
  bd.flush(dir, cur.run);
  bd.commitLedger(dir, 'Hatch: ledger');
  ml.clearActiveRun(dir);
  bd.clearPointer(dir, session || cur.session);
  sh.savePending(dir, null);
  render.main(['digest', '--cohdit', sp.cohditDir(dir), '--run', cur.run, '--level', lvl]);
  hint('next', 'none');
}

/** The deployment settled or not: ready gives the link, error gives the log and a stop, still building
 *  gives next=wait with the run left open. One attempt per run, never a second deploy. */
function settle(dir, cur, session, lvl, cfg, p, elapsedMs) {
  const run = doc.runner();
  const scope = (cfg.hosting || {}).scope || null;
  const insp = sh.wait(run, p.url, scope, sh.minutesLeft(elapsedMs));
  const f = { target: 'vercel', env: 'production', url: p.url };
  if (p.dep) f.dep = p.dep;
  if (insp.state === 'building') {
    const why = sh.giveUp(p, insp);
    sh.savePending(dir, p);
    if (!why) { hint('next', 'wait'); return 3; }
    bd.emit(dir, cur.run, [['STOP', { cause: 'connector', name: 'vercel', blob: bd.blob(dir, why) }]]);   // the deploy may still finish; the link is never half-reported
    endShare(dir, cur, session, lvl, 'stopped');
    return 1;
  }
  if (insp.state === 'ready') {
    const prod = sh.productionUrl(run, p.name, scope, insp, p.prod);
    bd.emit(dir, cur.run, [['DEPLOY', Object.assign({}, f, { state: 'ready' })], ['URL_SHARED', { target: 'vercel', env: 'production', url: prod }]]);
    sh.record(dir, cfg, { url: prod });
    endShare(dir, cur, session, lvl, 'ok');
    hint('url', prod);
    return 0;
  }
  const blob = bd.blob(dir, insp.state === 'canceled' ? 'the deploy was cancelled' : sh.buildLog(run, p.url, scope));
  bd.emit(dir, cur.run, [['DEPLOY', Object.assign({}, f, { state: insp.state })], ['STOP', { cause: 'connector', name: 'vercel', blob }]]);
  endShare(dir, cur, session, lvl, 'stopped');
  return 1;
}

function cmdShare(argv) {
  const session = opt(argv, '--session') || null;
  const args = stripOpt(argv, '--session');
  const sub = args[0];
  const rest = args.slice(1);
  try {
    const dir = buildDir(rest);
    const lvl = bd.level(dir);
    hint('level', lvl);
    hint('dir', dir);
    let spec = sp.load(dir);
    const cfg = bd.readCfg(dir);
    const scope = (cfg.hosting || {}).scope || null;
    if (lc.isLocal(cfg)) {                                       // nothing goes online: sharing it means keeping it on this computer
      const here = cfg.local || {};
      if (!lc.isSet(cfg)) { process.stdout.write('Nothing is built yet. Say "build it".\n'); hint('next', 'build'); return 1; }
      if (!here.install) { process.stdout.write('This runs on your own computer, so there is nothing to put online.' + howToRun(here)); hint('hint', 'local'); return 0; }
      if (sub !== 'open' && sub !== 'go') {                       // a no runs nothing, and the question is forgotten
        fs.rmSync(path.join(ml.spoolDir(dir), 'install-asked.json'), { force: true });
        process.stdout.write('It stays as it is. Say "share it" to keep it on this computer.\n'); hint('hint', 'local'); return 0;
      }
      if (spec.refused) { say(dir, [bd.stopBefore(dir, 'refused', {}, 'share').stop], lvl); hint('hint', 'refused'); return 5; }
      const busy = bd.active(dir);
      if (busy && busy.skill === 'build' && ml.hoursBetween(ml.parseTs(ml.utcNow()), ml.parseTs(busy.started)) <= ml.STALE_RUN_H) { sayWord(dir, lvl, 'stillBuilding'); hint('hint', 'busy'); return 1; }   // half-built work is not installed
      // What is installed is what was reviewed: the main line, with nothing changed since.
      if (bd.currentBranch(dir) !== bd.mainBranch(dir) || bd.dirtyPaths(dir).length) { process.stdout.write('Something here changed since it was built. Say "build it" first.\n'); hint('hint', 'dirty_tree'); return 1; }
      const asked = path.join(ml.spoolDir(dir), 'install-asked.json');
      const stamp = { cmd: require('crypto').createHash('sha256').update(here.install).digest('hex'), main: bd.fullSha(dir, bd.mainBranch(dir)) };
      if (sub === 'open') {                                       // the one yes: nothing is put on the computer for good without it
        fs.writeFileSync(asked, JSON.stringify(stamp) + '\n');
        process.stdout.write('This puts it on your computer for good, and nothing goes online.\nIt runs: ' + here.install + '\nGo ahead?\n');
        hint('hint', 'local'); hint('next', 'ask');
        return 0;
      }
      const shown = ml.readJson(asked, null);
      fs.rmSync(asked, { force: true });                           // one yes, one install
      if (!shown || shown.cmd !== stamp.cmd || shown.main !== stamp.main) { process.stdout.write('Say "share it" and I\'ll ask first.\n'); hint('hint', 'no_run'); return 2; }
      const env = lc.env(process.env, { PATH: tools.pathWithExtras() });
      // Installed from a clean copy of the reviewed main line, kept for the installed thing to live in: a file git
      // ignores (built output, a dependency folder) was never reviewed, so nothing lying in the project folder counts.
      let from;
      try { from = bd.exportTree(dir, stamp.main, path.join(sp.homeDir(), 'Hatch', '.installed', path.basename(dir))); fs.rmSync(path.join(from, ml.COHDIT_DIR), { recursive: true, force: true }); } catch (e) {   // Hatch's own records are no part of what is installed
        process.stderr.write('hatch: ' + String(e && e.message || e) + '\n');
        process.stdout.write('I couldn\'t put it on this computer. Say "show me the details" to see why.\n');
        hint('hint', 'install_failed');
        return 1;
      }
      const r = spawnSync(here.install, { cwd: from, shell: true, encoding: 'utf8', timeout: bd.LONG_MS, env });
      if (r.status !== 0) {
        process.stderr.write('hatch: ' + ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-12).join('\n') + '\n');
        process.stdout.write('I couldn\'t put it on this computer. Say "show me the details" to see why.\n');
        hint('hint', 'install_failed');
        return 1;
      }
      process.stdout.write('It is on this computer now, and nothing went online.' + howToRun(here));
      hint('hint', 'local');
      return 0;
    }
    if (sub === 'open') {
      if (spec.refused) { say(dir, [bd.stopBefore(dir, 'refused', {}, 'share').stop], lvl); hint('hint', 'refused'); return 5; }
      let cur = bd.active(dir);
      if (cur && cur.skill === 'build') {
        const stale = ml.hoursBetween(ml.parseTs(ml.utcNow()), ml.parseTs(cur.started)) > ml.STALE_RUN_H;
        if (!stale) { sayWord(dir, lvl, 'stillBuilding'); hint('hint', 'busy'); return 1; }   // its half work is not for publishing
        bd.abandon(dir, cur);
        cur = null;
      }
      if (cur && cur.skill === 'share') {                           // a share still open here: an unanswered question, or a deploy the lid interrupted
        if (ml.hoursBetween(ml.parseTs(ml.utcNow()), ml.parseTs(cur.started)) > ml.STALE_RUN_H) {
          bd.abandon(dir, cur);
          sh.savePending(dir, null);
          cur = null;
        } else if (sh.pending(dir)) {
          if (session) cur.session = session;
          bd.saveActive(dir, cur);
          bd.setPointer(dir, cur.run, session);
          hint('run', cur.run);
          hint('next', 'wait');
          return 0;
        }
      } else if (cur) {
        cur = null;                                                 // a try: its app may be open; the gate below decides
      }
      const stopped = (code) => { if (cur) sh.closeIdle(dir, cur, 'stopped'); return code; };   // a question left open does not outlive a stop
      if (/^item\//.test(bd.currentBranch(dir) || '')) { bd.resetTree(dir); bd.toMain(dir); }   // a crashed build's half work is Hatch's
      if (!tr.current(dir)) tr.updateMain(dir);                     // never move main under an app the person is trying
      spec = sp.load(dir);
      Object.assign(cfg, bd.readCfg(dir));                          // as the shared copy has it: another computer may have recorded the project
      const status = bd.itemStatus(dir, spec);
      const built = spec.items.filter((i) => !i.device);
      const untried = built.filter((i) => status.get(i.id) === 'done');
      const tried = built.filter((i) => status.get(i.id) === 'tried');
      if (!tried.length && !untried.length) { sayWord(dir, lvl, 'nothingToShare'); hint('hint', 'nothing'); return stopped(1); }
      if (untried.length) { sayWord(dir, lvl, 'tryFirst'); hint('next', 'try'); return stopped(1); }   // nothing goes live untried: try first
      if (dirtyStop(dir, lvl)) return stopped(1);
      const run = doc.runner();
      if (doc.probe('vercel', run) !== 'ok') { stopNow(dir, lvl, 'offline', { name: 'vercel' }); hint('hint', 'offline'); return stopped(1); }
      if (doc.probe('vercel_auth', run) !== 'ok') { stopNow(dir, lvl, 'no_auth', { name: 'vercel' }); hint('hint', 'no_auth'); return stopped(1); }
      if (scope && doc.probe('vercel_team', run, { scope }) !== 'ok') {
        stopNow(dir, lvl, 'connector', { name: 'vercel', blob: bd.blob(dir, 'not yet a member of the team ' + scope + '; its owner needs to add you') }, [['CHECK', { name: 'vercel_team', state: 'missing' }]]);
        hint('hint', 'team');
        return stopped(1);
      }
      if (!cur) {
        cur = { run: bd.newRunId(dir), started: ml.utcNow(), skill: 'share', session, open: {}, picked: [] };
        bd.saveActive(dir, cur);
        bd.emit(dir, cur.run, [['RUN_START', bd.runStart(null, 'share')]]);
      } else {
        if (session) cur.session = session;
        bd.saveActive(dir, cur);
      }
      bd.setPointer(dir, cur.run, session);
      hint('run', cur.run);
      const name = sh.baseName(cfg, spec);
      const url = ((cfg.connectors || {}).vercel || {}).url || 'https://' + name + '.vercel.app';   // the likely address; the digest prints the real one
      hint('url', url);
      if (publishDecided(dir)) { hint('next', 'go'); return 0; }
      sayLine(dir, lvl, 'publishAsk', url);
      hint('next', 'ask');
      return 0;
    }
    const cur = needShare(dir);
    hint('run', cur.run);
    bd.saveActive(dir, cur);
    if (sub === 'later') {
      bd.emit(dir, cur.run, [['DECIDE', { type: 'publish', choice: 'not_yet', who: 'you' }]]);
      endShare(dir, cur, session, lvl, 'ok');
      return 0;
    }
    if (sub === 'go') {
      const p = sh.pending(dir);
      if (p) return settle(dir, cur, session, lvl, cfg, p);        // a deploy is already on its way: never a second one
      if (bd.dirtyPaths(dir).length) {                              // changed since the question was asked: what goes live is what was tried
        bd.emit(dir, cur.run, [['STOP', { cause: 'dirty_tree', blob: bd.blob(dir, bd.dirtyPaths(dir).join('\n')) }]]);
        endShare(dir, cur, session, lvl, 'stopped');
        hint('hint', 'dirty_tree');
        return 1;
      }
      if (!publishDecided(dir)) bd.emit(dir, cur.run, [['DECIDE', { type: 'publish', choice: 'live', who: 'you' }]]);
      const run = doc.runner();
      const t0 = Date.now();
      sh.ensureIgnore(dir);
      let name = ((cfg.connectors || {}).vercel || {}).project;
      if (!name) {
        const base = sh.baseName(cfg, spec);
        name = sh.freeName(base, sh.takenNames(run, base, scope));
        sh.record(dir, cfg, { project: name });
      }
      sh.ensureReportStore(run, dir, cfg, name, scope);          // where the live app's problem reports go; best effort, the deploy does not wait on it
      const d = sh.deploy(run, dir, name, scope);
      if (!d.ok) {
        bd.emit(dir, cur.run, [['DEPLOY', { target: 'vercel', env: 'production', state: 'error' }], ['STOP', { cause: 'connector', name: 'vercel', blob: bd.blob(dir, d.message) }]]);
        endShare(dir, cur, session, lvl, 'stopped');
        return 1;
      }
      const f = { target: 'vercel', env: 'production', state: 'building', url: d.url };
      if (d.dep) f.dep = d.dep;
      say(dir, bd.emit(dir, cur.run, [['DEPLOY', f]]), lvl);
      const next = { url: d.url, dep: d.dep, prod: d.prod, name };
      sh.savePending(dir, next);
      return settle(dir, cur, session, lvl, cfg, next, Date.now() - t0);
    }
    if (sub === 'wait') {
      const p = sh.pending(dir);
      if (!p) return fail('nothing is being published; say "share it" first');
      return settle(dir, cur, session, lvl, cfg, p);
    }
    return fail('share needs one of open, go, wait, later');
  } catch (e) {
    if (e instanceof sp.Invalid || e instanceof bd.Invalid || e instanceof cz.Invalid) {
      process.stderr.write('hatch: ' + e.message + '\n');
      hint('hint', e.message.startsWith('no share run') ? 'no_run' : 'invalid');
      return e.message.startsWith('no share run') ? 2 : 64;
    }
    throw e;
  }
}

// --- the permission hook --------------------------------------------------------------------------

const EDIT_TOOLS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];
const MAKER_CALLS = ['verify', 'commit', 'tool', 'add'];   // the maker's whole job at the script; the runner's is `build`

/** A path as the disk has it: links followed as far as the path exists, so a second name for a folder is no way round
 *  a rule. */
function realPath(p) {
  let head = path.resolve(p);
  const tail = [];
  for (;;) {
    try { return path.join(fs.realpathSync(head), ...tail); } catch (e) { /* not there yet: try its parent */ }
    const up = path.dirname(head);
    if (up === head) return path.resolve(p);
    tail.unshift(path.basename(head));
    head = up;
  }
}
/** Its parts in lower case: a disk that ignores case must not let `.COHDIT` or `.Git` past a rule. */
function parts(p) { return p.split(path.sep).map((x) => x.toLowerCase()); }
function inside(abs, root) { const a = parts(abs).join('/'), r = parts(root).join('/'); return a === r || a.startsWith(r + '/'); }

/** The verb and sub-command of an allowed call of this script: ['build', 'verify']. Read from the start of the command,
 *  as allowDecision reads it: `node <script> <verb> <sub>`, each a bare lower-case word. A quoted or escaped word, or the
 *  same words further along (in a path, in an argument), is not the call: ['', ''] is refused by every rule that asks. */
function callOf(command) {
  let cmd = String(command || '');
  if (process.env.CLAUDE_PLUGIN_ROOT) cmd = cmd.split('${CLAUDE_PLUGIN_ROOT}').join(process.env.CLAUDE_PLUGIN_ROOT);
  const m = /^\s*node\s+(?:"[^"]+"|'[^']+'|[^\s"']+)\s+([a-z]+)(?=\s|$)(?:\s+([a-z]+)(?=\s|$))?/.exec(cmd);
  return m ? [m[1], m[2] || ''] : ['', ''];
}
/** Whether a command is an agent reading its own instructions and nothing more: `node <this script> content agent <who>`,
 *  the whole command (a trailing `2>&1` aside). Never another agent's, never a skill, never an argument after it. */
function ownInstructions(command, who, hatchPath) {
  let cmd = String(command || '');
  if (process.env.CLAUDE_PLUGIN_ROOT) cmd = cmd.split('${CLAUDE_PLUGIN_ROOT}').join(process.env.CLAUDE_PLUGIN_ROOT);
  const m = /^\s*node\s+(?:"([^"]+)"|'([^']+)'|(\S+))\s+content\s+agent\s+([a-z-]+)(?:\s+2>&1)?\s*$/.exec(cmd);
  return !!m && m[4] === who && path.resolve(m[1] || m[2] || m[3]) === path.resolve(hatchPath);
}
const READ_TOOLS = ['Read', 'Glob', 'Grep'];     // a maker in a second lane works in a side copy outside the session's folder

/** Why a tool call may run without asking, or null. Two shapes only: one plain call of this very
 *  script, and an edit inside a folder Hatch itself created (never under .git, never a secrets file).
 *  Deny rules in the person's settings still win over an allow (Claude Code docs, hooks).
 *
 *  The call: `node "<hatch.js>" build … [2>&1]`, optionally followed by one quoted heredoc that ends the
 *  command (`<<'EOF' … EOF`), whose body the shell never interprets. Nothing may follow the heredoc
 *  operator on its line. In the call itself, `$` and backticks are refused even inside double quotes,
 *  because the shell runs them there; single quotes are literal and may hold anything. */
function allowDecision(h, projects, hatchPath) {
  const tool = h.tool_name;
  const inp = h.tool_input || {};
  if (tool === 'Bash') {
    let cmd = String(inp.command || '');
    if (process.env.CLAUDE_PLUGIN_ROOT) cmd = cmd.split('${CLAUDE_PLUGIN_ROOT}').join(process.env.CLAUDE_PLUGIN_ROOT);
    const hd = /\s<<-?\s*(['"])(\w+)\1[ \t]*\n(?:[\s\S]*\n)?\2[ \t]*\n?$/.exec(cmd);
    const head = (hd ? cmd.slice(0, hd.index) : cmd).replace(/\s+2>&1\s*$/, '');
    const noSingle = head.replace(/'[^']*'/g, "''");
    if (/[`$]/.test(noSingle)) return null;
    const bare = noSingle.replace(/"(?:[^"\\]|\\.)*"/g, '""');
    if (/[\n;|&<>(){}'"]/.test(bare.replace(/''|""/g, ''))) return null;
    const m = /^\s*node\s+(?:"([^"]+)"|'([^']+)'|(\S+))(?:\s|$)/.exec(head);
    if (!m) return null;
    const script = m[1] || m[2] || m[3];
    return path.resolve(script) === path.resolve(hatchPath) ? 'Hatch: its own script, the one permission you gave' : null;
  }
  if (EDIT_TOOLS.includes(tool) || READ_TOOLS.includes(tool)) {
    const fp = inp.file_path || inp.notebook_path || inp.path;
    if (!fp) return null;
    const abs = realPath(fp);
    if (parts(abs).includes('.git') || /(^|[\\/])\.env(\.|$)/i.test(abs)) return null;
    for (const p of projects) {
      const root = realPath(p);
      if (abs === root || abs.startsWith(root + path.sep)) return READ_TOOLS.includes(tool) ? 'Hatch: reading inside its own project folder' : 'Hatch: a file inside its own project folder';
    }
  }
  return null;
}

/** Why a tool call is refused outright, in every permission mode, or null. Hatch's own records and settings
 *  inside a project (`.cohdit/`: the checks' command and floor live there) change only through the script, so no
 *  edit tool may write them; and the browser tests held away from the maker are neither read nor written. */
function denyDecision(h, projects, home, hatchPath) {
  const tool = h.tool_name;
  const inp = h.tool_input || {};
  // Inside one of Hatch's own agents the hook is told which (`agent_type`, e.g. hatch:maker), and holds it to its job:
  // the maker and the runner run this script and nothing else; the maker writes no browser test; the tester writes
  // only its one. The script checks all of this again on the files themselves, whatever the hook was told.
  const role = /(?:^|:)(maker|runner|tester|designer|pitcher)$/.exec(String(h.agent_type || ''));
  if (role) {
    const who = role[1];
    if (tool === 'Bash' && (who === 'maker' || who === 'runner') && hatchPath && !allowDecision(h, projects, hatchPath)) return 'Hatch: the ' + who + ' runs Hatch\'s own script, one call at a time, and nothing else';
    if (tool === 'Bash' && (who === 'maker' || who === 'runner') && hatchPath) {   // and only its own part of the script: never the idea, a try or a share
      const [verb, sub] = callOf(inp.command);
      if (ownInstructions(inp.command, who, hatchPath)) { /* the first thing its page tells it to do */ } else if (verb !== 'build' || (who === 'maker' && !MAKER_CALLS.includes(sub))) return 'Hatch: the ' + who + ' builds; that call is not its to make';
    }
    const target = inp.file_path || inp.notebook_path;
    if (EDIT_TOOLS.includes(tool) && target) {
      const seg = parts(realPath(target));
      if (seg.includes(ml.COHDIT_DIR.toLowerCase())) return 'Hatch: its own records and settings change only through its script';
      if (seg.includes('.git')) return 'Hatch: the project\'s history is not an agent\'s to edit';
      const rel = path.resolve(target).split(path.sep).join('/');
      const test = /\/e2e\/[^/]+$|\/playwright\.config\.[^/]+$/.test(rel);
      if (who === 'maker' && test) return 'Hatch: the browser tests are not the maker\'s to write or change';
      if (who === 'tester' && !/\/e2e\/item-\d+\.spec\.ts$/.test(rel)) return 'Hatch: the tester writes one file, e2e/item-NNN.spec.ts, and nothing else';
      if (who === 'runner') return 'Hatch: the runner edits nothing';
      if (who === 'designer' && !/\/mock\/[^/][^]*$/.test(rel)) return 'Hatch: the designer writes the mock-up, under mock/, and nothing else';
      if (who === 'pitcher' && (!/\/landing\/[^/][^]*$/.test(rel) || /\/landing\/api\//.test(rel) || !va.STATIC.test(path.posix.basename(rel)))) return 'Hatch: the pitcher writes the landing page, under landing/, and nothing else';
    }
  }
  if (!EDIT_TOOLS.includes(tool) && !READ_TOOLS.includes(tool)) return null;
  const fp = inp.file_path || inp.notebook_path || inp.path;
  if (!fp) return null;
  const abs = realPath(fp);
  const held = path.join(realPath(home), '.cohdit', 'held');
  if (inside(abs, held)) return 'Hatch: the browser tests are held here until the thing passes them; they are not read or changed before then';
  if (!EDIT_TOOLS.includes(tool)) return null;
  for (const p of projects) {                                    // anywhere under a project, in any letter case: a `.cohdit` of its own further down is no project
    const root = realPath(p);
    if (inside(abs, root) && parts(abs).slice(parts(root).length).includes(ml.COHDIT_DIR.toLowerCase())) return 'Hatch: its own records and settings change only through its script';
  }
  return null;
}

/** A build, try or share call learns which Claude Code session made it, so two sessions on one computer
 *  get their own working copies and the usage hook finds each one's run: the hook adds `--session <id>`. */
function withSession(command, sessionId) {
  if (!sessionId || !/^[A-Za-z0-9._-]{1,96}$/.test(sessionId) || /--session\b/.test(command)) return null;
  const m = /hatch\.js"?'?\s+(?:build|try|share|fix)\s+\w+/.exec(command);    // after the verb, so `build open` still reads as such
  if (!m) return null;
  return command.slice(0, m.index + m[0].length) + ' --session ' + sessionId + command.slice(m.index + m[0].length);
}

function cmdAllow() {
  try {
    const h = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
    const projects = sp.registry().projects.map((p) => p.path).concat([path.join(sp.homeDir(), 'Hatch', '.work')]);
    // Hatch's own agents at work: the heartbeat status reads to tell a quiet build from one whose session went away.
    if (/^hatch:/.test(String(h.agent_type || '')) && h.cwd) ml.touchBeat(h.cwd);
    const no = denyDecision(h, projects, sp.homeDir(), __filename);
    if (no) {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: no } }) + '\n');
      return 0;
    }
    const why = allowDecision(h, projects, __filename);
    if (why) {
      const out = { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: why };
      const updated = h.tool_name === 'Bash' ? withSession((h.tool_input || {}).command || '', h.session_id) : null;
      if (updated) out.updatedInput = Object.assign({}, h.tool_input, { command: updated });
      process.stdout.write(JSON.stringify({ hookSpecificOutput: out }) + '\n');
    }
  } catch (e) { /* a hook never fails the session: no output means the usual prompt */ }
  return 0;
}

/** `models [<group> <sonnet|opus|haiku|fable|mine|default>]`: which model each group of helpers runs on, and the
 *  person's change to one. Kept in ~/.cohdit/settings.json for every idea. */
function cmdModels(argv) {
  const NAMES = { reviews: 'Reviews (the checker and the security, privacy, cost and rules lenses)', runner: 'Runner (drives each thing)',
    builder: 'Builder', tester: 'Tester (writes the browser test first)', advisor: 'Advisor', designer: 'Designer (the mock-up)' };
  const file = ml.settingsPath();
  const s = ml.readJson(file, {});
  if (argv.length) {
    const [g, v] = argv;
    if (!MODEL_ROLES[g]) return fail('group must be one of ' + Object.keys(MODEL_ROLES).join(', '));
    if (![...MODEL_ALIASES, 'mine', 'default'].includes(v)) return fail('model must be one of ' + MODEL_ALIASES.concat(['mine', 'default']).join(', '));
    s.models = Object.assign({}, s.models || {});
    if (v === 'default') delete s.models[g]; else s.models[g] = v;
    if (!Object.keys(s.models).length) delete s.models;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(s, null, 2) + '\n');
  }
  const name = (m) => ({ sonnet: 'Sonnet', opus: 'Opus', haiku: 'Haiku', fable: 'Fable', mine: 'your own model' }[m] || m);
  const out = [(argv.length ? 'Changed. ' : '') + 'Which model each part of a build runs on:'];
  for (const g of Object.keys(MODEL_ROLES)) {
    const set = (s.models || {})[g];
    const own = bd.agentModel(MODEL_ROLES[g][0]);
    const def = own === 'inherit' ? 'your own model' : 'Sonnet 5.5';
    out.push('- ' + NAMES[g] + ': ' + (set ? name(set) + ' (you chose; Hatch\'s default is ' + def + ')' : def));
  }
  process.stdout.write(out.join('\n') + '\n');
  return 0;
}

function cmdLevel(argv) {
  if (!argv.length) {
    process.stdout.write(doc.ensureSettings() + '\n');
    return 0;
  }
  if (!cz.LEVELS.includes(argv[0])) return fail('level must be one of ' + cz.LEVELS.join(', '));
  doc.setLevel(argv[0]);
  process.stdout.write(argv[0] + '\n');
  return 0;
}

// --- the fix run: reports in, lenses over the whole project, bugs on the list ---------------------

function cmdFix(argv) {
  const session = opt(argv, '--session') || null;
  const args = stripOpt(argv, '--session');
  const sub = args[0];
  const rest = args.slice(1);
  const VALUED = ['--dir', '--name', '--return', '--agent'];
  try {
    const dir = buildDir(rest);
    const lvl = bd.level(dir);
    hint('level', lvl);
    hint('dir', dir);
    const spec = sp.load(dir);
    const cfg = bd.readCfg(dir);
    if (sub === 'every') {
      const v = words(rest, VALUED)[0];
      if (v === 'off') { delete cfg.fix; bd.saveCfg(dir, cfg); sayWord(dir, lvl, 'fixOff'); return 0; }
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1) return fail('fix every needs a number of days, or off');
      cfg.fix = { every_days: n };
      bd.saveCfg(dir, cfg);
      sayLine(dir, lvl, 'fixEvery', n);
      return 0;
    }
    if (sub === 'due') {
      const due = fixDue(dir, cfg);
      sayWord(dir, lvl, due ? 'fixDue' : 'fixNotDue');
      hint('due', due ? 'yes' : 'no');
      return 0;
    }
    let cur = bd.active(dir);
    if (sub === 'open') {
      if (!spec.agreed) { hint('hint', 'not_agreed'); return 1; }
      if (!fs.existsSync(path.join(dir, 'package.json'))) { sayWord(dir, lvl, 'nothingToFix'); hint('hint', 'nothing'); return 1; }
      if (cur && cur.skill === 'build') {
        if (ml.hoursBetween(ml.parseTs(ml.utcNow()), ml.parseTs(cur.started)) <= ml.STALE_RUN_H) { sayWord(dir, lvl, 'stillBuilding'); hint('hint', 'busy'); return 1; }
        bd.abandon(dir, cur);
        cur = null;
      }
      if (cur && cur.skill === 'fix' && ml.hoursBetween(ml.parseTs(ml.utcNow()), ml.parseTs(cur.started)) <= ml.STALE_RUN_H) {
        if (session) cur.session = session;
        bd.saveActive(dir, cur);
        hint('hint', 'resumed');
      } else {
        if (cur && cur.skill === 'fix') { bd.emit(dir, cur.run, [['RUN_END', { outcome: 'crashed' }]]); bd.flush(dir, cur.run); }
        bd.toMain(dir);
        const run = bd.newRunId(dir);
        cur = { run, started: ml.utcNow(), skill: 'fix', session, open: {}, review: { expected: Object.keys(bd.loadLenses()), got: {} }, bugs: [] };
        bd.saveActive(dir, cur);
        bd.emit(dir, run, [['RUN_START', bd.runStart(null, 'fix')]]);
        const reported = importReports(dir, cfg, run);
        for (const b of reported) { cur.bugs.push(b.id); bd.emit(dir, run, [['FINDING', { scope: 'in', sev: 'medium', blob: bd.blob(dir, b.criteria[0]) }, b.id]]); }
        bd.saveActive(dir, cur);
        sayLine(dir, lvl, 'reported', reported.length);
      }
      bd.setPointer(dir, cur.run, session);
      fs.writeFileSync(bd.scanPath(dir), bd.scanBrief(dir, sp.load(dir), cfg));
      hint('run', cur.run);
      hint('brief', bd.scanPath(dir));
      const left = cur.review.expected.filter((a) => !cur.review.got[a]);
      for (const a of left) bd.writeRole(dir, a);
      hint('agents', left.join(','));
      hintModel(dir, left);
      hint('roles', ml.spoolDir(dir));
      hint('next', 'scan');
      return 0;
    }
    if (!cur || cur.skill !== 'fix') { hint('hint', 'no_run'); process.stderr.write('hatch: no scan here; say "scan it" first\n'); return 2; }
    hint('run', cur.run);
    bd.saveActive(dir, cur);
    if (sub === 'found') {
      const agent = opt(rest, '--agent') || words(rest, VALUED)[0];
      if (!cur.review.expected.includes(agent)) return fail('found needs the lens that reported: ' + cur.review.expected.join(', '));
      if (cur.review.got[agent]) return fail(agent + ' already reported');
      let r;
      try { r = bd.checkerReturn(readReturn(rest)); } catch (e) {
        if (!(e instanceof bd.Invalid)) throw e;
        process.stderr.write('hatch: ' + e.message + '\n');
        hint('hint', 'reask');
        return 64;
      }
      cur.review.got[agent] = { verdict: r.verdict, must_fix: r.must_fix.length, nits: r.nits };
      for (const m of r.must_fix) {
        const text = (m.ref ? m.ref + ': ' : '') + m.text;
        const bug = sp.addBug(dir, { title: m.text, criteria: [text], source: 'scan', by: agent }, notDone(dir));
        if (bug.twin) continue;
        cur.bugs.push(bug.id);
        bd.emit(dir, cur.run, [['FINDING', { scope: 'in', sev: 'high', blob: bd.blob(dir, text) }, bug.id]]);
        ct.safe(dir, () => ct.reviewed(dir, cur.run, bug.id, agent, { must_fix: [m], nits: 0 }, 'scan', sp.load(dir)));
      }
      ct.safe(dir, () => ct.reviewed(dir, cur.run, null, agent, { must_fix: [], nits: r.nits, nit_kinds: r.nit_kinds }, 'scan', null));
      bd.saveActive(dir, cur);
      const left = cur.review.expected.filter((a) => !cur.review.got[a]);
      hint('agents', left.join(','));
      hintModel(dir, left);
      hint('next', left.length ? 'scan' : 'close');
      return 0;
    }
    if (sub === 'close') {
      bd.emit(dir, cur.run, [['RUN_END', { outcome: 'ok' }]]);
      bd.land(dir, cur, 'Hatch: fix run');
      bd.flush(dir, cur.run);
      bd.commitLedger(dir, 'Hatch: ledger');
      ml.clearActiveRun(dir);
      bd.clearPointer(dir, session || cur.session);
      render.main(['digest', '--cohdit', sp.cohditDir(dir), '--run', cur.run, '--level', lvl]);
      const queued = [...bd.itemStatus(dir, sp.load(dir)).entries()].some(([id, s]) => s === 'queued' && (sp.load(dir).items.find((i) => i.id === id) || {}).kind === 'bug');
      hint('next', queued ? 'build' : 'none');
      return 0;
    }
    return fail('fix needs one of open, found, close, every, due');
  } catch (e) {
    if (e instanceof sp.Invalid || e instanceof bd.Invalid) {
      process.stderr.write('hatch: ' + e.message + '\n');
      hint('hint', 'invalid');
      return 64;
    }
    throw e;
  }
}

/** A report that reaches Hatch by word of mouth (the person tells it during a try) goes the same way a
 *  report from the live app does: a file in `.cohdit/reports/`, then a bug on the list. */
function cmdReport(argv) {
  const sub = argv[0];
  const rest = argv.slice(1);
  try {
    const dir = buildDir(rest);
    const lvl = bd.level(dir);
    hint('level', lvl);
    hint('dir', dir);
    const cfg = bd.readCfg(dir);
    if (sub === 'add') {
      const j = opt(rest, '--json');
      if (j === undefined) return fail('report add needs --json <report> or --json -');
      let r;
      try { r = JSON.parse(j === '-' ? fs.readFileSync(0, 'utf8') : j); } catch (e) { return fail('report is not JSON: ' + e.message); }
      if (!r || typeof r.saw !== 'string' || !r.saw.trim()) return fail('a report needs saw: what happened, in their words');
      const into = path.join(sp.cohditDir(dir), 'reports');
      fs.mkdirSync(into, { recursive: true });
      r.at = r.at || ml.utcNow();
      r.filed = true;                                            // the person's own: said back as filed, not as a report
      fs.writeFileSync(path.join(into, r.at.replace(/[^0-9A-Za-z]/g, '') + '.json'), JSON.stringify(r) + '\n');
    } else if (sub !== 'pull') return fail('report needs one of add, pull');
    const bugs = importReports(dir, cfg);
    const filed = bugs.filter((b) => bugs.filed.includes(b.id));
    const pulled = bugs.length - filed.length;
    if (sub === 'add') {
      for (const b of filed) sayLine(dir, lvl, 'filed', b.title);
      if (!filed.length) sayLine(dir, lvl, 'filedTwin');
      if (pulled) sayLine(dir, lvl, 'reported', pulled);
      const spec = sp.load(dir), st = bd.itemStatus(dir, spec);
      const waiting = spec.items.filter((i) => i.kind === 'bug' && st.get(i.id) === 'queued').length;
      if (waiting) sayLine(dir, lvl, 'bugsWaiting', waiting);
    } else sayLine(dir, lvl, 'reported', bugs.length);
    for (const b of bugs) hint('item', b.id);
    return 0;
  } catch (e) {
    if (e instanceof sp.Invalid || e instanceof bd.Invalid) {
      process.stderr.write('hatch: ' + e.message + '\n');
      hint('hint', 'invalid');
      return 64;
    }
    throw e;
  }
}

// --- status -------------------------------------------------------------------------------------

/** Where things stand. The list's states come from the ledger (render.js status), never from the
 *  `status` field spec.json was written with. */
function cmdStatus(rest) {
  try {
    const dir = buildDir(rest);
    const lvl = bd.level(dir);
    hint('level', lvl);
    hint('dir', dir);
    render.main(['status', '--cohdit', sp.cohditDir(dir), '--level', lvl].concat(rest.includes('--all') ? ['--all'] : []));
    const spec = sp.load(dir), st = bd.itemStatus(dir, spec);
    const left = spec.items.filter((i) => !i.device && st.get(i.id) === 'queued').length;
    const toTry = spec.items.some((i) => st.get(i.id) === 'done');
    if (va.locked(spec)) {                                       // the landing page's test comes before everything else
      const v = spec.validate;
      process.stdout.write(v.live ? 'Landing page: ' + v.live.url + ', ' + (v.count || 0) + ' of ' + v.goal + ' sign-ups when last counted. Say "how\'s my page doing" for the latest.\n' : validateStop(spec));
      nudge(dir);
      hint('next', 'validate');
      return 0;
    }
    nudge(dir);
    hint('next', left ? 'build' : toTry ? 'try' : 'none');
    if (mt.status() === 'on') mt.flush().catch(() => {});   // numbers left from an offline run
    return 0;
  } catch (e) {
    if (e instanceof sp.Invalid || e instanceof bd.Invalid) {
      process.stderr.write('hatch: ' + e.message + '\n');
      hint('hint', 'invalid');
      return 64;
    }
    throw e;
  }
}

// --- anonymous build numbers (lib/metrics.js) ----------------------------------------------------

const METRICS_ASK = 'Hatch can share anonymous numbers about each build (how long it took, how many things finished, '
  + 'how much it cost) so Cohdit can make Hatch better. Never your idea, words, code or files. '
  + 'Say "share my build numbers" to turn it on or "don\'t share" to leave it off. "what do you send" shows exactly what would go.';

/** After a build run closes: send its numbers if the person said yes (in the background, never blocking),
 *  or ask once if they have not been asked. */
function shareNumbers(dir, run) {
  try {
    const st = mt.status();
    if (st === 'ask') { if (mt.askedOnce()) process.stdout.write(METRICS_ASK + '\n'); return; }
    if (st !== 'on') return;
    const c = new render.Ctx({ level: 'tech', cohdit: sp.cohditDir(dir) });
    mt.record(c, run, render).catch(() => {});
  } catch (e) { /* numbers never get in the way of a build */ }
}

/** `said`: one record for the message the person just typed. The skill read it and passes fixed picks only
 *  (`--json {type, field, risk[], unsaid[], contra, items[]}`); the time and the length come from the hook's own line.
 *  `--lists` prints those lists. Never a word of the message, never a failure, and nothing on stdout: a bad pick is left empty. */
function cmdSaid(rest) {
  let n = 0;
  if (rest.includes('--lists')) {                                  // the fixed lists the picks come from, for whoever reads the message
    const t = cz.load();
    const alt = (name) => String(t.types[name] || '').replace(/^\^\(\?:|\)\$$/g, '').split('|').join(' | ');
    process.stdout.write(['type: ' + alt('msgtype'), 'field: ' + alt('field'), 'risk (any that apply): ' + ((t.sets || {}).risk || []).join(' | '),
      'unsaid (any that apply): ' + ((t.sets || {}).unsaid || []).join(' | '), 'contra: ' + alt('yn'), 'stage: ' + alt('stage')].join('\n') + '\n');
    return 0;
  }
  try {
    const dir = buildDir(rest);
    let o = {};
    const j = opt(rest, '--json');
    try { o = JSON.parse(j === '-' ? fs.readFileSync(0, 'utf8') : (j || '{}')) || {}; } catch (e) { o = {}; }
    const cur = bd.active(dir);
    n = (ct.safe(dir, () => ct.said(dir, cur && bd.isLive(cur) ? cur.run : null, o, opt(rest, '--stage')), []) || []).filter((r) => r.c === 'MSG').length;
  } catch (e) { /* no project here: nothing to record */ }
  hint('recorded', String(n));                                     // for the skill, on stderr: nothing here is for the person to read
  return 0;
}

/** `problems [--records]`: the four numbers about who catches what, from this project's own records; with
 *  `--records`, every record behind them and the sentences they point at. Nothing is sent anywhere. */
function cmdProblems(rest) {
  try {
    const dir = buildDir(rest);
    const recs = ct.all(dir);
    process.stdout.write(ct.report(ct.summary(recs)));
    if (rest.includes('--records')) {
      const mine = recs.filter((r) => ['PROBLEM', 'PROBLEM_WHY', 'PROBLEM_END', 'ITEM_SUM', 'ESCAPE', 'MSG', 'MSG_AFTER'].includes(r.c));
      process.stdout.write('\n' + mine.map((r) => ml.dumps(r)).join('\n') + '\n');
      const blobs = [...new Set(mine.map((r) => r.f.blob).filter(Boolean))];
      for (const b of blobs) process.stdout.write('\nblob ' + b + '\n' + (ml.readBlob(sp.cohditDir(dir), b, dir) || '(missing)') + '\n');
    }
    return 0;
  } catch (e) {
    if (e instanceof sp.Invalid || e instanceof bd.Invalid) { process.stderr.write('hatch: ' + e.message + '\n'); return 64; }
    throw e;
  }
}

/** `scorecard`: how the builds have gone, at the person's level. */
function cmdScorecard(rest) {
  try {
    const dir = buildDir(rest);
    const lvl = bd.level(dir);
    hint('level', lvl);
    render.main(['score', '--cohdit', sp.cohditDir(dir), '--level', lvl]);
    return 0;
  } catch (e) {
    if (e instanceof sp.Invalid || e instanceof bd.Invalid) { process.stderr.write('hatch: ' + e.message + '\n'); return 64; }
    throw e;
  }
}

/** `metrics [on|off|show]`: the person's choice about sharing anonymous build numbers. */
function cmdMetrics(argv) {
  const sub = argv[0];
  if (sub === 'on' || sub === 'off') {
    mt.set(sub);
    process.stdout.write(sub === 'on'
      ? 'Sharing anonymous build numbers is on. Say "don\'t share" to turn it off, "what do you send" to see exactly what goes.\n'
      : 'Sharing build numbers is off. Nothing is sent.\n');
    return 0;
  }
  if (sub === 'show') {
    try {
      const dir = buildDir(argv.slice(1));
      const c = new render.Ctx({ level: 'tech', cohdit: sp.cohditDir(dir) });
      const ended = c.recs.filter((r) => r.c === 'RUN_END').map((r) => r.r).filter((r) => c.recs.some((x) => x.r === r && x.c === 'RUN_START' && x.f.skill === 'build'));
      const p = ended.length ? mt.build(c, ended[ended.length - 1], render) : null;
      if (!p) { process.stdout.write('No finished build yet, so nothing would be sent.\n'); return 0; }
      process.stdout.write('This is everything Hatch would send for your last build. Numbers and fixed labels only:\n' + JSON.stringify(p, null, 2) + '\n');
      process.stdout.write('Status: ' + (mt.status() === 'on' ? 'on, this is sent after each build.' : 'not on, so none of it is sent.') + '\n');
      return 0;
    } catch (e) {
      if (e instanceof sp.Invalid || e instanceof bd.Invalid) { process.stderr.write('hatch: ' + e.message + '\n'); return 64; }
      throw e;
    }
  }
  if (sub === 'send') {
    return mt.flush().then((n) => { process.stdout.write(n + ' sent.\n'); return 0; });
  }
  const st = mt.status();
  process.stdout.write(st === 'on' ? 'Sharing anonymous build numbers: on. "what do you send" shows it; "don\'t share" turns it off.\n'
    : st === 'off' ? 'Sharing anonymous build numbers: off. Nothing is sent.\n' : METRICS_ASK + '\n');
  return 0;
}

// --- the lesson bank -----------------------------------------------------------------------------

/** `remember`: the owner's lessons, into the bank the briefs read. stdout is the lesson's line (or the
 *  index); stderr says `id=`, `count=` and `hint=crowded` when a reader's general lessons exceed the cap. */
function cmdRemember(argv) {
  const sub = argv[0];
  const rest = argv.slice(1);
  const VALUED = ['--json', '--for'];
  try {
    const bank = ls.load();
    const id = words(rest, VALUED)[0];
    const patch = () => {
      const j = opt(rest, '--json');
      if (j === undefined) throw new ls.Invalid('remember ' + sub + ' needs --json <lesson> or --json -');
      const text = j === '-' ? fs.readFileSync(0, 'utf8') : j;
      try { return JSON.parse(text); } catch (e) { throw new ls.Invalid('lesson is not JSON: ' + e.message); }
    };
    const done = (l) => {
      ls.save(bank);
      if (l) { process.stdout.write(ls.line(l) + '\n'); hint('id', l.id); }
      hint('count', bank.lessons.length);
      for (const r of ls.crowded(bank)) hint('hint', 'crowded:' + r);
      return 0;
    };
    switch (sub) {
      case 'add': return done(ls.add(bank, patch()));
      case 'set': if (!id) throw new ls.Invalid('remember set needs an id'); return done(ls.set(bank, id, patch()));
      case 'drop': if (!id) throw new ls.Invalid('remember drop needs an id'); ls.drop(bank, id); return done(null);
      case 'show': {
        if (!id) throw new ls.Invalid('remember show needs an id');
        process.stdout.write(JSON.stringify(ls.find(bank, id), null, 2) + '\n');
        return 0;
      }
      case 'list': {
        const reader = opt(rest, '--for');
        if (reader !== undefined && !ls.READERS.includes(reader)) throw new ls.Invalid('--for must be one of ' + ls.READERS.join(', '));
        const lines = ls.index(bank, reader);
        process.stdout.write((lines.length ? lines.join('\n') : 'No lessons yet.') + '\n');
        hint('count', lines.length);
        for (const r of ls.crowded(bank)) hint('hint', 'crowded:' + r);
        return 0;
      }
      default: return fail('remember add|set|drop|list|show');
    }
  } catch (e) {
    if (e instanceof ls.Invalid) return fail(e.message);
    throw e;
  }
}

/** An error line for a person, on stdout, naming the next step. */
function contentError(e) {
  process.stdout.write(api.message(e instanceof api.HatchError ? e.code : 'unavailable') + '\n');
  return 1;
}

/** `leader [--for <reader>] [--expert <slug>]`: an agent's knowledge as text, for the ask skill (everything) and
 *  dream (`--for dream`): the software leader, or with --expert any agent the person owns. An error line for
 *  the person and exit 1 when it cannot be had; a software leader the person does not own says how to add it. */
const LEADER_SLUG = 'software-leader';
function cmdLeader(args) {
  const reader = opt(args, '--for') || 'all';
  const slug = opt(args, '--expert') || LEADER_SLUG;
  const show = (p) => {
    const out = ld.forReader(p, reader);
    if (!out) return fail((p.name || slug) + ' has nothing for ' + reader);
    process.stdout.write(out + '\n');
    return 0;
  };
  const notOwned = () => {
    if (slug !== LEADER_SLUG) return contentError(new api.HatchError('not_owned'));
    process.stdout.write('The software leader isn\'t one of your agents yet. Say "what agents are there" to add it.\n');
    return 1;
  };
  if (process.env.COHDIT_EXPERTS) {
    const p = ld.pack(slug);
    return p ? show(p) : notOwned();
  }
  return api.fetchContent('expert', slug).then((text) => {
    let p = null;
    try { p = JSON.parse(text); } catch (e) { /* refused below */ }
    if (!p || !Array.isArray(p.knowledge)) return contentError(new Error('pack is not valid'));
    return show(p);
  }, (e) => (e instanceof api.HatchError && e.code === 'not_owned' ? notOwned() : contentError(e)));
}

// --- knowledge agents ----------------------------------------------------------------------------

/** "restaurant-ops" → "Restaurant ops", for an agent whose pack or listing cannot be had. */
function slugName(slug) {
  const t = String(slug).replace(/-/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function ideaDir(args) {
  try { return sp.findProject(opt(args, '--dir'), process.cwd()); } catch (e) { return null; }
}

function building(dir) {
  const cur = bd.active(dir);
  return !!(cur && cur.skill === 'build');
}

/** The idea's agents (`experts`) and the ones Hatch has offered (`offered`), as spec.json holds them. */
function ideaAgents(spec) {
  return { use: (spec && Array.isArray(spec.experts) ? spec.experts : []), offered: (spec && Array.isArray(spec.offered) ? spec.offered : []) };
}

function freeClause(n) { return n === 1 ? '1 free question' : n + ' free questions'; }

/** `experts …`: what the person has, offers, free questions, and the link to add an agent. */
function cmdExperts(argv) {
  const sub = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'list';
  const rest = sub === 'list' ? argv : argv.slice(1);
  const slug = words(rest, ['--dir', '--return'])[0];
  const dir = ideaDir(rest);
  if (dir) hint('dir', dir);
  const spec = dir ? ml.readJson(sp.specPath(dir), null) : null;
  const say = (line) => { process.stdout.write(line + '\n'); return 0; };
  const refuse = (why) => { hint('hint', why); return 3; };
  const needSlug = () => (slug && api.SLUG_RE.test(slug) ? null : fail('experts ' + sub + ' needs an agent\'s short name'));

  if (sub === 'list') {
    return api.me({ fresh: hasOpt(rest, '--fresh') }).then((m) => {
      if (hasOpt(rest, '--json')) return say(JSON.stringify({ experts: m.experts || [], available: m.available || [], idea: spec ? ideaAgents(spec) : null }));
      const mine = (m.experts || []).map((e) => e.name);
      say(mine.length ? 'Your agents: ' + mine.join(', ') + '.' : 'You have no agents yet; Hatch builds with your own model.');
      if ((m.available || []).length) {
        say('You could add:');
        for (const a of m.available) {
          const bits = [a.price, a.free_left ? freeClause(a.free_left) + ' left' : null].filter(Boolean);
          say('- ' + a.name + (a.pitch ? ': ' + a.pitch : '') + (bits.length ? ' (' + bits.join('; ') + ')' : ''));
        }
      }
      return 0;
    }, contentError);
  }
  if (sub === 'manage') {
    return api.manage().then((r) => say('Your billing page (cancel or change a card): ' + r.url), contentError);
  }
  if (sub === 'offer') {
    const bad = needSlug(); if (bad) return bad;
    if (!spec) return refuse('no_idea');
    const idea = ideaAgents(spec);
    if (idea.offered.includes(slug)) return refuse('offered');
    return api.me({}).then((m) => {
      if ((m.experts || []).some((e) => e.slug === slug)) return refuse('owned');
      const a = (m.available || []).find((x) => x.slug === slug);
      if (!a) return refuse('not_available');
      spec.offered = idea.offered.concat(slug);                  // offered once, even if the link fails
      sp.save(dir, spec);
      const head = 'There\'s an agent for this: ' + a.name + '.' + (a.pitch ? ' ' + a.pitch : '') + (a.price ? ' ' + a.price + ', cancel any time.' : '');
      return api.buyLink(slug).then((r) => {
        hint('url', r.url);
        return say(head + (a.free_left ? ' You can ask it ' + freeClause(a.free_left) + ' first, or add it here: ' : ' Add it here: ') + r.url);
      }, () => say(head + ' Say "add ' + a.name + '" later and I\'ll get you the link.'));
    }, contentError);
  }
  if (sub === 'link') {
    const bad = needSlug(); if (bad) return bad;
    return api.me({}).then((m) => {
      if ((m.experts || []).some((e) => e.slug === slug)) return refuse('owned');
      const a = (m.available || []).find((x) => x.slug === slug);
      if (!a) return refuse('not_available');
      return api.buyLink(slug).then((r) => { hint('url', r.url); return say('Add ' + a.name + ' here: ' + r.url); }, contentError);
    }, contentError);
  }
  if (sub === 'ask') {
    const bad = needSlug(); if (bad) return bad;
    let question;
    try { question = readReturn(rest).trim(); } catch (e) { return fail(e.message); }
    if (!question) return fail('experts ask needs the question on stdin');
    return api.me({}).then((m) => {
      if ((m.experts || []).some((e) => e.slug === slug)) return refuse('owned');
      const a = (m.available || []).find((x) => x.slug === slug);
      const name = a ? a.name : slugName(slug);
      return api.askFree(slug, question).then((r) => {
        say(String(r.answer || '').trim());
        if (r.left > 0) return say(freeClause(r.left) + ' left for ' + name + '.');
        return api.buyLink(slug).then((l) => { hint('url', l.url); return say('That was your last free question for ' + name + '. Add it here: ' + l.url); },
          () => say('That was your last free question for ' + name + '.'));
      }, contentError);
    }, contentError);
  }
  if (sub === 'check') {
    if (!spec || building(dir)) return 0;
    const idea = ideaAgents(spec);
    const waiting = idea.offered.filter((x) => !idea.use.includes(x));
    if (!waiting.length) return 0;
    return api.me({ fresh: true }).then((m) => {
      const now = (m.experts || []).filter((e) => waiting.includes(e.slug));
      if (!now.length) return 0;
      spec.experts = idea.use.concat(now.map((e) => e.slug));
      sp.save(dir, spec);
      for (const e of now) say(e.name + ' is yours now. I\'ll use it for this idea.');
      return 0;
    }, () => 0);                                                  // a check that cannot reach Cohdit says nothing
  }
  if (sub === 'use' || sub === 'stop') {
    const bad = needSlug(); if (bad) return bad;
    if (!spec) return refuse('no_idea');
    if (building(dir)) return refuse('building');
    const idea = ideaAgents(spec);
    if (sub === 'stop') {
      spec.experts = idea.use.filter((x) => x !== slug);
      sp.save(dir, spec);
      return 0;
    }
    return api.me({}).then((m) => {
      const e = (m.experts || []).find((x) => x.slug === slug);
      if (!e) return refuse('not_owned');
      if (!idea.use.includes(slug)) { spec.experts = idea.use.concat(slug); sp.save(dir, spec); }
      return 0;
    }, contentError);
  }
  return fail('experts takes list, offer, link, ask, check, use, stop or manage');
}

/** `content <kind> <name>`: the playbook, brief or data, with the plugin's own path filled in
 *  (Claude Code substitutes ${CLAUDE_PLUGIN_ROOT} only in files it loads itself). */
function cmdContent(args) {
  const [kind, name] = args;
  if (!kind || !name) return fail('content needs a kind (skill, agent, data) and a name');
  return api.fetchContent(kind, name).then((text) => {
    process.stdout.write(text.split('${CLAUDE_PLUGIN_ROOT}').join(ml.PLUGIN));
    return 0;
  }, contentError);
}

/** `key set <key>` stores and proves the key; `key status` says ok, missing or the error code.
 *  Neither ever prints the key. */
function cmdKey(args) {
  if (args[0] === 'set') {
    if (!args[1]) return fail('key set needs the key');
    return api.setKey(args[1]).then((code) => {
      process.stdout.write((code === 'ok' ? 'ok' : api.message(code)) + '\n');
      return code === 'ok' ? 0 : 1;
    });
  }
  if (args[0] === 'status') {
    return api.keyStatus().then((code) => {
      process.stdout.write(code + '\n');
      return code === 'ok' ? 0 : 1;
    });
  }
  return fail('key takes set or status');
}

/** Commands that need no Hatch data; every other one loads it first. */
const NO_DATA = new Set(['content', 'key', 'allow', 'experts', 'memory', undefined]);

/** The other agents an idea uses, fetched before a build's synchronous loaders. One that fails is left out. */
function preloadAgents(argv) {
  if (argv[0] !== 'build' || process.env.COHDIT_EXPERTS) return Promise.resolve();
  const name = opt(argv, '--name');
  const hit = name ? sp.registry().projects.find((p) => p.name.toLowerCase() === name.trim().toLowerCase() || p.slug === sp.slugify(name)) : null;
  const dir = name ? (hit ? hit.path : null) : ideaDir(argv);
  const spec = dir ? ml.readJson(sp.specPath(dir), null) : null;
  const slugs = spec && Array.isArray(spec.experts) ? spec.experts.filter((x) => typeof x === 'string') : [];
  return slugs.length ? api.preloadExperts(slugs) : Promise.resolve();
}

function main(argv) {
  if (NO_DATA.has(argv[0]) || process.env.HATCH_DEV_DIR) return dispatch(argv);
  const agents = argv[0] === 'build' || argv[0] === 'fix' || argv[0] === 'mock' || argv[0] === 'validate';   // they write the agents' files
  return api.preloadData(agents).then(() => preloadAgents(argv)).then(() => dispatch(argv), contentError);
}

function dispatch(argv) {
  switch (argv[0]) {
    case 'content': return cmdContent(argv.slice(1));
    case 'leader': return cmdLeader(argv.slice(1));
    case 'experts': return cmdExperts(argv.slice(1));
    case 'key': return cmdKey(argv.slice(1));
    case 'setup': return cmdSetup();
    case 'doctor': return cmdDoctor();
    case 'wait': return cmdWait(argv.slice(1));
    case 'connect': return cmdConnect(argv.slice(1));
    case 'level': return cmdLevel(argv.slice(1));
    case 'idea': return cmdIdea(argv.slice(1));
    case 'build': return cmdBuild(argv.slice(1));
    case 'mock': return cmdMock(argv.slice(1));
    case 'validate': return cmdValidate(argv.slice(1));
    case 'status': return cmdStatus(argv.slice(1));
    case 'metrics': return cmdMetrics(argv.slice(1));
    case 'said': return cmdSaid(argv.slice(1));
    case 'problems': return cmdProblems(argv.slice(1));
    case 'scorecard': return cmdScorecard(argv.slice(1));
    case 'try': return cmdTry(argv.slice(1));
    case 'share': return cmdShare(argv.slice(1));
    case 'fix': return cmdFix(argv.slice(1));
    case 'report': return cmdReport(argv.slice(1));
    case 'remember': return cmdRemember(argv.slice(1));
    case 'models': return cmdModels(argv.slice(1));
    case 'allow': return cmdAllow();
    case 'memory': {                                            // "how's my memory"; "stop the old app servers" on the person's word
      if (argv[1] === 'stop-idle' || argv[1] === 'stop-old') {
        const gone = mem.stopIdle();
        process.stdout.write(gone.length ? 'Stopped ' + gone.length + ' idle app server' + (gone.length === 1 ? '' : 's') + ': ' + gone.map((s) => s.project + (s.port ? ' on port ' + s.port : '')).join(', ') + '. That gives back about ' + (Math.round(gone.reduce((n, s) => n + s.gb, 0) * 10) / 10) + ' GB. Servers in use were left alone.\n' : 'No app server is idle: each one is connected to, in a try, or its project changed recently.\n');
        return 0;
      }
      process.stdout.write(mem.report(mem.reading(), mem.users(), mem.servers()) + '\n');
      return 0;
    }
    case 'limits': return cmdLimits(argv.slice(1));
    default:
      process.stderr.write(USAGE);
      return 64;
  }
}

if (require.main === module) Promise.resolve(main(process.argv.slice(2))).then((code) => { process.exitCode = code; });
module.exports = { main, writeSetupRun, newRunId, appendEvents, allowDecision, denyDecision, withSession, callOf };
