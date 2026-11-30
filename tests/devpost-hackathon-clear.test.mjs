import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 13: Clearing removes everything this package wrote,
// regardless of prior progress.
// **Validates: Requirements 21.1, 21.2, 21.5**
//
// Runs the whole package (every script of site.json, in order, ending with start.js) against a stub DOM,
// as in devpost-hackathon-bestiary.test.mjs. Real layout, transitions and native focus cannot run here.
//
// Known gap (design.md, NOTES.md, task 11.3): the engine passes no abort reason, so a popup clear (a plain
// abort) leaves the Visit key behind, and the theme CSS the platform injected is outside this package's
// reach. This file asserts that gap as it is; only the Death_Screen "Clear theme" path erases the key.
const root = new URL('../', import.meta.url);
const dir = new URL('src/sites/devpost-hackathon/', root);
const siteJson = JSON.parse(await readFile(new URL('site.json', dir), 'utf8'));
// chains.js has its own tests (devpost-chains.test.mjs); here it is a no-op so the Stage holds only what this file checks.
const sources = await Promise.all(siteJson.scripts.map((name) => (name === 'cobwebs.js' ? '' : name === 'chains.js' ? 'function startChains() {} function startCobwebs() {}' : readFile(new URL(name, dir), 'utf8'))));
assert.equal(siteJson.scripts.at(-1), 'start.js');
const program = new Script(`${sources.join('\n')}
globalThis.exported = { startSite, serializeVisit, VISIT_STORAGE_KEY };`);

const KEY = 'spookify:devpost-hackathon:visit:v2';
const CYCLES = new Script((await readFile(new URL('cycles.js', dir), 'utf8')) + '\n;DEMON_CYCLES').runInNewContext({});
const DEMON_KINDS = ['horned-widow', 'pale-hollow', 'wrapped-brute'];

// ---- Stage side: a minimal stub in the style of the Bestiary tests ----

class FakeClassList {
  constructor(el) { this.el = el; }
  add(name) { const set = new Set(this.el.className.split(/\s+/).filter(Boolean)); set.add(name); this.el.className = [...set].join(' '); }
  toggle(name, force) {
    const set = new Set(this.el.className.split(/\s+/).filter(Boolean));
    const on = force === undefined ? !set.has(name) : Boolean(force);
    if (on) set.add(name); else set.delete(name);
    this.el.className = [...set].join(' ');
    return on;
  }
  contains(name) { return this.el.className.split(/\s+/).includes(name); }
}

class FakeElement {
  constructor(tagName, env) {
    this.tagName = tagName;
    this.env = env;
    this.children = [];
    this.parentNode = null;
    this.firstChild = null;
    this.attributes = {};
    this.style = {};
    this.className = '';
    this.textContent = '';
    this.listeners = {};
    this.classList = new FakeClassList(this);
    this.offsetWidth = 0;
    this.disabled = false;
    env.tables.push(this.listeners);
    env.created.push(this);
  }
  set innerHTML(value) { this.env.htmlWrites.push({ tag: this.tagName, value }); this.firstChild = new FakeElement('svg', this.env); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...kids) { for (const kid of kids) { kid.parentNode = this; this.children.push(kid); } }
  insertBefore(node, ref) {
    node.parentNode = this;
    const at = ref ? this.children.indexOf(ref) : -1;
    if (at < 0) this.children.push(node); else this.children.splice(at, 0, node);
  }
  replaceChildren(...kids) { this.children.forEach((kid) => { kid.parentNode = null; }); this.children = []; this.append(...kids); }
  remove() {
    if (this.env.active && this.contains(this.env.active)) this.env.active = null;
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((kid) => kid !== this);
    this.parentNode = null;
  }
  contains(other) { for (let node = other; node; node = node.parentNode) if (node === this) return true; return false; }
  closest(tag) { for (let node = this; node; node = node.parentNode) if (node.tagName === tag) return node; return null; }
  get isConnected() { for (let node = this; node; node = node.parentNode) if (node === this.env.stage) return true; return false; }
  querySelectorAll(tag) {
    const found = [];
    const visit = (el) => { for (const kid of el.children) { if (kid.tagName === tag) found.push(kid); visit(kid); } };
    visit(this);
    return found;
  }
  getRootNode() { return this.env.rootRef; }
  focus() { if (this.isConnected) this.env.active = this; }
  blur() { if (this.env.active === this) this.env.active = null; }
  addEventListener(type, fn, options) { addListener(this.listeners, type, fn, options); }
  click() { this.dispatch('click', { target: this }); }
  dispatch(type, event = {}) { for (const fn of [...(this.listeners[type] || [])]) fn({ type, target: this, ...event }); }
}

function addListener(table, type, fn, options) {
  (table[type] ||= []).push(fn);
  const signal = options && options.signal;
  if (signal) signal.addEventListener('abort', () => { table[type] = table[type].filter((f) => f !== fn); }, { once: true });
}

// ---- Page side: every write is recorded, so "nothing written" is observable ----

const PAGE_WRITE_METHODS = new Set([
  'setAttribute', 'removeAttribute', 'toggleAttribute', 'append', 'appendChild', 'prepend', 'insertBefore',
  'replaceChildren', 'remove', 'before', 'after', 'insertAdjacentHTML', 'insertAdjacentElement', 'replaceWith',
]);

function makePage(env, tag, { id = '', text = '', rect = null } = {}) {
  const raw = {
    tagName: tag.toUpperCase(),
    localName: tag,
    id,
    className: '',
    textContent: text,
    attrs: {},
    kids: [],
    parentElement: null,
    isConnected: true,
    clientWidth: 1000,
    clientHeight: 800,
    style: new Proxy({}, { set(target, prop, value) { if (env.recording) env.pageWrites.push(`style.${String(prop)}`); target[prop] = value; return true; } }),
    classList: {
      add() { if (env.recording) env.pageWrites.push('classList.add'); },
      remove() { if (env.recording) env.pageWrites.push('classList.remove'); },
      toggle() { if (env.recording) env.pageWrites.push('classList.toggle'); },
      contains: (name) => raw.className.split(/\s+/).includes(name),
    },
    getAttribute(name) { return this.attrs[name] ?? null; },
    hasAttribute(name) { return name in this.attrs; },
    closest() { return null; },
    contains(other) { for (let node = other; node; node = node.parentElement) if (node === this) return true; return false; },
    getBoundingClientRect() { return rect || { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; },
    querySelectorAll(selector) {
      const found = [];
      const visit = (el) => { for (const kid of el.kids) { if (selector === 'p' && kid.localName === 'p') found.push(kid); visit(kid); } };
      visit(this);
      return found;
    },
    get previousElementSibling() {
      const list = this.parentElement ? this.parentElement.kids : [];
      const at = list.indexOf(this);
      return at > 0 ? list[at - 1] : null;
    },
  };
  return new Proxy(raw, {
    get(target, prop, receiver) {
      if (PAGE_WRITE_METHODS.has(prop)) return () => { if (env.recording) env.pageWrites.push(prop); };
      return Reflect.get(target, prop, receiver);
    },
    set(target, prop, value, receiver) {
      if (env.recording) env.pageWrites.push(`set ${String(prop)}`);
      return Reflect.set(target, prop, value, receiver);
    },
  });
}

function adopt(parent, kid) { parent.kids.push(kid); kid.parentElement = parent; }

function snapshot(el) {
  return {
    tag: el.localName,
    id: el.id,
    className: el.className,
    attrs: { ...el.attrs },
    style: { ...el.style },
    text: el.textContent,
    kids: el.kids.map(snapshot),
  };
}

function makeEnv(scenario) {
  const env = {
    tables: [], created: [], htmlWrites: [], pageWrites: [], cookieWrites: [], recording: false,
    active: null, rootRef: null, stage: null, observers: [], frames: new Map(), timers: new Map(),
    storage: new Map(), keysWritten: new Set(),
  };
  env.rootRef = { get activeElement() { return env.active; } };
  env.stage = new FakeElement('div', env);

  // The page: html > body > (banner with logo row, container with paragraphs, sidebar tag).
  const html = makePage(env, 'html');
  const body = makePage(env, 'body');
  const header = makePage(env, 'div', { id: 'challenge-header' });
  const logo = makePage(env, 'div', { id: 'logo-container', rect: { top: 60, left: 0, right: 800, bottom: 200, width: 800, height: 140 } });
  const container = makePage(env, 'div', { id: 'container' });
  adopt(html, body); adopt(body, header); adopt(header, logo); adopt(body, container);
  for (const text of scenario.paragraphs) adopt(container, makePage(env, 'p', { text }));
  let tagEl = null;
  if (scenario.pageTag !== null) {
    const info = makePage(env, 'div', { id: 'challenge-information' });
    tagEl = makePage(env, 'span', { text: scenario.pageTag });
    adopt(body, info); adopt(info, tagEl);
  }
  const before = JSON.stringify(snapshot(html));

  const docTable = {};
  const winTable = {};
  env.tables.push(docTable, winTable);
  const doc = {
    documentElement: html,
    body,
    adoptedStyleSheets: [],
    activeElement: null,
    createElement: (tag) => new FakeElement(tag, env),
    addEventListener: (type, fn, options) => addListener(docTable, type, fn, options),
    get cookie() { return ''; },
    set cookie(value) { env.cookieWrites.push(String(value)); },
    querySelector(selector) {
      switch (selector) {
        case '#challenge-header': return header;
        case '#container': return container;
        case '#challenge-header #logo-container': return logo;
        case '#challenge-information .theme-label': return tagEl;
        default: return null; // no top bar, no Help_Button
      }
    },
  };
  class FakeSheet { replaceSync(css) { this.css = css; } }
  class FakeObserver {
    constructor(fn) { this.fn = fn; this.disconnected = false; env.observers.push(this); }
    observe() { this.disconnected = false; }
    unobserve() {}
    disconnect() { this.disconnected = true; }
  }
  let nextId = 1;
  const storage = {
    getItem: (key) => (env.storage.has(key) ? env.storage.get(key) : null),
    setItem: (key, value) => { env.keysWritten.add(key); env.storage.set(key, String(value)); },
    removeItem: (key) => { env.storage.delete(key); },
  };
  const sandbox = {
    document: doc,
    window: {
      addEventListener: (type, fn, options) => addListener(winTable, type, fn, options),
      innerHeight: 800,
    },
    location: { pathname: scenario.path },
    sessionStorage: storage,
    AbortController,
    crypto: { getRandomValues: (array) => { for (let i = 0; i < array.length; i += 1) array[i] = (scenario.visit.seed + i * 7919) >>> 0; return array; } },
    CSSStyleSheet: FakeSheet,
    MutationObserver: FakeObserver,
    ResizeObserver: FakeObserver,
    getComputedStyle: () => ({ position: 'static', getPropertyValue: () => '' }),
    requestAnimationFrame: (fn) => { const id = nextId++; env.frames.set(id, fn); return id; },
    cancelAnimationFrame: (id) => { env.frames.delete(id); },
    setTimeout: (fn) => { const id = nextId++; env.timers.set(id, fn); return id; },
    clearTimeout: (id) => { env.timers.delete(id); },
  };
  program.runInNewContext(sandbox);
  env.api = sandbox.exported;
  env.doc = doc;
  env.before = before;
  env.html = html;
  if (scenario.visit) env.storage.set(KEY, env.api.serializeVisit(scenario.visit));
  env.keysWritten.clear();
  env.controller = new AbortController();
  env.context = { stage: env.stage, signal: env.controller.signal, reducedMotion: scenario.reducedMotion, addStyles() {} };
  return env;
}

// ---- Scenarios ----

function buildVisit(kind, { demonKind, seed, step }) {
  const base = { version: 2, demonKind, seed, sequence: [...CYCLES[demonKind]], step, marks: Array.from({ length: step }, (_, i) => i), mistakes: 0, stage: 1, outcome: 'active' };
  switch (kind) {
    case 'active0': return base;
    case 'active1': return { ...base, mistakes: 1, stage: 2 };
    case 'active2': return { ...base, mistakes: 2, stage: 3 };
    case 'exorcised': return { ...base, step: 3, marks: [], outcome: 'exorcised' };
    default: return { ...base, mistakes: 3, stage: 3, outcome: 'dead' };
  }
}

const paragraphs = fc.array(fc.constantFrom('Prize details', 'Judging criteria apply', '  ', 'Submit your project'), { maxLength: 10 });
const visitParts = fc.record({
  demonKind: fc.constantFrom(...DEMON_KINDS),
  seed: fc.integer({ min: 0, max: 0xffffffff }),
  step: fc.integer({ min: 0, max: 2 }),
});
const scenarioArb = fc.record({
  state: fc.constantFrom('active0', 'active1', 'active2', 'exorcised', 'dead'),
  parts: visitParts,
  path: fc.constantFrom('/', '/resources', '/rules'),
  paragraphs,
  pageTag: fc.constantFrom(null, 'Machine Learning/AI', 'Web'),
  reducedMotion: fc.boolean(),
  clicks: fc.array(fc.nat(30), { maxLength: 8 }),
  useClear: fc.boolean(),
  mutateFirst: fc.boolean(),
}).map((s) => ({ ...s, visit: buildVisit(s.state, s.parts) }));

function ritualButtons(env) {
  const list = env.stage.children.find((el) => el.tagName === 'ul');
  return { list, buttons: list ? list.querySelectorAll('button') : [] };
}

function startScenario(scenario) {
  const env = makeEnv(scenario);
  env.recording = true;
  const handle = env.api.startSite(env.context);
  assert.ok(handle, 'startSite runs: both anchors are present');
  // Page mutations may arrive before the player clicks, leaving a rescan pending during the clicks.
  if (scenario.mutateFirst) for (const observer of [...env.observers]) if (observer.fn) observer.fn([]);
  for (const pick of scenario.clicks) {
    const { list, buttons } = ritualButtons(env);
    if (!buttons.length) break;
    const button = buttons[pick % buttons.length];
    list.dispatch('click', { target: button });
  }
  // Let the pending work of a live page happen: layout frames, measuring, and a content rescan.
  for (const [id, fn] of [...env.frames]) { env.frames.delete(id); fn(); }
  for (const observer of [...env.observers]) if (observer.fn) observer.fn([]);
  env.handle = handle;
  return env;
}

const deathOverlay = (env) => env.stage.children.find((el) => el.className.split(' ').includes('death-screen')) || null;
const clearButtonOf = (env) => {
  const overlay = deathOverlay(env);
  return overlay ? overlay.querySelectorAll('button').find((el) => el.textContent === 'Clear theme') : null;
};

// Everything this package may have created is gone. The Visit key is checked by the caller.
function assertCleared(env, label) {
  assert.equal(env.stage.children.length, 0, `${label}: no stage element remains`);
  assert.deepEqual(env.created.filter((el) => el !== env.stage && el.isConnected).map((el) => el.tagName), [], `${label}: no created element is still in the stage`);
  assert.equal(env.doc.adoptedStyleSheets.length, 0, `${label}: no scramble or Symbol sheet remains`);
  const listeners = env.tables.reduce((sum, table) => sum + Object.values(table).reduce((n, list) => n + list.length, 0), 0);
  assert.equal(listeners, 0, `${label}: no listener remains`);
  assert.deepEqual(env.observers.filter((observer) => !observer.disconnected).length, 0, `${label}: every observer is disconnected`);
  assert.equal(env.frames.size, 0, `${label}: no animation frame is pending`);
  assert.equal(env.timers.size, 0, `${label}: no timer is pending`);
  assert.deepEqual(env.pageWrites, [], `${label}: no page attribute, class, inline style or node was written`);
  assert.deepEqual(env.cookieWrites, [], `${label}: no cookie was written`);
  assert.equal(JSON.stringify(snapshotOf(env)), env.before, `${label}: the page is identical to its state before the theme`);
  assert.ok([...env.keysWritten].every((key) => key === KEY), `${label}: the Visit key is the only storage key written`);
}
const snapshotOf = (env) => snapshot(env.html);

function assertRunning(env) {
  const outcome = env.handle.visit().outcome;
  const sheets = env.doc.adoptedStyleSheets;
  const scramble = sheets.filter((sheet) => sheet.css.includes('Spookify Scramble')).length;
  assert.equal(scramble, outcome === 'exorcised' ? 0 : 1, 'the scramble sheet follows the outcome while running');
  if (outcome === 'exorcised') assert.equal(sheets.length, 0, 'an exorcised page carries no sheet');
  assert.ok(env.stage.children.length > 0, 'the package mounted stage elements');
  assert.equal(env.pageWrites.length, 0, 'nothing was written to the page while running');
}

function runScenario(scenario) {
  const env = startScenario(scenario);
  assertRunning(env);
  const outcome = env.handle.visit().outcome;
  const clear = scenario.useClear && outcome === 'dead' ? clearButtonOf(env) : null;
  if (clear) {
    clear.click();
    assertCleared(env, 'after Clear theme');
    assert.equal(env.storage.has(KEY), false, 'Clear theme erases the Visit key');
    env.controller.abort(); // the engine's own abort afterwards changes nothing
    assertCleared(env, 'after Clear theme and engine abort');
    assert.equal(env.storage.has(KEY), false);
  } else {
    env.controller.abort();
    assertCleared(env, 'after abort');
    assert.equal(env.storage.has(KEY), true, 'a plain abort keeps the Visit key (known popup-clear gap)');
  }
  return outcome;
}

test('Property 13: clearing leaves nothing of the package behind, for every state and progress', () => {
  fc.assert(fc.property(scenarioArb, (scenario) => { runScenario(scenario); }), { numRuns: 150 });
});

const fixedParts = { demonKind: 'horned-widow', seed: 12345, step: 1 };
const fixed = (state, extra = {}) => ({
  state, parts: fixedParts, path: '/', paragraphs: ['Prize details', 'Judging criteria apply', 'Submit your project', 'Rules text'],
  pageTag: 'Web', reducedMotion: false, clicks: [], useClear: false, visit: buildVisit(state, fixedParts), ...extra,
});

for (const state of ['active0', 'active1', 'active2', 'exorcised', 'dead']) {
  test(`a plain abort clears every trace but keeps the Visit key (${state})`, () => {
    runScenario(fixed(state));
  });
}

test('Death_Screen "Clear theme" removes the Visit key and everything else', () => {
  const env = startScenario(fixed('dead'));
  assert.ok(deathOverlay(env), 'a dead Visit shows the Death_Screen at once');
  assert.equal(env.storage.has(KEY), true);
  clearButtonOf(env).click();
  assertCleared(env, 'after Clear theme');
  assert.equal(env.storage.has(KEY), false);
});

test('a popup clear is a plain abort: the Visit key survives it (known gap)', () => {
  const env = startScenario(fixed('dead'));
  env.controller.abort();
  assertCleared(env, 'after popup clear');
  assert.equal(env.storage.has(KEY), true, 'known gap: the engine gives no abort reason, so the key stays until the player clears it');
});

test('Exorcism removes the scramble and Symbol sheets before any clear', () => {
  const env = startScenario(fixed('exorcised'));
  assert.equal(env.doc.adoptedStyleSheets.length, 0);
  env.controller.abort();
  assertCleared(env, 'after abort');
});

test('the harness is not vacuous: Symbols are placed, and clicks can kill a live Visit before Clear theme', () => {
  const scenario = fixed('active2');
  const env = startScenario(scenario);
  assert.equal(env.doc.adoptedStyleSheets.length, 2, 'scramble sheet and Symbol sheet while active');
  const { list, buttons } = ritualButtons(env);
  assert.ok(buttons.length > 0, 'the keyboard list mirrors the placed Symbols');
  let guard = 0;
  while (env.handle.visit().outcome === 'active' && guard < 20) {
    const current = ritualButtons(env).buttons;
    const before = env.handle.visit();
    for (const button of current) {
      list.dispatch('click', { target: button });
      if (env.handle.visit() !== before) break;
    }
    guard += 1;
  }
  assert.notEqual(env.handle.visit().outcome, 'active', 'clicking every Symbol ends the Visit');
  if (env.handle.visit().outcome === 'dead') {
    assert.ok(deathOverlay(env), 'death shows the Death_Screen');
    clearButtonOf(env).click();
    assertCleared(env, 'after death by clicks and Clear theme');
    assert.equal(env.storage.has(KEY), false);
  } else {
    env.controller.abort();
    assertCleared(env, 'after exorcism by clicks and abort');
  }
});
