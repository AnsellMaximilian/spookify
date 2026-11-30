import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

// Task 8.5 (Requirements 14.2, 14.3, 14.5, 14.6, 15.1, 15.2, 16.8). Real DOM behaviour (transitions, layout,
// native focus order, image decoding) cannot run here. The package scripts are concatenated in site.json order
// and run under node:vm with a minimal DOM stub, as in devpost-hackathon-bestiary.test.mjs, then startSite()
// drives the whole wiring: Death_Screen, Exorcism, restart, clear and the engine-abort path.
const root = new URL('../', import.meta.url);
const dir = new URL('src/sites/devpost-hackathon/', root);
const siteJson = JSON.parse(await readFile(new URL('site.json', dir), 'utf8'));
// chains.js has its own tests (devpost-chains.test.mjs); here it is a no-op so the Stage holds only what this file checks.
const parts = await Promise.all(siteJson.scripts.map((name) => (name === 'cobwebs.js' ? '' : name === 'chains.js' ? 'function startChains() {} function startCobwebs() {}' : readFile(new URL(name, dir), 'utf8'))));
const source = parts.join('\n')
  + '\nglobalThis.exported = { startSite, serializeVisit, parseVisit, VISIT_STORAGE_KEY, judgeClick,'
  + ' HACKATHON_EXORCISED_TEXT, HACKATHON_RESTART_TEXT, DEATH_START_AGAIN_LABEL, DEATH_CLEAR_LABEL,'
  + ' BURNING_IMAGES, SKELETON_IMAGE, VICTORY_OK_LABEL, HACKATHON_BURN_MS, HACKATHON_VICTORY_DELAY_MS };';

class FakeClassList {
  constructor(el) { this.el = el; }
  names() { return this.el.className.split(/\s+/).filter(Boolean); }
  add(name) { const set = new Set(this.names()); set.add(name); this.el.className = [...set].join(' '); }
  remove(name) { this.el.className = this.names().filter((n) => n !== name).join(' '); }
  contains(name) { return this.names().includes(name); }
  toggle(name, force) {
    const on = force === undefined ? !this.contains(name) : Boolean(force);
    if (on) this.add(name); else this.remove(name);
    return on;
  }
}

function addListener(table, type, fn, options) {
  (table[type] ||= []).push(fn);
  const signal = options && options.signal;
  if (signal) signal.addEventListener('abort', () => { table[type] = table[type].filter((f) => f !== fn); }, { once: true });
}

class FakeElement {
  constructor(tagName, rootRef) {
    this.tagName = tagName;
    this.root = rootRef;
    this.children = [];
    this.parentNode = null;
    this.attributes = {};
    this.style = {};
    this.className = '';
    this.textWrites = [];
    this._text = '';
    this.listeners = {};
    this.classList = new FakeClassList(this);
    this.offsetWidth = 0;
    this.disabled = false;
    this.nodeType = 1;
  }
  get textContent() { return this._text; }
  set textContent(value) { this._text = String(value); this.textWrites.push(this._text); }
  set innerHTML(value) { this.children = []; if (value) this.append(new FakeElement('svg', this.root)); }
  get firstChild() { return this.children[0] || null; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...kids) { for (const kid of kids) { kid.parentNode = this; this.children.push(kid); } }
  insertBefore(kid, ref) {
    kid.parentNode = this;
    const at = this.children.indexOf(ref);
    this.children.splice(at < 0 ? this.children.length : at, 0, kid);
  }
  replaceChildren(...kids) { this.children.forEach((kid) => { kid.parentNode = null; }); this.children = []; this.append(...kids); }
  remove() {
    if (this.root.activeElement && this.contains(this.root.activeElement)) this.root.activeElement = null;
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((kid) => kid !== this);
    this.parentNode = null;
  }
  contains(other) { for (let node = other; node; node = node.parentNode) if (node === this) return true; return false; }
  get isConnected() { for (let node = this; node; node = node.parentNode) if (node === this.root.stage) return true; return false; }
  closest(selector) { for (let node = this; node; node = node.parentNode) if (node.tagName === selector) return node; return null; }
  querySelectorAll(tag) {
    const found = [];
    const visit = (el) => { for (const kid of el.children) { if (kid.tagName === tag) found.push(kid); visit(kid); } };
    visit(this);
    return found;
  }
  getRootNode() { return this.root; }
  focus() { if (this.isConnected) this.root.activeElement = this; }
  blur() { if (this.root.activeElement === this) this.root.activeElement = null; }
  addEventListener(type, fn, options) { addListener(this.listeners, type, fn, options); }
  click() { this.dispatch('click', { target: this }); }
  dispatch(type, event = {}) { for (const fn of [...(this.listeners[type] || [])]) fn({ type, target: this, ...event }); }
}

const STORED_VISIT = { version: 2, demonKind: 'horned-widow', seed: 5, sequence: [0, 1, 2], step: 0, marks: [], mistakes: 0, stage: 1, outcome: 'active' };
const PATHS = { overview: '/', resources: '/resources', rules: '/rules' };

// visit: stored Visit fields to preload. path(api): the page path, chosen after the scripts load.
function setup({ visit = {}, path = null, words = [1, 222], reducedMotion = false } = {}) {
  const rootRef = { activeElement: null, stage: null };
  const stage = new FakeElement('div', rootRef);
  rootRef.stage = stage;
  const windowListeners = {};
  const documentListeners = {};
  const frames = new Map();
  let nextFrame = 1;
  const scrolls = [];
  const pendingTimers = new Map();
  let nextTimer = 1;
  const storage = new Map();
  const queue = [...words];

  const paragraphs = [];
  const container = { nodeType: 1, querySelectorAll: () => paragraphs };
  for (let i = 0; i < 12; i += 1) {
    paragraphs.push({
      nodeType: 1, localName: 'p', textContent: 'Paragraph text ' + i, parentElement: container,
      previousElementSibling: paragraphs[i - 1] || null,
      closest: (selector) => (selector === 'p' ? paragraphs[i] : null),
    });
  }
  const anchors = { '#challenge-header': {}, '#container': container };
  const doc = {
    createElement: (tag) => new FakeElement(tag, rootRef),
    querySelector: (selector) => anchors[selector] || null,
    documentElement: { clientWidth: 1000, clientHeight: 800 },
    body: null,
    adoptedStyleSheets: [],
    addEventListener: (type, fn, options) => addListener(documentListeners, type, fn, options),
  };
  class FakeSheet { replaceSync(css) { this.css = css; } }
  class FakeObserver { observe() {} unobserve() {} disconnect() {} }
  const location = { pathname: '/' };
  const sandbox = {
    document: doc,
    location,
    window: { innerHeight: 800, scrollTo: (options) => { scrolls.push({ ...options }); }, addEventListener: (type, fn, options) => addListener(windowListeners, type, fn, options) },
    sessionStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(k, v); },
      removeItem: (k) => { storage.delete(k); },
    },
    crypto: { getRandomValues: (array) => { array[0] = queue.shift(); return array; } },
    AbortController,
    CSSStyleSheet: FakeSheet,
    requestAnimationFrame: (fn) => { const id = nextFrame++; frames.set(id, fn); return id; },
    cancelAnimationFrame: (id) => { frames.delete(id); },
    setTimeout: (fn, ms) => { const id = nextTimer++; pendingTimers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => { pendingTimers.delete(id); },
    ResizeObserver: FakeObserver,
    MutationObserver: FakeObserver,
  };
  new Script(source).runInNewContext(sandbox);
  const api = sandbox.exported;
  if (path) location.pathname = PATHS[path(api)];
  const stored = { ...STORED_VISIT, ...visit };
  if (!('marks' in visit)) stored.marks = Array.from({ length: stored.step < 3 ? stored.step : 0 }, (_, i) => i);
  storage.set(api.VISIT_STORAGE_KEY, api.serializeVisit(stored));
  const storedText = storage.get(api.VISIT_STORAGE_KEY);

  const controller = new AbortController();
  const context = { stage, signal: controller.signal, reducedMotion, addStyles() {} };
  const handle = api.startSite(context);

  const all = () => { const out = []; const walk = (el) => { for (const kid of el.children) { out.push(kid); walk(kid); } }; walk(stage); return out; };
  const byClass = (cls) => all().filter((el) => el.className.split(' ').includes(cls));
  const key = (name, extra = {}) => {
    const event = { key: name, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...extra };
    for (const fn of [...(windowListeners.keydown || [])]) fn(event);
    return event;
  };
  const deathControls = () => byClass('death-control');
  const victoryControls = () => byClass('victory-control');
  // Runs the earliest pending timer and returns its delay in ms, or null when none is pending.
  const tick = () => {
    const [id, timer] = pendingTimers.entries().next().value || [];
    if (!timer) return null;
    pendingTimers.delete(id);
    timer.fn();
    return timer.ms;
  };
  const list = () => stage.children.find((el) => el.getAttribute('aria-label') === 'Ritual paragraphs');
  const liveRegion = () => stage.children.find((el) => el.getAttribute('aria-live') === 'polite' && el.className === '');
  const announcements = () => (liveRegion() ? liveRegion().textWrites.filter(Boolean) : []);
  const loadImages = () => byClass('bn-img').forEach((img) => img.dispatch('load'));
  const storedVisit = () => (storage.has(api.VISIT_STORAGE_KEY) ? api.parseVisit(storage.get(api.VISIT_STORAGE_KEY)) : null);
  // Ritual_Paragraph buttons, with the Symbol and tab each one stands for, read from the keyboard list.
  const ritualButtons = () => list().querySelectorAll('button').map((button) => {
    const m = /symbol ([ABC])$/.exec(button.textContent);
    return { button, click: { symbolKind: 'ABC'.indexOf(m[1]) } };
  });
  const clickRitual = (wanted) => {
    const v = handle.visit();
    const choice = ritualButtons().find((item) => api.judgeClick(v.step, item.click, v.sequence) === wanted);
    assert.ok(choice, wanted ? 'a correct paragraph exists' : 'a wrong paragraph exists');
    list().dispatch('click', { target: choice.button });
  };
  return {
    api, handle, stage, root: rootRef, storage, storedText, storedVisit, controller, windowListeners, documentListeners,
    doc, byClass, key, deathControls, victoryControls, tick, scrolls, pendingTimers, announcements, loadImages, clickRitual, all, frames, paragraphs,
  };
}

const heading = (s) => s.byClass('death-heading')[0];
const startButton = (s) => s.deathControls()[0];
const clearButton = (s) => s.deathControls()[1];
const sheets = (s) => s.doc.adoptedStyleSheets;
const scrambleSheets = (s) => sheets(s).filter((sheet) => sheet.css.includes('@font-face'));

test('a stored dead Visit shows the Death_Screen at once: alertdialog, heading, focus on "Start again"', () => {
  const s = setup({ visit: { outcome: 'dead', mistakes: 3, stage: 3 } });
  const overlay = s.byClass('death-screen')[0];
  assert.ok(overlay);
  assert.equal(overlay.getAttribute('role'), 'alertdialog');
  assert.equal(overlay.getAttribute('aria-modal'), 'true');
  assert.equal(heading(s).textContent, 'You have been possessed');
  assert.equal(overlay.getAttribute('aria-labelledby'), heading(s).id);
  assert.deepEqual(s.deathControls().map((el) => el.textContent), [s.api.DEATH_START_AGAIN_LABEL, s.api.DEATH_CLEAR_LABEL]);
  assert.equal(s.root.activeElement, startButton(s));
  assert.equal(s.byClass('death-screen').length, 1, 'one overlay only');
});

test('Tab wraps inside the Death_Screen in both directions, and stray focus is pulled back in', () => {
  const s = setup({ visit: { outcome: 'dead', mistakes: 3, stage: 3 } });
  assert.equal(s.key('Tab').defaultPrevented, true);
  assert.equal(s.root.activeElement, clearButton(s));
  assert.equal(s.key('Tab').defaultPrevented, true);
  assert.equal(s.root.activeElement, startButton(s), 'forward wrap');
  assert.equal(s.key('Tab', { shiftKey: true }).defaultPrevented, true);
  assert.equal(s.root.activeElement, clearButton(s), 'backward wrap');
  s.root.activeElement = null; // focus escaped to the page
  s.key('Tab');
  assert.equal(s.root.activeElement, startButton(s));
  s.root.activeElement = null;
  s.key('Tab', { shiftKey: true });
  assert.equal(s.root.activeElement, clearButton(s));
  assert.equal(s.key('Enter').defaultPrevented, false, 'other keys are left alone');
});

test('the third mistake persists the dead Visit, closes an open Bestiary, announces, and moves focus to the Death_Screen', () => {
  const s = setup({ visit: { mistakes: 2, stage: 3 } });
  assert.equal(s.byClass('death-screen').length, 0);
  s.stage.children.find((el) => el.className === 'bestiary-button').click();
  assert.equal(s.byClass('bestiary-backdrop').length, 1);
  s.clickRitual(false);
  assert.equal(s.storedVisit().outcome, 'dead', 'saved before it is shown');
  assert.equal(s.byClass('bestiary-backdrop').length, 0, 'only one modal holds focus');
  assert.equal(s.byClass('death-screen').length, 1);
  assert.equal(s.root.activeElement, startButton(s));
  assert.deepEqual(s.announcements(), ['Third mistake. The demon has possessed you.']);
});

test('"Start again" reseeds: new kind and seed, Stage 1, fresh Visit stored, overlay gone, scramble kept', () => {
  const s = setup({ visit: { outcome: 'dead', mistakes: 3, stage: 3 }, words: [1, 222] });
  const before = s.storedVisit();
  startButton(s).click();
  const after = s.storedVisit();
  assert.ok(after, 'the new Visit is stored');
  assert.notEqual(after.demonKind, before.demonKind);
  assert.notEqual(after.seed, before.seed);
  assert.equal(after.demonKind, 'pale-hollow');
  assert.equal(after.seed, 222);
  assert.deepEqual({ step: after.step, mistakes: after.mistakes, stage: after.stage, outcome: after.outcome }, { step: 0, mistakes: 0, stage: 1, outcome: 'active' });
  assert.equal(s.handle.visit().seed, 222);
  assert.equal(s.byClass('death-screen').length, 0);
  assert.equal(s.root.activeElement, null);
  assert.equal(scrambleSheets(s).length, 1, 'the page stays scrambled');
  assert.equal(sheets(s).length, 2, 'Symbols are placed again');
  assert.deepEqual(s.announcements(), [s.api.HACKATHON_RESTART_TEXT]);
});

test('"Clear theme" removes the Stage contents, the scramble sheet, the listeners and the Visit key', () => {
  const s = setup({ visit: { outcome: 'dead', mistakes: 3, stage: 3 } });
  assert.ok(s.storage.has(s.api.VISIT_STORAGE_KEY));
  clearButton(s).click();
  assert.equal(s.stage.children.length, 0);
  assert.equal(s.storage.has(s.api.VISIT_STORAGE_KEY), false);
  assert.equal(s.storage.size, 0, 'nothing else was stored');
  assert.equal(sheets(s).length, 0);
  assert.equal((s.windowListeners.keydown || []).length, 0);
  assert.equal((s.documentListeners.click || []).length, 0);
  assert.equal(s.frames.size, 0);
  assert.equal(s.root.activeElement, null);
});

test('Exorcism: fonts return, Symbols go, banner banished, one announcement, the open Bestiary says nothing about it', () => {
  const s = setup({ visit: { step: 2, stage: 2, mistakes: 1 } });
  assert.equal(scrambleSheets(s).length, 1);
  assert.equal(sheets(s).length, 2, 'scramble sheet and Symbols sheet');
  s.loadImages();
  const bestiaryButton = s.stage.children.find((el) => el.className === 'bestiary-button');
  bestiaryButton.click();
  assert.equal(s.byClass('bestiary-mark').length, 0, 'the book does not say which demon is this Visit\'s');

  s.clickRitual(true);

  assert.equal(s.storedVisit().outcome, 'exorcised', 'saved');
  assert.equal(s.handle.visit().outcome, 'exorcised');
  assert.equal(sheets(s).length, 0, 'scramble sheet and Symbols removed');
  assert.equal(s.byClass('death-screen').length, 0);
  assert.deepEqual(s.announcements(), [s.api.HACKATHON_EXORCISED_TEXT], 'exactly one announcement');
  assert.equal(s.byClass('bestiary-mark').length, 0, 'nor that it was banished');

  while (s.tick() !== null); // flash, skeleton and Victory_Screen timers
  s.loadImages();
  assert.equal(s.byClass('bn-img').at(-1).src, s.api.SKELETON_IMAGE, 'the banner shows the skeleton');

  // The rest of the theme stays: the Bestiary and the banner are still mounted, and further clicks count for nothing.
  assert.ok(bestiaryButton.isConnected);
  assert.ok(s.byClass('bn-frame')[0].isConnected);
  s.clickRitual(false);
  assert.equal(s.handle.visit().outcome, 'exorcised');
  assert.deepEqual(s.announcements(), [s.api.HACKATHON_EXORCISED_TEXT]);
});

// The sequence after the last seal: scroll to the top, show the burning demon in the banner's coffin, swap the corpse
// for the skeleton, then show the Victory_Screen. Timers are stepped by hand (tick) because the stub has no clock.
const exorcise = (options) => {
  const s = setup(options);
  s.loadImages();
  s.clickRitual(true);
  return s;
};
const bannerSrc = (s) => s.byClass('bn-img').at(-1).src;
test('Exorcism: the page scrolls to the top and the burning demon of this Visit shows in the banner, not over the page', () => {
  const s = exorcise({ visit: { step: 2, stage: 2, mistakes: 1 } });
  assert.equal(s.storedVisit().outcome, 'exorcised', 'saved before anything is shown');
  assert.deepEqual(s.scrolls, [{ top: 0, left: 0, behavior: 'smooth' }]);
  assert.equal(s.byClass('ex-flash').length, 0, 'no full-screen flash');
  const burning = s.byClass('bn-img').at(-1);
  assert.equal(burning.src, s.api.BURNING_IMAGES['horned-widow']);
  assert.ok(burning.classList.contains('is-burning'));
  assert.ok(s.byClass('bn-well')[0].contains(burning), 'it is in the banner frame');
  assert.equal(s.byClass('victory-screen').length, 0, 'not yet');
  assert.equal(s.tick(), s.api.HACKATHON_BURN_MS.normal, 'it burns for a few seconds, the scroll included');
});
test('Exorcism: each demon kind burns its own image in the banner', () => {
  const cycles = { 'horned-widow': [0, 1, 2], 'pale-hollow': [1, 2, 0], 'wrapped-brute': [2, 0, 1] };
  for (const kind of Object.keys(cycles)) {
    const s = exorcise({ visit: { step: 2, stage: 2, demonKind: kind, sequence: cycles[kind] } });
    assert.equal(bannerSrc(s), s.api.BURNING_IMAGES[kind], kind);
  }
});
test('Exorcism: after the burn the corpse becomes the skeleton, then the Victory_Screen appears and takes focus', () => {
  const s = exorcise({ visit: { step: 2, stage: 2, mistakes: 1 } });
  s.tick(); // the burn ends
  s.loadImages();
  assert.equal(bannerSrc(s), s.api.SKELETON_IMAGE, 'the skeleton replaces the corpse');
  assert.equal(s.byClass('victory-screen').length, 0, 'the skeleton is seen first');
  assert.equal(s.tick(), s.api.HACKATHON_VICTORY_DELAY_MS.normal);
  const overlay = s.byClass('victory-screen')[0];
  assert.ok(overlay);
  assert.equal(overlay.getAttribute('role'), 'dialog');
  assert.equal(overlay.getAttribute('aria-modal'), 'true');
  assert.equal(overlay.getAttribute('aria-labelledby'), s.byClass('victory-heading')[0].id);
  const text = s.byClass('victory-heading')[0].textContent + ' ' + s.byClass('victory-message')[0].textContent;
  assert.equal(/skelet|bone/i.test(text), false, 'the screen does not mention the skeleton');
  assert.equal(s.byClass('victory-message')[0].textContent, 'You have exorcised the demon. You can now read the page.');
  assert.deepEqual(s.victoryControls().map((el) => el.textContent), [s.api.VICTORY_OK_LABEL]);
  assert.equal(s.api.VICTORY_OK_LABEL, 'Okay');
  assert.equal(s.root.activeElement, s.victoryControls()[0]);
  assert.equal(s.byClass('death-screen').length, 0);
  assert.equal(s.tick(), null, 'nothing else is pending');
});
test('Victory_Screen: "Okay" closes it, keeps the Visit, the skeleton and the readable page', () => {
  const s = exorcise({ visit: { step: 2, stage: 2 } });
  while (s.tick() !== null);
  s.loadImages();
  s.victoryControls()[0].click();
  assert.equal(s.byClass('victory-screen').length, 0);
  assert.equal(s.root.activeElement, null);
  assert.equal(s.storedVisit().outcome, 'exorcised');
  assert.equal(bannerSrc(s), s.api.SKELETON_IMAGE);
  assert.equal(sheets(s).length, 0, 'the page stays readable');
});
test('Victory_Screen: Escape closes it, and Tab keeps focus on the one button', () => {
  const s = exorcise({ visit: { step: 2, stage: 2 } });
  while (s.tick() !== null);
  const [ok] = s.victoryControls();
  assert.equal(s.key('Tab').defaultPrevented, true);
  assert.equal(s.root.activeElement, ok);
  s.root.activeElement = null; // focus escaped to the page
  s.key('Tab', { shiftKey: true });
  assert.equal(s.root.activeElement, ok);
  assert.equal(s.key('Enter').defaultPrevented, false, 'other keys are left alone');
  assert.equal(s.key('Escape').defaultPrevented, true);
  assert.equal(s.byClass('victory-screen').length, 0);
});
test('Exorcism with reduced motion: instant scroll, a still glow, shorter waits', () => {
  const s = exorcise({ visit: { step: 2, stage: 2 }, reducedMotion: true });
  assert.deepEqual(s.scrolls, [{ top: 0, left: 0, behavior: 'auto' }]);
  const burning = s.byClass('bn-img').at(-1);
  assert.ok(burning.classList.contains('is-burning-still') && !burning.classList.contains('is-burning'));
  assert.equal(s.tick(), s.api.HACKATHON_BURN_MS.reduced);
  assert.equal(s.tick(), s.api.HACKATHON_VICTORY_DELAY_MS.reduced);
  assert.equal(s.byClass('victory-screen').length, 1);
});
test('engine abort during the burn removes the timers and never shows the Victory_Screen', () => {
  const s = exorcise({ visit: { step: 2, stage: 2 } });
  assert.ok(s.pendingTimers.size > 0);
  s.controller.abort();
  assert.equal(s.pendingTimers.size, 0);
  assert.equal(s.byClass('victory-screen').length, 0);
  assert.equal(s.storedVisit().outcome, 'exorcised', 'the Visit survives');
});
test('a stored exorcised Visit shows the skeleton at once, with no burn and no Victory_Screen', () => {
  const s = setup({ visit: { step: 3, outcome: 'exorcised' } });
  assert.deepEqual(s.scrolls, []);
  assert.equal(s.byClass('victory-screen').length, 0);
  assert.equal(s.pendingTimers.size, 0);
  assert.equal(bannerSrc(s), s.api.SKELETON_IMAGE);
});
test('a stored exorcised Visit starts without scramble or Symbols', () => {
  const s = setup({ visit: { step: 3, outcome: 'exorcised' } });
  assert.equal(sheets(s).length, 0);
  assert.equal(s.byClass('death-screen').length, 0);
});

test('engine abort keeps the Visit key and removes everything else', () => {
  const s = setup({ visit: { step: 1, mistakes: 1, stage: 2 } });
  assert.equal(scrambleSheets(s).length, 1);
  s.controller.abort();
  assert.equal(s.storage.get(s.api.VISIT_STORAGE_KEY), s.storedText, 'Visit survives a tab change or popup clear');
  assert.equal(s.stage.children.length, 0);
  assert.equal(sheets(s).length, 0);
  assert.equal((s.windowListeners.keydown || []).length, 0);
});

test('engine abort while the Death_Screen shows removes it but keeps the Visit key', () => {
  const s = setup({ visit: { outcome: 'dead', mistakes: 3, stage: 3 } });
  assert.equal(s.byClass('death-screen').length, 1);
  s.controller.abort();
  assert.equal(s.byClass('death-screen').length, 0);
  assert.equal(s.stage.children.length, 0);
  assert.equal(s.storage.get(s.api.VISIT_STORAGE_KEY), s.storedText);
  assert.equal(s.root.activeElement, null);
});
test('a correct click marks its paragraph: lit, stored, and a second click on it does nothing', () => {
  const s = setup();
  const visitBefore = s.handle.visit();
  assert.deepEqual(JSON.parse(JSON.stringify(visitBefore.marks)), []);
  assert.equal(s.doc.adoptedStyleSheets.some((sheet) => sheet.css.includes('inset 6px')), false, 'nothing is lit before a click');
  const listed = () => s.stage.children.find((el) => el.getAttribute('aria-label') === 'Ritual paragraphs').querySelectorAll('button').length;
  const total = listed();
  s.clickRitual(true);
  const visit = s.handle.visit();
  assert.equal(visit.step, 1);
  assert.equal(visit.marks.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(s.storedVisit().marks)), JSON.parse(JSON.stringify(visit.marks)), 'the mark is stored with the Visit');
  assert.ok(s.doc.adoptedStyleSheets.some((sheet) => sheet.css.includes('inset 6px')), 'the clicked paragraph is lit');
  assert.equal(listed(), total - 1, 'a marked paragraph is not offered to the keyboard again');
  // A real click on the marked paragraph: no mistake, no progress.
  const marked = s.paragraphs[visit.marks[0]];
  for (const fn of s.documentListeners.click || []) fn({ type: 'click', isTrusted: true, button: 0, target: marked });
  const after = s.handle.visit();
  assert.deepEqual([after.step, after.mistakes, after.stage], [1, 0, 1], 'clicking a used paragraph again is not a mistake');
});
test('a wrong click crosses its paragraph out in red: marks clear, the mistake is counted, and it can not be clicked again', () => {
  const s = setup();
  s.clickRitual(true);
  assert.ok(s.doc.adoptedStyleSheets.some((sheet) => sheet.css.includes('inset 6px 0 0 #dcc682')));
  s.clickRitual(false);
  const visit = s.handle.visit();
  assert.deepEqual([visit.step, visit.mistakes, visit.marks.length, visit.spent.length], [0, 1, 0, 1]);
  const css = s.doc.adoptedStyleSheets.map((sheet) => sheet.css).join('\n');
  assert.equal(css.includes('inset 6px 0 0 #dcc682'), false, 'the gold light is out');
  assert.match(css, /text-decoration: line-through; text-decoration-color: #e0242c/, 'the wrong paragraph is crossed out in red');
  assert.deepEqual(JSON.parse(JSON.stringify(s.storedVisit().spent)), JSON.parse(JSON.stringify(visit.spent)), 'stored with the Visit');
  // A real click on it again: nothing happens, in particular no second Mistake.
  for (const fn of s.documentListeners.click || []) fn({ type: 'click', isTrusted: true, button: 0, target: s.paragraphs[visit.spent[0]] });
  assert.equal(s.handle.visit().mistakes, 1);
  const listed = s.stage.children.find((el) => el.getAttribute('aria-label') === 'Ritual paragraphs').querySelectorAll('button').length;
  assert.ok(listed > 0 && listed < 9, 'the spent paragraph is not offered to the keyboard again');
});
test('a stored Visit with marks lights those paragraphs after a full page load', () => {
  const first = setup();
  first.clickRitual(true);
  const marks = JSON.parse(JSON.stringify(first.handle.visit().marks));
  // A new page load: same seed, same paragraphs, the stored Visit carries the mark.
  const second = setup({ visit: { step: 1, marks } });
  assert.ok(second.doc.adoptedStyleSheets.some((sheet) => sheet.css.includes('inset 6px')), 'the marked paragraph is lit again');
  assert.deepEqual(JSON.parse(JSON.stringify(second.handle.visit().marks)), marks);
});
