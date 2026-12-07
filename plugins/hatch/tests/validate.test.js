'use strict';
// validate.test.js — hatch.js validate: a new idea's landing page, drawn by the pitcher, checked, given its sign-up,
// put live in the person's own hosting, and counted; nothing is drawn or built until 20 people sign up within a
// week, and only after the week may the person build anyway or drop it. The publishing tool is answered from
// COHDIT_PROBES; the clock from COHDIT_NOW.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const H = require('./harness');
const va = require('../scripts/lib/validate');
const hatch = require('../scripts/hatch');

const ITEMS = [
  { title: 'Snap a receipt', criteria: ['press Snap and take a photo; the receipt is in the list with its total'] },
  { title: 'Tax-time export', criteria: ['press Export; a spreadsheet of the year downloads'] },
];
const GATES = { personal_details: false, payments: false, messaging: false, children: false, advice: false, uploads: { value: true, source: 'said' }, user_content: false };
const VC = 'npx -y vercel@latest ';
const OK = { code: 0, out: 'ok\n' };
const LIVE_AT = '2026-11-01T10:00:00Z';
const DEP_URL = 'https://receipt-keeper-landing-x1.vercel.app';

function home(extra = {}) {
  const d = H.mkrepo();
  const probes = {
    [VC + '--version']: { code: 0, out: 'Vercel CLI 65.2.0\n' },
    [VC + 'whoami']: { code: 0, out: 'priya-k\n' },
    [VC + 'project ls --json --limit 100 --filter receipt-keeper-landing']: { code: 0, out: JSON.stringify({ projects: [] }) },
    [VC + 'link --yes --project receipt-keeper-landing']: OK,
    [VC + 'blob create-store receipt-keeper-landing-signups --access private --yes']: OK,
    [VC + 'deploy --prod --yes --project receipt-keeper-landing --create-if-missing --no-wait --json']: { code: 0, out: JSON.stringify({ status: 'ok', deployment: { id: 'dpl_1', url: DEP_URL, readyState: 'QUEUED' } }) },
    [VC + 'env add LANDING_MAIL_PASS --environment production --sensitive --force --yes']: OK,
    [VC + 'env add LANDING_MAIL_URL --environment production --no-sensitive --force --yes']: OK,
    [VC + 'inspect ' + DEP_URL + ' --wait --timeout 8m --json']: { code: 0, out: JSON.stringify({ readyState: 'READY', aliases: ['receipt-keeper-landing.vercel.app'] }) },
  };
  Object.assign(probes, extra);
  fs.writeFileSync(path.join(d, 'probes.json'), JSON.stringify(probes));
  return { dir: d, probes, env: { COHDIT_HOME: d, GIT_CONFIG_GLOBAL: path.join(d, 'gitconfig'), COHDIT_PROBES: path.join(d, 'probes.json') } };
}
function setProbes(h, extra) { Object.assign(h.probes, extra); fs.writeFileSync(path.join(h.dir, 'probes.json'), JSON.stringify(h.probes)); }

const run = (h, args, input, env) => H.run('hatch.js', args, { env: Object.assign({}, h.env, env || {}), input, cwd: h.dir });
const hintOf = (r, k) => { const m = new RegExp('^' + k + '=(.*)$', 'm').exec(r.err); return m ? m[1] : null; };
const V = (h, dir, args, input, env) => run(h, ['validate'].concat(args, ['--dir', dir]), input, env);
const events = (dir) => {
  const d = path.join(dir, '.cohdit', 'ledger', 'runs');
  return fs.readdirSync(d).sort().flatMap((f) => H.records(path.join(d, f)));
};
const specOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.cohdit', 'spec.json'), 'utf8'));
const REPORT = JSON.stringify({ verdict: 'drawn', headline: 'Never lose a receipt at tax time', look: 'Cohdit blue-green with a grinning receipt.', who: 'Sole traders in your local business groups.' });

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Receipt Keeper</title><meta property="og:title" content="Never lose a receipt"><meta property="og:description" content="Snap it, done.">
<link rel="stylesheet" href="look.css"></head><body><h1>Never lose a receipt at tax time</h1>
<form data-signup><input type="email" name="email" required><textarea name="why"></textarea><button>Get early access</button></form>
<p data-privacy>We only email you when it's ready.</p><div data-thanks hidden>Thanks!</div>
<script src="signup.js" defer></script></body></html>`;

function agreed(h) {
  const n = run(h, ['idea', 'new', 'Receipt Keeper']);
  const dir = hintOf(n, 'dir');
  assert.equal(run(h, ['idea', 'set', '--dir', dir, '--json', JSON.stringify({ items: ITEMS, gates: GATES })]).code, 0);
  const a = run(h, ['idea', 'agree', '--dir', dir]);
  assert.equal(a.code, 0, a.err);
  assert.equal(hintOf(a, 'next'), 'validate');
  return dir;
}

function drawn(h, dir) {
  assert.equal(hintOf(V(h, dir, ['open']), 'next'), 'pitcher');
  fs.mkdirSync(path.join(dir, 'landing'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'landing', 'index.html'), PAGE);
  fs.writeFileSync(path.join(dir, 'landing', 'look.css'), 'body{font-family:Poppins}');
  const d = V(h, dir, ['drawn', '--return', REPORT]);
  assert.equal(d.code, 0, d.err);
  return d;
}

function live(h, dir) {
  drawn(h, dir);
  const g = V(h, dir, ['go']);
  assert.equal(g.code, 0, g.err);
  return g;
}

/** The store's answer: `n` distinct sign-ups at `at` ms, plus `visits` first visits. */
function store(n, visits, at, dupes = 0) {
  const t = Date.parse(at);
  const s = [];
  for (let i = 0; i < n; i++) s.push({ pathname: 'signups/' + i.toString(16).padStart(16, '0') + '-' + (t + i) + '.json' });
  for (let i = 0; i < dupes; i++) s.push({ pathname: 'signups/' + '0'.repeat(16) + '-' + (t + 5000 + i) + '.json' });
  const v = [];
  for (let i = 0; i < visits; i++) v.push({ pathname: 'visits/' + (t + i) + '-ab12cd34.json' });
  return {
    [VC + 'blob list --prefix signups/ --limit 1000 --json']: { code: 0, out: JSON.stringify({ blobs: s }) },
    [VC + 'blob list --prefix visits/ --limit 1000 --json']: { code: 0, out: JSON.stringify({ blobs: v }) },
  };
}

test('tally: one email counts once, only inside the week; visits inside the week; the window', () => {
  const start = '2026-11-01T10:00:00Z';
  const t = Date.parse(start);
  const names = [
    'signups/aaaaaaaaaaaaaaaa-' + (t + 1000) + '.json', 'signups/aaaaaaaaaaaaaaaa-' + (t + 9000) + '.json',
    'signups/bbbbbbbbbbbbbbbb-' + (t + 2 * va.DAY_MS) + '.json', 'signups/cccccccccccccccc-' + (t + 8 * va.DAY_MS) + '.json',
    'signups/dddddddddddddddd-' + (t - 1000) + '.json',
    'visits/' + (t + 5) + '-ab.json', 'visits/' + (t + 9 * va.DAY_MS) + '-cd.json', 'reports/x.json',
  ];
  assert.deepEqual(va.tally(names, start, 7), { signups: 2, visits: 1, all: 4 });
  assert.deepEqual(va.windowOf(start, 7, '2026-11-03T09:00:00Z'), { ends: '2026-11-08T10:00:00.000Z', over: false, left: 6 });
  assert.equal(va.windowOf(start, 7, '2026-11-08T10:00:00Z').over, true);
  assert.deepEqual(va.blobNames(JSON.stringify({ blobs: [{ pathname: 'signups/a.json' }] })), ['signups/a.json']);
  assert.deepEqual(va.blobNames('signups/ab-1.json  12B\nvisits/1-a.json'), ['signups/ab-1.json', 'visits/1-a.json'], 'the text answer too');
  assert.equal(va.locked({}), false, 'an idea agreed before landing pages is never stopped');
  assert.equal(va.locked({ validate: { goal: 20 } }), true);
  assert.equal(va.locked({ validate: { goal: 20, met: {} } }), false);
  assert.equal(va.locked({ validate: { goal: 20, anyway: {} } }), false);
  assert.equal(va.locked({ validate: { goal: 20, dropped: {} } }), true, 'a dropped idea stays unbuilt');
});

test('a new idea is locked until people sign up: no mock-up, no build, status says where it stands', () => {
  const h = home();
  const dir = agreed(h);
  assert.deepEqual(specOf(dir).validate, { goal: 20, days: 7 });
  const m = run(h, ['mock', 'open', '--dir', dir]);
  assert.equal(m.code, 1);
  assert.equal(hintOf(m, 'hint'), 'validate_needed');
  assert.match(m.out, /20 people who aren't you need to say they want it\. Say "make my landing page"/);
  const b = run(h, ['build', 'open', '--dir', dir]);
  assert.equal(b.code, 1);
  assert.equal(hintOf(b, 'hint'), 'validate_needed');
  const s = run(h, ['status', '--dir', dir]);
  assert.equal(hintOf(s, 'next'), 'validate');
});

test('the page: the pitcher\'s brief, a page without its sign-up refused, a stray file thrown away, then the script\'s own files', () => {
  const h = home();
  const dir = agreed(h);
  const o = V(h, dir, ['open']);
  assert.equal(hintOf(o, 'next'), 'pitcher');
  const brief = fs.readFileSync(hintOf(o, 'brief'), 'utf8');
  assert.match(brief, /Snap a receipt/);
  assert.match(brief, /20 people sign up within 7 days/);
  assert.match(brief, /Cohdit's house look/);
  assert.ok(fs.existsSync(path.join(hintOf(o, 'roles'), 'agent-pitcher.md')), 'its instructions beside the brief');
  fs.mkdirSync(path.join(dir, 'landing'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'landing', 'index.html'), '<html><body><h1>Hi</h1></body></html>');
  fs.writeFileSync(path.join(dir, 'stray.txt'), 'x');
  const stray = V(h, dir, ['drawn', '--return', REPORT]);
  assert.equal(stray.code, 64);
  assert.match(stray.err, /write only under landing\/; these were thrown away: stray\.txt/);
  assert.ok(!fs.existsSync(path.join(dir, 'stray.txt')));
  const bad = V(h, dir, ['drawn', '--return', REPORT]);
  assert.equal(bad.code, 1, 'the second refusal goes to the person');
  assert.match(bad.err, /no <form data-signup>/);
  assert.match(bad.err, /look\.css/);
  assert.match(bad.out, /make my landing page/);
  assert.equal(V(h, dir, ['drawn', '--return', JSON.stringify({ verdict: 'drawn', headline: 'x', look: 'y' })]).code, 64, 'who to send it to is required');
  fs.writeFileSync(path.join(dir, 'landing', 'index.html'), PAGE);
  fs.writeFileSync(path.join(dir, 'landing', 'look.css'), 'body{}');
  const d = V(h, dir, ['drawn', '--return', REPORT]);
  assert.equal(d.code, 0, d.err);
  assert.equal(hintOf(d, 'next'), 'person');
  assert.match(d.out, /^"Never lose a receipt at tax time"\nCohdit blue-green/);
  assert.match(d.out, /say "put it live"/);
  for (const f of ['signup.js', 'api/signup.js', 'package.json', '.gitignore']) assert.ok(fs.existsSync(path.join(dir, 'landing', f)), f);
  assert.match(fs.readFileSync(path.join(dir, 'landing', 'api', 'signup.js'), 'utf8'), /access: 'private'/);
  const client = fs.readFileSync(path.join(dir, 'landing', 'signup.js'), 'utf8');
  assert.match(client, /\[hidden\]\{display:none!important\}/, 'the form goes away after a sign-up, whatever the page\'s own styles say');
  assert.match(client, /trap\.name = 'hatch_trap'/, 'a trap name no autofill fills');
  assert.match(fs.readFileSync(path.join(dir, 'landing', '.vercelignore'), 'utf8'), /^\.env\*$/m, 'the tool\'s pulled secrets never go up');
  fs.writeFileSync(path.join(dir, 'landing', '.env.local'), 'X=1');
  assert.deepEqual(va.lint(dir), [], 'the publishing tool\'s own files are not the pitcher\'s');
  fs.rmSync(path.join(dir, 'landing', '.env.local'));
  assert.deepEqual(va.lint(dir), [], 'the script\'s own files never trip its own check');
  fs.writeFileSync(path.join(dir, 'landing', 'api', 'evil.js'), 'export default () => {}');
  fs.writeFileSync(path.join(dir, 'landing', 'vercel.json'), '{}');
  const code = va.lint(dir).join('\n');
  assert.match(code, /api\/evil\.js is not a page/);
  assert.match(code, /vercel\.json is not a page/);
  fs.rmSync(path.join(dir, 'landing', 'api', 'evil.js')); fs.rmSync(path.join(dir, 'landing', 'vercel.json'));
  const c = V(h, dir, ['change', '--note', 'make the headline about saving money']);
  assert.equal(hintOf(c, 'next'), 'pitcher');
  assert.match(fs.readFileSync(hintOf(c, 'brief'), 'utf8'), /make the headline about saving money/);
});

test('live: own project and private store, the link, the date, who to send it to; nothing went to git', () => {
  const h = home();
  const dir = agreed(h);
  const g = live(h, dir);
  assert.match(g.out, /^Your page is live: https:\/\/receipt-keeper-landing\.vercel\.app$/m);
  assert.match(g.out, /20 people need to sign up by Sunday 8 November before I build anything\./);
  assert.match(g.out, /Send the link to Sole traders in your local business groups\./);
  const spec = specOf(dir);
  assert.deepEqual(spec.validate.live, { at: LIVE_AT, url: 'https://receipt-keeper-landing.vercel.app' });
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, '.cohdit', 'config.json'), 'utf8'));
  assert.equal(cfg.connectors.vercel.landing, 'receipt-keeper-landing');
  assert.equal(cfg.connectors.vercel.landing_store, 'receipt-keeper-landing-signups');
  assert.match(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'), /^\.cohdit\/signups\.csv$/m);
  setProbes(h, store(1, 2, LIVE_AT));
  const o = V(h, dir, ['open']);
  assert.equal(o.code, 0, 'open on a live page is its status');
  assert.match(o.out, /1 of 20 sign-ups/);
});

test('confirmation emails: on with a pass from Cohdit, kept as the page\'s secret; off says so and the page still goes live', () => {
  const h = home();
  const dir = agreed(h);
  drawn(h, dir);
  const on = V(h, dir, ['go'], null, { COHDIT_LANDING_PASS: 'lp_e30.' + 'a'.repeat(32) });
  assert.equal(on.code, 0, on.err);
  assert.equal(hintOf(on, 'mail'), 'on');
  assert.match(on.out, /Everyone who signs up gets an email confirming it, sent for Receipt Keeper from Cohdit's address\./);
  assert.doesNotMatch(on.out + on.err, /lp_e30/, 'the pass is never printed');
  const fn = fs.readFileSync(path.join(dir, 'landing', 'api', 'signup.js'), 'utf8');
  assert.match(fn, /process\.env\.LANDING_MAIL_PASS/);
  assert.match(fn, /the sign-up is saved whatever happens here/);
  const h2 = home();
  const dir2 = agreed(h2);
  drawn(h2, dir2);
  const off = V(h2, dir2, ['go']);
  assert.equal(off.code, 0, off.err);
  assert.equal(hintOf(off, 'mail'), 'unavailable');
  assert.match(off.out, /confirmation emails are off this time \(Cohdit could not be reached\)/);
});

test('the count: below the goal it says what to do next; at the goal the mock-up opens; emails stay local', () => {
  const h = home();
  const dir = agreed(h);
  live(h, dir);
  setProbes(h, store(3, 4, LIVE_AT));
  const few = V(h, dir, ['status'], null, { COHDIT_NOW: '2026-11-02T10:00:00Z' });
  assert.equal(few.code, 0, few.err);
  assert.equal(hintOf(few, 'next'), 'wait');
  assert.match(few.out, /3 of 20 sign-ups from 4 visits/);
  assert.match(few.out, /6 days left/);
  assert.match(few.out, /Too few people have seen it yet/);
  setProbes(h, store(2, 60, LIVE_AT));
  assert.match(V(h, dir, ['status'], null, { COHDIT_NOW: '2026-11-02T10:00:00Z' }).out, /not landing yet/);
  fs.mkdirSync(path.join(dir, '.cohdit', 'signups'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.cohdit', 'signups', 'a.json'), JSON.stringify({ email: 'sam@example.com', why: 'my shoebox of receipts', at: '2026-11-02T09:00:00Z' }));
  fs.writeFileSync(path.join(dir, '.cohdit', 'signups', 'b.json'), JSON.stringify({ email: 'x@example.com', why: '=HYPERLINK("http://evil")', at: '2026-11-02T08:00:00Z' }));
  setProbes(h, store(21, 70, LIVE_AT, 3));
  const met = V(h, dir, ['status'], null, { COHDIT_NOW: '2026-11-04T10:00:00Z' });
  assert.equal(hintOf(met, 'next'), 'mock');
  assert.match(met.out, /21 of 20 sign-ups/);
  assert.match(met.out, /^  > "my shoebox of receipts"$/m);
  assert.match(met.out, /That's the evidence: 21 people want this/);
  const csv = fs.readFileSync(path.join(dir, '.cohdit', 'signups.csv'), 'utf8');
  assert.match(csv, /sam@example\.com/);
  assert.match(csv, /"'=HYPERLINK\(""http:\/\/evil""\)"/, 'a formula from a stranger is kept as plain text');
  assert.equal(specOf(dir).validate.met.signups, 21);
  assert.equal(hintOf(run(h, ['mock', 'open', '--dir', dir]), 'next'), 'designer', 'the mock-up may be drawn now');
  const recs = events(dir).filter((r) => r.c === 'VALIDATE').map((r) => r.f.state);
  assert.deepEqual(recs, ['drawing', 'drawn', 'live', 'met']);
});

test('after a week below the goal: not before; then build anyway, recorded; or drop, which keeps it locked', () => {
  const h = home();
  const dir = agreed(h);
  live(h, dir);
  setProbes(h, store(6, 80, LIVE_AT));
  const early = V(h, dir, ['anyway'], null, { COHDIT_NOW: '2026-11-03T10:00:00Z' });
  assert.equal(early.code, 1);
  assert.equal(hintOf(early, 'hint'), 'too_soon');
  assert.match(early.out, /a choice for after Sunday 8 November/);
  const over = V(h, dir, ['status'], null, { COHDIT_NOW: '2026-11-09T10:00:00Z' });
  assert.equal(hintOf(over, 'next'), 'choose');
  assert.match(over.out, /"change the page"/); assert.match(over.out, /"build it anyway"/); assert.match(over.out, /"drop this idea"/);
  const drop = V(h, dir, ['drop'], null, { COHDIT_NOW: '2026-11-09T10:00:00Z' });
  assert.equal(drop.code, 0);
  assert.equal(hintOf(run(h, ['build', 'open', '--dir', dir]), 'hint'), 'validate_needed');
  const again = V(h, dir, ['again', '--note', 'aim it at landlords'], null, { COHDIT_NOW: '2026-11-09T11:00:00Z' });
  assert.equal(hintOf(again, 'next'), 'pitcher');
  const brief = fs.readFileSync(hintOf(again, 'brief'), 'utf8');
  assert.match(brief, /aim it at landlords/);
  assert.match(brief, /The last page had 6 sign-ups from 80 visits/);
  assert.equal(specOf(dir).validate.live, null, 'the week starts again when the new page is live');
  assert.equal(specOf(dir).validate.dropped, undefined);
  assert.equal(V(h, dir, ['go'], null, { COHDIT_NOW: '2026-11-09T12:00:00Z' }).code, 64, 'the new page is drawn before it goes live');
  assert.equal(V(h, dir, ['drawn', '--return', REPORT]).code, 0);
  const g = V(h, dir, ['go'], null, { COHDIT_NOW: '2026-11-09T12:00:00Z' });
  assert.equal(g.code, 0, g.err);
  assert.match(g.out, /by Monday 16 November/);
  const any = V(h, dir, ['anyway'], null, { COHDIT_NOW: '2026-11-17T10:00:00Z' });
  assert.equal(any.code, 0, any.err);
  assert.match(any.out, /Recorded: you chose to build with/);
  assert.ok(specOf(dir).validate.anyway);
  const decide = events(dir).filter((r) => r.c === 'DECIDE' && r.f.type === 'validate').map((r) => r.f.choice);
  assert.deepEqual(decide, ['live', 'drop', 'live', 'build_anyway']);
  assert.notEqual(hintOf(run(h, ['mock', 'open', '--dir', dir]), 'hint'), 'validate_needed');
});

test('an idea agreed before landing pages is never stopped for one', () => {
  const h = home();
  const dir = agreed(h);
  const spec = specOf(dir);
  delete spec.validate;
  fs.writeFileSync(path.join(dir, '.cohdit', 'spec.json'), JSON.stringify(spec));
  assert.equal(hintOf(run(h, ['mock', 'open', '--dir', dir]), 'next'), 'designer');
  const o = V(h, dir, ['open']);
  assert.equal(hintOf(o, 'next'), 'mock');
});

test('the hook holds the pitcher to landing/', () => {
  const projects = [];
  const at = (file) => hatch.denyDecision({ tool_name: 'Write', tool_input: { file_path: file }, agent_type: 'hatch:pitcher', cwd: '/x' }, projects, '/home', '/p/hatch.js');
  assert.equal(at('/x/landing/index.html'), null);
  assert.match(at('/x/app/page.tsx'), /the pitcher writes the landing page, under landing\//);
  assert.equal(at('/x/landing/look.css'), null);
  assert.match(at('/x/landing/api/signup.js'), /under landing\//, 'never the code that runs');
  assert.match(at('/x/landing/vercel.json'), /under landing\//);
});
