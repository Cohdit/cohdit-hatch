'use strict';
// person.test.js — the person's own time: the hooks record when a message was sent and when Claude stopped, never the
// words; the flush carries the lines into the project; the scorecard turns them into minutes, nudges and waiting.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const H = require('./harness');
const person = require('../scripts/lib/person');
const ml = require('../scripts/lib/ledger');

const hook = (cwd, at, payload) => H.run('usage.js', ['hook'], { cwd, env: { COHDIT_NOW: at }, input: JSON.stringify(Object.assign({ cwd }, payload)) });
const said = (cwd, at, prompt, session = 's1', extra = {}) => hook(cwd, at, Object.assign({ hook_event_name: 'UserPromptSubmit', session_id: session, prompt }, extra));
const stopped = (cwd, at, session = 's1') => hook(cwd, at, { hook_event_name: 'Stop', session_id: session });
const project = () => { const d = H.mkrepo(); fs.mkdirSync(path.join(d, '.cohdit')); return d; };
const D = (s) => ml.parseTs(s);

test('a nudge is told from a real message by its shape', () => {
  for (const p of ['continue', 'Continue.', ' keep building', 'build all', 'Okay, just move forward. Let\'s go.', 'what\'s left?', 'Anything left To build?',
    'fix the bugs', 'yes', 'done', 'Okay, is there anything left for you to build?', 'build 3', 'where are we up to', 'Sure let\'s do it']) {
    assert.equal(person.kindOf(p), 'nudge', p);
  }
  for (const p of ['continue the list onto a second page', 'the address field flickers', 'build a page that lists every tenant', 'yes but make the button blue',
    'What is left to fix before this can be published, and what works and what does not?']) {
    assert.equal(person.kindOf(p), 'other', p);
  }
  assert.equal(person.kindOf('[Image #3] the field is too small'), 'shown');
  assert.equal(person.kindOf('look at this', [{ type: 'image' }]), 'shown');
  assert.equal(person.kindOf('/hatch:try'), 'command');
  assert.equal(person.kindOf('<bash-input>ls</bash-input>'), 'command');
});

test('the hooks write one line a message and one a stop, without the words, and print nothing', () => {
  const repo = project();
  const r = said(repo, '2026-11-01T09:00:00Z', 'my secret idea is a shop for hats');
  assert.equal(r.code, 0);
  assert.equal(r.out, '', 'a UserPromptSubmit hook\'s output would be added to the conversation');
  stopped(repo, '2026-11-01T09:04:00Z');
  said(repo, '2026-11-01T09:06:00Z', 'continue');
  const file = person.spoolFile(repo);
  const text = fs.readFileSync(file, 'utf8');
  assert.doesNotMatch(text, /hats|secret|continue/, 'no words kept');
  assert.doesNotMatch(text, /"s1"/, 'the session is not named');
  const lines = H.lines(file).map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => l.k), ['said', 'stopped', 'said']);
  assert.equal(lines[0].n, 33);
  assert.equal(lines[2].kind, 'nudge');
});

test('outside a Hatch project nothing is written, and a bad payload never fails the session', () => {
  const repo = H.mkrepo();                                        // no .cohdit folder
  assert.equal(said(repo, '2026-11-01T09:00:00Z', 'hello').code, 0);
  assert.equal(fs.existsSync(path.join(repo, '.git', 'cohdit', person.FILE)), false);
  const r = H.run('usage.js', ['hook'], { cwd: H.tmpdir(), input: '{"hook_event_name":"UserPromptSubmit","prompt":"x","cwd":"/nowhere/at/all"}' });
  assert.equal(r.code, 0);
  assert.equal(r.out, '');
});

test('the flush carries the lines into the project, one file a computer, and counts none twice', () => {
  const repo = project();
  said(repo, '2026-11-01T09:00:00Z', 'an idea');
  stopped(repo, '2026-11-01T09:01:00Z');
  assert.equal(person.read(path.join(repo, '.cohdit'), person.spoolFile(repo)).length, 2, 'read before the flush');
  assert.equal(H.run('ledger.js', ['flush'], { cwd: repo }).code, 0);
  const kept = path.join(repo, '.cohdit', 'ledger', 'person', 'testhost.jsonl');
  assert.equal(H.lines(kept).length, 2);
  assert.equal(fs.existsSync(person.spoolFile(repo)), false, 'the spooled file is gone');
  fs.appendFileSync(person.spoolFile(repo), fs.readFileSync(kept, 'utf8'));       // the same lines again
  assert.equal(person.read(path.join(repo, '.cohdit'), person.spoolFile(repo)).length, 2);
});

test('the summary: attention is capped, waiting is whole, nudges are counted, commands are not', () => {
  const recs = [
    { k: 'said', ts: '2026-11-01T09:00:00Z', s: 'a', n: 40, kind: 'other', run: 'dream' },     // first in its session: 60 s
    { k: 'stopped', ts: '2026-11-01T09:02:00Z', s: 'a' },
    { k: 'said', ts: '2026-11-01T09:04:00Z', s: 'a', n: 30, kind: 'other', run: 'dream' },     // 120 s after the stop
    { k: 'stopped', ts: '2026-11-01T10:00:00Z', s: 'a' },
    { k: 'said', ts: '2026-11-01T13:00:00Z', s: 'a', n: 8, kind: 'nudge' },                    // waited 3 h; attention capped at 300 s
    { k: 'said', ts: '2026-11-01T13:00:30Z', s: 'a', n: 10, kind: 'command' },                 // not the person's words
    { k: 'said', ts: '2026-11-01T13:05:00Z', s: 'b', n: 20, kind: 'shown', run: 'try' },       // another session: 60 s
  ];
  const s = person.summary(recs, D('2026-11-01T00:00:00Z'), D('2026-11-02T00:00:00Z'), 2);
  assert.equal(s.messages, 4);
  assert.equal(s.nudges, 1);
  assert.equal(s.shown, 1);
  assert.equal(s.minutes, 9);                                     // 60 + 120 + 300 + 60 seconds
  assert.equal(s.minutes_per_done, 4.5);
  assert.equal(s.waited_h, 3);                                    // 2 minutes + 3 hours, to one place
  assert.equal(s.waited_median_h, 1.52);
  assert.deepEqual(s.by_run, { between: 5, dream: 3, try: 1 });
  assert.equal(s.worked_min, 58, 'two turns: 2 minutes and 56, each from a message to the stop that ended it');
  assert.equal(Math.round(s.own_share * 100), 87);
  assert.equal(person.summary(recs, D('2026-12-01T00:00:00Z'), D('2026-12-02T00:00:00Z'), 2), null, 'nothing in the window');
  assert.equal(person.summary(recs, D('2026-11-01T00:00:00Z'), D('2026-11-02T00:00:00Z'), 0).minutes_per_done, null);
});

test('the scorecard says the person\'s time at every level, and nothing when none was measured', () => {
  const repo = project();
  assert.doesNotMatch(H.run('render.js', ['score', '--cohdit', path.join(repo, '.cohdit'), '--level', 'tech', '--now', '2026-11-01T12:00:00Z']).out, /your time/i);
  said(repo, '2026-11-01T09:00:00Z', 'an idea about hats');
  stopped(repo, '2026-11-01T09:02:00Z');
  said(repo, '2026-11-01T11:02:00Z', 'continue');
  const R = (lvl, ...more) => H.run('render.js', ['score', '--cohdit', path.join(repo, '.cohdit'), '--level', lvl, '--now', '2026-11-01T12:00:00Z', ...more]).out;
  assert.match(R('tech'), /9 your time {14}6 min · 2 messages · nudges 1 \(50%; target 0\) · unattended 2 min \(25%\) · waited on you 2h \(median 2h\)/);
  assert.match(R('plain'), /Your time: about 6 minutes\. 1 of your 2 messages only kept it going\.\nHatch worked about 2 minutes on its own\./);
  assert.match(R('product'), /Your time: 6 min; 1 of 2 messages were nudges; waited on you 2 hours\. Hatch worked 2 minutes unattended \(25% of the time spent\)\./);
  assert.equal(JSON.parse(R('tech', '--json')).person.nudges, 1);
});

test('a build this session opened may not be left mid-run: the stop is refused, twice at most without progress', () => {
  const repo = project();
  const stop = (session = 's1') => stopped(repo, '2026-11-01T09:30:00Z', session);
  assert.equal(stop().out, '', 'no run: the stop goes through');
  ml.setActiveRun({ run: 'r1', started: '2026-11-01T09:00:00Z', skill: 'build', session: 's1', beat: '2026-11-01T09:10:00Z', open: { 'ITEM-001': {} }, picked: [] }, repo);
  const first = JSON.parse(stop().out);
  assert.equal(first.decision, 'block');
  assert.match(first.reason, /still open, with a thing part-built\. Do not end your turn here\./);
  assert.equal(JSON.parse(stop().out).decision, 'block', 'a second time');
  assert.equal(stop().out, '', 'the third in a row, with no call to the script between, goes through');
  assert.equal(H.lines(person.spoolFile(repo)).filter((l) => JSON.parse(l).k === 'stopped').length, 2, 'only the stops that went through are recorded');
  assert.equal(stop('other').out, '', 'another session is never held');
  const waiting = (tasks) => hook(repo, '2026-11-01T09:31:00Z', { hook_event_name: 'Stop', session_id: 's1', background_tasks: tasks });
  ml.setActiveRun(Object.assign(ml.activeRun(repo), { beat: '2026-11-01T09:15:00Z' }), repo);
  const before = H.lines(person.spoolFile(repo)).length;
  assert.equal(waiting([{ id: 'a1', status: 'running' }]).out, '', 'a helper is still at work: ending the turn to wait for it is not a stop');
  assert.equal(H.lines(person.spoolFile(repo)).length, before, 'and the person is not being waited on');
  assert.equal(JSON.parse(waiting([{ id: 'a1', status: 'completed' }]).out).decision, 'block', 'every helper has finished: the run must go on');

  ml.setActiveRun(Object.assign(ml.activeRun(repo), { beat: '2026-11-01T09:20:00Z' }), repo);   // the script was called: progress
  assert.equal(JSON.parse(stop().out).decision, 'block', 'the count starts again');
  ml.setActiveRun(Object.assign(ml.activeRun(repo), { beat: '2026-11-01T09:25:00Z', stop: 'cap' }), repo);
  assert.match(JSON.parse(stop().out).reason, /has stopped \(cap\) and is not closed\. Call `build close`/);
  ml.setActiveRun(Object.assign(ml.activeRun(repo), { beat: '2026-11-01T09:26:00Z', skill: 'try' }), repo);
  assert.equal(stop().out, '', 'only a build is held');
  ml.setActiveRun(Object.assign(ml.activeRun(repo), { beat: '2026-11-01T09:27:00Z', skill: 'build', stop: undefined }), repo);
  const off = H.run('usage.js', ['hook'], { cwd: repo, env: { COHDIT_NO_STOP_GUARD: '1' }, input: JSON.stringify({ hook_event_name: 'Stop', session_id: 's1', cwd: repo }) });
  assert.equal(off.out, '', 'the switch turns it off');
});
