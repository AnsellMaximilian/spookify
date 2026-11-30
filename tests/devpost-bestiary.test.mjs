import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

// Real DOM behaviour (CSS transitions, layout, native focus and Tab order, ResizeObserver
// timing, constructed stylesheets) cannot run here. A minimal DOM stub covers the logic:
// focus trap, key handling, aria state, live region text, placement and abort cleanup.
const dir = new URL('../src/sites/devpost/', import.meta.url);
const parts = await Promise.all(['demon-images.js', 'bestiary-fonts.js', 'bestiary-data.js', 'coffin-assignment.js', 'bestiary.js'].map((name) => readFile(new URL(name, dir), 'utf8')));
// chains.js has its own tests (devpost-chains.test.mjs); here it is a no-op so the Stage holds only what this file checks.
const source = parts.join('\n') + '\nfunction startChains() {} function startCobwebs() {}' + '\nglobalThis.exported = { startSite, computeBestiaryPlacement, DEMON_LORE, BESTIARY_FALLBACK_OFFSET, BESTIARY_GAP };';

class FakeClassList {
  constructor(el) { this.el = el; }
  add(name) { const set = new Set(this.el.className.split(/\s+/).filter(Boolean)); set.add(name); this.el.className = [...set].join(' '); }
  contains(name) { return this.el.className.split(/\s+/).includes(name); }
}

class FakeElement {
  constructor(tagName, root) {
    this.tagName = tagName;
    this.root = root;
    this.children = [];
    this.parentNode = null;
    this.attributes = {};
    this.style = {};
    this.className = '';
    this.textContent = '';
    this.listeners = {};
    this.classList = new FakeClassList(this);
    this.offsetWidth = 0;
    this.disabled = false;
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  removeAttribute(name) { delete this.attributes[name]; }
  append(...kids) { for (const kid of kids) { kid.parentNode = this; this.children.push(kid); } }
  replaceChildren(...kids) { this.children.forEach((kid) => { kid.parentNode = null; }); this.children = []; this.append(...kids); }
  remove() {
    if (this.root.activeElement && this.contains(this.root.activeElement)) this.root.activeElement = null;
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((kid) => kid !== this);
    this.parentNode = null;
  }
  contains(other) { for (let node = other; node; node = node.parentNode) if (node === this) return true; return false; }
  get isConnected() { for (let node = this; node; node = node.parentNode) if (node === this.root.stage) return true; return false; }
  querySelectorAll(selector) {
    const tags = selector.split(',').map((item) => item.trim());
    const found = [];
    const visit = (el) => { for (const kid of el.children) { if (tags.includes(kid.tagName)) found.push(kid); visit(kid); } };
    visit(this);
    return found;
  }
  getRootNode() { return this.root; }
  cloneNode(deep) {
    const copy = new FakeElement(this.tagName, this.root);
    copy.className = this.className;
    copy.textContent = this.textContent;
    copy.attributes = { ...this.attributes };
    if (deep) for (const kid of this.children) copy.append(kid.cloneNode(true));
    return copy;
  }
  focus() { if (this.isConnected) this.root.activeElement = this; }
  blur() { if (this.root.activeElement === this) this.root.activeElement = null; }
  addEventListener(type, fn, options) { addListener(this.listeners, type, fn, options); }
  click() { this.dispatch('click', { target: this }); }
  dispatch(type, event = {}) { for (const fn of [...(this.listeners[type] || [])]) fn({ type, target: this, ...event }); }
}

function addListener(table, type, fn, options) {
  (table[type] ||= []).push(fn);
  const signal = options && options.signal;
  if (signal) signal.addEventListener('abort', () => { table[type] = table[type].filter((f) => f !== fn); }, { once: true });
}

function setup({ help = null, viewport = { width: 1000, height: 800 }, reducedMotion = false, timersOn = false } = {}) {
  const timers = new Map();
  let nextTimer = 1;
  const root = { activeElement: null, stage: null };
  const stage = new FakeElement('div', root);
  root.stage = stage;
  stage.getRootNode = () => root;
  const windowListeners = {};
  const frames = new Map();
  let nextFrame = 1;
  const observers = [];
  const state = { help };
  const doc = {
    createElement: (tag) => new FakeElement(tag, root),
    querySelector: (selector) => (selector === '.BeaconFabButtonFrame' ? state.help : null),
    documentElement: { clientWidth: viewport.width, clientHeight: viewport.height },
    body: null,
  };
  class FakeObserver {
    constructor(fn) { this.fn = fn; this.disconnected = false; observers.push(this); }
    observe() {}
    unobserve() {}
    disconnect() { this.disconnected = true; }
  }
  const win = { addEventListener: (type, fn, options) => addListener(windowListeners, type, fn, options) };
  const controller = new AbortController();
  const styles = [];
  const context = { stage, signal: controller.signal, reducedMotion, addStyles: (css) => styles.push(css) };
  const sandbox = {
    document: doc,
    window: win,
    requestAnimationFrame: (fn) => { const id = nextFrame++; frames.set(id, () => { frames.delete(id); fn(); }); return id; },
    cancelAnimationFrame: (id) => { frames.delete(id); },
    ResizeObserver: FakeObserver,
    MutationObserver: FakeObserver,
    ...(timersOn ? { setTimeout: (fn) => { const id = nextTimer++; timers.set(id, fn); return id; }, clearTimeout: (id) => { timers.delete(id); } } : {}),
  };
  new Script(source).runInNewContext(sandbox);
  const api = sandbox.exported;
  api.startSite(context);
  const button = stage.children.find((el) => el.className === 'bestiary-button');
  const backdrops = () => stage.children.filter((el) => el.className.split(' ').includes('bestiary-backdrop'));
  const find = (cls) => { const out = []; const visit = (el) => { for (const kid of el.children) { if (kid.className.split(' ').includes(cls)) out.push(kid); visit(kid); } }; visit(stage); return out[0]; };
  const key = (name, extra = {}) => {
    const event = { key: name, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...extra };
    for (const fn of [...(windowListeners.keydown || [])]) fn(event);
    return event;
  };
  return { api, stage, root, button, backdrops, find, key, controller, windowListeners, frames, observers, styles, timers };
}

const buttons = (stage) => { const out = []; const visit = (el) => { for (const kid of el.children) { if (kid.tagName === 'button' && kid.className.includes('bestiary-control')) out.push(kid); visit(kid); } }; visit(stage); return out; };

test('computeBestiaryPlacement uses the fixed fallback without a help button', () => {
  const { api } = setup();
  const fallback = { right: 24, bottom: 24, measured: false };
  assert.deepEqual({ ...api.computeBestiaryPlacement(null, { width: 1000, height: 800 }) }, fallback);
  assert.deepEqual({ ...api.computeBestiaryPlacement({ top: 0, right: 0, width: 0, height: 0 }, { width: 1000, height: 800 }) }, fallback);
  assert.deepEqual({ ...api.computeBestiaryPlacement({ top: NaN, right: 5, width: 5, height: 5 }, { width: 1000, height: 800 }) }, fallback);
});

test('computeBestiaryPlacement sits above and aligned with a measured help button', () => {
  const { api } = setup();
  const placement = api.computeBestiaryPlacement({ top: 700, right: 980, width: 60, height: 60 }, { width: 1000, height: 800 });
  assert.deepEqual({ ...placement }, { right: 20, bottom: 108, measured: true });
});

test('startSite places the button at the fallback offset and retries once when no help button exists', () => {
  const { button, frames } = setup();
  assert.equal(button.style.right, '24px');
  assert.equal(button.style.bottom, '24px');
  assert.equal(frames.size, 1, 'one animation-frame retry');
  [...frames.values()][0]();
  assert.equal(frames.size, 0, 'only one retry');
});

test('startSite places the button above a present help button', () => {
  const help = { getBoundingClientRect: () => ({ top: 700, right: 980, width: 60, height: 60 }) };
  const { button, frames } = setup({ help });
  assert.equal(button.style.right, '20px');
  assert.equal(button.style.bottom, '108px');
  assert.equal(frames.size, 0);
});

test('the button starts collapsed with an accessible name and dialog popup', () => {
  const { button } = setup();
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(button.getAttribute('aria-haspopup'), 'dialog');
  assert.ok(button.getAttribute('aria-label'));
});

test('opening toggles aria-expanded, mounts one modal dialog in the stage and focuses the close button', () => {
  const { button, backdrops, find, root } = setup();
  button.click();
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(backdrops().length, 1);
  const book = find('bestiary-book');
  assert.equal(book.getAttribute('role'), 'dialog');
  assert.equal(book.getAttribute('aria-modal'), 'true');
  assert.equal(root.activeElement, find('bestiary-close'));
});

test('the button toggles: a second click closes and returns focus to the button', () => {
  const { button, backdrops, root } = setup();
  button.click();
  button.click();
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(backdrops().length, 0);
  assert.equal(root.activeElement, button);
});

test('reopening after close still yields a single instance, starting at the first demon', () => {
  const { button, backdrops, find, key, api } = setup();
  button.click();
  key('ArrowRight');
  button.click();
  button.click();
  assert.equal(backdrops().length, 1);
  assert.equal(find('bestiary-lore').children[0].textContent, api.DEMON_LORE[0].name);
});

test('Escape closes the modal, returns focus to the button and prevents the default', () => {
  const { button, backdrops, key, root } = setup();
  button.click();
  const event = key('Escape');
  assert.equal(event.defaultPrevented, true);
  assert.equal(backdrops().length, 0);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(root.activeElement, button);
});

test('Escape and arrows do nothing while closed', () => {
  const { button, backdrops, key } = setup();
  assert.equal(key('Escape').defaultPrevented, false);
  assert.equal(key('ArrowRight').defaultPrevented, false);
  assert.equal(backdrops().length, 0);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
});

test('a click on the backdrop closes and returns focus; a click inside the book does not', () => {
  const { button, backdrops, find, root } = setup();
  button.click();
  const backdrop = backdrops()[0];
  const book = find('bestiary-book');
  backdrop.dispatch('click', { target: book });
  assert.equal(backdrops().length, 1);
  backdrop.dispatch('click', { target: backdrop });
  assert.equal(backdrops().length, 0);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(root.activeElement, button);
});

test('the close button closes and returns focus', () => {
  const { button, backdrops, find, root } = setup();
  button.click();
  find('bestiary-close').click();
  assert.equal(backdrops().length, 0);
  assert.equal(root.activeElement, button);
});

test('focus trap: Tab on the last control wraps to the first, Shift+Tab on the first wraps to the last', () => {
  const { button, stage, key, root } = setup();
  button.click();
  const [first, close, last] = buttons(stage);
  assert.equal(buttons(stage).length, 3);
  assert.equal(root.activeElement, close, "focus starts on the close button");

  last.focus();
  let event = key('Tab');
  assert.equal(event.defaultPrevented, true);
  assert.equal(root.activeElement, first);

  event = key('Tab', { shiftKey: true });
  assert.equal(event.defaultPrevented, true);
  assert.equal(root.activeElement, last);
});

test('focus trap: Tab between inner controls is left to the browser', () => {
  const { button, stage, key, root } = setup();
  button.click();
  const [, middle] = buttons(stage);
  middle.focus();
  assert.equal(key('Tab').defaultPrevented, false);
  assert.equal(key('Tab', { shiftKey: true }).defaultPrevented, false);
  assert.equal(root.activeElement, middle);
});

test('focus trap: Tab with focus outside the modal pulls it back in', () => {
  const { button, stage, key, root } = setup();
  button.click();
  const [first, , last] = buttons(stage);
  button.focus();
  assert.equal(key('Tab').defaultPrevented, true);
  assert.equal(root.activeElement, first);
  button.focus();
  key('Tab', { shiftKey: true });
  assert.equal(root.activeElement, last);
});

test('live region is empty on open and announces the demon name and epithet on kind change', () => {
  const { button, find, key, api } = setup();
  button.click();
  const live = find('bestiary-live');
  assert.equal(live.getAttribute('aria-live'), 'polite');
  assert.equal(live.textContent, '');
  const lore = api.DEMON_LORE;
  buttons(find('bestiary-book').parentNode.parentNode)[2].click(); // Next
  assert.equal(live.textContent, lore[1].name + ', ' + lore[1].epithet);
  key('ArrowRight');
  assert.equal(live.textContent, lore[2].name + ', ' + lore[2].epithet);
  key('ArrowRight');
  assert.equal(live.textContent, lore[0].name + ', ' + lore[0].epithet, 'wraps to the first');
  key('ArrowLeft');
  assert.equal(live.textContent, lore[lore.length - 1].name + ', ' + lore[lore.length - 1].epithet, 'wraps back');
});

test('abort while open removes the modal, the button and the key listener without moving focus', () => {
  const { button, stage, backdrops, controller, windowListeners, root, key } = setup();
  button.click();
  controller.abort();
  assert.equal(backdrops().length, 0);
  assert.equal(stage.children.length, 0);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal((windowListeners.keydown || []).length, 0);
  assert.notEqual(root.activeElement, button);
  assert.doesNotThrow(() => key('Escape'));
});

test('abort cancels the pending frame and disconnects observers', () => {
  const { controller, frames, observers } = setup();
  assert.equal(frames.size, 1);
  assert.ok(observers.length >= 1);
  controller.abort();
  assert.equal(frames.size, 0);
  assert.ok(observers.every((observer) => observer.disconnected));
});

test('a button click after abort does not open the modal', () => {
  const { button, backdrops, controller } = setup();
  controller.abort();
  button.click();
  assert.equal(backdrops().length, 0);
});

test('reduced motion marks the backdrop', () => {
  const { button, backdrops } = setup({ reducedMotion: true });
  button.click();
  assert.ok(backdrops()[0].className.includes('is-reduced'));
});

test('turning a page lifts a whole sheet (head, page and foot) over the spine and then removes it; reduced motion turns without one', () => {
  const find = (stage, cls) => { const out = []; const visit = (el) => { for (const kid of el.children) { if (kid.className.split(' ').includes(cls)) out.push(kid); visit(kid); } }; visit(stage); return out; };
  const s = setup({ timersOn: true });
  s.button.click();
  const sheets = find(s.stage, 'bestiary-sheet');
  assert.equal(sheets.length, 2);
  for (const sheet of sheets) assert.deepEqual(sheet.children.map((kid) => kid.className), ['bestiary-head', sheet.children[1].className, 'bestiary-foot']);
  s.key('ArrowRight');
  const [leaf] = find(s.stage, 'is-leaf');
  assert.ok(leaf.className.includes('is-forward') && leaf.className.includes('is-right'));
  assert.equal(find(s.stage, 'is-underlay').length, 1);
  assert.equal(leaf.children.length, 2);
  // Both faces of the leaf carry a complete sheet, so the title bar and the foot turn with the page.
  for (const face of leaf.children) {
    const sheet = face.children[0];
    assert.ok(sheet.className.includes('bestiary-sheet'));
    assert.deepEqual(sheet.children.map((kid) => kid.className.split(' ')[0]), ['bestiary-head', 'bestiary-page', 'bestiary-foot']);
  }
  assert.equal(s.timers.size, 1);
  [...s.timers.values()][0]();
  assert.equal(find(s.stage, 'bestiary-slot').length, 0);
  s.key('ArrowLeft');
  assert.ok(find(s.stage, 'is-leaf')[0].className.includes('is-backward'));
  s.controller.abort();
  assert.equal(s.timers.size, 0, 'closing clears the safety timer');
  const calm = setup({ timersOn: true, reducedMotion: true });
  calm.button.click();
  calm.key('ArrowRight');
  assert.equal(find(calm.stage, 'bestiary-slot').length, 0);
  assert.equal(calm.timers.size, 0);
});
test('a copy of the page for the turn carries no ids', () => {
  const s = setup({ timersOn: true });
  s.button.click();
  s.key('ArrowRight');
  const visit = (el, out = []) => { for (const kid of el.children) { if (kid.className.includes('bestiary-slot')) out.push(kid); visit(kid, out); } return out; };
  const hasId = (el) => 'id' in el.attributes || el.children.some(hasId);
  for (const slot of visit(s.stage)) assert.equal(hasId(slot), false);
});
test('the book is handwritten and its controls are plain text', () => {
  const src = parts[parts.length - 1];
  assert.match(src, /'Spookify Hand', Caveat/);
  assert.equal(/Metamorphous|IM Fell|Georgia/.test(src), false);
  assert.match(src.match(/\.bestiary-control \{[\s\S]*?\n  \}/)[0], /background: none; border: 0/);
});
