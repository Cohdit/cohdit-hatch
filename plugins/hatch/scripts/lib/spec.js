'use strict';
/**
 * lib/spec.js — the idea as a file: the running draft the interview writes, and the spec build reads.
 *
 * The draft lives at <project>/.cohdit/spec.json from the first minute of the interview, so every
 * reflection and the read-back are rendered from it (render.js spec), never from the model's memory.
 * `hatch.js idea` is its only writer. Shape (docs/CONTRACTS.md § Spec):
 *
 *   { v, name, slug, shape?, for?, anchor?, pitch?,
 *     items: [{ id, title, criteria[], source: said|inferred, device? }   (no status: what happened to a thing is the ledger's, lib/ledger.js itemStatus)],
 *     out: [],                                  // not in the first version
 *     gates: { <rails.json rule>: { value, source } },
 *     decisions: [{ type, choice, who }], open_questions: [], memory?, people?: { region?, kinds?, field? }, look_from?,
 *     rails: [], terms_v?, agreed, refused? }
 *
 * Bounded by construction: at most 8 items, 3 criteria each. Everything the person said keeps their
 * words; `source` says whether Hatch heard it or inferred it, so build knows where the guesses are.
 */
const fs = require('fs');
const path = require('path');
const ml = require('./ledger');
const cz = require('./codes');
const api = require('./api');
const MAX_ITEMS = 40;         // interview.json readback.max_items overrides; a complex idea is agreed whole, not as eight and added to

const SOURCES = ['said', 'inferred'];
const SHAPES = ['use', 'read', 'runs'];
const WHO = ['you', 'hatch'];

class Invalid extends Error {}

function loadInterview() { return api.dataJson('interview'); }
function loadStack() { return api.dataJson('stack'); }
function loadHosting() { return api.dataJson('hosting'); }

/** The terms text and its version, from the heading `# Terms — version N`. */
function terms() {
  const text = api.dataText('TERMS');
  const m = /^# Terms — version (\d+)/m.exec(text);
  return { text, version: m ? Number(m[1]) : 0 };
}

function slugify(name) {
  const s = String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s || 'idea';
}

function homeDir() {
  return process.env.COHDIT_HOME || require('os').homedir();
}

/** Where new projects go unless the person chose: ~/Hatch/<slug>. A taken folder gets -2, -3 … */
function freeDir(base, slug) {
  let dir = path.join(base, slug), n = 2;
  while (fs.existsSync(dir)) dir = path.join(base, slug + '-' + n++);
  return dir;
}

function cohditDir(dir) { return path.join(dir, ml.COHDIT_DIR); }
function specPath(dir) { return path.join(cohditDir(dir), 'spec.json'); }
function localPath(dir) { return path.join(cohditDir(dir), 'local.json'); }

function load(dir) {
  const s = ml.readJson(specPath(dir), null);
  if (!s) throw new Invalid('no idea in ' + dir);
  return s;
}

function save(dir, spec) {
  fs.writeFileSync(specPath(dir), JSON.stringify(ml.sortKeys(spec), null, 1) + '\n');
}

function readLocal(dir) { return ml.readJson(localPath(dir), {}); }
function writeLocal(dir, obj) { fs.writeFileSync(localPath(dir), JSON.stringify(obj, null, 1) + '\n'); }

/** The person's project registry in ~/.cohdit/settings.json. */
function registry() {
  const s = ml.readJson(ml.settingsPath(), { v: 1, level: 'plain', projects: [] });
  if (!Array.isArray(s.projects)) s.projects = [];
  return s;
}

function saveRegistry(s) {
  fs.mkdirSync(path.dirname(ml.settingsPath()), { recursive: true });
  fs.writeFileSync(ml.settingsPath(), JSON.stringify(s, null, 2) + '\n');
}

/** The repository the session is working in, when a new idea belongs there: its code then stays in that repository
 *  and not in a second copy under ~/Hatch. Null (so ~/Hatch/<slug> is used) outside a repository, in the home folder,
 *  where an idea already lives, and in a plugin's own repository. */
function sessionRepo(cwd) {
  let root;
  try { root = require('child_process').execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return null; }
  if (!root || !fs.existsSync(root)) return null;
  const real = (d) => { try { return fs.realpathSync(d); } catch (e) { return path.resolve(d); } };
  if (real(root) === real(homeDir())) return null;
  if (fs.existsSync(specPath(root)) || fs.existsSync(path.join(root, '.claude-plugin'))) return null;
  return root;
}

const IGNORED = ['node_modules/', '.env*', '.cohdit/local.json', '.cohdit/reports/', 'coverage/'];

/** Create the project folder, its .cohdit, the draft, the registry entry. Returns {dir, slug}. */
function newProject(name, wantDir, gitRun) {
  const slug = slugify(name);
  const dir = wantDir ? path.resolve(wantDir) : freeDir(path.join(homeDir(), 'Hatch'), slug);
  if (fs.existsSync(specPath(dir))) throw new Invalid('there is already an idea in ' + dir);
  fs.mkdirSync(path.join(cohditDir(dir), 'ledger', 'runs'), { recursive: true });
  fs.mkdirSync(path.join(cohditDir(dir), 'ledger', 'blobs'), { recursive: true });
  if (!fs.existsSync(path.join(dir, '.git'))) gitRun(['init', '-q', '-b', 'main'], dir);
  const gi = path.join(dir, '.gitignore');
  if (!fs.existsSync(gi)) fs.writeFileSync(gi, IGNORED.join('\n') + '\n');
  else {                                                          // a repository that was already there: add only what is missing
    const have = fs.readFileSync(gi, 'utf8');
    const miss = IGNORED.filter((l) => !have.split(/\r?\n/).map((x) => x.trim()).includes(l));
    if (miss.length) fs.writeFileSync(gi, have + (have.endsWith('\n') || !have ? '' : '\n') + miss.join('\n') + '\n');
  }
  const spec = { v: 1, name: String(name).trim(), slug, items: [], out: [], gates: {}, decisions: [], open_questions: [], agreed: false };
  save(dir, spec);
  fs.writeFileSync(path.join(cohditDir(dir), 'config.json'), JSON.stringify({ v: 1, name: spec.name, slug }, null, 2) + '\n');
  const reg = registry();
  reg.projects = reg.projects.filter((p) => p.path !== dir);
  reg.projects.push({ name: spec.name, slug, path: dir, created: ml.utcNow() });
  saveRegistry(reg);
  return { dir, slug };
}

/** The project a phrase means: --dir, else the current folder if it holds an idea, else the newest
 *  registered one whose folder still exists. */
function findProject(wantDir, cwd) {
  if (wantDir) return path.resolve(wantDir);
  if (fs.existsSync(specPath(cwd))) return cwd;
  const reg = registry();
  const alive = reg.projects.filter((p) => fs.existsSync(specPath(p.path)));
  if (!alive.length) throw new Invalid('no idea yet; say "I have an idea" first');
  return alive[alive.length - 1].path;
}

// --- the patch the interview applies -----------------------------------------------------------

function str(v, what) {
  if (typeof v !== 'string' || !v.trim()) throw new Invalid(what + ' must be a non-empty string');
  return v.trim();
}

/** Who might misuse this idea and what must never happen, written before anything is built: `[{who, never}]`.
 *  Short and few on purpose: the builder and the security reviewer read every line for every thing. */
const THREATS_MAX = 8, THREAT_CHARS = 200;
function threatList(v) {
  if (!Array.isArray(v)) throw new Invalid('threats must be a list');
  if (v.length > THREATS_MAX) throw new Invalid('threats: at most ' + THREATS_MAX + '; keep the ones that would hurt someone');
  return v.map((t, i) => {
    if (!t || typeof t !== 'object') throw new Invalid('threats[' + i + '] must be an object with who and never');
    const who = str(t.who, 'threats[' + i + '].who'), never = str(t.never, 'threats[' + i + '].never');
    if (who.length > THREAT_CHARS || never.length > THREAT_CHARS) throw new Invalid('threats[' + i + ']: one short line each, at most ' + THREAT_CHARS + ' characters');
    return { who, never };
  });
}

function strList(v, what) {
  if (!Array.isArray(v)) throw new Invalid(what + ' must be a list');
  return v.map((x, i) => str(x, what + '[' + i + ']'));
}

function makeItem(it, i, id, maxCrit) {
  if (!it || typeof it !== 'object') throw new Invalid('items[' + i + '] must be an object');
  const crit = strList(it.criteria || [], 'items[' + i + '].criteria');
  if (crit.length > maxCrit) throw new Invalid('items[' + i + '] has more than ' + maxCrit + ' checks');
  const source = it.source || 'said';
  if (!SOURCES.includes(source)) throw new Invalid('items[' + i + '].source must be said or inferred');
  const out = { id, title: str(it.title, 'items[' + i + '].title'), criteria: crit, source, lens: 'product' };
  if (it.device) out.device = true;
  return out;
}

/** What a thing needs built first, as the interview names it: a position in the same list (1, 2, …), a
 *  thing's id, or its title. Stored as ids in `depends`. An unknown name, itself, or a loop is refused: a
 *  thing that waits on itself would never be built, and the picker would skip it without a word. */
function resolveDepends(items, raw, what) {
  const byTitle = new Map(items.map((x) => [x.title.trim().toLowerCase(), x.id]));
  const ids = new Set(items.map((x) => x.id));
  const refs = new Map();
  for (const [id, list, label] of raw) {
    if (list === undefined || list === null) continue;
    if (!Array.isArray(list)) throw new Invalid(label + '.depends must be a list');
    const out = [];
    for (const r of list) {
      let dep = null;
      if (Number.isInteger(r) && r >= 1 && r <= items.length) dep = items[r - 1].id;
      else if (typeof r === 'string' && ids.has(r.trim())) dep = r.trim();
      else if (typeof r === 'string' && byTitle.has(r.trim().toLowerCase())) dep = byTitle.get(r.trim().toLowerCase());
      if (!dep) throw new Invalid(label + '.depends names a thing that is not on the list: ' + JSON.stringify(r));
      if (dep === id) throw new Invalid(label + '.depends names itself');
      if (!out.includes(dep)) out.push(dep);
    }
    refs.set(id, out);
  }
  for (const it of items) {
    if (refs.has(it.id)) { if (refs.get(it.id).length) it.depends = refs.get(it.id); else delete it.depends; }
  }
  const next = (id) => (items.find((x) => x.id === id) || {}).depends || [];
  const state = new Map();
  const visit = (id, trail) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) throw new Invalid(what + ': these wait on each other, so none could start: ' + trail.concat(id).join(' → '));
    state.set(id, 1);
    for (const d of next(id)) visit(d, trail.concat(id));
    state.set(id, 2);
  };
  for (const it of items) visit(it.id, []);
}

function itemNo(id) { const m = /^ITEM-(\d+)$/.exec(id || ''); return m ? Number(m[1]) : 0; }
function idFor(n) { return 'ITEM-' + String(n).padStart(3, '0'); }

/** The next id: above every id on the list and every id a build has seen (`id_floor`, set on reopen).
 *  The ledger keys an item's history by its id, so an id is never given to a different thing. */
function nextId(spec) {
  return idFor(Math.max(spec.id_floor || 0, ...spec.items.map((i) => itemNo(i.id))) + 1);
}

/** Ids for a list the interview sent. Before the idea was ever agreed, 1, 2, 3 … as before. After a
 *  reopen, a thing sent back unchanged (same title and checks) keeps its id and its history; everything
 *  else gets a new id above `id_floor`, so it never inherits an old thing's done or set-aside mark. */
function listIds(spec, v) {
  const key = (it) => JSON.stringify([String(it.title || '').trim().toLowerCase(), (it.criteria || []).map((c) => String(c).trim())]);
  const was = new Map(spec.id_floor ? spec.items.map((it) => [key(it), it.id]) : []);
  const used = new Set();
  const ids = v.map((it) => {
    const id = it && typeof it === 'object' ? was.get(key(it)) : undefined;
    if (!id || used.has(id)) return null;
    used.add(id);
    return id;
  });
  let n = spec.id_floor || 0;
  return ids.map((id) => {
    if (id) return id;
    do id = idFor(++n); while (used.has(id));
    used.add(id);
    return id;
  });
}

/** On reopen: remember the highest id the list or the ledger (`seen`) ever used. */
function raiseIdFloor(spec, seen) {
  spec.id_floor = Math.max(spec.id_floor || 0, ...spec.items.map((i) => itemNo(i.id)), ...(seen || []).map(itemNo));
}

function applyDecisions(spec, v) {
  if (!Array.isArray(v)) throw new Invalid('decisions must be a list');
  const types = cz.load().codes.DECIDE.fields.type.enum;
  for (const d of v) {
    if (!d || !types.includes(d.type)) throw new Invalid('decision type must be one of ' + types.join(', '));
    if (!WHO.includes(d.who || 'hatch')) throw new Invalid('decision who must be you or hatch');
    spec.decisions = spec.decisions.filter((x) => x.type !== d.type || (d.type === 'stack' && x.choice !== d.choice));
    spec.decisions.push({ type: d.type, choice: str(d.choice, 'decision choice'), who: d.who || 'hatch' });
  }
}

const CHANGE_KEYS = ['add', 'edit', 'remove', 'decisions', 'out', 'open_questions', 'mock', 'look_from', 'threats'];
// Where the look comes from, when the person already has one (an app this replaces, their brand, their other apps):
// a folder, a link or a few words. The designer starts from it, so the first drawing is already theirs.
const LOOK_FROM_MAX = 500;
const CHANGE_LOCKED_DECISIONS = ['hosting', 'terms'];   // these also write config.json and the registry: only agree does that

/** A small change to an agreed idea: new things added, queued things reworded or taken off, a decision, what is out.
 *  Anything that reshapes the whole idea (gates, shape, memory, people, a rewritten list) is refused with
 *  `reagree`: reopen the idea and agree again. `status` is the ledger's Map (lib/build.js itemStatus):
 *  only a thing still queued can be reworded. `remove` takes off a thing not built yet, even one a build started
 *  and set aside, so it stops counting; never one being built now, one built, or one another thing waits on.
 *  Its id is never given again (id_floor): its history stays in the ledger. Returns { added[], edited[], removed[] }. */
function applyChange(spec, patch, interview, status = new Map()) {
  if (!spec.agreed) throw new Invalid('the idea is not agreed yet; keep going with idea set');
  if (spec.refused) throw new Invalid('refused: ' + spec.refused);
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Invalid('patch must be an object');
  const keys = Object.keys(patch);
  if (!keys.length) throw new Invalid('nothing to change');
  const big = keys.filter((k) => !CHANGE_KEYS.includes(k));
  if (big.length) throw new Invalid('reagree: ' + big.join(', ') + ' changes the whole idea; reopen it and agree again');
  if (patch.decisions && Array.isArray(patch.decisions) && patch.decisions.some((d) => d && CHANGE_LOCKED_DECISIONS.includes(d.type))) {
    throw new Invalid('reagree: hosting and terms are settled when you agree; reopen the idea to change them');
  }
  const rb = (interview && interview.readback) || {};
  const maxCrit = rb.max_criteria_per_item || 3;   // no cap on how many things: the cap is the first interview's (applyPatch)
  const trial = JSON.parse(JSON.stringify(spec));
  const res = { added: [], edited: [], removed: [] };
  const deps = [];
  if (patch.remove !== undefined) {
    if (!Array.isArray(patch.remove) || !patch.remove.length) throw new Invalid('remove must be a list of ids');
    patch.remove.forEach((id, i) => {
      const it = typeof id === 'string' && trial.items.find((x) => x.id === id.trim());
      if (!it) throw new Invalid('remove[' + i + '] names a thing that is not there');
      const st = status.get(it.id) || 'queued';
      if (st === 'building') throw new Invalid('remove[' + i + '] is being built right now; take it off once that build stops');
      if (st === 'done' || st === 'tried') throw new Invalid('remove[' + i + '] is already built; it is in the app, so file a bug or add a change instead');
      if (!res.removed.includes(it.id)) res.removed.push(it.id);
    });
    raiseIdFloor(trial, res.removed);
    trial.items = trial.items.filter((x) => !res.removed.includes(x.id));
    for (const it of trial.items) {
      const waits = (it.depends || []).filter((d) => res.removed.includes(d));
      if (waits.length) throw new Invalid('remove: "' + it.title + '" waits on ' + waits.join(', ') + '; edit what it waits on, or take it off too');
    }
  }
  if (patch.edit !== undefined) {
    if (!Array.isArray(patch.edit)) throw new Invalid('edit must be a list');
    patch.edit.forEach((e, i) => {
      const it = e && trial.items.find((x) => x.id === e.id);
      if (!it) throw new Invalid('edit[' + i + '] names a thing that is not there');
      if ((status.get(it.id) || 'queued') !== 'queued') throw new Invalid('edit[' + i + '] is already built; add a new thing instead');
      if (e.title === undefined && e.criteria === undefined && e.depends === undefined) throw new Invalid('edit[' + i + '] changes nothing');
      if (e.title !== undefined) it.title = str(e.title, 'edit[' + i + '].title');
      if (e.criteria !== undefined) {
        const crit = strList(e.criteria, 'edit[' + i + '].criteria');
        if (!crit.length || crit.length > maxCrit) throw new Invalid('edit[' + i + '] needs 1 to ' + maxCrit + ' checks');
        it.criteria = crit;
      }
      if (e.depends !== undefined) deps.push([it.id, e.depends, 'edit[' + i + ']']);
      res.edited.push(it.id);
    });
  }
  if (patch.add !== undefined) {
    if (!Array.isArray(patch.add)) throw new Invalid('add must be a list');
    patch.add.forEach((it, i) => {
      const made = makeItem(it, i, nextId(trial), maxCrit);
      if (!made.criteria.length) throw new Invalid('add[' + i + '] needs one check: where you go, what you do, what you see');
      trial.items.push(made);
      if (it.depends !== undefined) deps.push([made.id, it.depends, 'add[' + i + ']']);
      res.added.push(made.id);
    });
  }
  if (deps.length) resolveDepends(trial.items, deps, 'depends');
  // A change big enough to see first (a new screen, a new area, a new way of doing something): its new things wait for
  // a mock-up. A small tweak passes no `mock` and is built straight away. The interviewer judges which.
  if (patch.mock !== undefined) {
    if (typeof patch.mock !== 'boolean') throw new Invalid('mock must be true or false');
    if (patch.mock && !res.added.length) throw new Invalid('mock: true goes with the new things it draws (add)');
    if (patch.mock) for (const id of res.added) trial.items.find((x) => x.id === id).mock = 'needed';
  }
  if (patch.decisions !== undefined) applyDecisions(trial, patch.decisions);
  if (patch.out !== undefined) trial.out = strList(patch.out, 'out');
  if (patch.look_from !== undefined) trial.look_from = str(patch.look_from, 'look_from').slice(0, LOOK_FROM_MAX);
  if (patch.open_questions !== undefined) trial.open_questions = strList(patch.open_questions, 'open_questions');
  if (patch.threats !== undefined) trial.threats = threatList(patch.threats);
  Object.assign(spec, trial);
  return res;
}

/** Apply what the interview learned. Returns the goals it says were asked. Throws Invalid. */
function applyPatch(spec, patch, interview) {
  if (spec.agreed) throw new Invalid('the idea is agreed; a small change goes through idea change, a big one through idea reopen');
  if (!patch || typeof patch !== 'object') throw new Invalid('patch must be an object');
  const rb = (interview && interview.readback) || {};
  // The first interview takes a whole idea, however many things it needs; past this many it is two ideas.
  const maxItems = rb.max_items || MAX_ITEMS, maxCrit = rb.max_criteria_per_item || 3;
  const gateKeys = Object.keys(cz.loadRails().rule || {});
  const asked = [];
  for (const k of Object.keys(patch)) {
    const v = patch[k];
    switch (k) {
      case 'name': spec.name = str(v, k); break;
      case 'for': case 'anchor': case 'pitch': spec[k] = str(v, k); break;
      case 'look_from': spec.look_from = str(v, k).slice(0, LOOK_FROM_MAX); break;
      case 'shape':
        if (!SHAPES.includes(v)) throw new Invalid('shape must be one of ' + SHAPES.join(', '));
        spec.shape = v; break;
      case 'memory': spec.memory = !!v; break;
      case 'out': spec.out = strList(v, k); break;
      case 'open_questions': spec.open_questions = strList(v, k); break;
      case 'threats': spec.threats = threatList(v); break;
      case 'items': {
        if (!Array.isArray(v)) throw new Invalid('items must be a list');
        if (v.length > maxItems) throw new Invalid('two_ideas: ' + v.length + ' things is more than ' + maxItems + '; that is two ideas');
        const ids = listIds(spec, v);
        const made = v.map((it, i) => makeItem(it, i, ids[i], maxCrit));
        resolveDepends(made, v.map((it, i) => [ids[i], it.depends, 'items[' + i + ']']), 'items');
        spec.items = made;
        break;
      }
      case 'gates': {
        if (!v || typeof v !== 'object') throw new Invalid('gates must be an object');
        for (const g of Object.keys(v)) {
          if (!gateKeys.includes(g)) throw new Invalid('unknown gate ' + g + ' (rails.json rules: ' + gateKeys.join(', ') + ')');
          const e = v[g];
          const value = typeof e === 'object' && e !== null ? !!e.value : !!e;
          const source = (typeof e === 'object' && e !== null && e.source) || 'said';
          if (!SOURCES.includes(source)) throw new Invalid('gates.' + g + '.source must be said or inferred');
          spec.gates[g] = { value, source };
        }
        break;
      }
      case 'decisions': {
        applyDecisions(spec, v);
        break;
      }
      case 'people': {
        if (!v || typeof v !== 'object') throw new Invalid('people must be an object');
        spec.people = {};
        if (v.region) spec.people.region = str(v.region, 'people.region');
        if (v.kinds) spec.people.kinds = strList(v.kinds, 'people.kinds');
        if (v.field) spec.people.field = str(v.field, 'people.field');
        break;
      }
      case 'asked': {
        const goals = cz.load().codes.ASK.fields.goal.enum;
        for (const g of strList(Array.isArray(v) ? v : [v], 'asked')) {
          if (!goals.includes(g)) throw new Invalid('asked must be one of ' + goals.join(', '));
          asked.push(g);
        }
        break;
      }
      default: throw new Invalid('unknown field ' + k);
    }
  }
  return asked;
}

const BUG_SOURCES = ['scan', 'report'];
const TITLE_MAX = 80;

/** A bug a lens found on a scan or a person reported, appended as a queued thing after the idea's own
 *  (never re-numbering them). A twin, by title, is returned with `twin: true` and nothing is written.
 *  `lens` says which role raised it: a person's report is the product owner's, a scan the architect's. */
const STOP = new Set('the a an and or of to in on at is are was were be it its this that with for from by as not no when then than but if so do does did has have had can will would should could into out up'.split(' '));
function words(t) {
  return new Set(String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length > 2 && !STOP.has(w)));
}
/** Two bug titles that say the same thing in different words: most of the shorter one's words are in the other
 *  (two lenses, or a lens and a person's report, find the same flaw and word it their own way). */
function sameBug(a, b) {
  const x = words(a), y = words(b);
  if (!x.size || !y.size) return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / Math.min(x.size, y.size) >= 0.6 && both / (x.size + y.size - both) >= 0.4;
}

/** `open` (optional): the ids of things not done. A bug already fixed is not a twin of the same words filed again:
 *  it came back, and it is filed again. Without it every bug counts. */
function addBug(dir, bug, open) {
  const spec = load(dir);
  if (!BUG_SOURCES.includes(bug.source)) throw new Invalid('bug source must be scan or report');
  const title = str(bug.title, 'bug title').replace(/\s+/g, ' ').slice(0, TITLE_MAX).trim();
  const criteria = strList(bug.criteria || [], 'bug criteria').slice(0, 3);
  if (!criteria.length) throw new Invalid('a bug needs one check: what must be true once it is fixed');
  const twin = spec.items.find((i) => i.kind === 'bug' && (!open || open.has(i.id)) && sameBug(i.title, title));
  if (twin) return Object.assign({ twin: true }, twin);
  const it = { id: nextId(spec), title, criteria, source: bug.source, kind: 'bug', lens: bug.source === 'report' ? 'product' : 'technical' };
  if (bug.by) it.by = str(bug.by, 'bug by');
  spec.items.push(it);
  save(dir, spec);
  return it;
}

/** Why the idea cannot be agreed yet; [] when it can. */
/** Checks that say a thing "works" without saying what is seen, and give no example to look for: nothing a test or
 *  a person can verify. The interviewer is told (never the person) so it can ask or decide before the read-back. */
const VAGUE = /\b(works?|working|correctly|properly|as expected|successfully|functions?|is fine|is ok(ay)?)\b/i;
function vagueChecks(spec) {
  const out = [];
  for (const it of spec.items || []) {
    for (const c of it.criteria || []) {
      if (VAGUE.test(c) && !/['"\u2018\u2019\u201c\u201d]\S|\d/.test(c)) out.push(it.title + ': ' + c);
    }
  }
  return out;
}

function agreeProblems(spec) {
  const out = [];
  if (!spec.items.length) out.push('nothing to build yet');
  for (const it of spec.items) if (!it.criteria.length) out.push('"' + it.title + '" has no check (where you go, what you do, what you see)');
  const gateKeys = Object.keys(cz.loadRails().rule || {});
  const missing = gateKeys.filter((g) => !spec.gates[g]);
  if (missing.length) out.push('not yet known: ' + missing.join(', '));
  if (spec.refused) out.push('refused: ' + spec.refused);
  return out;
}

/** A stack the person volunteered: every part must be an option in stack.json. Returns {ok, off[]}. */
function checkStack(parts) {
  const st = loadStack();
  const known = new Map();
  for (const cap of Object.keys(st.capabilities || {})) {
    for (const key of Object.keys(st.capabilities[cap].options || {})) known.set(key, cap);
  }
  const off = parts.filter((p) => !known.has(p));
  return { ok: off.length === 0, off, known };
}

/** Rules attached by the gates answered yes. */
function railsFor(spec) {
  return Object.keys(spec.gates).filter((g) => spec.gates[g].value).sort();
}

module.exports = { vagueChecks,
  Invalid, SOURCES, SHAPES, applyChange,
  loadInterview, loadStack, loadHosting, terms, slugify, homeDir, cohditDir, specPath, load, save, readLocal, writeLocal,
  registry, saveRegistry, newProject, sessionRepo, findProject, applyPatch, addBug, sameBug, agreeProblems, checkStack, railsFor,
  nextId, raiseIdFloor,
};
