'use strict';
/**
 * validate.js — before anything is drawn or built, strangers say whether they want it.
 *
 * A pitcher agent writes one landing page for the agreed idea under `landing/` (plain HTML and CSS, its own look,
 * Cohdit's cartoon look by default). The script adds what makes it count: a sign-up function that saves each email to
 * a private store in the person's own hosting, and a small client script that sends the form and counts a visit once
 * per browser. The page goes live as its own project (`<name>-landing`). Building is locked until GOAL people have
 * signed up within DAYS of it going live; after a week below, the person rewrites the pitch (the week starts again),
 * builds anyway (recorded for good), or drops the idea.
 *
 * Nothing here talks to the network: the caller passes the publishing tool's runner (lib/share.js vc).
 */
const fs = require('fs');
const path = require('path');

const DIR = 'landing';
const INDEX = 'index.html';
const LOOK = 'look.css';
const CLIENT = 'signup.js';
const GOAL = 20;
const DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const SIGNUP_PREFIX = 'signups/';
const VISIT_PREFIX = 'visits/';
const REASON_MAX = 400;
const GENERATED = [CLIENT, 'api/signup.js', 'package.json', '.gitignore', '.vercelignore'];

class Invalid extends Error {}

function root(dir) { return path.join(dir, DIR); }
function exists(dir) { return fs.existsSync(path.join(root(dir), INDEX)); }
function url(dir) { return 'file://' + path.join(root(dir), INDEX).split(path.sep).join('/'); }

/** The pages the pitcher wrote: .html files under landing/, project-relative. */
function pages(dir) {
  const out = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const n of fs.readdirSync(d).sort()) {
      const p = path.join(d, n);
      if (n === 'node_modules' || n === '.vercel') continue;
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.html?$/i.test(n)) out.push(path.relative(dir, p).split(path.sep).join('/'));
    }
  };
  walk(root(dir));
  return out;
}

/** What the script will not put live. [] when the page can go up. */
function lint(dir) {
  const problems = [];
  if (!exists(dir)) return ['there is no ' + DIR + '/' + INDEX + ': the one page people land on'];
  if (!fs.existsSync(path.join(root(dir), LOOK))) problems.push('there is no ' + DIR + '/' + LOOK + ': the page\'s look');
  const text = fs.readFileSync(path.join(root(dir), INDEX), 'utf8');
  if (!/<meta[^>]+name\s*=\s*["']viewport["']/i.test(text)) problems.push(INDEX + ' has no <meta name="viewport" content="width=device-width, initial-scale=1">; most people will open the link on a phone');
  if (!/<title>[^<]{3,}<\/title>/i.test(text)) problems.push(INDEX + ' has no <title>: it is what a shared link shows');
  if (!/<meta[^>]+property\s*=\s*["']og:title["']/i.test(text) || !/<meta[^>]+property\s*=\s*["']og:description["']/i.test(text)) problems.push(INDEX + ' needs og:title and og:description meta tags, so the link looks right when it is pasted into a message');
  if (/<script[^>]+src\s*=\s*["']\s*(?:https?:)?\/\//i.test(text)) problems.push(INDEX + ' loads a script from the network; only ' + CLIENT + ' and scripts inside the page are allowed');
  if (!new RegExp('<script[^>]+src\\s*=\\s*["\']\\.?/?' + CLIENT.replace('.', '\\.') + '["\']', 'i').test(text)) problems.push(INDEX + ' does not load <script src="' + CLIENT + '" defer></script>, so the sign-up would never be sent');
  const forms = [...text.matchAll(/<form\b[^>]*\bdata-signup\b[^>]*>([\s\S]*?)<\/form>/gi)];
  if (!forms.length) problems.push(INDEX + ' has no <form data-signup>: the sign-up is what this page is for');
  for (const f of forms) {
    if (!/<input\b[^>]*type\s*=\s*["']email["'][^>]*name\s*=\s*["']email["']|<input\b[^>]*name\s*=\s*["']email["'][^>]*type\s*=\s*["']email["']/i.test(f[1])) problems.push('a <form data-signup> has no <input type="email" name="email">');
    if (!/<button\b|<input\b[^>]*type\s*=\s*["']submit["']/i.test(f[1])) problems.push('a <form data-signup> has no button to send it');
  }
  if (!/\bdata-thanks\b/i.test(text)) problems.push(INDEX + ' has no element marked data-thanks: what someone sees once they have signed up (hidden until then)');
  if (!/\bdata-privacy\b/i.test(text)) problems.push(INDEX + ' has no element marked data-privacy: one line beside the form saying the email is only used to tell them when it is ready');
  for (const f of GENERATED) if (!f.startsWith('.') && fs.existsSync(path.join(root(dir), f)) && !isOurs(dir, f)) problems.push(DIR + '/' + f + ' is the script\'s own file; leave it out');
  for (const f of files(dir)) if (!GENERATED.includes(f) && !STATIC.test(f)) problems.push(DIR + '/' + f + ' is not a page, a style, a picture or a font; the page is static and only the script writes code that runs');
  return problems;
}

const MARK = 'Written by Hatch';
// What the pitcher may leave under landing/: nothing that runs on the server goes live unless the script wrote it.
const STATIC = /^(?!api\/)[\w./-]+\.(?:html?|css|svg|png|jpe?g|gif|webp|ico|avif|woff2?|txt)$/i;

/** Every file under landing/, landing-relative with forward slashes (the tool's own folders left out). */
function files(dir) {
  const out = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const n of fs.readdirSync(d).sort()) {
      if (n === 'node_modules' || n === '.vercel' || /^\.env/.test(n)) continue;   // the publishing tool's own
      const p = path.join(d, n);
      if (fs.statSync(p).isDirectory()) walk(p);
      else out.push(path.relative(root(dir), p).split(path.sep).join('/'));
    }
  };
  walk(root(dir));
  return out;
}
function isOurs(dir, f) {
  try { return fs.readFileSync(path.join(root(dir), f), 'utf8').includes(MARK); } catch (e) { return false; }
}

/** The pitcher's report. Throws Invalid. */
function pitcherReturn(text) {
  let t = String(text || '').trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(t);
  if (fence) t = fence[1].trim();
  let r;
  try { r = JSON.parse(t); } catch (e) { throw new Invalid('the report is not one JSON block: ' + e.message); }
  if (!r || typeof r !== 'object' || r.verdict !== 'drawn') throw new Invalid('verdict must be drawn');
  const field = (k) => (typeof r[k] === 'string' ? r[k].replace(/\s+/g, ' ').trim().slice(0, REASON_MAX) : '');
  const out = { verdict: 'drawn', headline: field('headline'), look: field('look'), who: field('who') };
  if (!out.headline) throw new Invalid('headline needs the page\'s headline, word for word');
  if (!out.look) throw new Invalid('look needs one sentence: the look you chose and why it suits these people');
  if (!out.who) throw new Invalid('who needs one sentence: exactly who the person should send the link to');
  return out;
}

/** The pitcher's brief. */
function brief(dir, spec, notes, earlier) {
  const v = spec.validate || {};
  const out = ['# Write the landing page for "' + spec.name + '"', '', 'Folder: ' + dir, '',
    'The idea is agreed, and nothing is built yet. Before it is, the person puts one page in front of real people and asks them to sign up. Only when ' + (v.goal || GOAL) + ' people sign up within ' + (v.days || DAYS) + ' days does building start. Your page is the whole test: if it is vague, a good idea dies; if it oversells, a bad one gets built.', ''];
  out.push('## The idea, in the person\'s words', spec.name + (spec.for ? ' — for ' + spec.for : '') + (spec.anchor ? '. It worked if: ' + spec.anchor : '') + '.');
  if (spec.pitch) out.push(spec.pitch);
  out.push('', '## What it will do (each line is a promise you may make, and the only ones)');
  for (const i of spec.items || []) if (!i.device) out.push('- ' + i.title + (i.criteria && i.criteria[0] ? ' — ' + i.criteria[0] : ''));
  if ((spec.out || []).length) {
    out.push('', '## Not in the first version (never promise any of it)');
    for (const o of spec.out) out.push('- ' + o);
  }
  if (spec.look_from) out.push('', '## The look they already have', 'Use it: ' + spec.look_from + '. Open it first and take its colours, type and logo. Only where it has none do you choose.');
  else out.push('', '## The look', 'Unless the idea plainly belongs to another world, start from Cohdit\'s house look (in your instructions): the blue-to-green gradient, navy ink, rounded cards, and a cartoon mascot drawn in inline SVG for this idea. Make it this idea\'s own, not a copy of Cohdit\'s site.');
  if (notes && notes.length) {
    out.push('', '## What the person asked you to change', 'They have seen the page. Change what they asked, in their words below, and keep the rest.');
    for (const n of notes) out.push('- ' + n);
  }
  if (v.round) out.push('', '## This is a rewrite', 'The last page had ' + (v.last && v.last.signups || 0) + ' sign-ups from ' + (v.last && v.last.visits || 0) + ' visits in its week. ' + ((v.last && v.last.visits || 0) < 30 ? 'Few people saw it: make it easier to pass on (a sharper headline, a link preview that makes people click).' : 'People saw it and did not sign up: the promise did not land. Lead with a different pain or a different person.'));
  if (earlier) out.push('', 'Your earlier look: ' + earlier);
  out.push('', '## What you write', 'Everything under `' + DIR + '/`, and nothing anywhere else.',
    '- `' + DIR + '/' + INDEX + '`: the one page. Above the fold on a phone: the headline, one line under it, the sign-up. Below: how it works in three short steps, a picture of the product as it would look (drawn in HTML/SVG, never a photo or a stock image), who it is for, and the sign-up again at the end.',
    '- `' + DIR + '/' + LOOK + '`: the page\'s look. Pictures as inline SVG or files under `' + DIR + '/`.',
    '- The sign-up: `<form data-signup>` with `<input type="email" name="email" required>`, an optional `<textarea name="why">` asking one question whose answer tells the person whether this is real (what they would use it for, or what they do today instead), and a button. Use the same form twice if you like (top and bottom).',
    '- `<div data-thanks hidden>`: what someone sees after signing up. Thank them, say a confirmation email is on its way (from Hatch, for this idea), and ask them to pass the link on.',
    '- `<p data-privacy>`: one line by the form: their email is only used to tell them when it is ready.',
    '- `<script src="' + CLIENT + '" defer></script>` before `</body>`. The script writes ' + CLIENT + ', the sign-up function and the rest; never write them yourself.',
    '- `<title>`, a meta description, and `og:title`, `og:description` meta tags: the link will mostly be pasted into messages.',
    '- Honest: it is coming, not here. The button says something like "Get early access" or "Tell me when it\'s ready", never "Buy" or "Start now". No invented numbers, testimonials, logos or prices.',
    '', 'The script reads the folder and refuses a page without the form, the email field, the thanks, the privacy line, the viewport line, the link preview tags or the script tag, or with a script from the network.');
  out.push('', '## Return', 'Your final message is exactly one fenced JSON block, nothing else:', '```json',
    '{"verdict":"drawn","headline":"the headline, word for word","look":"one sentence the person will read: the look and why it suits these people","who":"one sentence: exactly who to send the link to, and where to find them"}', '```');
  return out.join('\n') + '\n';
}

/** The files the script writes beside the page: the client, the function, its package, what git and Vercel skip. */
function scaffold(dir) {
  const r = root(dir);
  fs.mkdirSync(path.join(r, 'api'), { recursive: true });
  const files = {
    [CLIENT]: CLIENT_JS,
    'api/signup.js': FUNCTION_JS,
    'package.json': JSON.stringify({ name: 'landing', private: true, type: 'module', description: MARK + ': the landing page\'s sign-up', dependencies: { '@vercel/blob': '^2.0.0' } }, null, 2) + '\n',
    '.gitignore': '.vercel\nnode_modules\n.env*\n',
    '.vercelignore': '.env*\n.vercel\nnode_modules\n',
  };
  for (const [f, body] of Object.entries(files)) fs.writeFileSync(path.join(r, f), body);
}

const CLIENT_JS = `// ${MARK}: sends the sign-up and counts a visit once per browser. Do not edit; it is written again on every draw.
(function () {
  var live = location.protocol !== 'file:';
  function post(body) {
    return fetch('/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  }
  try {
    if (live && !localStorage.getItem('hatch-visited')) { localStorage.setItem('hatch-visited', '1'); post({ kind: 'visit', ref: document.referrer }).catch(function () {}); }
  } catch (e) { /* private mode */ }
  var thanks = document.querySelector('[data-thanks]');
  // A page's own styles (display: grid on a form) beat the hidden attribute: make hidden mean hidden.
  var css = document.createElement('style');
  css.textContent = '[hidden]{display:none!important}';
  document.head.appendChild(css);
  document.querySelectorAll('form[data-signup]').forEach(function (form) {
    var trap = document.createElement('input');
    trap.name = 'hatch_trap'; trap.type = 'text'; trap.tabIndex = -1; trap.autocomplete = 'off'; trap.setAttribute('aria-hidden', 'true');
    trap.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0';
    form.appendChild(trap);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = new FormData(form);
      var button = form.querySelector('button, [type=submit]');
      var done = function () {
        document.querySelectorAll('form[data-signup]').forEach(function (f) { f.hidden = true; });
        if (thanks) { thanks.hidden = false; thanks.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      };
      if (!live) { done(); return; }
      if (button) button.disabled = true;
      post({ kind: 'signup', email: data.get('email'), why: data.get('why') || '', trap: data.get('hatch_trap') || '', ref: document.referrer })
        .then(function (r) { if (!r.ok) throw new Error(); done(); })
        .catch(function () {
          if (button) button.disabled = false;
          var m = form.querySelector('[data-error]');
          if (!m) { m = document.createElement('p'); m.setAttribute('data-error', ''); m.setAttribute('role', 'alert'); form.appendChild(m); }
          m.textContent = 'That did not go through. Check your email address and try again.';
        });
    });
  });
})();
`;

const FUNCTION_JS = `// ${MARK}: saves a sign-up (or counts a visit) in this project's private store. Do not edit.
import { put } from '@vercel/blob';
import { createHash, randomBytes } from 'node:crypto';

const EMAIL = /^[^\\s@]{1,64}@[^\\s@]{1,189}\\.[^\\s@]{2,}$/;
const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ ok: false });
  const at = new Date().toISOString();
  const opts = { access: 'private', contentType: 'application/json', addRandomSuffix: false };
  if (b.kind === 'visit') {
    await put('${VISIT_PREFIX}' + Date.now() + '-' + randomBytes(4).toString('hex') + '.json', JSON.stringify({ at, ref: clip(b.ref, 200) }), opts);
    return res.status(200).json({ ok: true });
  }
  if (b.trap) return res.status(200).json({ ok: true });
  const email = clip(b.email, 254).toLowerCase();
  if (!EMAIL.test(email)) return res.status(400).json({ ok: false });
  const id = createHash('sha256').update(email).digest('hex').slice(0, 16);
  await put('${SIGNUP_PREFIX}' + id + '-' + Date.now() + '.json', JSON.stringify({ email, why: clip(b.why, 1000), at, ref: clip(b.ref, 200) }), opts);
  const pass = process.env.LANDING_MAIL_PASS, url = process.env.LANDING_MAIL_URL;
  if (pass && url) {   // Cohdit emails them to confirm; the sign-up is saved whatever happens here
    try {
      await fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + pass, 'content-type': 'application/json' }, body: JSON.stringify({ email }), signal: AbortSignal.timeout(5000) });
    } catch (e) { /* the sign-up still counts */ }
  }
  return res.status(200).json({ ok: true });
}
`;

/** Blob names from the tool's `blob list --json` answer, or from its text when that is all it gave. */
function blobNames(text) {
  try {
    const j = JSON.parse(String(text || '').trim());
    const list = Array.isArray(j) ? j : (j.blobs || []);
    return list.map((b) => b && (b.pathname || b.name)).filter(Boolean);
  } catch (e) {
    return [...new Set(String(text || '').match(/(?:signups|visits)\/[\w.-]+\.json/g) || [])];
  }
}

/** Distinct sign-ups and visits inside the week: {signups, visits, firstAt: Map id -> ms}. A sign-up is one email,
 *  however often it was sent; it counts when its first sending fell inside [from, from + days). */
function tally(names, from, days) {
  const start = Date.parse(from);
  const end = start + (days || DAYS) * DAY_MS;
  const first = new Map();
  let visits = 0;
  for (const n of names) {
    const s = /^signups\/([0-9a-f]{16})-(\d{10,})\.json$/.exec(n);
    if (s) {
      const t = Number(s[2]);
      if (!first.has(s[1]) || first.get(s[1]) > t) first.set(s[1], t);
      continue;
    }
    const v = /^visits\/(\d{10,})-[0-9a-f]+\.json$/.exec(n);
    if (v && Number(v[1]) >= start && Number(v[1]) < end) visits++;
  }
  let signups = 0;
  for (const t of first.values()) if (t >= start && t < end) signups++;
  return { signups, visits, all: first.size };
}

/** Where the week stands: {left (days, may be 0), over, ends (ISO)}. */
function windowOf(from, days, now) {
  const end = Date.parse(from) + (days || DAYS) * DAY_MS;
  const ms = end - Date.parse(now);
  return { ends: new Date(end).toISOString(), over: ms <= 0, left: Math.max(0, Math.ceil(ms / DAY_MS)) };
}

/** Is building locked for this idea? Only an idea agreed with a validate goal, and not yet met, built anyway, or
 *  dropped. Ideas agreed before this step existed carry no `validate` and are never stopped. */
function locked(spec) {
  const v = spec.validate;
  return !!(v && !v.met && !v.anyway);
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "Sunday 8 November", in UTC, the same on every computer. */
function dateWords(iso) {
  const d = new Date(iso);
  return WEEKDAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
}

/** The person's line about where it stands. */
function standing(v, t, w) {
  const goal = v.goal || GOAL;
  const bar = '[' + '#'.repeat(Math.min(goal, t.signups)) + '.'.repeat(Math.max(0, goal - t.signups)) + ']';
  const rate = t.visits ? ' from ' + t.visits + ' visit' + (t.visits === 1 ? '' : 's') + ' (' + Math.round((100 * t.signups) / t.visits) + '% signed up)' : '';
  const lines = [bar + ' ' + t.signups + ' of ' + goal + ' sign-ups' + rate + '.'];
  if (t.signups >= goal) return lines;
  if (!w.over) lines.push(w.left + ' day' + (w.left === 1 ? '' : 's') + ' left, until ' + dateWords(w.ends) + '.');
  if (!w.over) {
    if (t.visits < 15) lines.push('Too few people have seen it yet to tell. The number that matters now is visits: send the link to more of the right people.');
    else if (t.signups * 10 < t.visits) lines.push('People are looking but not signing up: the promise is not landing yet. Say "change the page" and tell me what you think is off, or ask a few of them why.');
    else lines.push('It is landing with the people who see it. Keep sending it.');
  }
  return lines;
}

module.exports = {
  DIR, INDEX, LOOK, CLIENT, GOAL, DAYS, DAY_MS, SIGNUP_PREFIX, VISIT_PREFIX, GENERATED, MARK, Invalid,
  root, exists, url, pages, files, STATIC, lint, pitcherReturn, brief, scaffold, blobNames, tally, windowOf, locked, dateWords, standing,
  CLIENT_JS, FUNCTION_JS,
};
