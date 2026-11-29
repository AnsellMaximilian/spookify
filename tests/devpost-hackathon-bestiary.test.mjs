import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

// Task 6.4 (Requirements 18.8, 19.2, 19.3). Real DOM behaviour (transitions, layout, native focus order,
// ResizeObserver timing) cannot run here; a minimal DOM stub covers the logic, as in devpost-bestiary.test.mjs.
const root = new URL('../', import.meta.url);
const dir = new URL('src/sites/devpost-hackathon/', root);
const read = (name) => readFile(new URL(name, dir), 'utf8');
const [dataSrc, imagesSrc, bestiarySrc, methodSrc, tagSrc] = await Promise.all(
  ['bestiary-data.js', 'stage-images.js', 'bestiary.js', 'method-rules.js', 'tag-table.js'].map(read),
);
const source = [dataSrc, imagesSrc, bestiarySrc].join('\n')
  + '\nglobalThis.exported = { startBestiary, computeBestiaryPlacement, bestiaryVisitMark, buildBestiaryPages, DEMON_LORE, TAG_TABLE_DISPLAY, BESTIARY_FALLBACK_OFFSET, BESTIARY_GAP };';
const plain = (value) => JSON.parse(JSON.stringify(value));

class FakeClassList {
  constructor(el) { this.el = el; }
  add(name) { const set = new Set(this.el.className.split(/\s+/).filter(Boolean)); set.add(name); this.el.className = [...set].join(' '); }
  contains(name) { return this.el.className.split(/\s+/).includes(name); }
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
    this.textContent = '';
    this.listeners = {};
    this.classList = new FakeClassList(this);
    this.offsetWidth = 0;
    this.disabled = false;
    this.htmlWrites = rootRef.htmlWrites;
  }
  set innerHTML(value) { this.htmlWrites.push({ tag: this.tagName, value }); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...kids) { for (const kid of kids) { kid.parentNode = this; this.children.push(kid); } }
  replaceChildren(...kids) { this.children.forEach((kid) => { kid.parentNode = null; }); this.children = []; this.append(...kids); }
  remove() {
    if (this.root.activeElement && this.contains(this.root.activeElement)) this.root.activeElement = null;
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((kid) => kid !== this);
    this.parentNode = null;
  }
  contains(other) { for (let node = other; node; node = node.parentNode) if (node === this) return true; return false; }
  get isConnected() { for (let node = this; node; node = node.parentNode) if (node === this.root.stage) return true; return false; }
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

function addListener(table, type, fn, options) {
  (table[type] ||= []).push(fn);
  const signal = options && options.signal;
  if (signal) signal.addEventListener('abort', () => { table[type] = table[type].filter((f) => f !== fn); }, { once: true });
}

function setup({ help = null, visit = null, viewport = { width: 1000, height: 800 }, reducedMotion = false } = {}) {
  const rootRef = { activeElement: null, stage: null, htmlWrites: [] };
  const stage = new FakeElement('div', rootRef);
  rootRef.stage = stage;
  const windowListeners = {};
  const frames = new Map();
  let nextFrame = 1;
  const observers = [];
  const state = { visit };
  const doc = {
    createElement: (tag) => new FakeElement(tag, rootRef),
    querySelector: (selector) => (selector === '.BeaconFabButtonFrame' ? help : null),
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
  };
  new Script(source).runInNewContext(sandbox);
  const api = sandbox.exported;
  const handle = api.startBestiary(context, { getVisit: () => state.visit });
  const button = stage.children.find((el) => el.className === 'bestiary-button');
  const all = () => { const out = []; const visit2 = (el) => { for (const kid of el.children) { out.push(kid); visit2(kid); } }; visit2(stage); return out; };
  const byClass = (cls) => all().filter((el) => el.className.split(' ').includes(cls));
  const key = (name, extra = {}) => {
    const event = { key: name, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...extra };
    for (const fn of [...(windowListeners.keydown || [])]) fn(event);
    return event;
  };
  const controls = () => all().filter((el) => el.tagName === 'button' && el.className.includes('bestiary-control'));
  return { api, handle, stage, root: rootRef, button, state, byClass, key, controls, controller, windowListeners, frames, observers, all };
}

const helpAt = (rect) => ({ getBoundingClientRect: () => rect });
const HELP = { top: 700, right: 980, width: 60, height: 60 };

test('startBestiary returns null without a stage and mounts nothing', () => {
  const { api } = setup();
  assert.equal(api.startBestiary({ stage: null, signal: new AbortController().signal, addStyles() {} }, {}), null);
});

test('placement sits above and aligned with a measured Help_Button, and uses the fixed fallback without one', () => {
  const { api } = setup();
  assert.deepEqual({ ...api.computeBestiaryPlacement(HELP, { width: 1000, height: 800 }) }, { right: 20, bottom: 108, measured: true });
  const fallback = { right: 24, bottom: 24, measured: false };
  assert.deepEqual({ ...api.computeBestiaryPlacement(null, { width: 1000, height: 800 }) }, fallback);
  assert.deepEqual({ ...api.computeBestiaryPlacement({ top: 0, right: 0, width: 0, height: 0 }, { width: 1000, height: 800 }) }, fallback);
});

test('the button is placed above a present Help_Button without writing to it', () => {
  const { button, frames } = setup({ help: helpAt(HELP) });
  assert.equal(button.style.right, '20px');
  assert.equal(button.style.bottom, '108px');
  assert.equal(frames.size, 0);
  assert.equal(800 - Number.parseInt(button.style.bottom, 10), 692, 'button bottom edge sits 8px above the help frame top (700)');
});

test('without a Help_Button the button takes the fallback offset and retries once', () => {
  const { button, frames } = setup();
  assert.equal(button.style.right, '24px');
  assert.equal(button.style.bottom, '24px');
  assert.equal(frames.size, 1);
  [...frames.values()][0]();
  assert.equal(frames.size, 0);
});

test('opening mounts one modal dialog in the stage and focuses the close button; toggling closes', () => {
  const { button, byClass, root } = setup();
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  button.click();
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(byClass('bestiary-backdrop').length, 1);
  const book = byClass('bestiary-book')[0];
  assert.equal(book.getAttribute('role'), 'dialog');
  assert.equal(book.getAttribute('aria-modal'), 'true');
  assert.equal(root.activeElement, byClass('bestiary-close')[0]);
  button.click();
  assert.equal(byClass('bestiary-backdrop').length, 0);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(root.activeElement, button);
});

test('Escape closes, returns focus and prevents the default; Escape and arrows do nothing while closed', () => {
  const { button, byClass, key, root } = setup();
  assert.equal(key('Escape').defaultPrevented, false);
  assert.equal(key('ArrowRight').defaultPrevented, false);
  button.click();
  const event = key('Escape');
  assert.equal(event.defaultPrevented, true);
  assert.equal(byClass('bestiary-backdrop').length, 0);
  assert.equal(root.activeElement, button);
});

test('backdrop click closes, a click inside the book does not; the close button closes', () => {
  const { button, byClass, root } = setup();
  button.click();
  const backdrop = byClass('bestiary-backdrop')[0];
  backdrop.dispatch('click', { target: byClass('bestiary-book')[0] });
  assert.equal(byClass('bestiary-backdrop').length, 1);
  backdrop.dispatch('click', { target: backdrop });
  assert.equal(byClass('bestiary-backdrop').length, 0);
  button.click();
  byClass('bestiary-close')[0].click();
  assert.equal(byClass('bestiary-backdrop').length, 0);
  assert.equal(root.activeElement, button);
});

test('arrow keys page through the book with wraparound and announce the page politely', () => {
  const { button, byClass, key, api } = setup();
  button.click();
  const live = byClass('bestiary-live')[0];
  const total = api.buildBestiaryPages(api.DEMON_LORE, [], api.TAG_TABLE_DISPLAY).length;
  assert.equal(live.getAttribute('aria-live'), 'polite');
  assert.equal(live.textContent, '');
  const arrow = key('ArrowRight');
  assert.equal(arrow.defaultPrevented, true);
  assert.match(live.textContent, new RegExp(`^Page 2 of ${total}: `));
  assert.equal(byClass('bestiary-count')[0].textContent, `Page 2 of ${total}`);
  key('ArrowLeft');
  assert.match(live.textContent, new RegExp(`^Page 1 of ${total}: `));
  key('ArrowLeft');
  assert.match(live.textContent, new RegExp(`^Page ${total} of ${total}: `), 'wraps back to the last page');
  key('ArrowRight');
  assert.match(live.textContent, new RegExp(`^Page 1 of ${total}: `), 'wraps forward to the first page');
});

test('Previous and Next buttons page too', () => {
  const { button, controls, byClass } = setup();
  button.click();
  const [, prev, next] = controls();
  next.click();
  assert.match(byClass('bestiary-count')[0].textContent, /^Page 2 of /);
  prev.click();
  assert.match(byClass('bestiary-count')[0].textContent, /^Page 1 of /);
});

test('focus trap: Tab wraps at both ends, is left to the browser between controls, and pulls stray focus back', () => {
  const { button, controls, key, root } = setup();
  button.click();
  const [first, middle, last] = controls();
  assert.equal(controls().length, 3);
  last.focus();
  assert.equal(key('Tab').defaultPrevented, true);
  assert.equal(root.activeElement, first);
  assert.equal(key('Tab', { shiftKey: true }).defaultPrevented, true);
  assert.equal(root.activeElement, last);
  middle.focus();
  assert.equal(key('Tab').defaultPrevented, false);
  assert.equal(key('Tab', { shiftKey: true }).defaultPrevented, false);
  button.focus();
  assert.equal(key('Tab').defaultPrevented, true);
  assert.equal(root.activeElement, first);
  button.focus();
  key('Tab', { shiftKey: true });
  assert.equal(root.activeElement, last);
});

test('the visit mark appears only when the banner has been seen, and only for this Visit\'s demon', () => {
  const visit = { demonKind: 'horned-widow', outcome: 'active', bannerSeen: false };
  const { button, byClass, state, handle, key, api } = setup({ visit });
  button.click();
  assert.equal(byClass('bestiary-mark').length, 0, 'hidden before bannerSeen');
  handle.close();

  state.visit = { ...visit, bannerSeen: true };
  button.click();
  assert.equal(byClass('bestiary-mark').length, 1);
  assert.equal(byClass('bestiary-mark')[0].textContent, 'The demon of this Visit');
  handle.close();

  state.visit = { ...visit, bannerSeen: true, outcome: 'exorcised' };
  button.click();
  assert.equal(byClass('bestiary-mark')[0].textContent, 'Banished in this Visit');
  key('ArrowRight'); // stages page of the same demon
  key('ArrowRight'); // next demon's portrait
  assert.equal(byClass('bestiary-mark').length, 0, 'other demons are never marked');
  handle.close();

  state.visit = null;
  button.click();
  assert.equal(byClass('bestiary-mark').length, 0);

  assert.equal(api.bestiaryVisitMark({ demonKind: 'pale-hollow', bannerSeen: 'true' }, 'pale-hollow'), '', 'only strict true counts');
  assert.equal(api.bestiaryVisitMark(null, 'pale-hollow'), '');
});

test('refresh re-renders the open book when the banner is seen later', () => {
  const visit = { demonKind: 'horned-widow', outcome: 'active', bannerSeen: false };
  const { button, byClass, state, handle } = setup({ visit });
  button.click();
  assert.equal(byClass('bestiary-mark').length, 0);
  state.visit = { ...visit, bannerSeen: true };
  handle.refresh();
  assert.equal(byClass('bestiary-mark').length, 1);
});

test('a throwing getVisit hides the mark instead of breaking the book', () => {
  const s = setup();
  s.state.visit = null;
  Object.defineProperty(s.state, 'visit', { get() { throw new Error('boom'); } });
  assert.doesNotThrow(() => s.button.click());
  assert.equal(s.byClass('bestiary-mark').length, 0);
  assert.equal(s.byClass('bestiary-backdrop').length, 1);
});

test('page text is written with textContent only: one static innerHTML (the decorative icon), none on the book', () => {
  const { button, root, key } = setup();
  button.click();
  for (let i = 0; i < 20; i += 1) key('ArrowRight');
  assert.equal(root.htmlWrites.length, 1);
  assert.equal(root.htmlWrites[0].tag, 'button');
  assert.match(root.htmlWrites[0].value, /^<svg [^>]*aria-hidden="true"[^>]*>[^$]*<\/svg>$/);
  assert.equal(/\$\{/.test(root.htmlWrites[0].value), false);
  assert.equal(/insertAdjacentHTML|outerHTML|document\.write|eval\(|new Function/.test(bestiarySrc), false);
  assert.equal((bestiarySrc.match(/innerHTML/g) || []).length, 1);
});

test('every page of the book renders into the stage with text only', () => {
  const { button, byClass, key, all, api } = setup();
  button.click();
  const total = api.buildBestiaryPages(api.DEMON_LORE, [], api.TAG_TABLE_DISPLAY).length;
  for (let i = 0; i < total; i += 1) {
    assert.ok(all().some((el) => el.textContent), 'page has text');
    assert.ok(byClass('bestiary-page').length === 2);
    key('ArrowRight');
  }
});

test('abort while open removes the modal, the button and the key listener', () => {
  const { button, stage, byClass, controller, windowListeners, root, key } = setup();
  button.click();
  controller.abort();
  assert.equal(byClass('bestiary-backdrop').length, 0);
  assert.equal(stage.children.length, 0);
  assert.equal((windowListeners.keydown || []).length, 0);
  assert.notEqual(root.activeElement, button);
  assert.doesNotThrow(() => key('Escape'));
  button.click();
  assert.equal(byClass('bestiary-backdrop').length, 0);
});

test('abort cancels the pending frame and disconnects observers', () => {
  const { controller, frames, observers } = setup();
  assert.equal(frames.size, 1);
  assert.ok(observers.length >= 1);
  controller.abort();
  assert.equal(frames.size, 0);
  assert.ok(observers.every((observer) => observer.disconnected));
});

test('reduced motion marks the backdrop', () => {
  const { button, byClass } = setup({ reducedMotion: true });
  button.click();
  assert.ok(byClass('bestiary-backdrop')[0].className.includes('is-reduced'));
});

// ---- Requirement 19.2: generator staleness ----

const execFileAsync = promisify(execFile);
const generatorPath = fileURLToPath(new URL('scripts/generate-devpost-bestiary-data.mjs', root));

test('generator --check passes: bestiary-data.js is current in both packages', async () => {
  const { stdout } = await execFileAsync(process.execPath, [generatorPath, '--check'], { cwd: fileURLToPath(root) });
  assert.match(stdout, /up to date/);
});

test('generate() output equals both committed copies byte for byte (line endings normalised)', async () => {
  const { generate, OUTPUTS } = await import(new URL('scripts/generate-devpost-bestiary-data.mjs', root).href);
  const text = await generate();
  assert.equal(OUTPUTS.length, 2);
  for (const output of OUTPUTS) {
    assert.equal((await readFile(output, 'utf8')).replace(/\r\n/g, '\n'), text, output);
  }
});

// ---- Requirements 18.8, 19.3: riddles and Tag_Table derive from the game's own frozen structures ----

function loadGame() {
  const sandbox = {};
  new Script(`${methodSrc}\n${tagSrc}\n${dataSrc}\nglobalThis.exported = { METHOD_RULES, TAG_TABLE, DEFAULT_SEQUENCE, METHOD_RULE_RIDDLES, TAG_TABLE_DISPLAY, SYMBOL_META, DEMON_LORE, STAGE_NOTES };`).runInNewContext(sandbox);
  return sandbox.exported;
}

test('the game structures and the generated data are frozen', () => {
  const game = loadGame();
  for (const [name, value] of Object.entries(game)) {
    assert.ok(Object.isFrozen(value), `${name} is frozen`);
  }
  for (const rule of Object.values(game.METHOD_RULES)) assert.ok(Object.isFrozen(rule));
  for (const sequence of Object.values(game.TAG_TABLE)) assert.ok(Object.isFrozen(sequence));
  for (const row of game.TAG_TABLE_DISPLAY.rows) assert.ok(Object.isFrozen(row) && Object.isFrozen(row.sequence));
});

test('each riddle names the tabs of METHOD_RULES in step order, using the shared tab phrases', async () => {
  const game = loadGame();
  const { TAB_PHRASES, STEP_WORDS } = await import(new URL('assets/devpost/bestiary-source.mjs', root).href);
  // Sandbox arrays have another realm's prototype: copy to plain arrays before deepEqual.
  assert.deepEqual(plain(game.METHOD_RULE_RIDDLES.map((r) => r.id)).sort(), plain(Object.keys(game.METHOD_RULES)).sort());
  assert.deepEqual(plain(game.DEMON_LORE.map((d) => d.id)), plain(game.METHOD_RULE_RIDDLES.map((r) => r.id)));
  for (const riddle of game.METHOD_RULE_RIDDLES) {
    const tabs = game.METHOD_RULES[riddle.id];
    assert.equal(riddle.lines.length, 3);
    tabs.forEach((tab, step) => {
      assert.equal(riddle.lines[step], `${STEP_WORDS[step]}, look in ${TAB_PHRASES[tab].phrase}.`);
    });
    assert.ok(riddle.text.startsWith(riddle.lines.join(' ')));
  }
});

test('a changed METHOD_RULES would change the riddle: tab phrases are distinct per tab', async () => {
  const { TAB_PHRASES } = await import(new URL('assets/devpost/bestiary-source.mjs', root).href);
  const phrases = Object.values(TAB_PHRASES).map((p) => p.phrase);
  assert.equal(new Set(phrases).size, phrases.length);
  assert.deepEqual(Object.keys(TAB_PHRASES).sort(), ['overview', 'resources', 'rules']);
});

test('the Tag_Table display equals TAG_TABLE row for row, and the default order equals DEFAULT_SEQUENCE', () => {
  const game = loadGame();
  assert.deepEqual(plain(game.TAG_TABLE_DISPLAY.rows), Object.entries(game.TAG_TABLE).map(([tag, sequence]) => ({ tag, sequence: [...sequence] })));
  assert.deepEqual(plain(game.TAG_TABLE_DISPLAY.defaultSequence), [...game.DEFAULT_SEQUENCE]);
  assert.ok(game.TAG_TABLE_DISPLAY.pageSize >= 1);
});

test('riddles state tab order only: no digits, seal names or hackathon sequence', () => {
  const game = loadGame();
  const sealNames = game.SYMBOL_META.map((s) => s.name.toLowerCase());
  for (const riddle of game.METHOD_RULE_RIDDLES) {
    const text = [...riddle.lines, riddle.text].join(' ').toLowerCase();
    assert.equal(/\d/.test(text), false, 'no digits');
    for (const name of sealNames) assert.equal(text.includes(name), false, name);
    assert.match(riddle.text, /the seal the hackathon's first tag calls for\.$/);
  }
  for (const text of [game.TAG_TABLE_DISPLAY.intro, game.TAG_TABLE_DISPLAY.unlisted, game.TAG_TABLE_DISPLAY.none]) {
    assert.equal(typeof text, 'string');
    assert.equal(/https?:|devpost\.com\/hackathons/.test(text), false);
  }
  assert.equal(/devpost\.com|\/hackathons\//.test(dataSrc), false, 'no hackathon URL or slug in the data');
});
