'use strict';
/**
 * mock.js — the mock-up: what the person will see, drawn before anything is built, and signed off.
 *
 * A designer agent draws every screen of the agreed idea as plain HTML in `mock/` (no framework, no build, no
 * network script), one shared look in `mock/look.css`, the person's own words and examples. Each thing's screen
 * carries `data-item="ITEM-NNN"`, so the script can tell that every thing is drawn and point the builder, the
 * tester and the reviewers at the screens of the one thing they work on. Until it is signed off, nothing is built.
 */
const fs = require('fs');
const path = require('path');

const DIR = 'mock';
const INDEX = 'index.html';
const LOOK = 'look.css';
const REASON_MAX = 400;
// How much a person reads in one piece. A mock-up over these is sent back before the person sees it: "too many words"
// and "too busy" were the corrections made most often, on every idea, round after round.
const WORDS = { head: 8, label: 3, block: 20, screen: 150 };
const WORD_ASKS = 3;                                               // redraws for words alone; then it is shown as it is
const RULES_FILE = 'look-rules.json';
const RULES_MAX = 40;
const RULE_MAX = 200;

class Invalid extends Error {}

function root(dir) { return path.join(dir, DIR); }
function exists(dir) { return fs.existsSync(path.join(root(dir), INDEX)); }

/** The screens on disk: every .html file under mock/, as project-relative paths, sorted. */
function screens(dir) {
  const out = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const n of fs.readdirSync(d).sort()) {
      const p = path.join(d, n);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.html?$/i.test(n)) out.push(path.relative(dir, p).split(path.sep).join('/'));
    }
  };
  walk(root(dir));
  return out;
}

/** Which screens show which thing, from the `data-item` marks in the files themselves. Map item -> [files]. */
function itemScreens(dir) {
  const map = new Map();
  for (const f of screens(dir)) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of text.matchAll(/data-item\s*=\s*["']\s*(ITEM-\d{3,})\s*["']/g)) {
      if (!map.has(m[1])) map.set(m[1], []);
      if (!map.get(m[1]).includes(f)) map.get(m[1]).push(f);
    }
  }
  return map;
}

/** The screens of one thing, or []. */
function screensFor(dir, item) {
  return (itemScreens(dir).get(item) || []);
}

/** What the script will not take in a mock: a network script, a framework build, a page that cannot open on its own. */
function lint(dir) {
  const problems = [];
  if (!exists(dir)) problems.push('there is no ' + DIR + '/' + INDEX + ': the screen the person opens first, linking to every other');
  if (!fs.existsSync(path.join(root(dir), LOOK))) problems.push('there is no ' + DIR + '/' + LOOK + ': the one look every screen shares');
  for (const f of screens(dir)) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    if (/<script[^>]+src\s*=\s*["']\s*(?:https?:)?\/\//i.test(text)) problems.push(f + ' loads a script from the network; the mock is plain HTML and opens with no connection');
    if (!/look\.css/.test(text)) problems.push(f + ' does not use ' + LOOK + ', so it would not share the one look');
    if (!/<meta[^>]+name\s*=\s*["']viewport["']/i.test(text)) problems.push(f + ' has no <meta name="viewport" content="width=device-width, initial-scale=1">, so a phone shows it shrunk to desktop width');
    for (const to of links(text, f)) if (!fs.existsSync(path.join(dir, to))) problems.push(f + ' links to ' + to + ', which is not drawn');
  }
  for (const f of unreached(dir)) problems.push(f + ' is reached only from a list or footer, not by using the app: link it from where the person would really come to it (a row, a button, a tab, a switch at the top for a first-time or something-wrong view)');
  return problems;
}

/** The screens one page links to, as project-relative paths. Only local .html links; a link outside the page's own
 *  <footer> when `navOnly`, so a list of screens at the bottom does not count as a way to get there. */
function links(text, from, navOnly) {
  const body = navOnly ? text.replace(/<footer\b[\s\S]*?<\/footer>/gi, '') : text;
  const out = new Set();
  for (const m of body.matchAll(/\bhref\s*=\s*["']([^"'#?:]+\.html?)(?:[#?][^"']*)?["']/gi)) {
    if (m[1].startsWith('/')) continue;
    out.add(path.posix.normalize(path.posix.join(path.posix.dirname(from), m[1])));
  }
  return [...out];
}

/** The screens no other screen links to by its own navigation: every one but index.html must be reached by use. */
function unreached(dir) {
  const all = screens(dir);
  const home = DIR + '/' + INDEX;
  const reached = new Set();
  for (const f of all) for (const to of links(fs.readFileSync(path.join(dir, f), 'utf8'), f, true)) if (to !== f) reached.add(to);
  return all.filter((f) => f !== home && !reached.has(f));
}

// --- how much each screen says -----------------------------------------------------------------

const KIND = { h1: 'head', h2: 'head', h3: 'head', h4: 'head', h5: 'head', h6: 'head', button: 'label', label: 'label', summary: 'label',
  p: 'block', li: 'block', dd: 'block', figcaption: 'block', blockquote: 'block' };
const KIND_WORD = { head: 'a heading', label: 'a button or label', block: 'a description' };
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

function wordsIn(text) { return String(text).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)); }
function plain(text) {
  return String(text).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&[a-z]+;|&#\d+;/gi, ' ').replace(/\s+/g, ' ').trim();
}

/** The pieces of text on one screen: [{kind, text, n, sample}], and the words outside samples. A piece is the text of
 *  the nearest heading, button, label or paragraph around it. `data-sample` on an element marks what a person of the
 *  app wrote or uploaded (a message, a note, a document): it is theirs to be long, so it is not held to a limit. */
function pieces(html) {
  const src = String(html).replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|template|svg)\b[\s\S]*?<\/\1\s*>/gi, '');
  const out = [];
  const stack = [];
  let loose = 0;
  const close = (el) => {
    if (!el.kind) return;
    const text = plain(el.text.join(' '));
    const n = wordsIn(text).length;
    // A button or label that holds other elements is a row or a card (an address, a choice with its blurb), not a
    // label: its words count towards the screen, not against the three a label may have.
    if (el.kind === 'label' && el.kids) { if (!el.sample) loose += n; return; }
    if (n) out.push({ kind: el.kind, text, n, sample: el.sample });
  };
  const re = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[3] !== undefined) {
      const owner = [...stack].reverse().find((e) => e.kind);
      const sample = stack.some((e) => e.sample) || stack.some((e) => e.hidden);
      if (owner) owner.text.push(m[3]);
      else if (!sample) loose += wordsIn(plain(m[3])).length;
      continue;
    }
    const tag = m[1].toLowerCase();
    if (m[0][1] === '/') {
      const at = stack.map((e) => e.tag).lastIndexOf(tag);
      if (at < 0) continue;
      for (const el of stack.splice(at).reverse()) close(el);
      continue;
    }
    if (VOID.has(tag) || /\/\s*$/.test(m[2])) continue;
    const inSample = stack.some((e) => e.sample);
    for (const e of stack) if (e.kind === 'label' && !['b', 'i', 'em', 'strong', 'u', 'kbd'].includes(tag)) e.kids = true;
    const inKind = stack.some((e) => e.kind);
    stack.push({ tag, kind: inKind ? null : (KIND[tag] || (/\brole\s*=\s*["']button["']/i.test(m[2]) ? 'label' : null)), text: [],
      sample: inSample || /\bdata-sample\b/i.test(m[2]), hidden: /\bhidden\b|aria-hidden\s*=\s*["']true["']/i.test(m[2]) });
  }
  for (const el of stack.reverse()) close(el);
  const counted = out.filter((x) => !x.sample).reduce((a, x) => a + x.n, 0) + loose;
  return { pieces: out, words: counted };
}

/** Where a mock-up says too much, in words a designer can act on: [] when every screen is within the limits. Words
 *  the person wrote in a check are theirs and never counted against a piece: a button they named reads as they named
 *  it, however long. */
function wordy(dir, spec) {
  const theirs = (spec.items || []).flatMap((i) => i.criteria || []).join(' \n ').toLowerCase().replace(/\s+/g, ' ');
  const out = [];
  for (const f of screens(dir)) {
    const got = pieces(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const x of got.pieces) {
      if (x.sample || x.n <= WORDS[x.kind]) continue;
      if (theirs.includes(x.text.toLowerCase())) continue;
      out.push(f + ': ' + KIND_WORD[x.kind] + ' is ' + x.n + ' words ("' + wordsIn(x.text).slice(0, 6).join(' ') + '…"); the most is ' + WORDS[x.kind]);
    }
    if (got.words > WORDS.screen) out.push(f + ': the screen holds ' + got.words + ' words; the most is ' + WORDS.screen + '. Say less, or move the second idea to a screen of its own');
  }
  return out;
}

// --- what this person has already corrected, on any idea -------------------------------------------

function rulesPath(home) { return path.join(home, RULES_FILE); }

/** The standing rules: what the person said once about how every screen should look or read. [{text, ts, from}] */
function rules(home) {
  try {
    const r = JSON.parse(fs.readFileSync(rulesPath(home), 'utf8'));
    return Array.isArray(r.rules) ? r.rules.filter((x) => x && typeof x.text === 'string' && x.text.trim()) : [];
  } catch (e) { return []; }
}

const ruleKey = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Keep one more rule. The same rule said again is not kept twice; the oldest go when there are too many. */
function addRule(home, text, from, now) {
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, RULE_MAX);
  if (!t) throw new Invalid('a rule needs words');
  const all = rules(home);
  if (all.some((r) => ruleKey(r.text) === ruleKey(t))) return { added: false, rules: all };
  all.push({ text: t, ts: now, from: from || null });
  const kept = all.slice(-RULES_MAX);
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(rulesPath(home), JSON.stringify({ v: 1, rules: kept }, null, 2) + '\n');
  return { added: true, rules: kept };
}

/** Drop rule number n (1-based, as listed). Returns the rule dropped, or null. */
function dropRule(home, n) {
  const all = rules(home);
  if (!Number.isInteger(n) || n < 1 || n > all.length) return null;
  const [gone] = all.splice(n - 1, 1);
  fs.writeFileSync(rulesPath(home), JSON.stringify({ v: 1, rules: all }, null, 2) + '\n');
  return gone;
}

/** The section every brief that draws or builds a screen carries. '' when there are no rules. */
function rulesSection(home) {
  const all = rules(home);
  if (!all.length) return '';
  return ['## What this person has already corrected', 'They said each of these once, about an earlier screen or an earlier idea. Every screen you make keeps every one of them; before you return, go down this list against each screen.']
    .concat(all.map((r) => '- ' + r.text)).join('\n');
}

/** The designer's report. Throws Invalid. */
function designerReturn(text) {
  let t = String(text || '').trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(t);
  if (fence) t = fence[1].trim();
  let r;
  try { r = JSON.parse(t); } catch (e) { throw new Invalid('the report is not one JSON block: ' + e.message); }
  if (!r || typeof r !== 'object' || r.verdict !== 'drawn') throw new Invalid('verdict must be drawn');
  const look = typeof r.look === 'string' ? r.look.trim().slice(0, REASON_MAX) : '';
  if (!look) throw new Invalid('look needs one sentence: the look you chose and why it suits this idea');
  return { verdict: 'drawn', look };
}

/** The things this drawing is for: on a first mock-up every thing; once one is signed off, only the things a later
 *  change sent to be drawn (`mock: 'needed'`). */
function pending(spec) {
  const items = (spec.items || []).filter((i) => !i.device);
  return spec.mock && spec.mock.agreed ? items.filter((i) => i.mock === 'needed') : items;
}

/** Everything wrong with the mock as drawn, against the things it is for: [] when it can be shown. */
function problems(dir, spec) {
  const out = lint(dir);
  const map = itemScreens(dir);
  const missing = pending(spec).filter((i) => !map.has(i.id)).map((i) => i.id + ' ' + i.title);
  if (missing.length) out.push('no screen is marked data-item for: ' + missing.join('; '));
  return out;
}

/** The designer's brief: the whole agreed idea, what to draw, the rules the script holds it to, and the person's
 *  changes when this is a redraw. */
function brief(dir, spec, notes, earlier, home, wordyNow) {
  const out = ['# Draw the mock-up of "' + spec.name + '"', '', 'Folder: ' + dir, '',
    'The idea is agreed. Before anything is built, the person sees it: every screen, as it will look and read, drawn by you as plain HTML they click through in their own browser. Nothing is built until they sign it off, and then every builder builds to it. So this is the first time they see their idea, and the picture everyone works from.', ''];
  out.push('## The idea', spec.name + (spec.for ? ' — for ' + spec.for : '') + (spec.anchor ? '. Worked: ' + spec.anchor : '') + '.');
  if (spec.pitch) out.push(spec.pitch);
  out.push(spec.memory ? 'It remembers things between visits.' : 'It remembers nothing between visits.');
  out.push('', '## The things it is made of, and how the person will check each');
  for (const i of spec.items || []) {
    out.push('- ' + i.id + ' ' + i.title + (i.device ? ' (checked on a device; draw nothing for it)' : ''));
    for (const c of i.criteria || []) out.push('  - ' + c);
  }
  if ((spec.out || []).length) {
    out.push('', '## Not in the first version (draw none of it)');
    for (const o of spec.out) out.push('- ' + o);
  }
  if (notes && notes.length) {
    out.push('', '## What the person asked you to change', 'They have seen the mock-up. Change what they asked, in their words below, and leave the rest as it was.');
    for (const n of notes) out.push('- ' + n);
  }
  if (wordyNow && wordyNow.length) {
    out.push('', '## Say less', 'The mock-up you drew says too much, and it was not shown to the person. Cut these, and change nothing else:');
    for (const w of wordyNow.slice(0, 30)) out.push('- ' + w);
  }
  const standing = home ? rulesSection(home) : '';
  if (standing) out.push('', standing);
  const later = spec.mock && spec.mock.agreed;
  const fresh = pending(spec);
  if (later) {
    out.push('', '## What to draw this time', 'The person signed off the mock-up before, and has since asked for something big enough to see first. Draw only these new things into it:');
    for (const i of fresh) out.push('- ' + i.id + ' ' + i.title);
    out.push(exists(dir)
      ? 'Keep every signed-off screen as it is, except where a new thing joins it (a link, a new section). Use the same look.css; add to it only what the new things need.'
      : 'This app was built before mock-ups existed, so there is no mock-up yet: take the look from the app\'s own styles and pages, and draw the new things as they will sit in it, with `' + DIR + '/' + INDEX + '` leading to them.');
  }
  if (spec.look_from) out.push('', '## The look they already have', 'The person already has a look this must match: ' + spec.look_from + '. Open it before you draw anything and take its colours, type and logo (copied into `' + DIR + '/`, at the size it has there). Choose a look of your own only where it has none.');
  if (earlier) out.push('', 'Your earlier look: ' + earlier);
  out.push('', '## What you draw', 'Everything under `' + DIR + '/`, and nothing anywhere else.',
    '- `' + DIR + '/' + INDEX + '`: the app\'s own first screen, as the person will see it. Every other screen is reached the way they will really reach it (a row, a button, a tab), never from a list of screens; a first-time or something-wrong view is a small switch at the top of the screen it belongs to.',
    '- `' + DIR + '/' + LOOK + '`: the one look. Colours, type, spacing and the shared pieces (buttons, fields, lists, messages) as CSS custom properties and classes. Every screen links it and adds no look of its own.',
    '- One `.html` file per screen. A thing\'s screen marks the part that shows it with `data-item="ITEM-NNN"`; a screen may show several things, and every thing above that is not a device check is marked somewhere.',
    '- High fidelity: what it will really look like, not a sketch. Real content taken from the checks\' own examples (their names, numbers and dates), each thing shown as the person will see it once it has done its job, and where it matters the first-time screen (nothing yet) and the something-wrong one.',
    '- Words: a button, field, heading or message the person named in a check reads exactly as they wrote it ("press Add part" is a button that says Add part). Those words become the app\'s and the browser tests\'.',
    '- It works at phone width and at desktop width: every screen has the viewport line, nothing scrolls sideways on a phone, and a wide table becomes stacked rows there.',
    '- Plain HTML and CSS. A small script inside the page only to show what happens on a click (a dialog opening, a row appearing). No framework, no build step, no script from the network; a font from Google Fonts is fine.',
    '- Draw only what the checks above describe, plus what joins them (navigation, a header). Nothing the person did not ask for.',
    '- Few words. A heading: ' + WORDS.head + ' words at most. A button or a label: ' + WORDS.label + '. A description, a paragraph or a list line: ' + WORDS.block + '. A whole screen: ' + WORDS.screen + '. One idea a screen; a second idea is a second screen. Words the person wrote in a check stay as they wrote them and are not counted. What a person of the app wrote or uploaded (a message, a note, a document) is marked `data-sample` on its element and is not counted either; nothing of yours carries that mark. The script counts, and a mock-up over the limits is sent back to you before the person sees it.',
    '', 'The script reads the folder and refuses a mock that misses a thing, loads a script from the network, has a screen without the shared look or the viewport line, links to a screen not drawn, or has a screen reached only from a list.');
  out.push('', '## Return', 'Your final message is exactly one fenced JSON block, nothing else:', '```json',
    '{"verdict":"drawn","look":"one sentence the person will read: the look you chose and why it suits this idea"}', '```');
  return out.join('\n') + '\n';
}

/** The section a builder's brief carries for one thing. '' when the project has no mock. */
function makerSection(dir, item) {
  if (!exists(dir)) return '';
  const mine = screensFor(dir, item);
  const out = ['## The signed-off mock-up',
    'The person signed off `' + DIR + '/` as what they will see. It is plain HTML, not the app: never link, import or copy its files into the app.'];
  if (mine.length) {
    out.push('This thing is drawn in ' + mine.map((f) => '`' + f + '`').join(', ') + ' (the part marked `data-item="' + item + '"`). Build it to look and read like that: the same layout, the same words on buttons, fields and headings, the same messages.');
  } else {
    out.push('No screen of the mock-up shows this thing: follow the look and the words of the screens around it.');
  }
  out.push('Take colours, type and spacing from `' + DIR + '/' + LOOK + '` into the app\'s own styles, so every page shares the look. Where the mock-up and a check disagree, the check wins: say so in `findings`.');
  return out.join('\n');
}

/** For the tester: where the words for names come from. '' when there is no screen for the thing. */
function testerSection(dir, item) {
  const mine = exists(dir) ? screensFor(dir, item) : [];
  if (!mine.length) return '';
  return ['## The signed-off mock-up', 'The person signed off a mock-up of this thing: ' + mine.map((f) => '`' + f + '`').join(', ') + ' (the part marked `data-item="' + item + '"`). The builder builds to it, so find buttons, fields and headings by the words it shows. Test the checks, not the picture: never assert a colour, a size or a layout.'].join('\n');
}

/** For the reviewers, after the diff. */
function reviewSection(dir, item) {
  const mine = exists(dir) ? screensFor(dir, item) : [];
  if (!mine.length) return '';
  return '\n\n# The signed-off mock-up of this thing: ' + mine.join(', ') + ' (the part marked data-item="' + item + '"), with the shared look in ' + DIR + '/' + LOOK + '.\n# The person agreed to it before the build. A page that departs from it in look or words, where no check asked for that, is a must-fix.\n';
}

module.exports = { WORDS, WORD_ASKS, pieces, wordy, rules, addRule, dropRule, rulesSection, DIR, INDEX, LOOK, Invalid, root, exists, screens, itemScreens, screensFor, lint, links, unreached, pending, problems, designerReturn, brief, makerSection, testerSection, reviewSection };
