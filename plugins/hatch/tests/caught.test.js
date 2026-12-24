'use strict';
// caught.test.js — who catches each problem, and what the person's messages were missing (lib/caught.js). One run of
// one small idea from the first message to a failed try and a bug filed by hand writes every kind of record; none of
// them holds a word the person typed; a write that fails never stops the build; one command prints the four numbers.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const H = require('./harness');
const ct = require('../scripts/lib/caught');
const ml = require('../scripts/lib/ledger');

const ITEMS = [{ title: 'Letter grid', criteria: ['open it; you see all 26 letters, big'] }];
const GATES = { personal_details: false, payments: false, messaging: false, children: false, advice: false, uploads: false, user_content: false };
const OK = { code: 0, out: 'ok\n' };
// What the person types in this run. None of it may appear in any record or blob.
const TYPED = ['A letter game for my daughter Maya Okonkwo, write to maya.okonkwo@example.com', 'The big purple letters overlap on her iPad at 14 Wattle Street', 'tapped Q and saw a blank yellow square'];

function home() {
  const d = H.mkrepo();
  fs.writeFileSync(path.join(d, 'probes.json'), JSON.stringify({ 'gh --version': OK, 'gh auth status': { code: 1 } }));
  return { dir: d, env: { COHDIT_HOME: d, GIT_CONFIG_GLOBAL: path.join(d, 'gitconfig'), COHDIT_PROBES: path.join(d, 'probes.json'), COHDIT_FAKE_SCAFFOLD: '1', COHDIT_FAKE_E2E: '1' } };
}
let clock = 0;
const tick = () => '2026-11-01T10:' + String(Math.floor(++clock / 60)).padStart(2, '0') + ':' + String(clock % 60).padStart(2, '0') + 'Z';
const run = (h, args, input) => H.run('hatch.js', args, { env: Object.assign({ COHDIT_NOW: tick() }, h.env), input, cwd: h.dir });
const hintOf = (r, k) => { const m = new RegExp('^' + k + '=(.*)$', 'm').exec(r.err); return m ? m[1] : null; };
const B = (h, dir, args, input) => run(h, ['build'].concat(args, ['--dir', dir]), input);
const types = (h, dir, prompt) => H.run('usage.js', ['hook'], { cwd: dir, env: Object.assign({ COHDIT_NOW: tick() }, h.env), input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: 's1', cwd: dir, prompt }) });
const put = (dir, file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
const SPEC = 'import { test, expect } from "@playwright/test";\n// needs: app/grid.txt\ntest(' + JSON.stringify(ITEMS[0].criteria[0]) + ', async ({ page }) => {\n  await page.goto("/");\n  await expect(page.getByText("A")).toBeVisible();\n});\n';
const DONE = (extra) => JSON.stringify(Object.assign({ verdict: 'done', change: 'logic', criteria: [{ n: 1, met: true, ref: 'app/page.tsx:1' }], blocked: null, findings: [] }, extra || {}));
const PASS = '{"verdict":"pass","must_fix":[],"nits":0}';
const mine = (dir) => ct.all(dir).filter((r) => ['PROBLEM', 'PROBLEM_WHY', 'PROBLEM_END', 'ITEM_SUM', 'ESCAPE', 'MSG', 'MSG_AFTER'].includes(r.c));

test('one sentence, in general terms: a quote, a name, an address, a link or a long number is refused', () => {
  assert.equal(ct.sentence('Any signed-in person could open another person\'s booking.', ['Corner Cuts']), 'Any signed-in person could open another person\'s booking.');
  assert.equal(ct.sentence('  A stricter type\n on the amount.  '), 'A stricter type on the amount.');
  assert.equal(ct.sentence('She said "it ate my booking"'), null);
  assert.equal(ct.sentence('The person said \'it ate my booking\' twice'), null);
  assert.equal(ct.sentence('Write to maya@example.com'), null);
  assert.equal(ct.sentence('See https://example.com/x'), null);
  assert.equal(ct.sentence('Booking 48213 was lost'), null);
  assert.equal(ct.sentence('The file app/page.tsx is wrong'), null);
  assert.equal(ct.sentence('Corner Cuts customers saw each other\'s bookings', ['Corner Cuts']), null, 'the idea\'s own name');
  assert.equal(ct.sentence('x'.repeat(ct.SENTENCE_MAX + 1)), null);
  assert.equal(ct.sentence(''), null);
});

test('a pick that is not on its fixed list is left empty, never stored and never refused', () => {
  assert.deepEqual(ct.picks('PROBLEM', { kind: 'security', intro: 'Maya said so', written: 'vague', could: 'build', prevent: 'maybe', intro_item: 'ITEM-002' }, ['kind', 'intro', 'intro_item', 'written', 'could', 'prevent']),
    { kind: 'security', intro_item: 'ITEM-002', written: 'vague', could: 'build' });
  assert.deepEqual(ct.fromSet('risk', ['payments', 'her bank', 'children', 'payments']), ['payments', 'children']);
  assert.deepEqual(ct.fromSet('unsaid', 'who_sees'), []);
});

test('a full run of one small idea writes all four kinds of record, and none holds a word the person typed', () => {
  const h = home();
  // dream: the idea, typed; the skill reads it and passes picks only.
  const n = run(h, ['idea', 'new', 'Letters']);
  const dir = hintOf(n, 'dir');
  types(h, dir, TYPED[0]);
  let s = run(h, ['said', '--dir', dir, '--stage', 'dream', '--json', JSON.stringify({ type: 'idea', field: 'other', risk: ['children', 'personal', 'Maya'], unsaid: ['who_uses', 'on_failure'], contra: 'no', summary: TYPED[0] })]);
  assert.equal(hintOf(s, 'recorded'), '1', s.err);
  assert.equal(s.out, '', 'nothing for the person to read');
  assert.equal(run(h, ['idea', 'set', '--dir', dir, '--json', JSON.stringify({ items: ITEMS, gates: GATES })]).code, 0);
  assert.equal(run(h, ['idea', 'agree', '--dir', dir]).code, 0);
  H.mockSignedOff(dir);
  // build: the gate says no once (a tool), the reviewer finds one thing and a nit (an ai), then it lands.
  assert.equal(B(h, dir, ['open']).code, 0);
  B(h, dir, ['next']);
  put(dir, 'e2e/item-001.spec.ts', SPEC);
  assert.equal(B(h, dir, ['tested', 'ITEM-001', '--return', '{"verdict":"written","stand_ins":[]}']).code, 0);
  put(dir, 'app/page.tsx', 'export const a = 1;\n');
  assert.equal(B(h, dir, ['commit', '-m', 'too soon']).code, 1, 'the browser test fails: the file it needs is not there');
  put(dir, 'app/grid.txt', 'A\n');
  assert.equal(B(h, dir, ['commit', '-m', 'the grid']).code, 0);
  let r = B(h, dir, ['built', 'ITEM-001', '--return', DONE()]);
  assert.equal(hintOf(r, 'next'), 'review', r.err + r.out);
  const found = { verdict: 'fail', nits: 1, nit_kinds: ['looks'], must_fix: [{ n: 1, ref: 'app/page.tsx:1', text: 'check 1: only one letter shows',
    kind: 'behaviour', intro: 'build', intro_item: 'ITEM-001', written: 'yes', could: 'build', missing: 'no_test', prevent: 'yes',
    fault: 'A list showed its first entry only.', how: 'A fixed building block for lists that is tested with many entries.' }] };
  for (const a of hintOf(r, 'agents').split(',')) r = B(h, dir, ['checked', 'ITEM-001', '--agent', a, '--return', a === 'checker' ? JSON.stringify(found) : PASS]);
  assert.equal(hintOf(r, 'next'), 'maker', r.err + r.out);
  put(dir, 'app/page.tsx', 'export const a = 26;\n');
  assert.equal(B(h, dir, ['commit', '-m', 'all of them']).code, 0);
  r = B(h, dir, ['built', 'ITEM-001', '--return', DONE()]);
  for (const a of (hintOf(r, 'agents') || '').split(',').filter(Boolean)) r = B(h, dir, ['checked', 'ITEM-001', '--agent', a, '--return', PASS]);
  assert.match(r.out, /^Done: "Letter grid"\.$/m, r.err + r.out);
  B(h, dir, ['next']);
  assert.equal(B(h, dir, ['close']).code, 0);
  // try: the person says it did not work, in their words.
  const ts = run(h, ['try', 'start', '--dir', dir]);
  assert.equal(ts.code, 0, ts.err + ts.out);
  types(h, dir, TYPED[1]);
  run(h, ['said', '--dir', dir, '--stage', 'try', '--json', '{"type":"correction","field":"other","contra":"no"}']);
  const t = run(h, ['try', 'result', '1', 'fail', '--dir', dir, '--note', TYPED[1]]);
  assert.match(t.out, /^Didn't work: "Letter grid"/, t.err + t.out);
  // a bug filed by hand
  types(h, dir, TYPED[2]);
  run(h, ['said', '--dir', dir, '--json', '{"type":"bug"}']);
  assert.equal(run(h, ['report', 'add', '--dir', dir, '--json', JSON.stringify({ did: 'tapped Q', saw: TYPED[2] })]).code, 0);
  // the thing that failed its try is built again; the builder says where the mistake came from.
  const op = B(h, dir, ['open']); assert.equal(op.code, 0, op.err + op.out);
  const nx = B(h, dir, ['next']);
  assert.equal(hintOf(nx, 'item'), 'ITEM-001', nx.err + nx.out);
  if (hintOf(nx, 'next') === 'tester') put(dir, 'e2e/item-001.spec.ts', SPEC.replace('app/grid.txt', 'app/fixed.txt'));
  if (hintOf(nx, 'next') === 'tester') { const tt = B(h, dir, ['tested', 'ITEM-001', '--return', '{"verdict":"written","stand_ins":[]}']); assert.equal(tt.code, 0, 'tested: ' + tt.err + tt.out); }
  put(dir, 'app/page.tsx', 'export const a = 27;\n');
  put(dir, 'app/fixed.txt', 'A\n');
  const cm = B(h, dir, ['commit', '-m', 'no overlap']);
  assert.equal(cm.code, 0, 'commit: ' + cm.err + cm.out);
  r = B(h, dir, ['built', 'ITEM-001', '--return', DONE({ origin: { kind: 'not_wanted', intro: 'idea', written: 'vague', could: 'mock', missing: 'not_written', prevent: 'unsure', rule: 'no', catch: 'written_check',
    fault: 'Large text overlapped on a small screen.', how: 'She wrote to maya.okonkwo@example.com about it' } })]);
  for (const a of (hintOf(r, 'agents') || '').split(',').filter(Boolean)) r = B(h, dir, ['checked', 'ITEM-001', '--agent', a, '--return', PASS]);
  assert.match(r.out, /^Done: "Letter grid"\.$/m, r.err + r.out);
  B(h, dir, ['next']);
  B(h, dir, ['close']);

  const recs = mine(dir);
  const of = (c) => recs.filter((x) => x.c === c);
  for (const c of ['PROBLEM', 'PROBLEM_WHY', 'PROBLEM_END', 'ITEM_SUM', 'ESCAPE', 'MSG', 'MSG_AFTER']) assert.ok(of(c).length, 'a ' + c + ' record was written');
  // who caught what
  const by = (who) => of('PROBLEM').filter((p) => p.f.by === who);
  assert.equal(by('tool').length, 1);
  assert.deepEqual([by('tool')[0].f.src, by('tool')[0].f.stage, by('tool')[0].f.kind], ['browser_test', 'build', 'behaviour']);
  assert.equal(by('ai').length, 2, 'the must-fix and the nit');
  const must = by('ai').find((p) => p.f.sev === 'must');
  assert.deepEqual([must.f.src, must.f.kind, must.f.intro, must.f.intro_who, must.f.written, must.f.could, must.f.missing, must.f.prevent, must.f.prevent_who],
    ['checker', 'behaviour', 'build', 'ai', 'yes', 'build', 'no_test', 'yes', 'ai']);
  assert.equal(ml.readBlob(path.join(dir, '.cohdit'), must.f.blob, dir), 'Fault: A list showed its first entry only.\nPrevent: A fixed building block for lists that is tested with many entries.');
  assert.deepEqual(by('ai').find((p) => p.f.sev === 'nit').f, { stage: 'check', by: 'ai', src: 'checker', sev: 'nit', kind: 'looks' });
  assert.equal(by('person').length, 2, 'the failed try and the bug');
  const tried = by('person').find((p) => p.f.src === 'try'), bug = by('person').find((p) => p.f.src === 'bug');
  assert.equal(tried.i, 'ITEM-001');
  assert.equal(bug.i, 'ITEM-002', 'the bug is its own thing on the list');
  // how each ended
  const end = (id) => of('PROBLEM_END').filter((e) => e.f.of === id).pop().f;
  assert.equal(end(must.id).outcome, 'fixed');
  assert.equal(end(must.id).fix_rounds, 1);
  assert.equal(end(by('ai').find((p) => p.f.sev === 'nit').id).outcome, 'left');
  assert.equal(end(by('tool')[0].id).outcome, 'fixed');
  assert.equal(end(tried.id).outcome, 'fixed', 'fixed when the thing was built again');
  // the escapes: both found by a person after every check had passed
  assert.deepEqual([...new Set(of('ESCAPE').map((e) => e.f.of))].sort(), [tried.id, bug.id].sort());
  const esc = of('ESCAPE').filter((e) => e.f.of === tried.id);
  assert.ok(esc[0].f.passed.includes('gate') && esc[0].f.passed.includes('tests') && esc[0].f.passed.includes('checker'), String(esc[0].f.passed));
  assert.deepEqual([esc[1].f.rule, esc[1].f.rule_who, esc[1].f.catch], ['no', 'ai', 'written_check'], 'the tool-only replay, added as a new record');
  const why = of('PROBLEM_WHY').find((w) => w.f.of === tried.id).f;
  assert.deepEqual([why.kind, why.intro, why.written, why.could, why.missing, why.prevent], ['not_wanted', 'idea', 'vague', 'mock', 'not_written', 'unsure']);
  assert.equal(ml.readBlob(path.join(dir, '.cohdit'), why.blob, dir), 'Fault: Large text overlapped on a small screen.', 'the sentence with an address in it was left out');
  // the thing built
  const sum = of('ITEM_SUM')[0].f;
  assert.equal(sum.result, 'done');
  assert.equal(sum.n_rounds, 1);
  assert.ok(sum.files >= 2 && sum.added >= 2, JSON.stringify(sum));
  assert.ok(sum.checks.includes('checker:pass:1') && sum.checks.includes('gate:pass:0') && sum.checks.some((c) => /^tests:pass:\d+$/.test(c)), String(sum.checks));
  assert.ok(sum.checks.some((c) => /:skipped:/.test(c)), 'a lens that did not run is named, with why: ' + sum.checks);
  // the messages: length and picks, and the first one led to rework
  const msgs = of('MSG');
  assert.equal(msgs.length, 3);
  assert.deepEqual(msgs[0].f, { words: 11, stage: 'dream', type: 'idea', field: 'other', risk: ['children', 'personal'], unsaid: ['on_failure', 'who_uses'], contra: 'no', read: 1 });
  assert.deepEqual([msgs[1].f.type, msgs[1].f.stage, msgs[2].f.type], ['correction', 'try', 'bug']);
  assert.ok(of('MSG_AFTER').some((a) => a.f.of === msgs[0].id && (a.f.items || []).includes('ITEM-001')), 'the message that made the thing is known by id');
  assert.ok(of('MSG_AFTER').some((a) => a.f.of === msgs[0].id && a.f.rework === tried.id), 'and "not what was wanted" traces back to it');
  // nothing the person typed, anywhere in these records or the sentences they point at
  const text = recs.map((x) => JSON.stringify(x)).join('\n') + '\n' + recs.map((x) => x.f.blob).filter(Boolean).map((b) => ml.readBlob(path.join(dir, '.cohdit'), b, dir)).join('\n');
  for (const w of ['Maya', 'Okonkwo', 'example.com', 'Wattle', 'purple', 'iPad', 'yellow', 'tapped', 'daughter', 'Letters', 'Letter grid']) assert.ok(!text.includes(w), 'a record holds "' + w + '"');
  // the one command
  const p = run(h, ['problems', '--dir', dir]);
  assert.equal(p.out, [
    'caught by       tool 20% · ai 40% · person 40% · user 0%  (of 5 problems)',
    'escapes         2',
    'preventable     20%  (1 of 5 problems; 2 judged)',
    'led to rework   33%  (1 of 3 messages)'].join('\n'), p.err);
  assert.match(run(h, ['problems', '--dir', dir, '--records']).out, /"c":"ESCAPE"[\s\S]*\nblob [0-9a-f]{16}\nFault: /);
  // and the ledger still reads clean
  const lint = H.run('ledger.js', ['lint'], { cwd: dir, env: h.env });
  assert.doesNotMatch(lint.out, /PROBLEM|ITEM_SUM|ESCAPE|MSG/, lint.out);
});

test('a write that fails never stops the build, and is noted once', () => {
  const dir = H.mkrepo();
  assert.equal(ct.safe(dir, () => { throw new Error('disk full'); }, 'carried on'), 'carried on');
  assert.equal(ct.safe(dir, () => { throw new Error('again'); }), null);
  const log = fs.readFileSync(path.join(ml.spoolDir(dir), 'errors.log'), 'utf8');
  assert.equal(log.split('\n').filter(Boolean).length, 1);
  assert.match(log, /caught: recording failed, the build carried on: disk full/);
});

test('a message nobody described is still counted, by its length alone', () => {
  const h = home();
  const dir = hintOf(run(h, ['idea', 'new', 'Quiet']), 'dir');
  types(h, dir, 'one two three');
  types(h, dir, '/status');
  types(h, dir, 'four five');
  const s = run(h, ['said', '--dir', dir, '--json', '{"type":"question","field":"nonsense"}']);
  assert.equal(hintOf(s, 'recorded'), '2', 'the earlier one with its length, the last with its picks; a command is no message');
  assert.deepEqual(mine(dir).map((r) => r.f), [{ words: 3 }, { words: 2, type: 'question', read: 1 }]);
  const none = run(h, ['said', '--dir', path.join(h.dir, 'nowhere'), '--json', '{}']);
  assert.deepEqual([none.code, hintOf(none, 'recorded')], [0, '0'], 'no project: nothing recorded, nothing failed');
  assert.match(run(h, ['said', '--lists']).out, /^type: idea \| feature \|[\s\S]*\nrisk \(any that apply\): sign_in \| payments/);
});
