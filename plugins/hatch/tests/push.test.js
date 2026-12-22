'use strict';
const test = require('node:test');
const assert = require('node:assert');
const pu = require('../scripts/lib/push');

const NOW = '2026-12-22T00:00:00Z';
const ago = (d) => new Date(Date.parse(NOW) - d * 86400000).toISOString();
const base = { shaped: 1, agreedAt: null, sharedAt: null, triedSince: 0, tried: 0, toTry: 0, left: 0, mockRound: 0, mockOpen: false, pageChanges: 0, pageDrawn: false };
const f = (o) => Object.assign({}, base, o);
const kind = (spec, facts) => (pu.push(spec, facts, NOW) || {}).kind;

test('nothing is said below every threshold', () => {
  assert.strictEqual(pu.push({ name: 'x', agreed: false }, f({ shaped: pu.SHAPE_ROUNDS - 1 }), NOW), null);
  assert.strictEqual(pu.push({ name: 'x', agreed: true }, f({ agreedAt: NOW, tried: 1, left: 4 }), NOW), null);
  assert.strictEqual(pu.push({}, f({}), NOW), null);
});

test('an idea shaped too long is pushed to its page', () => {
  const p = pu.push({ name: 'x', agreed: false }, f({ shaped: pu.SHAPE_ROUNDS }), NOW);
  assert.strictEqual(p.kind, 'shape');
  assert.match(p.line, /that's it/);
});

test('a page that is not live is pushed live', () => {
  const spec = { name: 'x', agreed: true, validate: { goal: 20, days: 7 } };
  assert.strictEqual(kind(spec, f({ agreedAt: NOW, pageDrawn: true, pageChanges: pu.PAGE_CHANGES })), 'page');
  assert.match(pu.push(spec, f({ agreedAt: ago(3) }), NOW).line, /make my landing page/);
  assert.strictEqual(pu.push(spec, f({ agreedAt: NOW, pageDrawn: true, pageChanges: 1 }), NOW), null);
});

test('a live page gets the day, the count and how many to send today', () => {
  const live = (o) => ({ name: 'x', agreed: true, validate: Object.assign({ goal: 20, days: 7, live: { at: ago(2), url: 'u' } }, o) });
  assert.match(pu.push(live({}), f({}), NOW).line, /no one has opened/);
  const p = pu.push(live({ count: 5, visits: 10 }), f({}), NOW);
  assert.match(p.line, /Day 3 of 7: 5 of 20\. You need 3 a day/);
  assert.match(pu.push(live({ count: 12, visits: 40 }), f({}), NOW).line, /Past halfway: 12 of 20/);
  assert.strictEqual(pu.push(live({ live: { at: ago(8), url: 'u' } }), f({}), NOW), null);          // the week is over
  assert.strictEqual(pu.push(live({ dropped: { at: NOW } }), f({}), NOW), null);
});

test('a mock-up redrawn too often is pushed to sign-off, with who is waiting', () => {
  const spec = { name: 'x', agreed: true, validate: { goal: 20, days: 7, met: { signups: 23 } } };
  const p = pu.push(spec, f({ mockOpen: true, mockRound: pu.MOCK_ROUNDS }), NOW);
  assert.strictEqual(p.kind, 'mock');
  assert.match(p.line, /23 people signed up and are waiting/);
  assert.strictEqual(pu.push(spec, f({ mockOpen: true, mockRound: pu.MOCK_ROUNDS - 1, agreedAt: NOW }), NOW), null);
});

test('built work nobody has used is pushed to a try, then to sharing', () => {
  const spec = { name: 'x', agreed: true };
  assert.strictEqual(kind(spec, f({ toTry: pu.TRY_AT })), 'try');
  assert.strictEqual(kind(spec, f({ tried: pu.SHARE_AT, left: 9 })), 'share');
  assert.strictEqual(kind(spec, f({ tried: 1 })), 'share');                                          // everything built and tried
  assert.strictEqual(kind(spec, f({ tried: 5, sharedAt: ago(1) })), undefined);
  assert.strictEqual(kind(spec, f({ sharedAt: ago(pu.QUIET_DAYS), triedSince: pu.SHARE_AT })), 'share');
  assert.strictEqual(kind(spec, f({ agreedAt: ago(4) })), 'build');
});

test('facts are counted from the ledger', () => {
  const recs = [
    { c: 'RUN_START', r: 'a', ts: ago(9), f: { skill: 'dream' } },
    { c: 'RUN_START', r: 'b', ts: ago(8), f: { skill: 'dream' } },
    { c: 'DECIDE', r: 'b', ts: ago(8), f: { type: 'scope', choice: 'agreed' } },
    { c: 'RUN_START', r: 'c', ts: ago(7), f: { skill: 'dream' } },
    { c: 'URL_SHARED', r: 'd', ts: ago(5), f: {} },
    { c: 'TRY_RESULT', r: 'e', ts: ago(1), f: { result: 'pass' } },
  ];
  const spec = { items: [{ id: 'A' }, { id: 'B' }, { id: 'C', device: true }] };
  const got = pu.facts(spec, recs, new Map([['A', 'tried'], ['B', 'done'], ['C', 'done']]), { mock_run: 'm', mock_round: 4 });
  assert.deepStrictEqual([got.shaped, got.tried, got.toTry, got.triedSince, got.mockRound, got.mockOpen], [2, 1, 1, 1, 4, true]);
  assert.strictEqual(got.agreedAt, ago(8));
});
