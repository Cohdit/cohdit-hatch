'use strict';
/**
 * push.js — the one line that moves a person toward real users.
 *
 * Shaping, redrawing and building are the comfortable part; nobody outside has seen any of it. Past a threshold at
 * each stage the script says so, with the person's own numbers and the sentence to say next. One line, the first
 * rule that fits, or none. Pure: the caller passes the idea, the ledger's records and what this computer knows.
 */
const va = require('./validate');

const SHAPE_ROUNDS = 5;      // sittings on an idea before it is agreed
const PAGE_CHANGES = 2;      // changes to a landing page that is not live
const AGREED_DAYS = 2;       // days an agreed idea waits with no page live
const MOCK_ROUNDS = 3;       // drawings of a mock-up that is not signed off
const TRY_AT = 5;            // things built that the person has not tried
const SHARE_AT = 3;          // things that passed a try with nothing live
const QUIET_DAYS = 7;        // days live since the last share with newer work unseen
const ASK_PER_SIGNUP = 5;    // people to send the link to for one sign-up, until the page has its own rate

const n = (x, one, many) => x + ' ' + (x === 1 ? one : many || one + 's');
const days = (from, now) => Math.floor((Date.parse(now) - Date.parse(from)) / va.DAY_MS);

/** What the ledger says about this idea. `status` is the item status map. */
function facts(spec, recs, status, local) {
  let shaped = 0, agreedAt = null, sharedAt = null;
  const runSkill = new Map();
  for (const r of recs) {
    if (r.c === 'RUN_START') { runSkill.set(r.r, r.f.skill); if (r.f.skill === 'dream' && !agreedAt) shaped++; }
    if (r.c === 'DECIDE' && r.f.type === 'scope' && r.f.choice === 'agreed' && !agreedAt) agreedAt = r.ts;
    if (r.c === 'URL_SHARED') sharedAt = r.ts;
  }
  const items = (spec.items || []).filter((i) => !i.device);
  const st = (s) => items.filter((i) => status.get(i.id) === s).length;
  const triedSince = sharedAt ? recs.filter((r) => r.c === 'TRY_RESULT' && r.f.result === 'pass' && r.ts > sharedAt).length : 0;
  return {
    shaped, agreedAt, sharedAt, triedSince,
    tried: st('tried'), toTry: st('done'), left: st('queued') + st('building'),
    mockRound: (local && local.mock_round) || 0, mockOpen: !!(local && local.mock_run && !local.mock_done),
    pageChanges: ((local && local.validate_notes) || []).length, pageDrawn: !!(local && local.validate_drawn),
  };
}

/** { kind, line } or null. */
function push(spec, f, now) {
  if (!spec || !spec.name || spec.refused) return null;
  const v = spec.validate;
  if (!spec.agreed) {
    if (f.shaped >= SHAPE_ROUNDS && !f.agreedAt && spec.mine) return { kind: 'shape', line: 'Sitting ' + f.shaped + ' on this idea and you have not used any of it. Say "that\'s it" and I start building.' };
    if (f.shaped >= SHAPE_ROUNDS && !f.agreedAt) return { kind: 'shape', line: 'Sitting ' + f.shaped + ' on this idea, and nobody outside has seen it. More shaping won\'t tell you if people want it; a page will. Say "that\'s it".' };
    return null;
  }
  if (v && v.dropped) return null;
  if (va.locked(spec)) {
    const goal = v.goal || va.GOAL;
    if (!v.live) {
      if (f.pageDrawn && f.pageChanges >= PAGE_CHANGES) return { kind: 'page', line: n(f.pageChanges, 'change') + ' to a page no one has read. It is good enough to learn from. Say "put it live".' };
      const waited = f.agreedAt ? days(f.agreedAt, now) : 0;
      if (waited >= AGREED_DAYS) return { kind: 'page', line: 'Agreed ' + n(waited, 'day') + ' ago and still unseen. Say "' + (f.pageDrawn ? 'put it live' : 'make my landing page') + '" today.' };
      return null;
    }
    const w = va.windowOf(v.live.at, v.days, now);
    if (w.over) return null;                                      // the week's three choices are already on the screen
    const got = v.count || 0, need = goal - got;
    const perDay = Math.ceil(need / Math.max(1, w.left));
    const rate = (v.visits || 0) >= 15 && got ? Math.max(1, Math.round(v.visits / got)) : ASK_PER_SIGNUP;
    const send = Math.min(50, perDay * rate);
    const day = Math.min(v.days || va.DAYS, (v.days || va.DAYS) - w.left + 1);
    if (!(v.visits || 0)) return { kind: 'send', line: 'Day ' + day + ' and no one has opened your page. Nothing else matters until they do. Send the link to ' + send + ' people today.' };
    if (got * 2 >= goal) return { kind: 'send', line: 'Past halfway: ' + got + ' of ' + goal + ' with ' + n(w.left, 'day') + ' left. Do again what worked. ' + n(need, 'more sign-up') + ' and I start drawing.' };
    return { kind: 'send', line: 'Day ' + day + ' of ' + (v.days || va.DAYS) + ': ' + got + ' of ' + goal + '. You need ' + perDay + ' a day from here. Send the link to ' + send + ' people today.' };
  }
  const waiting = v && v.met ? v.met.signups : 0;
  if (f.mockOpen && f.mockRound >= MOCK_ROUNDS) {
    return { kind: 'mock', line: 'Drawing ' + f.mockRound + ' of the mock-up. ' + (waiting ? n(waiting, 'person', 'people') + ' signed up and ' + (waiting === 1 ? 'is' : 'are') + ' waiting.' : 'No one outside has seen it.') + ' The rest can change in the real thing. Say "that\'s it".' };
  }
  const who = waiting ? 'the ' + waiting + ' who signed up' : 'one person who has the problem';
  if (spec.local) {                                              // nothing to put online: the push is to use it
    if (f.toTry >= TRY_AT) return { kind: 'try', line: n(f.toTry, 'thing') + ' built and you have not used one. Building more won\'t change that. Say "let me try it".' };
    const waitedHere = f.agreedAt ? days(f.agreedAt, now) : 0;
    if (!(f.tried + f.toTry) && waitedHere >= AGREED_DAYS) return { kind: 'build', line: 'Agreed ' + n(waitedHere, 'day') + ' ago, and nothing exists yet. Say "build it".' };
    return null;
  }
  if (!f.sharedAt && f.tried && (f.tried >= SHARE_AT || !(f.left + f.toTry))) {
    return { kind: 'share', line: n(f.tried, 'thing') + ' work' + (f.tried === 1 ? 's' : '') + ' and only you have used ' + (f.tried === 1 ? 'it' : 'them') + '. Say "share it", then send the link to ' + who + ' today.' };
  }
  if (!f.sharedAt && f.toTry >= TRY_AT) {
    return { kind: 'try', line: n(f.toTry, 'thing') + ' built and not one person has used ' + (f.tried ? 'most of them' : 'any') + ', you included. Building more won\'t change that. Say "let me try it".' };
  }
  const idle = f.agreedAt ? days(f.agreedAt, now) : 0;
  if (!f.sharedAt && !f.mockOpen && !(f.tried + f.toTry) && idle >= AGREED_DAYS) {
    return { kind: 'build', line: 'Agreed ' + n(idle, 'day') + ' ago, and nothing exists yet. Say "build it".' };
  }
  if (f.sharedAt && f.triedSince >= SHARE_AT && days(f.sharedAt, now) >= QUIET_DAYS) {
    return { kind: 'share', line: n(f.triedSince, 'new thing') + ' since you last shared, ' + n(days(f.sharedAt, now), 'day') + ' ago. People are using the old one. Say "share it".' };
  }
  return null;
}

module.exports = { TRY_AT, SHAPE_ROUNDS, PAGE_CHANGES, AGREED_DAYS, MOCK_ROUNDS, SHARE_AT, QUIET_DAYS, facts, push };
