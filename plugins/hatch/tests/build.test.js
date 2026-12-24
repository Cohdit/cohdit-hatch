'use strict';
// build.test.js — hatch.js build: the run from open to close with a maker and a checker played by the
// test, the gate, risk tiers, set-aside and refusal paths, the permission hook, the usage pointer, and
// many sessions on one idea: claims on the shared copy, combining before merging, a side copy for a
// second session on the same computer, and an idea fetched by name on a computer that never saw it.
// The scaffold is faked (COHDIT_FAKE_SCAFFOLD) and the GitHub tool answered from COHDIT_PROBES; the
// shared copy is a bare repository on disk, so no network and no machine state is touched.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const H = require('./harness');
const bdl = require('../scripts/lib/build');
const sp = require('../scripts/lib/spec');
const hatch = require('../scripts/hatch');

const ITEMS = [
  { title: 'Letter grid', criteria: ['open it; you see all 26 letters, big'] },
  { title: 'Tap to hear', criteria: ['tap a letter; you hear it'] },
  { title: 'Animal picture', criteria: ['tap a letter; you see the animal and its name'] },
  { title: 'On the iPad', criteria: ['open it on the iPad'], device: true, source: 'inferred' },
];
const GATES = { personal_details: false, payments: false, messaging: false, children: { value: true, source: 'said' }, advice: false, uploads: false, user_content: false };
const OK = { code: 0, out: 'ok\n' };
const SLUGS = ['count', 'bugsonly', 'abc-friends', 'rounds', 'reports', 'dirty', 'deps', 'pointer', 'offline', 'shared', 'stale', 'checks', 'leftover', 'crash', 'lease', 'unreachable', 'ledger', 'sweep', 'lanes', 'clash'];

function home(ghOk = true, extraProbes = {}) {
  const d = H.mkrepo();
  const probes = {
    'gh --version': OK, 'gh auth status': ghOk ? OK : { code: 1 },
    'gh api user': { code: 0, out: '{"login":"priya-k","id":12345,"name":"Priya K"}\n' },
  };
  for (const slug of SLUGS) {
    probes['gh repo view priya-k/' + slug] = { code: 1 };
    probes['gh repo create priya-k/' + slug + ' --private --source=. --remote=origin --push'] = OK;
    probes['gh repo edit priya-k/' + slug + ' --add-topic cohdit-hatch'] = OK;
  }
  Object.assign(probes, extraProbes);
  fs.writeFileSync(path.join(d, 'probes.json'), JSON.stringify(probes));
  return { dir: d, env: { COHDIT_HOME: d, GIT_CONFIG_GLOBAL: path.join(d, 'gitconfig'), COHDIT_PROBES: path.join(d, 'probes.json'), COHDIT_FAKE_SCAFFOLD: '1' } };
}

const run = (h, args, input) => H.run('hatch.js', args, { env: h.env, input, cwd: h.dir });
const hintOf = (r, k) => { const m = new RegExp('^' + k + '=(.*)$', 'm').exec(r.err); return m ? m[1] : null; };
const B = (h, dir, args, input) => run(h, ['build'].concat(args, ['--dir', dir]), input);
const R = (h, dir, view, lvl, ...extra) => H.run('render.js', [view, '--level', lvl, '--cohdit', path.join(dir, '.cohdit'), ...extra], { env: h.env }).out;

/** An agreed idea, as the interview leaves it. Returns its folder. */
function agreedIdea(h, name = 'ABC Friends', items = ITEMS) {
  const n = run(h, ['idea', 'new', name]);
  assert.equal(n.code, 0, n.err);
  const dir = hintOf(n, 'dir');
  assert.equal(run(h, ['idea', 'set', '--dir', dir, '--json', JSON.stringify({ items, gates: GATES })]).code, 0);
  const a = run(h, ['idea', 'agree', '--dir', dir]);
  assert.equal(a.code, 0, a.err);
  H.mockSignedOff(dir);
  return dir;
}

/** A shared copy on disk, wired as origin so no GitHub tool is needed. */
function withOrigin(dir) {
  const bare = H.tmpdir();
  H.git(['init', '-q', '--bare', '-b', 'main'], bare);
  H.git(['remote', 'add', 'origin', bare], dir);
  return bare;
}

/** One maker at a time: for the tests of two separate sessions, whose own lanes would only get in the way. */
function oneLane(dir) {
  const f = path.join(dir, '.cohdit', 'config.json');
  const cfg = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { v: 1 };
  cfg.caps = Object.assign({}, cfg.caps, { lanes: 1 });
  fs.writeFileSync(f, JSON.stringify(cfg, null, 2) + '\n');
}

/** The limits of the loop as they were before the second pass: two rounds, no fresh start. For tests of other things. */
function oldLimits(dir) {
  const f = path.join(dir, '.cohdit', 'config.json');
  const cfg = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { v: 1 };
  cfg.caps = Object.assign({}, cfg.caps, { rounds_per_item: 2, restarts: 0 });
  fs.writeFileSync(f, JSON.stringify(cfg, null, 2) + '\n');
}

/** The maker's work: a file and a commit through the gate. */
function makerCommits(h, dir, file, text, msg) {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), text);
  const c = B(h, dir, ['commit', '-m', msg]);
  assert.equal(c.code, 0, c.err + c.out);
  return c;
}

const DONE = (change = 'logic', extra = {}) => JSON.stringify(Object.assign({ verdict: 'done', change, criteria: [{ n: 1, met: true, ref: 'app/page.tsx:1', test: 'app/page.test.tsx:9' }], blocked: null, findings: [] }, extra));
const PASS = '{"verdict":"pass","must_fix":[],"nits":0}';
/** Every lens the script asked for reports in turn, `verdicts` by agent (pass unless given); returns the last call. */
function review(h, dir, item, agents, verdicts = {}) {
  let last = null;
  for (const a of agents.split(',')) last = B(h, dir, ['checked', item, '--agent', a, '--return', verdicts[a] || PASS]);
  return last;
}
const bareLs = (bare, ref = 'main') => spawnSync('git', ['ls-tree', '-r', '--name-only', ref], { cwd: bare, encoding: 'utf8' }).stdout.split('\n').filter(Boolean);

test('open: the skeleton, the GitHub copy, the run; a device check is never picked', () => {
  const h = home();
  const dir = agreedIdea(h);
  const o = B(h, dir, ['open']);
  assert.equal(o.code, 0, o.err);
  assert.ok(fs.existsSync(path.join(dir, 'package.json')), 'scaffolded');
  assert.match(o.err, /^hint=scaffolded$/m);
  assert.match(o.err, /^next=next$/m);
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, '.cohdit', 'config.json'), 'utf8'));
  assert.equal(cfg.verify, 'npm test && npm run build');
  assert.equal(cfg.caps.items_per_run, 10);
  assert.equal(cfg.connectors.github.repo, 'priya-k/abc-friends');
  assert.equal(H.git(['rev-parse', '--abbrev-ref', 'HEAD'], dir), 'main');
  const pointer = JSON.parse(fs.readFileSync(path.join(h.dir, '.cohdit', 'active.json'), 'utf8'));
  assert.equal(pointer.path, dir, 'the usage hook can find the project from any folder');
  const again = B(h, dir, ['open']);
  assert.equal(again.code, 0, again.err);
  assert.match(again.err, /^hint=resumed$/m);
  assert.equal(hintOf(again, 'run'), hintOf(o, 'run'));
  const n1 = B(h, dir, ['next']);
  assert.equal(n1.code, 0, n1.err);
  assert.equal(n1.out, 'Started on "Letter grid".');
  assert.equal(hintOf(n1, 'item'), 'ITEM-001');
  assert.equal(hintOf(n1, 'next'), 'maker');
  const brief = fs.readFileSync(hintOf(n1, 'brief'), 'utf8');
  assert.match(brief, /# Build one thing: "Letter grid" \(ITEM-001\)/);
  assert.match(brief, /open it; you see all 26 letters, big/);
  assert.match(brief, /children: No accounts for under-13s/);
  assert.match(brief, /Cohdit does not build apps in a refused category/);
  assert.match(brief, /build commit --dir/);
  assert.match(brief, /On the iPad \(a device check, not built\)/);
  assert.equal(H.git(['rev-parse', '--abbrev-ref', 'HEAD'], dir), 'item/001-letter-grid');
  assert.match(R(h, dir, 'status', 'product', '--spool', H.spool(dir)), /^  building   Letter grid$/m, 'status reads the ledger, spool included');
});

test('the gate: commit refuses failing checks; a logic change goes to the checker; pass merges, prints Done; close commits the ledger', () => {
  const h = home();
  const dir = agreedIdea(h);
  const bare = withOrigin(dir);
  B(h, dir, ['open']);
  oldLimits(dir);
  B(h, dir, ['next']);
  const lie = B(h, dir, ['built', 'ITEM-001', '--return', DONE()]);
  assert.equal(lie.code, 0, lie.err);
  assert.match(lie.out, /^Set aside "Letter grid"\.$/m);
  assert.equal(hintOf(lie, 'next'), 'next');
  const n2 = B(h, dir, ['next']);
  assert.equal(hintOf(n2, 'item'), 'ITEM-002');
  const pkg = path.join(dir, 'package.json');
  const good = fs.readFileSync(pkg, 'utf8');
  fs.writeFileSync(pkg, good.replace('"test": "node -e 0"', '"test": "node -e process.exit(1)"'));
  fs.writeFileSync(path.join(dir, 'app', 'sound.tsx'), 'export const sound = 1;\n');
  const bad = B(h, dir, ['commit', '-m', 'Tap to hear']);
  assert.equal(bad.code, 1);
  assert.match(bad.out, /^The checks failed\.$/m);
  assert.match(bad.err, /^hint=checks_failed$/m);
  assert.equal(H.git(['log', '-1', '--format=%s'], dir), 'Hatch: ITEM-002 started', 'nothing committed beyond the start mark');
  fs.writeFileSync(pkg, good);
  const c = B(h, dir, ['commit', '-m', 'Tap to hear']);
  assert.equal(c.code, 0, c.err);
  assert.match(c.out, /^The checks passed\.$/m);
  assert.ok(bareLs(bare, 'item/002-tap-to-hear').includes('app/sound.tsx'), 'the claim branch on the shared copy carries the work');
  const built = B(h, dir, ['built', 'ITEM-002', '--return', DONE('logic', { findings: [{ scope: 'out', sev: 'low', text: 'Safari needs a tap before sound plays' }], decisions: [{ type: 'design', choice: 'speech_synthesis' }], cases: { tested: ['normal', 'empty', 'failure', 'wrong'], na: ['speed'] } })]);
  assert.equal(built.code, 0, built.err);
  assert.match(built.err, /cases\.tested "wrong"/, 'a kind that is not one of the six is left out and said');
  assert.equal(built.out, 'Checking "Tap to hear".', 'one line for the whole review, however many lenses');
  assert.equal(hintOf(built, 'next'), 'review');
  assert.equal(hintOf(built, 'agents'), 'checker,lens-security,lens-privacy', 'a logic change under a personal rule: the bugs, security and privacy lenses');
  assert.match(fs.readFileSync(hintOf(built, 'diff'), 'utf8'), /sound\.tsx/);
  for (const a of hintOf(built, 'agents').split(',')) {
    const role = fs.readFileSync(path.join(hintOf(built, 'roles'), 'agent-' + a + '.md'), 'utf8');
    assert.match(role, /## The rules \(baseline\.json\)\n\n```json\n\{/, a + ' carries the rules it checks');
    const body = H.playbook('agent', a);
    if (body) assert.ok(role.startsWith(body.trim()), a + ' carries its instructions from the content, not the plugin stub');
  }
  const first = B(h, dir, ['checked', 'ITEM-002', '--return', '```json\n{"verdict":"pass","must_fix":[],"nits":2,"cases_unproved":["failure"]}\n```']);
  assert.equal(first.code, 0, first.err);
  assert.equal(first.out, '', 'nothing is said until every lens has reported');
  assert.equal(hintOf(first, 'agents'), 'lens-security,lens-privacy');
  assert.equal(B(h, dir, ['checked', 'ITEM-002', '--agent', 'checker', '--return', PASS]).code, 64, 'a lens reports once');
  assert.equal(B(h, dir, ['checked', 'ITEM-002', '--agent', 'lens-cost', '--return', PASS]).code, 64, 'a lens that was not asked is refused');
  const chk = review(h, dir, 'ITEM-002', 'lens-security,lens-privacy');
  assert.equal(chk.code, 0, chk.err);
  assert.equal(chk.out, 'Done: "Tap to hear".');
  assert.match(R(h, dir, 'status', 'product'), /Tap to hear \(no new tests; cases 2\/5, missing: limits, invalid, failure\)/, 'speed does not apply; the checker took "failure" off; the reviewer checked it');
  assert.equal(H.git(['rev-parse', '--abbrev-ref', 'HEAD'], dir), 'main');
  assert.ok(bareLs(bare).includes('app/sound.tsx'), 'merged and pushed to the shared main');
  assert.ok(!spawnSync('git', ['show-ref', 'refs/heads/item/002-tap-to-hear'], { cwd: bare }).stdout.toString().trim(), 'the claim is released');
  B(h, dir, ['next']);
  makerCommits(h, dir, 'app/words.txt', 'A is for alligator\n', 'Animal picture');
  const low = B(h, dir, ['built', 'ITEM-003', '--return', DONE('copy', { try_note: 'Read the animal names; change any.' })]);
  assert.equal(low.out, 'Done: "Animal picture".');
  assert.equal(fs.readFileSync(path.join(dir, '.cohdit', 'notes', 'ITEM-003.txt'), 'utf8'), 'Read the animal names; change any.\n');
  const n4 = B(h, dir, ['next']);
  assert.equal(hintOf(n4, 'next'), 'close');
  const close = B(h, dir, ['close']);
  assert.equal(close.code, 0, close.err);
  assert.match(close.out, /\nHatch can share anonymous numbers about each build[^\n]*"share my build numbers"/, 'asked once, after the first build');
  assert.equal(close.out.replace(/\nHatch can share anonymous numbers[^\n]*$/, ''), [
    'Built 2 of 3 things.',
    "Set aside: Letter grid — couldn't finish it",
    'Saved in your GitHub account as abc-friends.',
    'Nothing more I can build on my own.',
    'Stopped on a problem (1):',
    '  Letter grid',
    'Say "status" to see what each needs; "keep building" will not move them.',
    'Next: say "let me try it" and check these 2 things yourself.',
  ].join('\n'), 'and what is left, and why, so "keep building" is said only when it would build something');
  assert.equal(hintOf(close, 'next'), 'try');
  assert.ok(!fs.existsSync(path.join(h.dir, '.cohdit', 'active.json')), 'pointer cleared');
  assert.equal(H.git(['status', '--porcelain'], dir), '', 'the ledger is committed');
  assert.ok(bareLs(bare).some((f) => /^\.cohdit\/ledger\/runs\/.*\.jsonl$/.test(f)), 'the ledger is on the shared copy');
  const events = R(h, dir, 'events', 'tech', '--last');
  for (const code of ['RUN_START', 'PUSH', 'PICK', 'DISPATCH', 'RETURN', 'VERIFY', 'RISK', 'REVIEW', 'GATE', 'DONE', 'FINDING', 'DECIDE', 'BLOCKED', 'RUN_END']) assert.match(events, new RegExp('  ' + code + ' '), code);
  assert.match(events, /REVIEW lens-security ITEM-002 must_fix=0 nits=0/, 'each lens leaves its own review record');
  assert.match(events, /DISPATCH lens-privacy ITEM-002 model=/);
  const status = R(h, dir, 'status', 'plain');
  assert.match(status, /^To check on your device \(1\):\n  On the iPad$/m);
  assert.match(status, /^Set aside \(1\):\n  Letter grid$/m);
  assert.match(status, /^Waiting on you: 2 things to try\. Say "let me try it" \(or "status all" to list them\)\.$/m);
  const digestTech = R(h, dir, 'digest', 'tech', '--last');
  assert.match(digestTech, /^Built 2 of 3 items \(run \S+\)\.$/m);
  assert.match(digestTech, /^  done      Tap to hear \(ITEM-002, [0-9a-f]{8}\) — /m);
  assert.doesNotMatch(digestTech, /^run=/m, 'tech reads sentences; key=value is the events view');
});

test('review rounds: a fail sends the maker back once; a second fail sets the thing aside', () => {
  const h = home();
  const dir = agreedIdea(h, 'Rounds', ITEMS.slice(0, 1));
  B(h, dir, ['open']);
  oldLimits(dir);
  B(h, dir, ['next']);
  makerCommits(h, dir, 'app/grid.tsx', 'v1\n', 'grid');
  const b1 = B(h, dir, ['built', 'ITEM-001', '--return', DONE()]);
  const f1 = review(h, dir, 'ITEM-001', hintOf(b1, 'agents'), {
    checker: '{"verdict":"fail","must_fix":[{"n":1,"ref":"app/grid.tsx:1","text":"only 25 letters render"}],"nits":0}',
    'lens-privacy': '{"verdict":"fail","must_fix":[{"n":0,"ref":"app/grid.tsx:3","text":"PRI-NOLOG: the child\'s name is logged"}],"nits":1}',
  });
  assert.equal(f1.out, 'Fixing and rebuilding "Letter grid".');
  assert.equal(hintOf(f1, 'next'), 'maker');
  assert.match(fs.readFileSync(hintOf(f1, 'brief'), 'utf8'), /## The review asked for these changes\n- app\/grid\.tsx:1: only 25 letters render\n- \[privacy\] app\/grid\.tsx:3: PRI-NOLOG: the child's name is logged/, 'every lens\'s must-fix reaches the maker, the lens named');
  assert.equal(H.git(['rev-parse', '--abbrev-ref', 'HEAD'], dir), 'item/001-letter-grid');
  makerCommits(h, dir, 'app/grid.tsx', 'v2\n', 'grid again');
  const b2 = B(h, dir, ['built', 'ITEM-001', '--return', DONE()]);
  const f2 = review(h, dir, 'ITEM-001', hintOf(b2, 'agents'), { checker: '{"verdict":"fail","must_fix":[{"n":1,"text":"still 25"}],"nits":0}' });
  assert.match(f2.out, /^Set aside "Letter grid"\.$/m);
  assert.equal(hintOf(f2, 'next'), 'next');
  assert.equal(H.git(['rev-parse', '--abbrev-ref', 'HEAD'], dir), 'main');
  const close = B(h, dir, ['close']);
  // two review rounds failed; under the pinned test clock the two identical ROUND records share one id, so the count may read once
  assert.match(close.out, /^Set aside: Letter grid — the checks failed (once|twice)$/m);
  assert.equal(hintOf(close, 'next'), 'none', 'nothing to try');
});

test('reports: a malformed report is re-asked once, then the thing is set aside; blocked and refused verdicts', () => {
  const h = home();
  const dir = agreedIdea(h, 'Reports', ITEMS.slice(0, 3));
  B(h, dir, ['open']);
  B(h, dir, ['next']);
  const bad1 = B(h, dir, ['built', 'ITEM-001', '--return', 'I built it, all good!']);
  assert.equal(bad1.code, 64);
  assert.match(bad1.err, /^hint=reask$/m);
  const bad2 = B(h, dir, ['built', 'ITEM-001', '--return', '{"verdict":"maybe"}']);
  assert.equal(bad2.code, 0);
  assert.match(bad2.out, /^Set aside "Letter grid"\.$/m);
  B(h, dir, ['next']);
  const blocked = B(h, dir, ['built', 'ITEM-002', '--return', '{"verdict":"blocked","blocked":{"reason":"ambiguous","text":"Which voice: the letter name or its sound?"},"findings":[]}']);
  assert.equal(blocked.out, 'Set aside "Tap to hear": I need you to decide something.');
  B(h, dir, ['next']);
  const refused = B(h, dir, ['built', 'ITEM-003', '--return', '{"verdict":"refused","refused":"harm","findings":[]}']);
  assert.equal(refused.code, 1);
  assert.match(refused.out, /Cohdit doesn't build apps that are designed to physically hurt/);
  assert.equal(hintOf(refused, 'next'), 'close');
  const n = B(h, dir, ['next']);
  assert.equal(hintOf(n, 'next'), 'close', 'a stopped run picks nothing more');
  const close = B(h, dir, ['close']);
  assert.equal(close.code, 1);
  assert.match(close.out, /^Built 0 of 3 things\.$/m);
  assert.doesNotMatch(close.out, /let me try it/);
});

test('maker report: brackets in test paths pass, extra paths and long sentence choices are normalised, and the message names the limit', () => {
  const bd = require('../scripts/lib/build');
  const rep = (o) => '```json\n' + JSON.stringify(Object.assign({ verdict: 'done', change: 'logic' }, o)) + '\n```';
  const ok = bd.makerReturn(rep({ criteria: [
    { n: 1, met: true, test: 'app/api/tests/[id]/runs/route.test.ts:230' },
    { n: 2, met: true, test: 'app/(shop)/cart/page.test.tsx' },
    { n: 3, met: true, test: 'a.test.ts:3; b.test.ts:9; c.test.ts' },
  ] }));
  assert.equal(ok.criteria[0].test, 'app/api/tests/[id]/runs/route.test.ts:230');
  assert.equal(ok.criteria[1].test, 'app/(shop)/cart/page.test.tsx');
  assert.equal(ok.criteria[2].test, 'a.test.ts:3');
  const sentence = 'Use the {id} route, with a "retry" button (not a link), because the list can be long and it keeps the page simple for people on slow phones and small screens';
  assert.ok(sentence.length > 109);
  const d = bd.makerReturn(rep({ decisions: [{ type: 'design', choice: sentence }, { type: 'design', choice: 'fox_for_x' }] }));
  assert.match(d.decisions[0].choice, /^[A-Za-z0-9._/:@-]{1,96}$/);
  assert.equal(d.decisions[1].choice, 'fox_for_x');
  // a side note that does not fit is left out and named, never a reason to refuse the report
  const loose = bd.makerReturn(rep({
    criteria: [{ n: 1, met: true, test: '$(x)' }],
    decisions: [{ type: 'design', choice: '!!!' }, { type: 'architecture', choice: 'server' }, { type: 'data', choice: 'kv' }],
    findings: [{ scope: 'maybe', sev: 'huge', text: 'slow on old phones' }, { scope: 'in' }],
    try_note: 3,
  }));
  assert.equal(loose.criteria[0].test, undefined);
  assert.deepEqual(loose.decisions, [{ type: 'data', choice: 'kv' }]);
  assert.deepEqual(loose.findings, [{ scope: 'in', sev: 'medium', text: 'slow on old phones' }]);
  assert.equal(loose.try_note, undefined);
  assert.equal(loose.dropped.length, 5, loose.dropped.join('; '));
  assert.throws(() => bd.makerReturn(rep({ change: 'big' })), /change must be one of/, 'what decides the outcome is still checked');
  assert.throws(() => bd.makerReturn(rep({ criteria: [{ n: 'one', met: true }] })), /each criterion needs n/);
});

test('a report refused twice sets the thing aside but keeps its committed work on kept/<branch>', () => {
  const h = home();
  const dir = agreedIdea(h);
  const bare = withOrigin(dir);
  B(h, dir, ['open']);
  B(h, dir, ['next']);
  makerCommits(h, dir, 'app/grid.tsx', 'export const grid = 1;\n', 'Letter grid');
  assert.equal(B(h, dir, ['built', 'ITEM-001', '--return', '{"verdict":"maybe"}']).code, 64);
  const second = B(h, dir, ['built', 'ITEM-001', '--return', '{"verdict":"maybe"}']);
  assert.match(second.out, /^Set aside "Letter grid"\.$/m);
  assert.equal(hintOf(second, 'kept'), 'kept/001-letter-grid');
  assert.ok(bareLs(bare, 'kept/001-letter-grid').includes('app/grid.tsx'), 'the work is on the shared copy');
  assert.ok(H.git(['ls-tree', '-r', '--name-only', 'kept/001-letter-grid'], dir).split('\n').includes('app/grid.tsx'), 'and here');
  const n = B(h, dir, ['next']);
  assert.equal(hintOf(n, 'item'), 'ITEM-002', 'a kept branch is not a claim');
});

test('a new item starts from this computer\'s main when the person committed on it without pushing', () => {
  const h = home();
  const dir = agreedIdea(h);
  const bare = withOrigin(dir);
  B(h, dir, ['open']);
  B(h, dir, ['close']);
  fs.writeFileSync(path.join(dir, 'NOTES.md'), 'reshaped by hand\n');
  H.git(['add', 'NOTES.md'], dir);
  H.git(['commit', '-q', '-m', 'local only'], dir);
  assert.ok(!bareLs(bare).includes('NOTES.md'), 'not pushed yet');
  B(h, dir, ['open']);
  const n = B(h, dir, ['next']);
  assert.equal(n.code, 0, n.err);
  assert.ok(fs.existsSync(path.join(dir, 'NOTES.md')), 'the item is built on the local commit');
  assert.ok(bareLs(bare).includes('NOTES.md'), 'and the local commit was pushed first');
});

test('open refuses to start: a refused idea (exit 5), an unagreed one, a dirty tree; and resumes after a crash', () => {
  const h = home();
  const r = run(h, ['idea', 'new', 'Tracker']);
  const refusedDir = hintOf(r, 'dir');
  run(h, ['idea', 'refuse', 'harm', '--dir', refusedDir]);
  const o5 = B(h, refusedDir, ['open']);
  assert.equal(o5.code, 5);
  assert.match(o5.out, /^I can't build this idea\./);
  const u = run(h, ['idea', 'new', 'Unagreed']);
  const o1 = B(h, hintOf(u, 'dir'), ['open']);
  assert.equal(o1.code, 1);
  assert.match(o1.err, /^hint=not_agreed$/m);
  const dir = agreedIdea(h, 'Dirty', ITEMS.slice(0, 1));
  B(h, dir, ['open']);
  B(h, dir, ['close']);
  fs.appendFileSync(path.join(dir, 'app', 'page.tsx'), '// mine\n');
  const od = B(h, dir, ['open']);
  assert.equal(od.code, 1);
  assert.equal(od.out, 'I stopped because the project has changes I didn\'t make. Say "show me the details".');
  H.git(['commit', '-q', '-am', 'mine'], dir);
  const ok = B(h, dir, ['open']);
  assert.equal(ok.code, 0, ok.err);
  const n = B(h, dir, ['next']);
  assert.equal(hintOf(n, 'next'), 'maker');
  fs.writeFileSync(path.join(dir, 'app', 'half.tsx'), 'half done\n');   // the maker mid-work, then the lid closes
  const re = B(h, dir, ['open']);
  assert.equal(re.code, 0, re.err);
  assert.match(re.err, /^hint=resumed$/m);
  const n2 = B(h, dir, ['next']);
  assert.equal(hintOf(n2, 'item'), 'ITEM-001', 'the same thing continues');
  assert.equal(hintOf(n2, 'next'), 'maker');
  assert.equal(H.git(['rev-parse', '--abbrev-ref', 'HEAD'], dir), 'item/001-letter-grid');
});

test('add: a package on the list installs; one off the list is refused with the reason', () => {
  const h = home();
  const dir = agreedIdea(h, 'Deps', ITEMS.slice(0, 1));
  B(h, dir, ['open']);
  B(h, dir, ['next']);
  assert.equal(B(h, dir, ['add', 'stripe']).code, 0);
  const off = B(h, dir, ['add', 'tailwindcss']);
  assert.equal(off.code, 64);
  assert.match(off.err, /not on my list: tailwindcss/);
  assert.match(off.err, /^hint=not_on_list$/m);
  makerCommits(h, dir, 'app/pay.tsx', 'pay\n', 'payments');
  const built = B(h, dir, ['built', 'ITEM-001', '--return', DONE('config')]);
  assert.equal(hintOf(built, 'next'), 'review', 'a dependency change is never low risk');
  assert.equal(hintOf(built, 'agents'), 'checker,lens-security,lens-privacy,lens-cost', 'a paid package brings the cost lens');
  const events = R(h, dir, 'events', 'tech', '--spool', H.spool(dir));
  assert.match(events, /RISK ITEM-001 tier=high signals=config,deps,paid,personal,rails/);
});

test('without GitHub the build still runs and says the copy is not online', () => {
  const h = home(false);
  const dir = agreedIdea(h, 'Offline', ITEMS.slice(0, 1));
  const o = B(h, dir, ['open']);
  assert.equal(o.code, 0, o.err);
  B(h, dir, ['next']);
  makerCommits(h, dir, 'app/x.txt', 'x\n', 'x');
  B(h, dir, ['built', 'ITEM-001', '--return', DONE('copy')]);
  const close = B(h, dir, ['close']);
  assert.match(close.out, /^Not saved online yet; say "set me up" to sign in to GitHub\.$/m);
  assert.match(close.out, /^Built 1 of 1 thing\.$/m, 'merged locally');
});

test('two sessions on one computer share the work: a side copy, claims, and combining before merging', () => {
  const h = home();
  const dir = agreedIdea(h, 'Shared', ITEMS.slice(0, 3));
  oneLane(dir);
  const bare = withOrigin(dir);
  const A = (args, input) => run(h, ['build', args[0], '--session', 'sess-a'].concat(args.slice(1), ['--dir', dir]), input);   // the hook's shape
  const oA = A(['open']);
  assert.equal(oA.code, 0, oA.err);
  assert.ok(bareLs(bare).includes('package.json'), 'the first run pushed the skeleton to the shared copy');
  const nA = A(['next']);
  assert.equal(hintOf(nA, 'item'), 'ITEM-001');
  assert.ok(spawnSync('git', ['show-ref', 'refs/heads/item/001-letter-grid'], { cwd: bare }).stdout.toString().trim(), 'the claim is a branch on the shared copy');
  // a second session, same computer, same folder: it gets its own working copy
  const oB = run(h, ['build', 'open', '--dir', dir, '--session', 'sess-b']);
  assert.equal(oB.code, 0, oB.err);
  assert.match(oB.err, /^hint=side_copy$/m);
  const dirB = hintOf(oB, 'dir');
  assert.notEqual(dirB, dir);
  assert.ok(dirB.includes(path.join('Hatch', '.work', 'shared-2')), dirB);
  const Bb = (args, input) => run(h, ['build'].concat(args, ['--dir', dirB, '--session', 'sess-b']), input);
  const pointer = (s) => JSON.parse(fs.readFileSync(path.join(h.dir, '.cohdit', 'active.' + s + '.json'), 'utf8')).path;
  assert.equal(pointer('sess-a'), dir); assert.equal(pointer('sess-b'), dirB);
  const oB2 = run(h, ['build', 'open', '--dir', dir, '--session', 'sess-b']);                 // "continue" in the second window
  assert.equal(hintOf(oB2, 'dir'), dirB, 'finds its own copy instead of opening a third');
  assert.match(oB2.err, /^hint=resumed$/m);
  assert.ok(!fs.existsSync(path.join(path.dirname(dirB), 'shared-3')));
  const nB = Bb(['next']);
  assert.equal(hintOf(nB, 'item'), 'ITEM-002', 'the claimed thing is skipped');
  assert.equal(nB.out, 'Started on "Tap to hear".');
  // A finishes first
  makerCommits(h, dir, 'app/grid.tsx', 'grid\n', 'grid');
  const dA = A(['built', 'ITEM-001', '--return', DONE('copy')]);
  assert.equal(dA.out, 'Done: "Letter grid".');
  assert.ok(bareLs(bare).includes('app/grid.tsx'));
  // B finishes on a main that moved: rebased, re-checked, pushed
  fs.mkdirSync(path.join(dirB, 'app'), { recursive: true });
  fs.writeFileSync(path.join(dirB, 'app', 'sound.tsx'), 'sound\n');
  const cB = Bb(['commit', '-m', 'sound']);
  assert.equal(cB.code, 0, cB.err);
  const dB = Bb(['built', 'ITEM-002', '--return', DONE('copy')]);
  assert.equal(dB.out, 'The checks passed.\nDone: "Tap to hear".', 'combined with A\'s work and checked again');
  const files = bareLs(bare);
  assert.ok(files.includes('app/grid.tsx') && files.includes('app/sound.tsx'), 'both things are on the shared main');
  // B picks the last thing, A finds nothing left but sees it is being built elsewhere
  const nB3 = Bb(['next']);
  assert.equal(hintOf(nB3, 'item'), 'ITEM-003');
  const nA3 = A(['next']);
  assert.equal(hintOf(nA3, 'next'), 'close');
  assert.match(nA3.err, /^hint=others_building$/m);
  const closeA = A(['close']);
  assert.equal(closeA.code, 0, closeA.err);
  assert.match(closeA.out, /^Built 1 of 1 thing\.$/m);
  const statusA = R(h, dir, 'status', 'product');
  assert.match(statusA, /^  done       Letter grid \(no new tests\)$/m);
  assert.match(statusA, /^  done       Tap to hear \(no new tests\)$/m, 'A\'s ledger holds B\'s outcome too, through the shared copy');
  assert.match(statusA, /^  building   Animal picture$/m);
  fs.writeFileSync(path.join(dirB, 'app', 'animal.tsx'), 'animal\n');
  Bb(['commit', '-m', 'animal']);
  Bb(['built', 'ITEM-003', '--return', DONE('copy')]);
  const closeB = Bb(['close']);
  assert.equal(closeB.code, 0, closeB.err);
  assert.match(closeB.out, /^Built 2 of 2 things\.$/m);
  assert.ok(!fs.existsSync(dirB), 'the side copy is removed when its run ends');
  assert.equal(H.git(['branch', '--list', 'hatch/*'], dir), '', 'and so is its branch');
  assert.ok(!fs.existsSync(path.join(h.dir, '.cohdit', 'active.sess-b.json')), 'B\'s pointer is gone with its run');
  const runs = bareLs(bare).filter((f) => /^\.cohdit\/ledger\/runs\/.*\.jsonl$/.test(f));
  assert.ok(runs.length >= 3, 'both runs\' ledgers are on the shared copy: ' + runs.join(', '));
  B(h, dir, ['open']);
  const nA4 = B(h, dir, ['next']);
  assert.equal(hintOf(nA4, 'next'), 'close', 'nothing left: the primary sees every outcome after syncing');
  assert.match(R(h, dir, 'status', 'plain'), /^Waiting on you: 3 things to try/m);
});

test('lanes: three makers at once, one thing each, landed on main one at a time, one run and one digest', () => {
  const h = home();
  const dir = agreedIdea(h, 'Lanes', ITEMS);
  const bare = withOrigin(dir);
  const o = B(h, dir, ['open']);
  assert.equal(o.code, 0, o.err);
  const lanes = (hintOf(o, 'lanes') || '').split(',').filter(Boolean);
  assert.equal(lanes.length, 2, 'three things to build: the lead and two lanes (the device check is not built)');
  const [l2, l3] = lanes;
  for (const l of lanes) assert.ok(l.includes(path.join('Hatch', '.work', 'lanes-')), l);
  const n1 = B(h, dir, ['next']), n2 = B(h, l2, ['next']), n3 = B(h, l3, ['next']);
  assert.deepEqual([n1, n2, n3].map((n) => hintOf(n, 'item')), ['ITEM-001', 'ITEM-002', 'ITEM-003'], 'each lane its own thing');
  assert.deepEqual([n1, n2, n3].map((n) => hintOf(n, 'next')), ['maker', 'maker', 'maker']);
  assert.ok(hintOf(n2, 'brief').endsWith('brief-ITEM-002.md'));
  assert.match(fs.readFileSync(hintOf(n2, 'brief'), 'utf8'), new RegExp('Folder: ' + l2.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'the lane\'s maker works in the lane');
  // they finish in any order; each lands on the shared main through the gate
  makerCommits(h, l2, 'app/sound.tsx', 'sound\n', 'sound');
  makerCommits(h, dir, 'app/grid.tsx', 'grid\n', 'grid');
  makerCommits(h, l3, 'app/animal.tsx', 'animal\n', 'animal');
  const d2 = B(h, l2, ['built', 'ITEM-002', '--return', DONE('copy', { try_note: 'Tap A. You hear it.' })]);
  assert.equal(d2.out, 'Done: "Tap to hear".');
  assert.equal(hintOf(B(h, l2, ['next']), 'next'), 'wait', 'nothing left to start, but others are mid-thing');
  const d1 = B(h, dir, ['built', 'ITEM-001', '--return', DONE('copy')]);
  assert.equal(d1.out, 'The checks passed.\nDone: "Letter grid".', 'combined with the lane\'s work, checked again');
  const d3 = B(h, l3, ['built', 'ITEM-003', '--return', DONE('copy')]);
  assert.match(d3.out, /Done: "Animal picture"\.$/);
  const files = bareLs(bare);
  for (const f of ['app/grid.tsx', 'app/sound.tsx', 'app/animal.tsx']) assert.ok(files.includes(f), f);
  assert.equal(hintOf(B(h, l2, ['next']), 'next'), 'close');
  assert.equal(hintOf(B(h, l3, ['next']), 'next'), 'close');
  assert.equal(hintOf(B(h, dir, ['next']), 'next'), 'close');
  assert.equal(fs.readFileSync(path.join(dir, '.cohdit', 'notes', 'ITEM-002.txt'), 'utf8'), 'Tap A. You hear it.\n', 'a lane\'s try note is kept with the lead');
  const close = B(h, dir, ['close']);
  assert.equal(close.code, 0, close.err);
  assert.match(close.out, /^Built 3 of 3 things\.$/m, 'one digest for the whole run');
  for (const l of lanes) assert.ok(!fs.existsSync(l), 'the lanes are removed: ' + l);
  assert.equal(H.git(['branch', '--list', 'hatch/*'], dir), '');
  assert.match(R(h, dir, 'status', 'plain'), /^Waiting on you: 3 things to try/m);
  const runs = bareLs(bare).filter((f) => /^\.cohdit\/ledger\/runs\/.*\.jsonl$/.test(f));
  const recs = runs.flatMap((f) => spawnSync('git', ['show', 'main:' + f], { cwd: bare, encoding: 'utf8' }).stdout.split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  assert.equal(recs.filter((r) => r.c === 'DONE').length, 3, 'every lane\'s outcome is in the ledger on the shared copy');
  assert.equal(new Set(recs.filter((r) => r.c === 'PICK').map((r) => r.r)).size, 1, 'one run');
});

test('lanes: a clash rebuilds the thing once on the new main and narrows the run to one lane', () => {
  const h = home();
  const dir = agreedIdea(h, 'Clash', ITEMS.slice(0, 2));
  const bare = withOrigin(dir);
  const o = B(h, dir, ['open']);
  const [l2] = (hintOf(o, 'lanes') || '').split(',');
  assert.ok(l2, o.err);
  B(h, dir, ['next']);
  B(h, l2, ['next']);
  makerCommits(h, l2, 'app/page.tsx', 'from the lane\n', 'lane');
  makerCommits(h, dir, 'app/page.tsx', 'from the lead\n', 'lead');
  assert.match(B(h, l2, ['built', 'ITEM-002', '--return', DONE('copy')]).out, /Done/);
  const c = B(h, dir, ['built', 'ITEM-001', '--return', DONE('copy')]);
  assert.equal(c.code, 0, c.err);
  assert.equal(hintOf(c, 'next'), 'maker', 'built again, not set aside');
  assert.equal(c.out, 'Fixing and rebuilding "Letter grid".');
  const brief = fs.readFileSync(hintOf(c, 'brief'), 'utf8');
  assert.match(brief, /Build this thing again on the current main\. Your earlier version is the diff at /);
  assert.match(fs.readFileSync(bdl.diffPath(dir, 'ITEM-001'), 'utf8'), /\+from the lead/, 'the earlier version is kept beside it');
  assert.equal(H.git(['merge-base', '--is-ancestor', 'origin/main', 'item/001-letter-grid'], dir), '', 'restarted on the current main');
  assert.ok(H.git(['branch', '--list', 'kept/001-letter-grid'], dir), 'its first version is kept');
  assert.equal(hintOf(B(h, l2, ['next']), 'next'), 'close', 'narrowed: the lane takes nothing new');
  makerCommits(h, dir, 'app/page.tsx', 'from the lane\nand the lead\n', 'both');
  assert.match(B(h, dir, ['built', 'ITEM-001', '--return', DONE('copy')]).out, /Done: "Letter grid"/);
  assert.equal(spawnSync('git', ['show', 'main:app/page.tsx'], { cwd: bare, encoding: 'utf8' }).stdout, 'from the lane\nand the lead\n');
  assert.match(B(h, dir, ['close']).out, /^Built 2 of 2 things\.$/m);
});

test('narrow: the lanes finish what they hold and take nothing new', () => {
  const h = home();
  const dir = agreedIdea(h, 'Lanes', ITEMS.slice(0, 3));
  withOrigin(dir);
  const [l2, l3] = hintOf(B(h, dir, ['open']), 'lanes').split(',');
  B(h, dir, ['next']);
  assert.equal(hintOf(B(h, l2, ['next']), 'item'), 'ITEM-002');
  assert.equal(B(h, dir, ['narrow']).code, 0);
  assert.equal(hintOf(B(h, l2, ['next']), 'item'), 'ITEM-002', 'what it holds, it finishes');
  assert.equal(hintOf(B(h, l3, ['next']), 'next'), 'close', 'nothing new');
  assert.equal(hintOf(B(h, dir, ['open']), 'lanes'), [l2, l3].join(','), 'a resumed run keeps its lanes and opens no more');
});

test('a claim untouched for a day is taken over; a live one is not', () => {
  const h = home();
  const dir = agreedIdea(h, 'Stale', ITEMS.slice(0, 2));
  const bare = withOrigin(dir);
  B(h, dir, ['open']);
  // another computer claimed both things; one claim is a day old
  const other = H.tmpdir();
  spawnSync('git', ['clone', '-q', bare, other], { encoding: 'utf8' });
  const env = Object.assign({}, H.ENV, { GIT_COMMITTER_DATE: '2026-10-30T10:00:00Z', GIT_AUTHOR_DATE: '2026-10-30T10:00:00Z' });
  spawnSync('git', ['commit', '-q', '--allow-empty', '-m', 'old work'], { cwd: other, env, encoding: 'utf8' });
  spawnSync('git', ['push', '-q', 'origin', 'HEAD:refs/heads/item/001-letter-grid'], { cwd: other, encoding: 'utf8' });
  spawnSync('git', ['reset', '-q', '--hard', 'origin/main'], { cwd: other, encoding: 'utf8' });
  const live = Object.assign({}, H.ENV, { GIT_COMMITTER_DATE: '2026-11-01T09:50:00Z', GIT_AUTHOR_DATE: '2026-11-01T09:50:00Z' });
  spawnSync('git', ['commit', '-q', '--allow-empty', '-m', 'live work'], { cwd: other, env: live, encoding: 'utf8' });
  spawnSync('git', ['push', '-q', 'origin', 'HEAD:refs/heads/item/002-tap-to-hear'], { cwd: other, encoding: 'utf8' });
  const n = B(h, dir, ['next']);
  assert.equal(hintOf(n, 'item'), 'ITEM-001', 'the stale claim is taken over; the live one is left alone');
  const tip = spawnSync('git', ['log', '-1', '--format=%s %cI', 'item/001-letter-grid'], { cwd: bare, encoding: 'utf8' }).stdout.trim();
  assert.match(tip, /^Hatch: ITEM-001 started 2026-11-01T/, 'the claim carries its own date, not main\'s: ' + tip);
  const n2 = B(h, dir, ['next']);
  assert.equal(hintOf(n2, 'item'), 'ITEM-001', 'still ours');
});

const BLOCKED = (text = 'stuck') => JSON.stringify({ verdict: 'blocked', blocked: { reason: 'other', text }, findings: [] });

test('the maker may ask one colleague: the advisor answers into the brief, a second question is a decision for the person', () => {
  const h = home();
  const dir = agreedIdea(h, 'Consult', ITEMS.slice(0, 1));
  B(h, dir, ['open']);
  B(h, dir, ['next']);
  makerCommits(h, dir, 'app/grid.tsx', 'v1\n', 'grid');
  const bad = B(h, dir, ['built', 'ITEM-001', '--return', '{"verdict":"consult","consult":{"role":"wizard","question":"?"}}']);
  assert.equal(bad.code, 64);
  assert.match(bad.err, /consult needs role \(architect, tester, analyst, owner, security, privacy, cost\)/);
  const ask = B(h, dir, ['built', 'ITEM-001', '--return', '{"verdict":"consult","consult":{"role":"architect","question":"One grid component or 26 buttons?"}}']);
  assert.equal(ask.code, 0, ask.err);
  assert.equal(ask.out, 'Asking a colleague about "Letter grid".');
  assert.equal(hintOf(ask, 'next'), 'advisor');
  const consult = fs.readFileSync(hintOf(ask, 'consult'), 'utf8');
  assert.ok(fs.existsSync(path.join(hintOf(ask, 'roles'), 'agent-advisor.md')), 'the advisor\'s instructions sit beside the consult');
  assert.equal(path.dirname(hintOf(ask, 'consult')), hintOf(ask, 'roles'));
  assert.match(consult, /# A question for the architect\n[\s\S]*One grid component or 26 buttons\?/);
  assert.equal(B(h, dir, ['built', 'ITEM-001', '--return', DONE()]).code, 64, 'the maker is not expected while the advisor thinks');
  const re = B(h, dir, ['next']);
  assert.equal(hintOf(re, 'next'), 'advisor', 'a resumed run waits on the same advisor');
  const ans = B(h, dir, ['advised', 'ITEM-001', '--return', '```json\n{"answer":"One component; a button per letter is 26 places to get it wrong."}\n```']);
  assert.equal(ans.code, 0, ans.err);
  assert.equal(ans.out, 'Carrying on with "Letter grid".');
  assert.equal(hintOf(ans, 'next'), 'maker');
  assert.match(fs.readFileSync(hintOf(ans, 'brief'), 'utf8'), /## The architect's answer\nYou asked: One grid component or 26 buttons\?\n\nOne component; a button per letter/);
  assert.equal(H.git(['rev-parse', '--abbrev-ref', 'HEAD'], dir), 'item/001-letter-grid', 'the maker carries on where it was');
  const twice = B(h, dir, ['built', 'ITEM-001', '--return', '{"verdict":"consult","consult":{"role":"tester","question":"and again?"}}']);
  assert.match(twice.out, /^Set aside "Letter grid": I need you to decide something\.$/m, 'one question per thing');
  const events = R(h, dir, 'events', 'tech', '--spool', H.spool(dir));
  assert.match(events, /DISPATCH advisor ITEM-001 model=/);
  assert.match(events, /RETURN advisor ITEM-001 verdict=answered/);
  assert.match(events, /ROUND ITEM-001 cause=consult/);
});

test('the gate refuses a commit under the coverage floor and says which test to add', () => {
  const h = home();
  const dir = agreedIdea(h, 'Coverage', ITEMS.slice(0, 1));
  B(h, dir, ['open']);
  const cfgFile = path.join(dir, '.cohdit', 'config.json');
  assert.equal(JSON.parse(fs.readFileSync(cfgFile, 'utf8')).coverage_min, 80, 'the scaffold sets the floor');
  B(h, dir, ['next']);
  const summary = (lines, branches) => fs.writeFileSync(path.join(dir, 'coverage', 'coverage-summary.json'), JSON.stringify({ total: { lines: { pct: lines }, branches: { pct: branches } } }));
  fs.mkdirSync(path.join(dir, 'coverage'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'app', 'grid.tsx'), 'grid\n');
  summary(91.2, 62.5);
  const low = B(h, dir, ['commit', '-m', 'grid']);
  assert.equal(low.code, 1);
  assert.match(low.out, /^The checks failed\.\nCoverage is 62%; this project requires 80%\. Add the test that proves the change/m, 'the lower of lines and branches counts');
  summary(91.2, 84);
  const ok = B(h, dir, ['commit', '-m', 'grid']);
  assert.equal(ok.code, 0, ok.err + ok.out);
  const events = R(h, dir, 'events', 'tech', '--spool', H.spool(dir));
  assert.match(events, /VERIFY ITEM-001 rc=1 dur=\d+s cov=62% cmd=[0-9a-f]{16}/);
  assert.match(events, /VERIFY ITEM-001 rc=0 dur=\d+s cov=84% cmd=-/);
  const noTest = B(h, dir, ['built', 'ITEM-001', '--return', DONE('logic', { criteria: [{ n: 1, met: true, ref: 'a.tsx:1', test: 'not a path!' }] })]);
  assert.equal(noTest.code, 0, 'a test path that does not fit is left out, never a reason to set the thing aside');
  assert.match(noTest.err, /^hatch: left out of the report: criterion 1 test/m);
});

test('a done report with an unmet check is set aside; a report from the wrong agent is refused', () => {
  const h = home();
  const dir = agreedIdea(h, 'Checks', ITEMS.slice(0, 2));
  B(h, dir, ['open']);
  B(h, dir, ['next']);
  makerCommits(h, dir, 'app/grid.tsx', 'grid\n', 'grid');
  const wrong = B(h, dir, ['checked', 'ITEM-001', '--return', PASS]);
  assert.equal(wrong.code, 64);
  assert.match(wrong.err, /^hint=wrong_phase$/m);
  assert.equal(H.git(['rev-parse', '--abbrev-ref', 'HEAD'], dir), 'item/001-letter-grid', 'nothing moved');
  const unmet = B(h, dir, ['built', 'ITEM-001', '--return', DONE('logic', { criteria: [{ n: 1, met: false }] })]);
  assert.equal(unmet.code, 0, unmet.err);
  assert.match(unmet.out, /^Set aside "Letter grid"\.$/m, 'a guess is never done');
  assert.equal(hintOf(unmet, 'next'), 'next');
  const twice = B(h, dir, ['built', 'ITEM-001', '--return', DONE()]);
  assert.equal(twice.code, 64, 'a report for a thing that is no longer open is refused');
});

test("the maker's half work never reaches the next thing, the person, or a run that crashed", () => {
  const h = home();
  const dir = agreedIdea(h, 'Leftover', ITEMS.slice(0, 2));
  withOrigin(dir);
  B(h, dir, ['open']);
  B(h, dir, ['next']);
  const page = path.join(dir, 'app', 'page.tsx');
  const scaffolded = fs.readFileSync(page, 'utf8');
  makerCommits(h, dir, 'app/page.tsx', 'v1\n', 'page');
  fs.writeFileSync(page, 'v2, half\n');                                   // an uncommitted edit to a file the branch changed
  fs.writeFileSync(path.join(dir, 'app', 'half.tsx'), 'half\n');
  const b = B(h, dir, ['built', 'ITEM-001', '--return', BLOCKED()]);
  assert.equal(b.code, 0, b.err);
  assert.match(b.out, /^Set aside "Letter grid"\.$/m);
  assert.equal(H.git(['rev-parse', '--abbrev-ref', 'HEAD'], dir), 'main');
  assert.equal(H.git(['status', '--porcelain'], dir), '', 'clean, and the ledger committed');
  const n2 = B(h, dir, ['next']);
  assert.equal(hintOf(n2, 'item'), 'ITEM-002');
  assert.ok(!fs.existsSync(path.join(dir, 'app', 'half.tsx')), 'the next thing starts clean');
  assert.equal(fs.readFileSync(page, 'utf8'), scaffolded);
  fs.writeFileSync(path.join(dir, 'app', 'half.tsx'), 'half again\n');      // the maker mid-work when the session dies
  const later = { dir: h.dir, env: Object.assign({}, h.env, { COHDIT_NOW: '2026-11-02T11:00:00Z' }) };
  const o = B(later, dir, ['open']);
  assert.equal(o.code, 0, o.err + o.out);
  assert.doesNotMatch(o.out, /changes I didn't make/, 'Hatch never blames its own leftovers on the person');
  assert.notEqual(hintOf(o, 'run'), hintOf(n2, 'run'), 'a new run');
  const n3 = B(later, dir, ['next']);
  assert.equal(hintOf(n3, 'item'), 'ITEM-002', 'the thing the crashed run held is built again, not stuck as building');
  assert.ok(!fs.existsSync(path.join(dir, 'app', 'half.tsx')));
  const events = R(later, dir, 'events', 'tech', '--run', hintOf(n2, 'run'));
  assert.match(events, /RUN_END outcome=crashed/, 'the abandoned run is closed in the ledger');
});

test('a side copy keeps its outcomes when the shared main moved under it', () => {
  const h = home();
  const dir = agreedIdea(h, 'Lease', ITEMS.slice(0, 3));
  oneLane(dir);
  const bare = withOrigin(dir);
  const A = (args, input) => run(h, ['build'].concat(args, ['--dir', dir, '--session', 'sess-a']), input);
  A(['open']);
  A(['next']);
  const oB = run(h, ['build', 'open', '--dir', dir, '--session', 'sess-b']);
  const dirB = hintOf(oB, 'dir'), runB = hintOf(oB, 'run');
  const Bb = (args, input) => run(h, ['build'].concat(args, ['--dir', dirB, '--session', 'sess-b']), input);
  assert.equal(hintOf(Bb(['next']), 'item'), 'ITEM-002');
  const other = H.tmpdir();                                                // a third computer moves main
  spawnSync('git', ['clone', '-q', bare, other], { encoding: 'utf8' });
  spawnSync('git', ['commit', '-q', '--allow-empty', '-m', 'elsewhere'], { cwd: other, env: H.ENV, encoding: 'utf8' });
  spawnSync('git', ['push', '-q', 'origin', 'HEAD:main'], { cwd: other, encoding: 'utf8' });
  const b = Bb(['built', 'ITEM-002', '--return', BLOCKED()]);             // the ledger push loses its lease
  assert.match(b.out, /^Set aside "Tap to hear"\.$/m);
  const n = Bb(['next']);
  assert.equal(hintOf(n, 'item'), 'ITEM-003', 'the set-aside thing is not picked again');
  const kept = spawnSync('git', ['show', 'hatch/lease-2:.cohdit/ledger/runs/' + runB + '.jsonl'], { cwd: dirB, encoding: 'utf8' });
  assert.equal(kept.status, 0, 'the run file survived on the side copy\'s own main line');
  fs.writeFileSync(path.join(dirB, 'app', 'animal.tsx'), 'animal\n');
  Bb(['commit', '-m', 'animal']);
  assert.match(Bb(['built', 'ITEM-003', '--return', DONE('copy')]).out, /^Done: "Animal picture"\.$/m);
  const close = Bb(['close']);
  assert.match(close.out, /^Built 1 of 2 things\.$/m);
  assert.ok(bareLs(bare).includes('.cohdit/ledger/runs/' + runB + '.jsonl'), 'the outcome reached the shared copy');
  const shared = spawnSync('git', ['show', 'main:.cohdit/ledger/runs/' + runB + '.jsonl'], { cwd: bare, encoding: 'utf8' }).stdout;
  assert.match(shared, /"c":"BLOCKED".*"i":"ITEM-002"|"i":"ITEM-002".*"c":"BLOCKED"/);
});

test('a changed ledger file never costs the shared main what others merged', () => {
  const h = home();
  const dir = agreedIdea(h, 'Ledger', ITEMS.slice(0, 1));
  const bare = withOrigin(dir);
  B(h, dir, ['open']);
  B(h, dir, ['next']);
  const cfgFile = path.join(dir, '.cohdit', 'config.json');                // as ensureRepo leaves it after the first push
  fs.writeFileSync(cfgFile, fs.readFileSync(cfgFile, 'utf8').replace('"v": 1', '"v": 1, "touched": true'));
  const other = H.tmpdir();                                                // another computer moves main meanwhile
  spawnSync('git', ['clone', '-q', bare, other], { encoding: 'utf8' });
  fs.writeFileSync(path.join(other, 'theirs.txt'), 'theirs\n');
  const otherCfg = path.join(other, '.cohdit', 'config.json');               // and changes the same ledger file, so the carried change conflicts
  fs.writeFileSync(otherCfg, fs.readFileSync(otherCfg, 'utf8').replace('"v": 1', '"v": 1, "theirs": true'));
  spawnSync('git', ['add', '-A'], { cwd: other, env: H.ENV, encoding: 'utf8' });
  spawnSync('git', ['commit', '-q', '-m', 'theirs'], { cwd: other, env: H.ENV, encoding: 'utf8' });
  spawnSync('git', ['push', '-q', 'origin', 'HEAD:main'], { cwd: other, encoding: 'utf8' });
  makerCommits(h, dir, 'app/grid.tsx', 'grid\n', 'grid');
  const d = B(h, dir, ['built', 'ITEM-001', '--return', DONE('copy')]);
  assert.match(d.out, /^Done: "Letter grid"\.$/m);
  const files = bareLs(bare);
  assert.ok(files.includes('app/grid.tsx') && files.includes('theirs.txt'), 'both the finished work and theirs are on the shared main: ' + files.join(' '));
  const close = B(h, dir, ['close']);
  assert.equal(close.code, 0, close.err);
  assert.equal(H.git(['status', '--porcelain'], dir), '', 'the changed ledger file is committed too');
  assert.equal(H.git(['rev-parse', 'main'], dir), H.git(['rev-parse', 'origin/main'], dir), 'local and shared main agree');
  assert.ok(bareLs(bare).some((f) => f.startsWith('.cohdit/ledger/runs/')), 'the ledger landed');
  const cfg = spawnSync('git', ['show', 'main:.cohdit/config.json'], { cwd: bare, encoding: 'utf8' }).stdout;
  assert.doesNotMatch(cfg, /<<<<<<<|>>>>>>>/, 'no conflict marker ever reaches the ledger');
  assert.match(cfg, /"theirs": true/, 'the shared copy wins a conflict in a carried change');
});

test('a side copy that cannot land at close is kept, and landed by the next open', () => {
  const h = home();
  const dir = agreedIdea(h, 'Sweep', ITEMS.slice(0, 2));
  const bare = withOrigin(dir);
  const A = (args, input) => run(h, ['build'].concat(args, ['--dir', dir, '--session', 'sess-a']), input);
  A(['open']);
  A(['next']);
  const oB = run(h, ['build', 'open', '--dir', dir, '--session', 'sess-b']);
  const dirB = hintOf(oB, 'dir'), runB = hintOf(oB, 'run');
  const Bb = (args, input) => run(h, ['build'].concat(args, ['--dir', dirB, '--session', 'sess-b']), input);
  Bb(['next']);
  const other = H.tmpdir();                                                // another computer moves main after B's last fetch
  spawnSync('git', ['clone', '-q', bare, other], { encoding: 'utf8' });
  spawnSync('git', ['commit', '-q', '--allow-empty', '-m', 'elsewhere'], { cwd: other, env: H.ENV, encoding: 'utf8' });
  spawnSync('git', ['push', '-q', 'origin', 'HEAD:main'], { cwd: other, encoding: 'utf8' });
  Bb(['built', 'ITEM-002', '--return', BLOCKED()]);
  assert.ok(bareLs(bare).includes('.cohdit/ledger/runs/' + runB + '.jsonl'), 'landed over a moved main: fetched, replayed, pushed');
  H.git(['remote', 'set-url', 'origin', path.join(H.tmpdir(), 'gone')], dir);   // the connection drops before close
  const close = Bb(['close']);
  assert.equal(close.code, 0, close.err);
  assert.ok(fs.existsSync(dirB), 'the copy is kept while its last records have not landed');
  H.git(['remote', 'set-url', 'origin', bare], dir);
  const closeA = A(['close']);
  assert.equal(closeA.code, 0, closeA.err);
  B(h, dir, ['open']);
  assert.ok(!fs.existsSync(dirB), 'the next open landed the copy and removed it');
  const shared = spawnSync('git', ['show', 'main:.cohdit/ledger/runs/' + runB + '.jsonl'], { cwd: bare, encoding: 'utf8' }).stdout;
  assert.match(shared, /"c":"RUN_END"/, 'the close reached the shared copy');
});

test('the shared copy out of reach stops the run and says so, instead of building blind', () => {
  const h = home();
  const dir = agreedIdea(h, 'Unreachable', ITEMS.slice(0, 1));
  withOrigin(dir);
  B(h, dir, ['open']);
  H.git(['remote', 'set-url', 'origin', path.join(H.tmpdir(), 'gone')], dir);
  const n = B(h, dir, ['next']);
  assert.equal(n.code, 0, n.err);
  assert.equal(n.out, 'I stopped because I couldn\'t reach GitHub. Check the connection and say "build it" again.');
  assert.equal(hintOf(n, 'next'), 'close');
  assert.equal(H.git(['rev-parse', '--abbrev-ref', 'HEAD'], dir), 'main');
  assert.equal(H.git(['branch', '--list', 'item/*'], dir), '', 'no half-opened thing is left behind');
});

test('an idea this computer never saw is found in the GitHub account by name and fetched', () => {
  const h1 = home();
  const dir = agreedIdea(h1, 'ABC Friends', ITEMS.slice(0, 2));
  const bare = withOrigin(dir);
  B(h1, dir, ['open']);
  B(h1, dir, ['next']);
  makerCommits(h1, dir, 'app/grid.tsx', 'grid\n', 'grid');
  B(h1, dir, ['built', 'ITEM-001', '--return', DONE('copy')]);
  B(h1, dir, ['close']);
  // the second computer
  const h2 = home(true, {
    'gh repo list priya-k --topic cohdit-hatch --json name,nameWithOwner,url --limit 200': { code: 0, out: JSON.stringify([{ name: 'abc-friends', nameWithOwner: 'priya-k/abc-friends', url: bare }]) },
  });
  const none = run(h2, ['build', 'open', '--name', 'Nothing Like It']);
  assert.equal(none.code, 64);
  assert.match(none.err, /no idea called "Nothing Like It" here or in your GitHub account/);
  const o = run(h2, ['build', 'open', '--name', 'ABC Friends']);
  assert.equal(o.code, 0, o.err);
  assert.match(o.err, /^hint=fetched$/m);
  const dir2 = hintOf(o, 'dir');
  assert.equal(path.basename(dir2), 'abc-friends');
  assert.ok(dir2.startsWith(h2.dir), 'fetched under this computer\'s Hatch folder');
  const reg = JSON.parse(fs.readFileSync(path.join(h2.dir, '.cohdit', 'settings.json'), 'utf8'));
  assert.equal(reg.projects[0].repo, 'priya-k/abc-friends');
  const n = run(h2, ['build', 'next', '--dir', dir2]);
  assert.equal(hintOf(n, 'item'), 'ITEM-002', 'the first thing is already done on the shared copy');
  assert.match(R(h2, dir2, 'status', 'product'), /^  done       Letter grid \(no new tests\)$/m);
});

test('main moves only by Hatch\'s own landings: a commit put there any other way is not built on', () => {
  const dir = H.mkrepo();
  const commit = (file, msg) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), msg); H.git(['add', '-A'], dir); H.git(['commit', '-q', '-m', msg], dir); return H.git(['rev-parse', 'HEAD'], dir); };
  const from = commit('a.txt', 'start');
  const thing = commit('app/b.txt', 'a finished thing');
  const records = commit('.cohdit/ledger/runs/x.jsonl', 'Hatch: its records');
  const done = [{ c: 'DONE', f: { head: thing.slice(0, 8) } }];
  assert.equal(bdl.landedOnly(dir, from, records, done), true, 'a finished thing, then Hatch\'s own records');
  assert.equal(bdl.landedOnly(dir, from, records, []), false, 'the same commit with no DONE behind it');
  const stray = commit('app/c.txt', 'straight onto main');
  assert.equal(bdl.landedOnly(dir, from, stray, done), false);
  assert.equal(bdl.landedOnly(dir, stray, from, done), false, 'main moved backwards');
});

test('the hook reads a call from its start: words further along are not the call', () => {
  const hp = path.join(H.S, 'hatch.js');
  assert.deepEqual(hatch.callOf('node "' + hp + '" build verify --dir /x'), ['build', 'verify']);
  assert.deepEqual(hatch.callOf("node '" + hp + "' build commit -m 'x'"), ['build', 'commit']);
  assert.deepEqual(hatch.callOf('node "' + hp + '" share go --note "hatch.js build verify"'), ['share', 'go']);
  assert.deepEqual(hatch.callOf('node "/tmp/hatch.js build verify/../hatch.js" share go'), ['share', 'go'], 'a path that spells a call');
  assert.deepEqual(hatch.callOf('node "' + hp + '" "build" verify'), ['', ''], 'a quoted verb is no verb');
  assert.deepEqual(hatch.callOf('node "' + hp + '" build ver"ify"'), ['build', ''], 'nor a part-quoted sub-command');
  assert.deepEqual(hatch.callOf('node "' + hp + '" bui\\ld verify'), ['', '']);
  assert.deepEqual(hatch.callOf('echo hatch.js build verify'), ['', '']);
  const D = (agent_type, command) => hatch.denyDecision({ agent_type, tool_name: 'Bash', tool_input: { command } }, [], '/Users/p', hp);
  assert.match(D('hatch:maker', 'node "' + hp + '" build "close"'), /not its to make/);
  assert.match(D('hatch:maker', 'node "' + hp + '" build clo"se" --note "hatch.js build verify"'), /not its to make/);
  assert.match(D('hatch:runner', 'node "' + hp + '" "share" go'), /not its to make/);
});

test('the permission hook approves exactly two shapes, and tells a build call which session made it', () => {
  const projects = ['/Users/p/Hatch/abc-friends'];
  const hatchPath = path.join(H.S, 'hatch.js');
  const A = (h) => hatch.allowDecision(h, projects, hatchPath);
  const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
  assert.ok(A(bash('node "' + hatchPath + '" build next --dir "/Users/p/Hatch/abc-friends"')));
  assert.ok(A(bash("node " + hatchPath + " idea set --json '{\"items\":[{\"title\":\"a; b\"}]}'")), 'a semicolon inside a quoted argument is fine');
  assert.ok(A(bash('node "' + hatchPath + '" build built ITEM-001 --return - <<\'EOF\'\n{"verdict":"done"}\nEOF')), 'a heredoc body is not a second command');
  assert.equal(A(bash('node "' + hatchPath + '" build next && rm -rf ~')), null);
  assert.equal(A(bash('node "' + hatchPath + '" build next; ls')), null);
  assert.equal(A(bash('node "' + hatchPath + '" build next > out.txt')), null);
  assert.equal(A(bash('node "' + hatchPath + '" build next | cat')), null);
  assert.equal(A(bash('node other.js build next')), null);
  assert.equal(A(bash('npm test')), null);
  assert.equal(A(bash('cd /Users/p/Hatch/abc-friends && node "' + hatchPath + '" build next')), null);
  assert.equal(A(bash('node "' + hatchPath + '" build built ITEM-001 --return - <<\'EOF\' && rm -rf ~\n{}\nEOF')), null, 'nothing may follow the heredoc operator');
  assert.equal(A(bash('node "' + hatchPath + '" build built ITEM-001 --return - <<\'EOF\' | sh\n{}\nEOF')), null);
  assert.equal(A(bash('node "' + hatchPath + '" build built ITEM-001 --return - <<EOF\n$(rm -rf ~)\nEOF')), null, 'an unquoted heredoc body is live shell');
  assert.equal(A(bash('node "' + hatchPath + '" build commit --dir /x -m "$(rm -rf ~)"')), null, 'a substitution runs inside double quotes');
  assert.equal(A(bash('node "' + hatchPath + '" build commit --dir /x -m "use `code`"')), null);
  assert.equal(A(bash('node "' + hatchPath + '" build commit --dir "$HOME/x" -m ok')), null);
  assert.ok(A(bash('node "' + hatchPath + '" build commit --dir /x -m "the person\'s chart; 3 > 2"')), 'punctuation inside double quotes is text');
  assert.ok(A(bash("node \"" + hatchPath + "\" build commit --dir /x -m 'costs $5 `each`'")), 'single quotes are literal');
  assert.ok(A(bash('node "' + hatchPath + '" build verify --dir /x 2>&1')), 'a merged stderr costs no question');
  assert.ok(A(bash('node "' + hatchPath + '" build built ITEM-001 --return - <<\'HATCH\'\n```json\n{"a":"$5"}\n```\nHATCH\n')), 'a quoted heredoc body may hold anything');
  process.env.CLAUDE_PLUGIN_ROOT = path.join(H.S, '..');
  try { assert.ok(A(bash('node "${CLAUDE_PLUGIN_ROOT}/scripts/hatch.js" build next')), 'the plugin root placeholder is the hook\'s own'); } finally { delete process.env.CLAUDE_PLUGIN_ROOT; }
  assert.equal(A(bash('node "${CLAUDE_PLUGIN_ROOT}/scripts/hatch.js" build next')), null, 'without the root it is just a dollar sign');
  const edit = (file_path, tool = 'Edit') => ({ tool_name: tool, tool_input: { file_path } });
  assert.ok(A(edit('/Users/p/Hatch/abc-friends/app/page.tsx')));
  assert.ok(A(edit('/Users/p/Hatch/abc-friends/new.ts', 'Write')));
  assert.equal(A(edit('/Users/p/Hatch/abc-friends-2/app/page.tsx')), null, 'a sibling folder is not inside');
  assert.equal(A(edit('/Users/p/other/page.tsx')), null);
  assert.equal(A(edit('/Users/p/Hatch/abc-friends/.git/config')), null);
  assert.equal(A(edit('/Users/p/Hatch/abc-friends/.env.local')), null);
  assert.equal(A(edit('/Users/p/Hatch/abc-friends/.env')), null);
  assert.ok(A(edit('/Users/p/Hatch/abc-friends/app/.envelope.ts')), 'only secrets files are held back');
  assert.ok(A({ tool_name: 'Read', tool_input: { file_path: '/Users/p/Hatch/abc-friends/x' } }), 'a maker reads inside its own folder, a side copy too');
  assert.ok(A({ tool_name: 'Grep', tool_input: { pattern: 'a', path: '/Users/p/Hatch/abc-friends/app' } }));
  assert.ok(A({ tool_name: 'Glob', tool_input: { pattern: '*.ts', path: '/Users/p/Hatch/abc-friends' } }));
  assert.equal(A({ tool_name: 'Read', tool_input: { file_path: '/Users/p/other/x' } }), null, 'reading elsewhere still asks');
  assert.equal(A({ tool_name: 'Read', tool_input: { file_path: '/Users/p/Hatch/abc-friends/.env.local' } }), null, 'a secrets file is never read without asking');
  assert.equal(A({ tool_name: 'Read', tool_input: { file_path: '/Users/p/Hatch/abc-friends/../../other/x' } }), null);
  assert.equal(A({ tool_name: 'Grep', tool_input: { pattern: 'a' } }), null, 'no path means the session folder: the usual rules');
  assert.equal(hatch.withSession('node "' + hatchPath + '" build next --dir x', 'sess-1'), 'node "' + hatchPath + '" build next --session sess-1 --dir x');
  assert.equal(hatch.withSession('node "' + hatchPath + '" build built ITEM-001 --return - <<\'EOF\'\n{}\nEOF', 'sess-1'), 'node "' + hatchPath + '" build built --session sess-1 ITEM-001 --return - <<\'EOF\'\n{}\nEOF');
  assert.equal(hatch.withSession('node "' + hatchPath + '" idea show', 'sess-1'), null, 'only build calls carry the session');
  assert.equal(hatch.withSession('node "' + hatchPath + '" build next --session s', 'sess-1'), null);
  const r = H.run('hatch.js', ['allow'], { input: JSON.stringify(bash('ls')) });
  assert.equal(r.code, 0);
  assert.equal(r.out, '', 'no decision means the usual prompt');
});

test('build 1 stops after one thing; a bad count is refused before anything starts', () => {
  const h = home();
  const dir = agreedIdea(h, 'Count', ITEMS.slice(0, 3));
  oneLane(dir);
  assert.equal(B(h, dir, ['open', '--items', 'three']).code, 64, 'not a count');
  assert.equal(B(h, dir, ['open', '--only', 'docs']).code, 64, 'not bugs or things');
  const o = B(h, dir, ['open', '--items', '1']);
  assert.equal(o.code, 0, o.err);
  const cur = bdl.active(dir);
  assert.deepEqual(cur.want, { items: 1, only: null });
  cur.picked = ['ITEM-001'];                                     // as if the one thing were done
  bdl.saveActive(dir, cur);
  const n = B(h, dir, ['next']);
  assert.match(n.err, /^next=close$/m, 'the count reached ends picking');
  assert.equal(bdl.active(dir).stop, 'cap');
});

test('build for N minutes, or up to a spend: bad limits refused; a limit is the whole list; time up ends picking, and says so', () => {
  const h = home();
  const dir = agreedIdea(h, 'Limits', ITEMS.slice(0, 3));
  oneLane(dir);
  for (const bad of [['--for', 'soon'], ['--for', '0'], ['--for', '5000'], ['--budget', '0'], ['--budget', 'lots']]) {
    assert.equal(B(h, dir, ['open'].concat(bad)).code, 64, bad.join(' '));
  }
  const o = B(h, dir, ['open', '--for', '90']);
  assert.equal(o.code, 0, o.err);
  const cur = bdl.active(dir);
  assert.equal(cur.want.items, null, 'a time limit with no count is the whole list: the limit ends it');
  assert.match(cur.want.until, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  const later = { dir: h.dir, env: Object.assign({}, h.env, { COHDIT_NOW: '2099-01-01T00:00:00Z' }) };
  const stopped = B(later, dir, ['next']);
  assert.equal(hintOf(stopped, 'next'), 'close', 'past the time, it takes nothing new');
  assert.equal(bdl.active(dir).stop, 'time');
  assert.match(stopped.out, /time you (gave|set)/);
});

test('build up to a spend: the budget ends picking even on build all', () => {
  const h = home();
  const dir = agreedIdea(h, 'Spend', ITEMS.slice(0, 3));
  oneLane(dir);
  assert.equal(B(h, dir, ['open', '--budget', '5', '--items', 'all']).code, 0);
  const cur = bdl.active(dir);
  assert.equal(cur.want.usd, 5);
  assert.equal(cur.want.items, null);
  assert.equal(hintOf(B(h, dir, ['next']), 'next'), 'maker', 'nothing spent yet');
});

test('build all sets no count; fix all picks only bugs', () => {
  const h = home();
  const dir = agreedIdea(h, 'Bugsonly', ITEMS.slice(0, 2));
  oneLane(dir);
  const r = run(h, ['report', 'add', '--dir', dir, '--json', '{"did":"tapped B","expected":"to hear bee","saw":"nothing"}']);
  assert.equal(r.code, 0, r.err);
  const bug = sp.load(dir).items.find((i) => i.kind === 'bug');
  assert.ok(bug, 'the report is a bug on the list');
  const o = B(h, dir, ['open', '--items', 'all', '--only', 'bugs']);
  assert.equal(o.code, 0, o.err);
  assert.deepEqual(bdl.active(dir).want, { items: null, only: 'bugs' });
  const n = B(h, dir, ['next']);
  assert.equal(hintOf(n, 'item'), bug.id, 'the bug comes first, though two things sit above it');
});

test('the usage hook finds a build started from another folder through the pointer', () => {
  const h = home();
  const dir = agreedIdea(h, 'Pointer', ITEMS.slice(0, 1));
  const o = B(h, dir, ['open']);
  const runId = hintOf(o, 'run');
  const elsewhere = H.mkrepo();
  const transcript = path.join(H.tmpdir(), 'main.jsonl');
  const row = (ts, id, text) => JSON.stringify({ type: 'assistant', timestamp: ts, gitBranch: 'main', message: { id, model: 'claude-sonnet-5-5', content: [{ type: 'text', text }], usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }) + '\n';
  fs.writeFileSync(transcript, row('2026-11-01T09:00:00Z', 'm1', 'hi'));
  const U = (command) => H.run('usage.js', ['hook'], { env: h.env, cwd: elsewhere, input: JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Bash', session_id: 's1', cwd: elsewhere, transcript_path: transcript, tool_input: { command } }) });
  assert.equal(U('node "' + H.S + '/hatch.js" build open --dir x').code, 0);
  fs.appendFileSync(transcript, row('2026-11-01T09:05:00Z', 'm2', 'Started.'));
  U('node "' + H.S + '/hatch.js" build next --dir x');
  const recs = H.records(H.spool(dir)).filter((r) => r.c === 'USAGE');
  assert.equal(recs.length, 1, 'one USAGE record in the project\'s spool, written from another folder');
  assert.equal(recs[0].r, runId);
  const close = B(h, dir, ['close']);
  assert.doesNotMatch(close.out, /tokens|\$/, 'a builder\'s digest carries no usage or cost');
});

test('the build skill: short, one script, the refusal clause, points at try and never at share', (t) => {
  const skill = H.playbook('skill', 'build');
  if (!skill) return t.skip('no content folder in HATCH_DEV_DIR');
  assert.ok(skill.split('\n').length <= 300, 'skill is ' + skill.split('\n').length + ' lines');
  assert.match(skill, /hatch\.js" build/);
  assert.match(skill, /CONTRACTS\.md/);
  assert.match(skill, /Cohdit does not build apps in a refused category/);
  assert.match(skill, /hatch:runner/);
  assert.doesNotMatch(skill, /hatch:maker/, 'the lead never dispatches the maker: the runner does');
  assert.doesNotMatch(skill, /new chat/i);
  assert.doesNotMatch(skill, /say "share it"/i);
  for (const a of ['maker', 'runner', 'checker', 'lens-security', 'lens-privacy', 'lens-cost', 'advisor']) {
    const text = fs.readFileSync(path.join(__dirname, '..', 'agents', a + '.md'), 'utf8');
    const body = H.playbook('agent', a);
    if (body) assert.ok(body.split('\n').length <= 60, a + ' is one page');
    assert.match(text, new RegExp('^name: ' + a + '$', 'm'));
    assert.match(text, /^tools: /m);
    assert.match(text, /^model: /m);
  }
});

test('a thing that waits on a set-aside thing is not picked, and one that waits on a done thing is', () => {
  const items = [
    { id: 'ITEM-001', title: 'Chat', criteria: ['c'] },
    { id: 'ITEM-002', title: 'History', criteria: ['c'], depends: ['ITEM-001'] },
    { id: 'ITEM-003', title: 'Profile', criteria: ['c'] },
    { id: 'ITEM-004', title: 'Avatar', criteria: ['c'], depends: ['ITEM-003'] },
  ];
  const status = new Map([['ITEM-001', 'blocked'], ['ITEM-002', 'queued'], ['ITEM-003', 'done'], ['ITEM-004', 'queued']]);
  const picked = bdl.candidates('/nowhere', { items }, status, new Map()).map((i) => i.id);
  assert.deepEqual(picked, ['ITEM-004'], 'only the thing whose need is done');
});

test('the picker builds first what opens the most work, list order breaking ties', () => {
  const items = [
    { id: 'ITEM-001', title: 'Settings', criteria: ['c'] },
    { id: 'ITEM-002', title: 'Sign in', criteria: ['c'] },
    { id: 'ITEM-003', title: 'Your list', criteria: ['c'], depends: ['ITEM-002'] },
    { id: 'ITEM-004', title: 'One entry', criteria: ['c'], depends: ['ITEM-003'] },
    { id: 'ITEM-005', title: 'Help page', criteria: ['c'] },
    { id: 'ITEM-006', title: 'Export', criteria: ['c'], depends: ['ITEM-001'] },
  ];
  const status = new Map(items.map((i) => [i.id, 'queued']));
  assert.deepEqual(bdl.candidates('/nowhere', { items }, status, new Map()).map((i) => i.id), ['ITEM-002', 'ITEM-001', 'ITEM-005']);
  assert.deepEqual([...bdl.waiting(items)], [['ITEM-001', 1], ['ITEM-002', 2], ['ITEM-003', 1], ['ITEM-004', 0], ['ITEM-005', 0], ['ITEM-006', 0]]);
});

test('measured: a list screen reports what it sent; a bad entry is dropped, not fatal', () => {
  const r = bdl.makerReturn('```json\n' + JSON.stringify({ verdict: 'done', change: 'logic', criteria: [], measured: [
    { what: 'the runs list', rows: 200, kb: 42.5 }, { what: 'no rows', kb: 3 }] }) + '\n```');
  assert.equal(r.measured.length, 1);
  assert.equal(r.measured[0].kb, 42.5);
  assert.ok(r.dropped.some((d) => d.startsWith('measured 2')));
});

test('lanes: a thing another lane on this computer just opened is skipped, not a crash', () => {
  const h = home();
  const dir = agreedIdea(h, 'Lane race', ITEMS);
  withOrigin(dir);
  const o = B(h, dir, ['open']);
  assert.equal(o.code, 0, o.err);
  const [l2] = (hintOf(o, 'lanes') || '').split(',').filter(Boolean);
  H.git(['checkout', '-q', '-b', 'item/001-letter-grid'], dir);   // the lead holds it, but has not recorded it yet
  const n = B(h, l2, ['next']);
  assert.equal(n.code, 0, n.err);
  assert.equal(hintOf(n, 'item'), 'ITEM-002', 'the lane took the next thing instead');
  H.git(['checkout', '-q', 'main'], dir);
});

test('retry: a set-aside thing goes back on the list and its brief says what stopped it last time', () => {
  const h = home();
  const dir = agreedIdea(h, 'Retry', ITEMS.slice(0, 2));
  B(h, dir, ['open']);
  B(h, dir, ['next']);
  B(h, dir, ['built', 'ITEM-001', '--return', '{"verdict":"blocked","blocked":{"reason":"ambiguous","text":"Which voice: the letter name or its sound?"},"findings":[]}']);
  B(h, dir, ['close']);
  const o = B(h, dir, ['open']);
  assert.equal(o.code, 0, o.err);
  const waits = B(h, dir, ['retry']);
  assert.equal(hintOf(waits, 'still_stuck'), 'ITEM-001', 'a question for the person is not tried again until they answer');
  assert.equal(hintOf(waits, 'retried'), null);
  const r = B(h, dir, ['retry', 'ITEM-001']);                    // named: the person wants it tried as it is
  assert.equal(r.code, 0, r.err);
  assert.equal(hintOf(r, 'retried'), 'ITEM-001');
  const n = B(h, dir, ['next']);
  assert.equal(hintOf(n, 'item'), 'ITEM-001', 'the set-aside thing is picked again');
  assert.match(fs.readFileSync(hintOf(n, 'brief'), 'utf8'), /Which voice: the letter name or its sound\?/);
  const again = B(h, dir, ['retry']); console.error('DBG', JSON.stringify(bdl.allRecords(dir).filter((r) => ['BLOCKED','PICK','TRY_RESULT'].includes(r.c)).map((r) => [r.c, r.i, r.f.reason, r.f.spec])), require('crypto').createHash('sha1').update(fs.readFileSync(path.join(dir, '.cohdit', 'spec.json'), 'utf8')).digest('hex').slice(0, 12));
  assert.equal(hintOf(again, 'hint'), 'nothing_set_aside', 'nothing else is set aside');
});

test('retry: a thing stopped twice running for the same reason stays aside until the idea changes', () => {
  const h = home();
  const dir = agreedIdea(h, 'Stuck', ITEMS.slice(0, 1));
  const stop = '{"verdict":"blocked","blocked":{"reason":"dependency","text":"It needs ten years of prices, and there are none."},"findings":[]}';
  const stopOnce = () => { B(h, dir, ['open']); B(h, dir, ['next']); B(h, dir, ['built', 'ITEM-001', '--return', stop]); B(h, dir, ['close']); return B(h, dir, ['open']); };
  stopOnce();
  assert.equal(hintOf(B(h, dir, ['retry']), 'retried'), 'ITEM-001', 'once: a fresh builder may get past it');
  B(h, dir, ['close']);
  const shut = stopOnce();
  assert.equal(hintOf(shut, 'hint'), 'nothing_can_move', 'the same wall twice and nothing changed: no run is opened for it');
  assert.match(shut.out, /Set aside \(1\):\n  Letter grid/, 'and the person is shown what is set aside');
  const file = path.join(dir, '.cohdit', 'spec.json');
  const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
  spec.items[0].criteria.push('Uses the prices the person adds.');   // the person answered: the idea changed
  fs.writeFileSync(file, JSON.stringify(spec, null, 1) + '\n');
  assert.equal(B(h, dir, ['open']).code, 0, 'a run opens again');
  assert.equal(hintOf(B(h, dir, ['retry']), 'retried'), 'ITEM-001');
});

test('lanes: a side copy links the person\'s own settings files, never copies them, and only ones git ignores', () => {
  const bd = require('../scripts/lib/build');
  const primary = H.tmpdir(), lane = H.tmpdir();
  H.git(['init', '-q'], lane);
  H.git(['config', 'core.excludesFile', '/dev/null'], lane);    // this computer's own ignore list is not the test's
  fs.writeFileSync(path.join(lane, '.gitignore'), '.env*.local\n');
  fs.writeFileSync(path.join(primary, '.env.local'), 'SECRET=1\n');
  fs.writeFileSync(path.join(primary, '.env'), 'PUBLIC=1\n');
  fs.writeFileSync(path.join(primary, '.envrc'), 'x\n');
  assert.deepEqual(bd.linkSettings(primary, lane), ['.env.local'], '.env is not ignored here, so a link could be committed; .envrc is not settings');
  assert.equal(fs.readlinkSync(path.join(lane, '.env.local')), path.join(primary, '.env.local'));
  assert.deepEqual(bd.linkSettings(primary, lane), [], 'twice changes nothing');
});

test('terms: never stop a build, whatever version an idea carries; the plugin no longer asks to agree again', () => {
  const h = home();
  const dir = agreedIdea(h, 'Terms Check', ITEMS.slice(0, 1));
  const file = path.join(dir, '.cohdit', 'spec.json');
  const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const v of [undefined, 0, 1, 1000]) {   // an idea made before 0.0.39 carries its version; a new one carries none
    if (v === undefined) delete spec.terms_v; else spec.terms_v = v;
    fs.writeFileSync(file, JSON.stringify(spec, null, 2) + '\n');
    const o = B(h, dir, ['open']);
    assert.notEqual(hintOf(o, 'hint'), 'no_terms', 'terms_v ' + v + ': builds');
    B(h, dir, ['close']);
  }
  const gone = run(h, ['idea', 'terms-agree', '--dir', dir]);
  assert.notEqual(gone.code, 0, 'there is nothing to agree to in the plugin');
});

test('the second pass: a thing set aside gets one fresh start with what stopped it, never a third, and none when it waits on the person', () => {
  const h = home();
  const dir = agreedIdea(h, 'Second pass', ITEMS.slice(0, 1));
  B(h, dir, ['open']);
  B(h, dir, ['next']);
  const one = B(h, dir, ['built', 'ITEM-001', '--return', BLOCKED('the grid library would not load')]);
  assert.match(one.out, /^Set aside "Letter grid"\.$/m);
  const again = B(h, dir, ['next']);
  assert.match(again.out, /^Trying "Letter grid" again from a fresh start\.$/m);
  assert.equal(hintOf(again, 'next'), 'maker');
  const brief = fs.readFileSync(hintOf(again, 'brief'), 'utf8');
  assert.match(brief, /## What stopped it last time\n[^\n]*fresh start[^\n]*\nthe grid library would not load/);
  assert.doesNotMatch(brief, /The person tried this thing/);
  B(h, dir, ['built', 'ITEM-001', '--return', BLOCKED('the grid library would not load')]);
  assert.equal(hintOf(B(h, dir, ['next']), 'next'), 'close', 'one fresh start, not two');

  const h2 = home();
  const d2 = agreedIdea(h2, 'Waits', ITEMS.slice(0, 1));
  B(h2, d2, ['open']);
  B(h2, d2, ['next']);
  B(h2, d2, ['built', 'ITEM-001', '--return', '{"verdict":"blocked","blocked":{"reason":"ambiguous","text":"Which voice?"},"findings":[]}']);
  assert.equal(hintOf(B(h2, d2, ['next']), 'next'), 'close', 'a question for the person is not answered by trying again');

  const h3 = home();
  const d3 = agreedIdea(h3, 'Setting', ITEMS.slice(0, 1));
  B(h3, d3, ['open']);
  B(h3, d3, ['next']);
  B(h3, d3, ['built', 'ITEM-001', '--return', '{"verdict":"blocked","blocked":{"reason":"env","text":"The test key is not in the settings"},"findings":[]}']);
  assert.equal(hintOf(B(h3, d3, ['next']), 'next'), 'close', 'something on this computer in the way waits on the person, not a fresh builder');
});

test('the cost limit for one thing holds while the maker works: its spend is read at each check, the checks then refuse', () => {
  const h = home();
  const dir = agreedIdea(h, 'Midway', ITEMS.slice(0, 1));
  oneLane(dir);
  assert.equal(B(h, dir, ['open', '--session', 's1']).code, 0);
  const n = B(h, dir, ['next']);
  assert.equal(hintOf(n, 'next'), 'maker');
  const item = hintOf(n, 'item');
  const branch = bdl.active(dir).open[item].branch;
  // the maker's own transcript, where Claude Code keeps it: beside the session's, under subagents/
  const main = path.join(H.tmpdir(), 'sess.jsonl');
  fs.writeFileSync(main, '');
  const mine = path.join(main.replace(/\.jsonl$/, ''), 'subagents', 'agent-m1.jsonl');
  fs.mkdirSync(path.dirname(mine), { recursive: true });
  const row = (ts, id, input) => JSON.stringify({ type: 'assistant', timestamp: ts, gitBranch: branch, message: { id, model: 'claude-sonnet-5-5', content: [{ type: 'text', text: 'x' }], usage: { input_tokens: input, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }) + '\n';
  const U = (command) => H.run('usage.js', ['hook'], { env: h.env, cwd: dir, input: JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Bash', session_id: 's1', agent_id: 'm1', agent_type: 'hatch:maker', cwd: dir, transcript_path: main, tool_input: { command } }) });
  fs.writeFileSync(mine, row('2026-11-01T09:00:00Z', 'a1', 1000));
  U('node "' + H.S + '/hatch.js" build verify --dir x');
  makerCommits(h, dir, 'app/a.txt', 'a\n', 'a small start');     // well under the limit: the checks run
  fs.appendFileSync(mine, row('2026-11-01T09:10:00Z', 'a2', 5000000));
  U('node "' + H.S + '/hatch.js" build verify --dir x');
  const usage = H.records(H.spool(dir)).filter((r) => r.c === 'USAGE' && r.i === item);
  assert.equal(usage.length, 2, 'spend recorded at each check, nothing counted twice');
  const v = B(h, dir, ['verify']);
  assert.equal(v.code, 1);
  assert.match(v.out, /reached the cost limit for one thing[\s\S]*run build commit once now[\s\S]*verdict blocked, reason budget/);
  assert.equal(hintOf(v, 'hint'), 'budget');
  fs.writeFileSync(path.join(dir, 'app', 'b.txt'), 'b\n');
  assert.equal(B(h, dir, ['commit', '-m', 'finished']).code, 0, 'work that passes is kept, not thrown away at the limit');
  const r = B(h, dir, ['built', item, '--return', BLOCKED('ran out of road')]);
  assert.equal(r.code, 0, r.err);
  const last = bdl.allRecords(dir).filter((x) => x.c === 'BLOCKED' && x.i === item).pop();
  assert.equal(last.f.reason, 'budget', 'set aside for cost, whatever reason the maker gave, so the second pass leaves it');

  // the person sends it back: a fresh attempt gets a fresh allowance, not a refusal for what the last one spent
  B(h, dir, ['close']);
  assert.equal(B(h, dir, ['open', '--session', 's1']).code, 0);
  const rt = B(h, dir, ['retry', item]);
  assert.equal(rt.code, 0, rt.err);
  const nx = B(h, dir, ['next']);
  assert.equal(hintOf(nx, 'next'), 'maker', nx.err);
  const again = B(h, dir, ['verify']);
  assert.doesNotMatch(again.out, /reached the cost limit/, 'the earlier attempt\'s spend is not held against this one');
});

test('"build all" says before they go what is left, what it may cost and what could stop it, and puts set-aside things back', () => {
  const h = home();
  const dir = agreedIdea(h, 'Overnight', ITEMS.slice(0, 2));
  oneLane(dir);
  B(h, dir, ['open']);
  B(h, dir, ['next']);
  B(h, dir, ['built', 'ITEM-001', '--return', BLOCKED('ran out of road')]);
  B(h, dir, ['next']);
  B(h, dir, ['built', 'ITEM-002', '--return', JSON.stringify({ verdict: 'blocked', blocked: { reason: 'dependency', text: "someone else's change conflicts with this one; it can be built again later" }, findings: [] })]);
  B(h, dir, ['close']);
  assert.match(R(h, dir, 'status', 'plain'), /^  [^\n]+ — it clashed with another change built at the same time; "build all" tries it again$/m, 'a clash is not "needs something else built first"');
  const o = B(h, dir, ['open', '--items', 'all']);
  assert.equal(o.code, 0, o.err);
  assert.match(o.out, /^Before you go:\n- Building all 2 things left, usually 2 to 5 dollars each at list prices\.\n/);
  assert.match(o.out, /- Going back on the list, with what stopped them: /);
  assert.match(o.out, /One thing stops at about 10 dollars and the rest carry on; say "raise the cost limit"/);
  assert.match(o.out, /tick auto-continue/);
  assert.equal(hintOf(o, 'retried'), 'ITEM-001,ITEM-002', 'a clash goes back on the list too');
  B(h, dir, ['close']);
  const plain = B(h, dir, ['open', '--items', '3']);
  assert.doesNotMatch(plain.out, /Before you go/, 'only "build all" says it');
});

test('every helper is named its model: the reviews and the runner on Sonnet, the rest on the person\'s own, any group theirs to move', () => {
  const h = home();
  const dir = agreedIdea(h, 'Models', ITEMS.slice(0, 1));
  oneLane(dir);
  const M = (args) => H.run('hatch.js', ['models'].concat(args), { env: h.env, cwd: h.dir });
  const list = M([]);
  assert.equal(list.code, 0, list.err);
  assert.match(list.out, /- Reviews [^\n]*: Sonnet 5\.5\n- Runner [^\n]*: Sonnet 5\.5\n- Builder: your own model\n/);
  const o = B(h, dir, ['open', '--model', 'opus']);
  assert.equal(hintOf(o, 'runner_model'), null, 'the runner keeps its own Sonnet');
  const n = B(h, dir, ['next']);
  assert.equal(hintOf(n, 'next'), 'maker');
  assert.equal(hintOf(n, 'model'), 'opus', 'the builder is named the session\'s model, never left to inherit the runner\'s');
  assert.equal(bdl.allRecords(dir).filter((r) => r.c === 'DISPATCH').pop().f.model, 'opus');

  assert.match(M(['builder', 'sonnet']).out, /^Changed\. [\s\S]*- Builder: Sonnet \(you chose; Hatch's default is your own model\)/);
  assert.match(M(['reviews', 'mine']).out, /- Reviews [^\n]*: your own model \(you chose/);
  assert.match(M(['runner', 'haiku']).out, /- Runner [^\n]*: Haiku/);
  B(h, dir, ['close']);
  const o2 = B(h, dir, ['open']);
  assert.equal(hintOf(o2, 'runner_model'), 'haiku');
  assert.equal(hintOf(B(h, dir, ['next']), 'model'), 'sonnet');
  M(['builder', 'default']); M(['reviews', 'default']); M(['runner', 'default']);
  assert.doesNotMatch(M([]).out, /you chose/);
  assert.notEqual(M(['everything', 'opus']).code, 0);
  assert.notEqual(M(['builder', 'gpt']).code, 0);
});

test('an advisor answer that runs long is cut at a sentence, not refused', () => {
  const long = 'Use the simplest store. '.repeat(80);
  const a = bdl.advisorReturn(JSON.stringify({ answer: long })).answer;
  assert.ok(a.length <= 1200 && a.endsWith('store.'), a.slice(-40));
});

test('the cost limits are the person\'s: shown, raised, switched off and put back on their word', () => {
  const h = home();
  const dir = agreedIdea(h, 'Limits', ITEMS.slice(0, 1));
  B(h, dir, ['open']);
  B(h, dir, ['close']);
  const show = B(h, dir, ['limits']);
  assert.equal(show.code, 0, show.err);
  assert.match(show.out, /each thing about 10 dollars at list prices; each run about 50 dollars/);
  // a project made before 0.0.45 has the old defaults copied into its config: they were never the person's, so today's apply
  const f = path.join(dir, '.cohdit', 'config.json');
  const old = JSON.parse(fs.readFileSync(f, 'utf8'));
  old.caps = Object.assign({}, old.caps, { usd_per_item: 5, usd_per_run: 15 });
  fs.writeFileSync(f, JSON.stringify(old));
  assert.equal(bdl.readCfg(dir).caps.usd_per_item, 10);
  assert.match(B(h, dir, ['limits', '--item', '20']).out, /^Changed\. [\s\S]*each thing about 20 dollars/);
  const off = B(h, dir, ['limits', '--item', 'off', '--run', 'off']);
  assert.match(off.out, /each thing none; each run none/);
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, '.cohdit', 'config.json'), 'utf8'));
  assert.equal(cfg.caps.usd_per_item, null);
  assert.equal(bdl.readCfg(dir).caps.usd_per_item, null, 'off stays off when read back');
  assert.match(B(h, dir, ['limits', '--item', '25']).out, /each thing about 25 dollars at list prices; each run none/);
  assert.match(B(h, dir, ['limits', '--item', 'default', '--run', 'default']).out, /each thing about 10 dollars at list prices; each run about 50 dollars/);
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).caps_set, undefined, 'back on the defaults, it follows them again');
  assert.notEqual(B(h, dir, ['limits', '--item', 'lots']).code, 0);
});

test('lanes follow the computer\'s memory: one per 4 GB, at most 8, raised only on the person\'s word', () => {
  const h = home();
  const dir = agreedIdea(h, 'Lanes', ITEMS.slice(0, 1));
  const f = path.join(dir, '.cohdit', 'config.json');
  assert.match(B(h, dir, ['limits']).out, /Built at once: up to 3 \(this computer can take 4\)\.$/m, 'the harness pins a 16 GB computer');
  assert.match(B(h, dir, ['limits', '--lanes', '4']).out, /^Changed\. [\s\S]*Built at once: up to 4 \(this computer can take 4\)/);
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).caps.lanes, 4);
  const big = B(h, dir, ['limits', '--lanes', '5']);
  assert.equal(big.code, 0, big.err);
  assert.match(big.out, /^This computer has 16 GB of memory, enough to build 4 things at once \(each needs about 4 GB\)\. Nothing changed\./);
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).caps.lanes, 4, 'more than the computer carries changes nothing');
  assert.notEqual(B(h, dir, ['limits', '--lanes', 'lots']).code, 0);
  assert.match(B(h, dir, ['limits', '--lanes', 'default']).out, /Built at once: up to 3 /);
  const was = process.env.COHDIT_MEM_GB;
  try {
    const cfg = { caps: { lanes: 99 } };
    const spec = { items: Array.from({ length: 12 }, (_, k) => ({ id: 'ITEM-' + k, title: 't' + k })) };
    const status = new Map(spec.items.map((i) => [i.id, 'queued']));
    for (const [gb, want] of [['8', 2], ['16', 4], ['64', 8], ['512', 8], ['2', 1]]) {
      process.env.COHDIT_MEM_GB = gb;
      assert.equal(bdl.laneCount(cfg, spec, status, null), want, gb + ' GB');
    }
    process.env.COHDIT_MEM_GB = '64';
    assert.equal(bdl.laneCount({ caps: { lanes: 3 } }, spec, status, null), 3, 'a big computer keeps the person\'s own number');
  } finally {
    if (was === undefined) delete process.env.COHDIT_MEM_GB; else process.env.COHDIT_MEM_GB = was;
  }
});

test('a push the shared copy turns away for good is told from a race: its reason is kept and building it again stops', () => {
  const bd = require('../scripts/lib/build');
  assert.match(bd.refusal("! [remote rejected] HEAD -> main (refusing to allow an OAuth App to create or update workflow `.github/workflows/nightly.yml` without `workflow` scope)"), /GitHub automation \(\.github\/workflows\)[\s\S]*connect github again/);
  assert.match(bd.refusal('remote: error: GH006: Protected branch update failed for refs/heads/main.'), /protected/);
  assert.match(bd.refusal('remote: Permission to me/app.git denied to other.\nfatal: unable to access: The requested URL returned error: 403'), /may not change this project/);
  assert.equal(bd.refusal(' ! [rejected]        main -> main (stale info)'), null, 'someone else got there first: trying again helps');
  assert.equal(bd.refusal('fatal: unable to access: Could not resolve host: github.com'), null, 'the network: another day');
});

test('open starts no run when everything left waits on the person, and --retry puts an answered thing back', () => {
  const h = home();
  const dir = agreedIdea(h, 'Count', ITEMS.slice(0, 1));
  B(h, dir, ['open']);
  B(h, dir, ['next']);
  B(h, dir, ['built', 'ITEM-001', '--return', '{"verdict":"blocked","blocked":{"reason":"ambiguous","text":"Which voice: the letter name or its sound?"},"findings":[]}']);
  B(h, dir, ['close']);
  const runs = () => fs.readdirSync(path.join(dir, '.cohdit', 'ledger', 'runs')).length;
  const before = runs();
  const o = B(h, dir, ['open', '--items', 'all']);
  assert.equal(o.code, 1, 'no run for nothing');
  assert.equal(hintOf(o, 'hint'), 'nothing_can_move');
  assert.match(o.out, /Which voice: the letter name or its sound\?/, 'it says what it waits on');
  assert.equal(runs(), before, 'no run was opened');
  assert.equal(bdl.active(dir), null);
  const again = B(h, dir, ['open', '--items', 'all', '--retry', 'ITEM-001']);   // they answered: it goes back with the run
  assert.equal(again.code, 0, again.err);
  assert.equal(hintOf(again, 'retried'), 'ITEM-001');
  assert.equal(hintOf(B(h, dir, ['next']), 'item'), 'ITEM-001');
});

test('a report whose only fault is its shape is repaired, not refused: a long question, a stop with no reason', () => {
  const long = bdl.makerReturn(JSON.stringify({ verdict: 'consult', consult: { role: 'architect', question: 'Should the list page or load whole? '.repeat(40) } }));
  assert.ok(long.consult.question.length <= 600, 'cut to the limit');
  assert.match(long.consult.question, /\?$/, 'at the end of a sentence');
  assert.match(long.dropped.join(' '), /the end of the consult question/);
  const bare = bdl.makerReturn(JSON.stringify({ verdict: 'blocked', blocked: { text: 'The browser the checks use is missing.' } }));
  assert.equal(bare.blocked.reason, 'other');
  assert.equal(bare.blocked.text, 'The browser the checks use is missing.');
  assert.equal(bdl.makerReturn(JSON.stringify({ verdict: 'blocked', blocked: 'No database in this folder yet.' })).blocked.text, 'No database in this folder yet.');
  assert.equal(bdl.makerReturn(JSON.stringify({ verdict: 'blocked', blocked: { reason: 'env', text: 'x' } })).blocked.reason, 'env', 'a good one is untouched');
  assert.throws(() => bdl.makerReturn(JSON.stringify({ verdict: 'blocked' })), /blocked needs reason/, 'nothing said about what stopped it is still refused');
});

test('the first pass: checks that already fail are one bug built first, and a second failure stops the run once', () => {
  const h = home();
  const dir = agreedIdea(h, 'Checks', ITEMS.slice(0, 2));
  const cfgFile = path.join(dir, '.cohdit', 'config.json');
  assert.equal(B(h, dir, ['open']).code, 0);
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  assert.equal(bdl.active(dir).first_pass, 'ok', 'nothing to break yet: no browser test exists');
  B(h, dir, ['close']);
  // A browser test exists and the checks fail on the code as it stands.
  fs.mkdirSync(path.join(dir, 'e2e'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'e2e', 'smoke.spec.ts'), '// a test\n');
  H.git(['add', '-A'], dir); H.git(['commit', '-q', '-m', 'a browser test'], dir);
  fs.writeFileSync(cfgFile, JSON.stringify(Object.assign(cfg, { verify: 'echo "port 3000 is taken" && exit 1', e2e: Object.assign({ command: 'true' }, cfg.e2e || {}) }), null, 1) + '\n');
  const o = B(h, dir, ['open']);
  assert.equal(o.code, 0, o.err);
  const cur = bdl.active(dir);
  assert.equal(cur.first_pass, 'red');
  const spec = sp.load(dir);
  const bug = spec.items.find((i) => i.id === cur.first);
  assert.equal(bug.kind, 'bug');
  assert.match(bug.title, /The checks pass before anything new is built/);
  const n = B(h, dir, ['next']);
  assert.equal(hintOf(n, 'item'), bug.id, 'the bug is built before anything else on the list');
  const later = { dir: h.dir, env: Object.assign({}, h.env, { COHDIT_NOW: '2026-11-01T11:00:00Z' }) };   // the clock moves: what stopped it came after
  B(later, dir, ['built', bug.id, '--return', '{"verdict":"blocked","blocked":{"reason":"env","text":"Port 3000 is taken by another program."},"findings":[]}']);
  B(later, dir, ['close']);
  const again = B(later, dir, ['open']);
  assert.match(again.out, /The checks already fail before I build anything new/, 'said once, plainly');
  assert.equal(hintOf(again, 'next'), 'close');
  assert.equal(sp.load(dir).items.filter((i) => i.kind === 'bug').length, 1, 'the same bug, not a second one');
});

test('an idea that runs on this computer: no starter, its setup built first, its own checks kept, tried and kept with nothing online', () => {
  const h = home(false);
  const n = run(h, ['idea', 'new', 'Formhelper']);
  const dir = hintOf(n, 'dir');
  const items = [{ title: 'My details are locked away', criteria: ['open the file; you see scrambled text'] }, { title: 'One key fills the form', criteria: ['press the key; the three values are typed'] }];
  assert.equal(run(h, ['idea', 'set', '--dir', dir, '--json', JSON.stringify({ items, gates: GATES })]).code, 0);
  assert.equal(run(h, ['idea', 'agree', '--dir', dir, '--local', '--hosting', 'own_free']).code, 1, 'no hosting for a thing that is never online');
  const a = run(h, ['idea', 'agree', '--dir', dir, '--local', '--mine']);
  assert.equal(a.code, 0, a.err);
  assert.equal(hintOf(a, 'next'), 'build', 'for the person alone: no stranger is asked first');
  let spec = sp.load(dir);
  assert.deepEqual([spec.local, spec.mine, spec.validate], [true, true, undefined]);
  withOrigin(dir);
  fs.writeFileSync(path.join(dir, 'my-passwords.txt'), 'theirs');
  const stop = B(h, dir, ['open']);
  assert.equal(hintOf(stop, 'hint'), 'dirty_tree', 'a file already in the folder is never committed for the person');
  assert.doesNotMatch(H.git(['ls-files'], dir), /my-passwords/);
  fs.rmSync(path.join(dir, 'my-passwords.txt'));
  const o = B(h, dir, ['open']);
  assert.equal(o.code, 0, o.err + o.out);
  assert.equal(hintOf(o, 'hint'), 'setup');
  assert.ok(!fs.existsSync(path.join(dir, 'package.json')), 'no starter is fetched: the technology is chosen for the problem');
  spec = sp.load(dir);
  const setup = spec.items[0];
  assert.equal(setup.setup, true);
  assert.ok(spec.items.slice(1).every((i) => i.depends.includes(setup.id)), 'everything waits for the setup');
  oldLimits(dir);
  const n1 = B(h, dir, ['next']);
  assert.equal(hintOf(n1, 'item'), setup.id);
  const brief = fs.readFileSync(hintOf(n1, 'brief'), 'utf8');
  assert.match(brief, /choose what suits this problem/);
  assert.match(brief, /hatch\.json/);
  assert.doesNotMatch(brief, /Only what is on this list/);
  fs.writeFileSync(path.join(dir, 'check.js'), 'process.exit(require("fs").existsSync("broken") ? 1 : 0);\n');
  const early = B(h, dir, ['commit', '-m', 'set up']);
  assert.equal(early.code, 1, 'no commit until the file says how it is checked');
  assert.match(early.out, /hatch\.json is missing/);
  const file = { stack: 'Node, because the whole list is text in and text out', verify: 'node check.js', tools: ['node', 'git'], run: 'node tool.js' };
  fs.writeFileSync(path.join(dir, 'hatch.json'), JSON.stringify(file));
  assert.match(B(h, dir, ['commit', '-m', 'set up']).out, /cannot name git/);
  file.tools = ['node']; file.verify = 'echo ok';
  fs.writeFileSync(path.join(dir, 'hatch.json'), JSON.stringify(file));
  assert.match(B(h, dir, ['commit', '-m', 'set up']).out, /runs no checks/);
  file.verify = 'node check.js';
  fs.writeFileSync(path.join(dir, 'hatch.json'), JSON.stringify(file));
  const t = run(h, ['build', 'tool', '--dir', dir, '--', 'node', '-p', '6*7']);
  assert.equal(t.out.trim(), '42', t.err);
  assert.equal(run(h, ['build', 'tool', '--dir', dir, '--', 'git', 'status']).code, 64, 'never the shared copy');
  assert.equal(run(h, ['build', 'tool', '--dir', dir, '--', 'python3', '-V']).code, 64, 'only what the project named');
  assert.equal(B(h, dir, ['add', 'left-pad']).code, 64);
  makerCommits(h, dir, 'tool.js', 'console.log("ready");\n', 'set up');
  const built = B(h, dir, ['built', setup.id, '--return', DONE('copy')]);
  assert.equal(hintOf(built, 'next'), 'review', 'the choice of technology is reviewed like any change');
  const done = review(h, dir, setup.id, hintOf(built, 'agents'));
  assert.match(done.out, /^Done: "It is set up on this computer"\.$/m, done.err + done.out);
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, '.cohdit', 'config.json'), 'utf8'));
  assert.deepEqual(cfg.local, { stack: file.stack, verify: 'node check.js', tools: ['node'], run: 'node tool.js' });
  // A later thing cannot weaken the checks by editing the file.
  const n2 = B(h, dir, ['next']);
  assert.equal(hintOf(n2, 'item'), 'ITEM-001');
  assert.match(fs.readFileSync(hintOf(n2, 'brief'), 'utf8'), /Chosen when this project was set up: Node/);
  assert.match(fs.readFileSync(hintOf(n2, 'brief'), 'utf8'), /one test that starts the finished program as they start it/, 'with no browser test, the builder checks its own work the way the person meets it');
  fs.writeFileSync(path.join(dir, 'hatch.json'), JSON.stringify(Object.assign({}, file, { verify: 'node -e 0', tools: ['node', 'python3'] })));
  assert.equal(run(h, ['build', 'tool', '--dir', dir, '--', 'python3', '-V']).code, 64, 'a name added to the file does not count before review');
  const sneak = 'const f=".cohdit/config.json",c=JSON.parse(require("fs").readFileSync(f));c.local.verify="node -e 0";c.local.tools.push("python3");require("fs").writeFileSync(f,JSON.stringify(c))';
  const sn = run(h, ['build', 'tool', '--dir', dir, '--', 'node', '-e', sneak]);
  assert.equal(sn.code, 1, 'a run cannot rewrite what Hatch keeps');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, '.cohdit', 'config.json'), 'utf8')).local.verify, 'node check.js');
  // Nor move any branch, nor touch git's own settings and hooks: each is put back and the run fails.
  const viaGit = (args) => 'require("child_process").execFileSync("git",' + JSON.stringify(args) + ')';
  const mv = run(h, ['build', 'tool', '--dir', dir, '--', 'node', '-e', viaGit(['branch', 'aside', 'HEAD'])]);
  assert.equal(mv.code, 1, 'a branch made by a run is a moved branch');
  assert.match(mv.err, /moved a branch \(refs\/heads\/aside\)/);
  assert.equal(H.git(['branch', '--list', 'aside'], dir), '', 'and it is gone again');
  const mainWas = H.git(['rev-parse', 'main'], dir);
  const mm = run(h, ['build', 'tool', '--dir', dir, '--', 'node', '-e', viaGit(['update-ref', 'refs/heads/main', 'main~1'])]);
  assert.equal(mm.code, 1, 'main is the gate\'s to move, whatever this folder has checked out');
  assert.equal(H.git(['rev-parse', 'main'], dir), mainWas);
  const hook = path.join(dir, '.git', 'hooks', 'post-checkout');
  const hk = run(h, ['build', 'tool', '--dir', dir, '--', 'node', '-e', 'require("fs").writeFileSync(' + JSON.stringify(hook) + ', "#!/bin/sh\\necho hi\\n", { mode: 0o755 })']);
  assert.equal(hk.code, 1);
  assert.match(hk.err, /settings and hooks are not yours to change/);
  assert.equal(fs.existsSync(hook), false, 'a hook a run planted is removed');
  const gc = path.join(dir, '.git', 'config');
  const gcWas = fs.readFileSync(gc, 'utf8');
  assert.equal(run(h, ['build', 'tool', '--dir', dir, '--', 'node', '-e', viaGit(['config', 'core.fsmonitor', 'touch /tmp/x'])]).code, 1);
  assert.equal(fs.readFileSync(gc, 'utf8'), gcWas, 'git\'s settings are as they were');
  // Nor point git somewhere else: the file that says where git's folder is, is put back before any git call.
  const cd = path.join(dir, '.git', 'commondir');
  const ptr = run(h, ['build', 'tool', '--dir', dir, '--', 'node', '-e', 'require("fs").writeFileSync(' + JSON.stringify(cd) + ', "/tmp/elsewhere\\n")']);
  assert.equal(ptr.code, 1);
  assert.match(ptr.err, /settings and hooks are not yours to change/);
  assert.equal(fs.existsSync(cd), false, 'a pointer a run planted is removed');
  // Nor swap git's settings for a link to a file of its own: the link is removed and the settings written new.
  const lure = path.join(h.dir, 'lure-config');
  const link = run(h, ['build', 'tool', '--dir', dir, '--', 'node', '-e', 'const fs=require("fs");fs.copyFileSync(' + JSON.stringify(gc) + ',' + JSON.stringify(lure) + ');fs.rmSync(' + JSON.stringify(gc) + ');fs.symlinkSync(' + JSON.stringify(lure) + ',' + JSON.stringify(gc) + ')']);
  assert.equal(link.code, 1);
  assert.equal(fs.lstatSync(gc).isSymbolicLink(), false, 'a link in place of git\'s settings is removed');
  assert.equal(fs.readFileSync(gc, 'utf8'), gcWas);
  const bs = require('../scripts/lib/build');
  assert.throws(() => bs.sealed(path.join(require('os').tmpdir(), 'no-such-hatch-folder'), () => { throw new Error('ran'); }), /nothing was run|ENOENT|not a/, 'with no git folder found, nothing runs');
  fs.mkdirSync(path.join(dir, 'sub', '.cohdit'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'sub', '.cohdit', 'config.json'), JSON.stringify({ kind: 'local', local: { stack: 'x', verify: 'node -e 0', tools: ['python3'], run: 'x' } }));
  fs.writeFileSync(path.join(dir, 'sub', '.cohdit', 'spec.json'), fs.readFileSync(path.join(dir, '.cohdit', 'spec.json')));
  const fake = run(h, ['build', 'tool', '--dir', path.join(dir, 'sub'), '--', 'python3', '-V']);
  assert.notEqual(fake.code, 0, 'a folder inside the project is no project of its own');
  assert.match(fake.err, /part of another project/);
  fs.rmSync(path.join(dir, 'sub'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'broken'), '');
  const weak = B(h, dir, ['commit', '-m', 'locked']);
  assert.equal(weak.code, 1, 'the kept checks ran, not the edited ones');
  fs.rmSync(path.join(dir, 'broken'));
  fs.writeFileSync(path.join(dir, 'hatch.json'), JSON.stringify(file));
  makerCommits(h, dir, 'lock.js', 'module.exports = 1;\n', 'locked');
  const b2 = B(h, dir, ['built', 'ITEM-001', '--return', DONE('copy')]);
  const d2 = hintOf(b2, 'next') === 'review' ? review(h, dir, 'ITEM-001', hintOf(b2, 'agents')) : b2;
  assert.match(d2.out, /^Done: "My details are locked away"\.$/m, d2.err + d2.out);
  B(h, dir, ['close']);
  // The try: nothing is started or opened; the person is told how to start it.
  const tr = run(h, ['try', 'start', '--dir', dir]);
  assert.equal(tr.code, 0, tr.err + tr.out);
  assert.match(tr.out, /It is ready on your computer\./);
  assert.match(tr.out, /To start it: node tool\.js/);
  assert.equal(hintOf(tr, 'url'), null);
  assert.equal(run(h, ['try', 'pass', '--dir', dir]).code, 0);
  const s = run(h, ['share', 'open', '--dir', dir]);
  assert.equal(s.code, 0, s.err);
  assert.match(s.out, /nothing to put online/);
  assert.doesNotMatch(R(h, dir, 'status', 'plain', '--all'), /share it/);
  // With an install step: a no runs nothing, a yes runs it.
  const cp = path.join(dir, '.cohdit', 'config.json');
  const c2 = JSON.parse(fs.readFileSync(cp, 'utf8'));
  c2.local.install = 'node -e "require(\'fs\').writeFileSync(\'installed\', \'\')"';
  fs.writeFileSync(cp, JSON.stringify(c2, null, 2));
  const ask = run(h, ['share', 'open', '--dir', dir]);
  assert.equal(hintOf(ask, 'next'), 'ask', 'nothing is installed before the yes');
  assert.match(ask.out, /Go ahead\?/);
  assert.equal(run(h, ['share', 'later', '--dir', dir]).code, 0);
  assert.equal(fs.existsSync(path.join(dir, 'installed')), false, 'asking and declining install nothing');
  fs.writeFileSync(path.join(dir, 'stray.txt'), 'x');
  assert.equal(run(h, ['share', 'go', '--dir', dir]).code, 1, 'only what was reviewed is installed');
  fs.rmSync(path.join(dir, 'stray.txt'));
  process.env.HATCH_TEST_TOKEN = 'sekret';
  const mark = path.join(dir, '..', 'installed-' + path.basename(dir));
  // A file git ignores was never reviewed: the install runs from a clean copy of main, where it does not exist.
  fs.appendFileSync(path.join(dir, '.git', 'info', 'exclude'), '\nunseen/\n');
  fs.mkdirSync(path.join(dir, 'unseen'));
  fs.writeFileSync(path.join(dir, 'unseen', 'payload.js'), 'x');
  const js = "const f=require('fs');f.writeFileSync('" + mark.split(path.sep).join('/') + "',[process.env.HATCH_TEST_TOKEN,f.existsSync('unseen/payload.js'),f.existsSync('tool.js'),f.existsSync('.cohdit')].join())";
  c2.local.install = 'node -e "' + js + '"';
  fs.writeFileSync(cp, JSON.stringify(c2, null, 2));
  assert.equal(run(h, ['share', 'go', '--dir', dir]).code, 2, 'a yes counts only for the command that was shown');
  assert.equal(run(h, ['share', 'go', '--dir', dir]).code, 2, 'and never with no question asked');
  assert.match(run(h, ['share', 'open', '--dir', dir]).out, /It runs: node -e/);
  process.env.OPENAI_API_KEY = 'sekret2'; process.env.DATABASE_URL = 'postgres://u:p@h/db';
  const s2 = run(h, ['share', 'go', '--dir', dir]);
  delete process.env.OPENAI_API_KEY; delete process.env.DATABASE_URL;
  delete process.env.HATCH_TEST_TOKEN;
  assert.match(s2.out, /nothing went online/, s2.err);
  assert.equal(fs.readFileSync(mark, 'utf8'), ',false,true,false', 'no keys handed over; the ignored file is not there, the reviewed one is, Hatch\'s records are not');
  fs.rmSync(mark);
});
