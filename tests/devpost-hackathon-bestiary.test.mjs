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
const [dataSrc, imagesSrc, bestiarySrc, cyclesSrc, symbolsSrc] = await Promise.all(
  ['bestiary-data.js', 'stage-images.js', 'bestiary.js', 'cycles.js', 'symbols.js'].map(read),
);
const [fontsSrc, scrambleSrc] = await Promise.all(['bestiary-fonts.js', 'scramble-font.js'].map(read));
// The package scripts share one scope, in the order site.json lists them.
const source = [dataSrc, scrambleSrc, imagesSrc, cyclesSrc, symbolsSrc, fontsSrc, bestiarySrc].join('\n')
  + '\nglobalThis.exported = { startBestiary, computeBestiaryPlacement, buildBestiaryPages, bestiaryCycleMarkup, bestiaryCycleCaption, bestiaryRuneParagraphs, DEMON_LORE, SYMBOL_META, DEMON_CYCLES, BESTIARY_FALLBACK_OFFSET, BESTIARY_GAP };';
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
  removeAttribute(name) { delete this.attributes[name]; }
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

function setup({ help = null, visit = null, viewport = { width: 1000, height: 800 }, reducedMotion = false } = {}) {
  const rootRef = { activeElement: null, stage: null, htmlWrites: [] };
  const stage = new FakeElement('div', rootRef);
  rootRef.stage = stage;
  const windowListeners = {};
  const frames = new Map();
  let nextFrame = 1;
  const timers = new Map();
  let nextTimer = 1;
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
    setTimeout: (fn) => { const id = nextTimer++; timers.set(id, fn); return id; },
    clearTimeout: (id) => { timers.delete(id); },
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
  const flush = () => { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } };
  return { api, handle, stage, root: rootRef, button, state, byClass, key, controls, controller, windowListeners, frames, observers, all, timers, flush };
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
  const total = api.buildBestiaryPages(api.DEMON_LORE).length;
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
  const [prev, , next] = controls();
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



test('page text is written with textContent only: static innerHTML for the icon and the cycle drawings, nothing else', () => {
  const { button, root, key } = setup();
  button.click();
  for (let i = 0; i < 20; i += 1) key('ArrowRight');
  assert.equal(root.htmlWrites[0].tag, 'button');
  assert.match(root.htmlWrites[0].value, /^<svg [^>]*aria-hidden="true"[^>]*>[^$]*<\/svg>$/);
  assert.equal(root.htmlWrites.filter((write) => write.tag === 'button').length, 1);
  const drawings = root.htmlWrites.slice(1);
  assert.ok(drawings.length > 0, 'the rite pages were reached');
  for (const write of drawings) {
    assert.equal(write.tag, 'div');
    assert.match(write.value, /^<svg [^>]*role="img"[^>]*>[\s\S]*<\/svg>$/);
    assert.equal(/\$\{|<script|on\w+=/.test(write.value), false);
  }
  assert.equal(/\$\{/.test(root.htmlWrites[0].value), false);
  assert.equal(/insertAdjacentHTML|outerHTML|document\.write|eval\(|new Function/.test(bestiarySrc), false);
  // The button mark, and the cycle drawing, which is built from three seal indices only.
  assert.equal((bestiarySrc.match(/innerHTML/g) || []).length, 2);
});

test('every page of the book renders into the stage with text only', () => {
  const { button, byClass, key, all, api, flush } = setup();
  button.click();
  const total = api.buildBestiaryPages(api.DEMON_LORE).length;
  for (let i = 0; i < total; i += 1) {
    assert.ok(all().some((el) => el.textContent), 'page has text');
    assert.ok(byClass('bestiary-page').length === 2);
    key('ArrowRight');
    flush();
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
  assert.equal(OUTPUTS.length, 2);
  for (const { file, full } of OUTPUTS) {
    assert.equal((await readFile(file, 'utf8')).replace(/\r\n/g, '\n'), await generate(full), file);
  }
  assert.notEqual(await generate(true), await generate(false), 'the home package keeps the full data, the hackathon package the slim one');
});

// ---- The cycle of seals: one fixed cycle per demon, drawn on its rite page ----
function loadGame() {
  const sandbox = {};
  new Script(`${cyclesSrc}\n${dataSrc}\nglobalThis.exported = { DEMON_CYCLES, SYMBOL_META, DEMON_LORE, STAGE_NOTES };`).runInNewContext(sandbox);
  return sandbox.exported;
}
test('the game structures and the generated data are frozen', () => {
  const game = loadGame();
  for (const [name, value] of Object.entries(game)) assert.ok(Object.isFrozen(value), `${name} is frozen`);
  for (const cycle of Object.values(game.DEMON_CYCLES)) assert.ok(Object.isFrozen(cycle));
});
test('every demon in the book has a cycle, and the hackathon data carries no riddles or tag table', () => {
  const game = loadGame();
  assert.deepEqual(plain(game.DEMON_LORE.map((d) => d.id)).sort(), Object.keys(game.DEMON_CYCLES).sort());
  assert.equal(/METHOD_RULE_RIDDLES|TAG_TABLE/.test(dataSrc), false);
  assert.equal(/devpost\.com|\/hackathons\//.test(dataSrc), false, 'no hackathon URL or slug in the data');
});
test('the book has a demon page and a rite page per demon, and nothing after the last rite (no seals page, no tag pages)', () => {
  const { api } = setup();
  const pages = plain(api.buildBestiaryPages(api.DEMON_LORE));
  assert.deepEqual(pages.map((page) => page.kind), ['demon', 'rite', 'demon', 'rite', 'demon', 'rite']);
});
test('the cycle drawing has the three seals in order, an arrow between each pair, START on the first, and a text alternative', () => {
  const { api } = setup();
  for (const [kind, cycle] of Object.entries(plain(api.DEMON_CYCLES))) {
    const caption = api.bestiaryCycleCaption(cycle, api.SYMBOL_META);
    const markup = api.bestiaryCycleMarkup(cycle, caption);
    assert.match(markup, /^<svg [^>]*role="img"[^>]*aria-label="[^"]+"/);
    assert.equal((markup.match(/<svg /g) || []).length, 1 + cycle.length, 'the ring plus one nested svg per seal: ' + kind);
    assert.equal((markup.match(/ fill="none" stroke="#2b2218"/g) || []).length, cycle.length, 'one arrow arc per pair, including last to first');
    assert.equal((markup.match(/START/g) || []).length, 1);
    assert.equal(/\$\{|undefined|NaN/.test(markup), false);
    // The first nested seal sits at the top of the ring, centred.
    const first = markup.match(/<svg x="([\d.]+)" y="([\d.]+)" width="(\d+)"/);
    assert.equal(Number(first[1]) + Number(first[3]) / 2, 120);
    assert.ok(Number(first[2]) < 60);
    assert.equal(caption.split(', then ').length, 4, 'three seals, then back to the first');
    assert.ok(caption.endsWith('.'));
    const names = plain(api.SYMBOL_META).map((symbol) => symbol.name);
    assert.ok(caption.startsWith(names[cycle[0]]) && caption.includes('back to ' + names[cycle[0]]));
  }
});
test('the cycle drawing refuses to carry markup in its label', () => {
  const { api } = setup();
  const markup = api.bestiaryCycleMarkup([0, 1, 2], '"><script>alert(1)</script>');
  assert.equal(/<script/.test(markup), false);
});
test('a rite spread is runes on the left and the demon\'s own cycle, centred, on the right; no visit mark appears anywhere', () => {
  const { button, byClass, key, root, api, flush, all } = setup({ visit: { demonKind: 'pale-hollow', outcome: 'active', bannerSeen: true } });
  button.click();
  key('ArrowRight'); flush(); // Horned Widow's rite
  key('ArrowRight'); flush();
  key('ArrowRight'); flush(); // Pale Hollow's rite
  assert.match(byClass('bestiary-title')[0].textContent, /Demon Bestiary/);
  const written = root.htmlWrites.filter((write) => write.tag === 'div').map((write) => write.value);
  assert.equal(written.length, 2, 'one drawing per rite page visited (the demon page in between has none)');
  const cycle = plain(api.DEMON_CYCLES)['pale-hollow'];
  assert.equal(written[1], api.bestiaryCycleMarkup(cycle, api.bestiaryCycleCaption(cycle, api.SYMBOL_META)));
  const [left, right] = byClass('bestiary-page');
  assert.equal(left.className, 'bestiary-page is-runes');
  assert.equal(right.className, 'bestiary-page is-diagram');
  assert.equal(left.children.length, 1);
  assert.equal(left.children[0].className, 'bestiary-runes');
  assert.equal(left.children[0].getAttribute('aria-hidden'), 'true');
  assert.ok(left.children[0].children.length >= 5 && left.children[0].children.every((p) => /^[a-z ]+$/.test(p.textContent)), 'filler is lower-case letters and spaces only');
  assert.equal(right.children.length, 1);
  assert.deepEqual(right.children[0].children.map((el) => el.tagName), ['div'], 'the figure holds the drawing and nothing else: no caption');
  assert.equal(all().some((el) => /Rite of banishing|Begin at the marked seal|click seals/.test(el.textContent)), false, 'the explanation is gone');
  key('ArrowLeft'); flush(); // Pale Hollow's portrait
  assert.equal(all().some((el) => /this Visit|Banished/.test(el.textContent)), false, 'the book never says which demon is this Visit\'s or whether it was banished');
});
test('rune filler is deterministic per demon and differs between demons', () => {
  const { api } = setup();
  const a = plain(api.bestiaryRuneParagraphs('pale-hollow', 7, 260));
  assert.deepEqual(a, plain(api.bestiaryRuneParagraphs('pale-hollow', 7, 260)));
  assert.notDeepEqual(a, plain(api.bestiaryRuneParagraphs('horned-widow', 7, 260)));
  assert.equal(a.length, 7);
  assert.ok(a.every((text) => text.length >= 260 && text.length < 275));
});
test('turning a page puts a leaf over the lifted page and an underlay over the other; the turn cleans up after itself', () => {
  const { button, byClass, key, flush, timers } = setup();
  button.click();
  assert.equal(byClass('is-leaf').length, 0);
  key('ArrowRight');
  const [leaf] = byClass('is-leaf');
  assert.ok(leaf.className.includes('is-forward'));
  assert.equal(byClass('is-underlay').length, 1);
  assert.ok(byClass('is-underlay')[0].className.includes('is-left'), 'forward turns keep the old left page in place');
  assert.equal(leaf.children.length, 2, 'front and back');
  assert.ok(leaf.children[1].className.includes('is-back'));
  assert.equal(leaf.getAttribute('aria-hidden'), 'true');
  assert.deepEqual(leaf.children[0].children[0].children.map((kid) => kid.className.split(' ')[0]), ['bestiary-head', 'bestiary-page', 'bestiary-foot'], 'the whole sheet turns, not just its content');
  assert.equal(timers.size, 1);
  flush();
  assert.equal(byClass('is-leaf').length + byClass('is-underlay').length, 0);
  key('ArrowLeft');
  assert.ok(byClass('is-leaf')[0].className.includes('is-backward'));
  assert.ok(byClass('is-underlay')[0].className.includes('is-right'));
  byClass('is-leaf')[0].dispatch('animationend');
  assert.equal(byClass('is-leaf').length, 0, 'animationend finishes the turn');
  assert.equal(timers.size, 0, 'the safety timer is cleared with it');
});
test('a new turn finishes the running one first, and closing the book clears the turn', () => {
  const { button, byClass, key, handle, timers } = setup();
  button.click();
  key('ArrowRight');
  key('ArrowRight');
  assert.equal(byClass('is-leaf').length, 1);
  assert.equal(byClass('is-underlay').length, 1);
  assert.equal(timers.size, 1);
  handle.close();
  assert.equal(timers.size, 0);
  assert.equal(byClass('is-leaf').length, 0);
});
test('reduced motion turns pages without a leaf or a timer', () => {
  const { button, byClass, key, timers, controls } = setup({ reducedMotion: true });
  button.click();
  key('ArrowRight');
  controls()[2].click();
  assert.equal(byClass('is-leaf').length + byClass('is-underlay').length, 0);
  assert.equal(timers.size, 0);
  assert.match(byClass('bestiary-count')[0].textContent, /^Page 3 of /);
});
test('the book is handwritten and its controls are plain text', () => {
  assert.match(bestiarySrc, /'Spookify Hand', Caveat/);
  assert.equal(/Metamorphous|IM Fell|Georgia/.test(bestiarySrc), false);
  const control = bestiarySrc.match(/\.bestiary-control \{[\s\S]*?\n  \}/)[0];
  assert.match(control, /background: none; border: 0/);
  assert.equal(/box-shadow|background-image|var\(--bk-steel/.test(control), false);
});

