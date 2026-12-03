'use strict';
/**
 * lib/realapp.js — the app as the person meets it, not only as the browser tests run it.
 *
 * The browser tests run the production build in a desktop browser. The person tries the development server, often on
 * a phone. Three built apps passed every test while a person could not press a button: a script policy blocked every
 * script on the development server only, and a blank page and dead buttons went unseen. So, with the project's own
 * test settings left untouched:
 *
 *   devCheck   the development server, on a computer and a phone: the page answers, its scripts start, nothing is
 *              blocked by the page's own policy, and nothing in the top bar sits on top of something else;
 *   shots      pictures of the thing as built (its own test's screens, computer and phone) and of the signed-off
 *              mock-up, for the reviewer to compare by eye;
 *   redAt      whether a test fails on the code from before the change: a test that passes there proves nothing.
 *
 * Each writes a throwaway Playwright config outside the project that wraps the project's own, so a project built
 * before this, or one whose settings were changed, gets the same checks.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const ml = require('./ledger');
const e2 = require('./e2e');
const tools = require('./tools');

const RUN_MS = 6 * 60000;
const TURN_WAIT_MS = 15 * 60000;                               // how long a lane waits for another lane's heavy check

/** One heavy check at a time on this computer (each starts a server, a build or a browser of its own): lanes take
 *  turns, so the extra memory is one check's, never one per lane. A turn held by a process that is gone is taken. */
function oneAtATime(fn) {
  const lock = path.join(require('./spec').homeDir(), '.cohdit', 'heavy-check.lock');
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  const until = Date.now() + TURN_WAIT_MS;
  for (;;) {
    try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; } catch (e) {
      let holder = 0;
      try { holder = Number(fs.readFileSync(lock, 'utf8')); } catch (x) { continue; }
      let alive = false;
      try { process.kill(holder, 0); alive = true; } catch (x) { alive = x.code === 'EPERM'; }
      if (!alive || Date.now() > until) { fs.rmSync(lock, { force: true }); continue; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
    }
  }
  try { return fn(); } finally { try { if (Number(fs.readFileSync(lock, 'utf8')) === process.pid) fs.rmSync(lock, { force: true }); } catch (e) { /* gone */ } }
}
const DEV_PORT_SHIFT = 1000;                                   // the development server's port, away from the tests' own

/** The project's own config file, or null. */
function configFile(dir) {
  for (const n of ['playwright.config.ts', 'playwright.config.js', 'playwright.config.mjs']) if (fs.existsSync(path.join(dir, n))) return path.join(dir, n);
  return null;
}

function pwModule(dir) {
  const p = path.join(dir, 'node_modules', '@playwright', 'test');
  return fs.existsSync(p) ? p : null;
}

/** A throwaway config around the project's own: `over` is JS source of an object merged over it. */
function wrap(dir, tmp, over) {
  const file = path.join(tmp, 'hatch.config.js');
  fs.writeFileSync(file, [
    "const { devices } = require(" + JSON.stringify(pwModule(dir)) + ');',
    'const own = require(' + JSON.stringify(configFile(dir)) + ');',
    'const base = own.default || own;',
    'const port = Number(process.env.E2E_PORT);',
    'const dir = ' + JSON.stringify(dir) + ';',
    'const servers = (Array.isArray(base.webServer) ? base.webServer : base.webServer ? [base.webServer] : []).map((s) => Object.assign({ cwd: dir }, s));',
    "const abs = (p) => (typeof p === 'string' && !require('path').isAbsolute(p) ? require('path').resolve(dir, p) : p);",
    '// Relative paths in the project\'s own config are read from where this file sits: they are made the project\'s again.',
    'const fixed = { webServer: servers, globalSetup: abs(base.globalSetup), globalTeardown: abs(base.globalTeardown) };',
    'module.exports = Object.assign({}, base, fixed, ' + over + ');',
    '',
  ].join('\n'));
  return file;
}

function run(dir, cfgFile, port, extraEnv) {
  const out = path.join(path.dirname(cfgFile), 'report.json');
  const env = Object.assign({}, process.env, { PATH: tools.pathWithExtras(), CI: '1', E2E_PORT: String(port), PLAYWRIGHT_JSON_OUTPUT_FILE: out, PLAYWRIGHT_JSON_OUTPUT_NAME: out }, extraEnv || {});
  const r = spawnSync('npx', ['playwright', 'test', '--config', cfgFile, '--reporter=json'], { cwd: dir, encoding: 'utf8', timeout: RUN_MS, env, maxBuffer: 64 * 1024 * 1024 });
  const report = ml.readJson(out, null);
  const text = e2.flatten && report ? e2.flatten(report) : null;
  return { report, list: text, out: String(r.stdout || '') + String(r.stderr || ''), code: r.status };
}

// --- the development server ------------------------------------------------------------------------

/** The check the person's own first look would make, run in the page itself. */
const DEV_SPEC = (pw) => `const { test, expect } = require(${JSON.stringify(pw)});

test("the app opens on the development server, its scripts start and nothing in the top bar overlaps", async ({ page }, info) => {
  const problems = [];
  page.on("pageerror", (e) => problems.push("A script on the page crashed: " + e.message.split("\\n")[0]));
  page.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy|Refused to (execute|load|evaluate|run)/i.test(m.text())) problems.push("The page's own security setting blocked a script: " + m.text().slice(0, 240));
  });
  const res = await page.goto("/");
  const status = res ? res.status() : 0;
  if (status >= 400 || !status) {
    const said = (await page.locator("body").innerText().catch(() => "")).replace(/\\s+/g, " ").trim();
    const why = (said.match(/"message":"([^"]{0,300})/) || [])[1] || said.slice(0, 300);
    const all = problems.concat(["The first page answers with an error (" + (status || "no answer") + ")" + (why ? ": " + why : "") + "."]);
    expect(all, all.join("\\n")).toEqual([]);
  }
  const started = await page.waitForFunction(() => !!window.next || [...document.querySelectorAll("body *")].some((e) => Object.keys(e).some((k) => k.startsWith("__react"))), null, { timeout: 30000 }).then(() => true, () => false);
  if (!started) problems.push("The page's scripts never started on the development server, so no button, menu or form that needs them works there.");
  const overlaps = await page.evaluate(() => {
    const sel = "header a, header button, header img, header svg, header [role=button], nav a, nav button, nav img, [role=banner] a, [role=banner] button, [role=banner] img";
    const name = (e) => (e.getAttribute("aria-label") || e.getAttribute("alt") || (e.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 30) || e.tagName.toLowerCase());
    const els = [...new Set(document.querySelectorAll(sel))].filter((e) => {
      const r = e.getBoundingClientRect(), s = getComputedStyle(e);
      return r.width > 2 && r.height > 2 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05;
    });
    const out = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i], b = els[j];
      if (a.contains(b) || b.contains(a)) continue;
      const r = a.getBoundingClientRect(), q = b.getBoundingClientRect();
      const w = Math.min(r.right, q.right) - Math.max(r.left, q.left), h = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
      if (w > 4 && h > 4) out.push('"' + name(a) + '" and "' + name(b) + '"');
    }
    return out.slice(0, 4);
  });
  for (const o of overlaps) problems.push("On a " + info.project.name + " screen, " + o + " in the top bar sit on top of each other.");
  expect(problems, problems.join("\\n")).toEqual([]);
});
`;

/** The port of a development server already running from this folder (the person's try, or one left open), or null.
 *  Two development servers in one folder share its build folder and break each other, so an open one is used. */
function openDevPort(dir) {
  try {
    const t = require('./try').current(dir);
    if (t && t.port && require('./try').appAlive(t)) return t.port;
  } catch (e) { /* no try */ }
  if (process.platform === 'win32') return null;
  const want = fs.realpathSync(dir);
  const ps = spawnSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8', timeout: 5000 });
  for (const line of String(ps.stdout || '').split('\n')) {
    const m = /^\s*(\d+)\s+(.*)$/.exec(line);
    if (!m || !/\bnext(\.js)?\b.*\bdev\b/.test(m[2])) continue;
    let cwd = null;
    try { cwd = fs.readlinkSync('/proc/' + m[1] + '/cwd'); } catch (e) {
      const l = spawnSync('lsof', ['-a', '-p', m[1], '-d', 'cwd', '-Fn'], { encoding: 'utf8', timeout: 5000 });
      const n = String(l.stdout || '').split('\n').find((x) => x.startsWith('n'));
      cwd = n ? n.slice(1) : null;
    }
    if (!cwd) continue;
    try { if (fs.realpathSync(cwd) !== want) continue; } catch (e) { continue; }
    const p = /(?:-p|--port)[\s=](\d+)/.exec(m[2]);
    return p ? Number(p[1]) : 3000;
  }
  return null;
}

/**
 * The development server, on a computer and a phone. Returns {ok:true} | {ok:false, text} (what the builder reads)
 * | {skipped: why} when it cannot be run here (no project config, no Playwright, no development server).
 */
function devCheck(dir, cfg) { return oneAtATime(() => devCheckNow(dir, cfg)); }
function devCheckNow(dir, cfg) {
  if (!e2.enabled(cfg) || !configFile(dir) || !pwModule(dir)) return { skipped: 'no browser checks in this project' };
  if (!fs.existsSync(path.join(dir, 'package.json')) || !((ml.readJson(path.join(dir, 'package.json'), {}).scripts || {}).dev)) return { skipped: 'no development server' };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hatch-dev-'));
  try {
    fs.writeFileSync(path.join(tmp, 'hatch-dev.spec.js'), DEV_SPEC(pwModule(dir)));
    const open = openDevPort(dir);
    const port = open || e2.portFor(dir) + DEV_PORT_SHIFT;
    const own = '[{ command: "npm run dev -- -p " + port, cwd: dir, url: "http://localhost:" + port, reuseExistingServer: false, timeout: 180000, env: Object.assign({}, process.env, { PORT: String(port) }) }]';
    const over = '{ testDir: ' + JSON.stringify(tmp) + ', testMatch: /hatch-dev\\.spec\\.js$/, outputDir: ' + JSON.stringify(path.join(tmp, 'out')) + ', retries: 0, timeout: 150000, reporter: "json",'
      + ' projects: [{ name: "computer", use: Object.assign({}, devices["Desktop Chrome"]) }, { name: "phone", use: Object.assign({}, devices["Pixel 7"]) }],'
      + ' use: Object.assign({}, base.use, { baseURL: "http://localhost:" + port }),'
      + ' webServer: servers.filter((s) => !/\\b(start|dev)\\b/.test(String(s.command)) || !/\\b(npm|next|pnpm|yarn)\\b/.test(String(s.command)))' + (open ? '' : '.concat(' + own + ')') + ' }';
    const res = run(dir, wrap(dir, tmp, over), port);
    if (!res.report || !res.list || !res.list.length) {
      const tail = res.out.trim().split('\n').slice(-12).join('\n');
      if (/already running|another .*dev server|unable to acquire lock|lock file/i.test(tail)) return { skipped: 'the development server is already open here (the person may be trying it)' };
      return { ok: false, text: 'The development server, the one the person tries the app on, did not start for the check:\n' + tail };
    }
    const bad = res.list.filter((t) => t.status !== 'expected');
    if (!bad.length) return { ok: true };
    // The check's own message, without the test runner's comparison around it; the same problem on both screens once.
    const said = [...new Set(bad.flatMap((t) => String(t.error || t.title).split(/\n\s*\n/)[0].replace(/^Error:\s*/, '').split('\n').map((l) => l.trim()).filter(Boolean)))];
    return { ok: false, text: ['The app as the person tries it (the development server, on a computer and a phone) is broken, though the browser tests passed on the built app. Fix the app:'].concat(said.slice(0, 8).map((l) => '- ' + l)).join('\n') };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// --- pictures for the reviewer ---------------------------------------------------------------------

/** Every picture under `root`, newest test first. */
function pngs(root) {
  const out = [];
  const walk = (d) => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.png$/i.test(e.name)) out.push(p); } };
  walk(root);
  return out.sort();
}

/**
 * Pictures of one thing as built, on a computer and a phone, from its own browser test, and of its signed-off
 * mock-up screens. Written under `into` (kept until the review is over). Returns {app:[paths], mock:[paths]};
 * either may be empty. Never throws.
 */
function shots(dir, cfg, item, specFiles, mockFiles, into) { return oneAtATime(() => shotsNow(dir, cfg, item, specFiles, mockFiles, into)); }
function shotsNow(dir, cfg, item, specFiles, mockFiles, into) {
  const got = { app: [], mock: [] };
  try {
    if (!e2.enabled(cfg) || !configFile(dir) || !pwModule(dir)) return got;
    fs.rmSync(into, { recursive: true, force: true });
    fs.mkdirSync(into, { recursive: true });
    if (mockFiles.length) {                                      // the mock-up: this thing's own part of it, else the screen it sits on
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hatch-mock-'));
      try {
        const pw = JSON.stringify(pwModule(dir));
        fs.writeFileSync(path.join(tmp, 'hatch-mock.spec.js'), 'const { test } = require(' + pw + ');\n'
          + 'const files = ' + JSON.stringify(mockFiles.map((m) => 'file://' + path.join(dir, m))) + ';\n'
          + 'test("the signed-off mock-up of ' + item + '", async ({ page }, info) => {\n'
          + '  for (const [n, url] of files.entries()) {\n'
          + '    await page.goto(url);\n'
          + '    const to = ' + JSON.stringify(into) + ' + "/mock-" + (n + 1) + "-" + info.project.name + ".png";\n'
          + '    const part = page.locator(' + JSON.stringify('[data-item="' + item + '"]') + ').first();\n'
          + '    const shown = await part.isVisible().catch(() => false);\n'
          + '    if (shown) await part.screenshot({ path: to, timeout: 15000 }).catch(() => page.screenshot({ path: to }));\n'
          + '    else await page.screenshot({ path: to });\n'
          + '  }\n'
          + '});\n');
        const over = '{ testDir: ' + JSON.stringify(tmp) + ', testMatch: /hatch-mock\\.spec\\.js$/, outputDir: ' + JSON.stringify(path.join(tmp, 'out')) + ', retries: 0, reporter: "json", webServer: [], globalSetup: undefined, globalTeardown: undefined,'
          + ' projects: [{ name: "computer", use: Object.assign({}, devices["Desktop Chrome"]) }, { name: "phone", use: Object.assign({}, devices["Pixel 7"]) }] }';
        run(dir, wrap(dir, tmp, over), e2.portFor(dir));
        got.mock = pngs(into).filter((p) => /\/mock-/.test(p));
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    }
    if (specFiles.length) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hatch-shots-'));
      try {
        const outDir = path.join(tmp, 'out');
        const files = specFiles.map((f) => new RegExp(f.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '$').source);
        const over = '{ testDir: dir, testMatch: [' + files.map((s) => 'new RegExp(' + JSON.stringify(s) + ')').join(', ') + '], outputDir: ' + JSON.stringify(outDir) + ', retries: 0, reporter: "json",'
          + ' projects: [{ name: "computer", use: Object.assign({}, devices["Desktop Chrome"]) }, { name: "phone", use: Object.assign({}, devices["Pixel 7"]) }],'
          + ' use: Object.assign({}, base.use, { baseURL: "http://localhost:" + port, screenshot: { mode: "on", fullPage: true } }) }';
        run(dir, wrap(dir, tmp, over), e2.portFor(dir));
        const all = pngs(outDir);
        all.filter((p) => /computer/.test(p)).slice(-3).concat(all.filter((p) => /phone/.test(p)).slice(-3)).forEach((p, n) => {
          const to = path.join(into, 'app-' + (n + 1) + '-' + (/phone/.test(p) ? 'phone' : 'computer') + '.png');
          fs.copyFileSync(p, to);
          got.app.push(to);
        });
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    }
  } catch (e) { /* no pictures is no worse than before */ }
  return got;
}

/** The review file's section on the look: the pictures and what to do with them. Empty without both kinds. */
function lookSection(got) {
  if (!got.app.length || !got.mock.length) return '';
  return ['', '', '# The look: open every picture below (Read shows an image)',
    '# The signed-off mock-up, on a computer and a phone:', ...got.mock.map((p) => '#   ' + p),
    '# The thing as built, from its own browser test, on a computer and a phone:', ...got.app.map((p) => '#   ' + p),
    '# Compare them by eye. A screen that clearly departs from the mock-up the person signed off is a must-fix with ref "look":',
    '# a missing logo or image, a different layout, colours or spacing, words cut off, anything sitting on top of something',
    '# else, or a phone screen that is squeezed or cramped. Sample words and numbers that differ are not a difference.', ''].join('\n');
}

// --- does a test fail without the change? --------------------------------------------------------

/**
 * Run `files` (project paths, present in `dir`) against the code at `sha`, in a copy of its own: true when at least
 * one fails there (the test can tell the change apart), false when every one passes (it proves nothing), null when
 * it could not be run. The copy shares this folder's packages and settings files.
 */
function redAt(dir, cfg, sha, files) { return oneAtATime(() => redAtNow(dir, cfg, sha, files)); }
function redAtNow(dir, cfg, sha, files) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'hatch-before-'));
  fs.rmSync(at, { recursive: true, force: true });
  try {
    if (ml.git(['worktree', 'add', '-q', '--detach', at, sha], dir, false) === null) return null;
    for (const n of fs.readdirSync(dir).filter((x) => /^\.env(\.[\w.-]+)?$/.test(x))) if (!fs.existsSync(path.join(at, n))) fs.symlinkSync(path.join(dir, n), path.join(at, n));
    for (const f of files) { fs.mkdirSync(path.dirname(path.join(at, f)), { recursive: true }); fs.copyFileSync(path.join(dir, f), path.join(at, f)); }
    const env = Object.assign({}, process.env, { PATH: tools.pathWithExtras(), CI: '1' });
    // Its own packages: a linked folder of them breaks the framework's newer bundler, which refuses links out of the project.
    if (fs.existsSync(path.join(at, 'package.json'))) {
      const lock = fs.existsSync(path.join(at, 'package-lock.json'));
      const i = spawnSync('npm', [lock ? 'ci' : 'install', '--no-audit', '--no-fund'], { cwd: at, encoding: 'utf8', timeout: 10 * 60000, env });
      if (i.status !== 0) return null;
    }
    const b = spawnSync(cfg.e2e.build || 'npm run build', { cwd: at, shell: true, encoding: 'utf8', timeout: 10 * 60000, env });
    if (b.status !== 0) return null;
    const res = e2.run(at, cfg, { files, once: true });
    if (res.error || !res.tests) return null;
    return res.failed > 0;
  } catch (e) {
    return null;
  } finally {
    ml.git(['worktree', 'remove', '--force', at], dir, false);
    fs.rmSync(at, { recursive: true, force: true });
    ml.git(['worktree', 'prune'], dir, false);
  }
}

module.exports = { configFile, devCheck, shots, lookSection, redAt, DEV_SPEC };
