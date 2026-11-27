import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const source = await readFile(new URL('../src/sites/devto/ornaments.js', import.meta.url), 'utf8');
// The build concatenates jumpscare-images.js before ornaments.js in one scope; the stub stands in for it.
const stubImages = "const JUMPSCARE_IMAGES = Object.freeze([{ stage: 'lurking', src: 'data:image/webp;base64,AAAA' }, { stage: 'reaching', src: 'data:image/webp;base64,BBBB' }, { stage: 'jumpscare', src: 'data:image/webp;base64,CCCC' }]);\n";
const CONSTANTS = ['IDLE_THRESHOLD_MS', 'CREEP_DURATION_MS', 'STAGE_HOLD_MS', 'STAGE_FADE_MS', 'REDUCED_FADE_MS', 'FADE_OUT_MS', 'OVERLAY_DEPTH_PERCENT', 'OVERLAY_EDGE_ALPHA', 'MAX_STAGE_ELEMENTS', 'MAX_SAMPLED_NODES'];
const exportExpression = '\nglobalThis.exported = { createIdleSequence, mountCobwebs, darknessBackground, overlayAlphaAt, ' + CONSTANTS.join(', ') + ' };';
const FRAME_MS = 16;
const EVENTS = ['scroll', 'click', 'pointermove', 'keydown', 'touchstart'];
const STATES = ['idle', 'creeping', 'lurking', 'reaching', 'jumpscare'];

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName;
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.textContent = '';
    this.listeners = {};
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((child) => child !== this); this.parentNode = null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
  dispatchEvent(event) { for (const fn of [...(this.listeners[event.type] || [])]) fn(event); }
}

// Hand-rolled clock: timers and animation frames share one queue ordered by due time.
function createClock() {
  let time = 0;
  let nextId = 1;
  let rafCalls = 0;
  const queue = new Map();
  const schedule = (fn, delay) => { const id = nextId++; queue.set(id, { fn, due: time + delay, id }); return id; };
  return {
    now: () => time,
    setTimer: schedule,
    clearTimer: (id) => { queue.delete(id); },
    raf: (fn) => { rafCalls += 1; return schedule(fn, FRAME_MS); },
    cancelRaf: (id) => { queue.delete(id); },
    pending: () => queue.size,
    rafCalls: () => rafCalls,
    advance(ms) {
      const end = time + ms;
      for (;;) {
        let next = null;
        for (const entry of queue.values()) if (entry.due <= end && (!next || entry.due < next.due || (entry.due === next.due && entry.id < next.id))) next = entry;
        if (!next) break;
        queue.delete(next.id);
        time = Math.max(time, next.due);
        next.fn();
      }
      time = end;
    },
  };
}

function setup({ reducedMotion = false, images = true, withMatchMedia = false, prefill = 0 } = {}) {
  const doc = Object.assign(new EventTarget(), { hidden: false, visibilityState: 'visible' });
  doc.createElement = (tag) => new FakeElement(tag, doc);
  doc.createElementNS = (_ns, tag) => new FakeElement(tag, doc);
  const stage = new FakeElement('div', doc);
  for (let index = 0; index < prefill; index += 1) stage.append(new FakeElement('div', doc));
  const target = new EventTarget();
  const media = Object.assign(new EventTarget(), { matches: reducedMotion });
  const matchMedia = withMatchMedia ? () => media : undefined;
  const clock = createClock();
  const controller = new AbortController();
  const context = {};
  new Script((images ? stubImages : '') + source + exportExpression).runInNewContext(context);
  const api = context.exported;
  const sequence = api.createIdleSequence({ stage, signal: controller.signal, reducedMotion, target, matchMedia, ...clock }).arm();
  const hide = (hidden) => { doc.hidden = hidden; doc.visibilityState = hidden ? 'hidden' : 'visible'; doc.dispatchEvent(new Event('visibilitychange')); };
  const setReduced = (matches) => { media.matches = matches; const event = new Event('change'); event.matches = matches; media.dispatchEvent(event); };
  const toLurking = () => { clock.advance(api.IDLE_THRESHOLD_MS); clock.advance(api.CREEP_DURATION_MS + FRAME_MS); };
  const toState = (state) => {
    if (state === 'idle') clock.advance(2500);
    else if (state === 'creeping') clock.advance(api.IDLE_THRESHOLD_MS + 1000);
    else {
      toLurking();
      if (state === 'reaching') clock.advance(api.STAGE_FADE_MS + api.STAGE_HOLD_MS);
      if (state === 'jumpscare') clock.advance(2 * (api.STAGE_FADE_MS + api.STAGE_HOLD_MS));
    }
    assert.equal(sequence.getState(), state);
  };
  return { api, doc, stage, target, clock, controller, sequence, hide, toState, toLurking, setReduced };
}
const ornament = (stage, name) => stage.children.find((child) => child.dataset.spookifyOrnament === name);
const walk = (el, fn) => { fn(el); el.children.forEach((child) => walk(child, fn)); };
const countAll = (stage) => { let n = 0; walk(stage, () => { n += 1; }); return n - 1; };
const images = (stage) => { const found = []; walk(stage, (el) => { if (el.tagName === 'img') found.push(el); }); return found; };
const svgGhost = (stage) => { let found = null; walk(stage, (el) => { if (el.tagName === 'svg') found = el; }); return found; };
const ms = (transition) => Number(/(\d+)ms/.exec(transition)?.[1] ?? 0);

test('constants are top-level with required values and lower bounds', () => {
  for (const name of CONSTANTS) assert.match(source, new RegExp('^const ' + name + ' = [\\d.]+;', 'm'), name);
  const { api } = setup();
  assert.equal(api.IDLE_THRESHOLD_MS, 5000);
  assert.equal(api.CREEP_DURATION_MS, 6000);
  assert.equal(api.STAGE_HOLD_MS, 1000);
  assert.ok(api.STAGE_FADE_MS >= 300);
  assert.ok(api.REDUCED_FADE_MS >= 600);
  assert.equal(api.OVERLAY_DEPTH_PERCENT, 40);
  assert.equal(api.OVERLAY_EDGE_ALPHA, 0.97);
  assert.equal(api.MAX_STAGE_ELEMENTS, 40);
  assert.equal(api.MAX_SAMPLED_NODES, 200);
});

test('state is idle at 4999 ms and creeping at 5000 ms', () => {
  const { clock, sequence, stage } = setup();
  assert.equal(sequence.getState(), 'idle');
  clock.advance(4999);
  assert.equal(sequence.getState(), 'idle');
  assert.equal(ornament(stage, 'darkness'), undefined);
  clock.advance(1);
  assert.equal(sequence.getState(), 'creeping');
  assert.ok(ornament(stage, 'darkness'));
});

test('states run creeping, lurking, reaching, jumpscare in order, each held at least 1000 ms, and jumpscare is terminal', () => {
  const { api, clock, sequence, stage } = setup();
  const entered = {};
  let last = 'idle';
  for (let t = 0; t < 60000; t += 8) {
    clock.advance(8);
    const state = sequence.getState();
    if (state !== last) {
      assert.equal(STATES.indexOf(state), STATES.indexOf(last) + 1, 'no skipped or reversed state');
      entered[state] = clock.now();
      last = state;
    }
    const shown = images(stage).map((image) => image.style.opacity);
    if (state === 'creeping') assert.deepEqual(shown, ['0', '0', '0']);
    if (state === 'lurking') assert.equal(shown[2], '0');
    if (state === 'reaching') assert.equal(shown[2], '0');
  }
  assert.equal(last, 'jumpscare');
  assert.ok(entered.lurking - entered.creeping >= api.CREEP_DURATION_MS);
  assert.ok(entered.reaching - entered.lurking >= api.STAGE_HOLD_MS);
  assert.ok(entered.jumpscare - entered.reaching >= api.STAGE_HOLD_MS);
  assert.equal(clock.pending(), 0, 'jumpscare schedules nothing further');
  assert.deepEqual(images(stage).map((image) => image.style.opacity), ['0', '0', '1']);
});

for (const name of EVENTS) {
  for (const from of STATES) {
    test(`${name} resets the sequence from ${from}`, () => {
      const { api, clock, sequence, target, stage, toState } = setup();
      toState(from);
      target.dispatchEvent(new Event(name));
      assert.equal(sequence.getState(), 'idle');
      clock.advance(api.FADE_OUT_MS);
      assert.equal(ornament(stage, 'darkness'), undefined);
      assert.equal(ornament(stage, 'ghost'), undefined);
      assert.equal(images(stage).length, 0);
      // The 5000 ms timer restarted at the activity, so only the remainder is left after the fade.
      clock.advance(api.IDLE_THRESHOLD_MS - api.FADE_OUT_MS - 1);
      assert.equal(sequence.getState(), 'idle');
      clock.advance(1);
      assert.equal(sequence.getState(), 'creeping');
      clock.advance(api.CREEP_DURATION_MS + FRAME_MS);
      assert.equal(sequence.getState(), 'lurking', 'next sequence starts at lurking');
      assert.equal(images(stage)[0].style.opacity, '1');
    });
  }
}

test('images are removed only after the fade-out', () => {
  const { api, clock, target, stage, toState } = setup();
  toState('jumpscare');
  target.dispatchEvent(new Event('click'));
  assert.equal(images(stage).length, 3);
  assert.equal(ornament(stage, 'ghost').style.opacity, '0');
  clock.advance(api.FADE_OUT_MS);
  assert.equal(images(stage).length, 0);
});

test('hidden pauses and visible resets the sequence', () => {
  const { api, clock, sequence, stage, hide, toState } = setup();
  toState('reaching');
  hide(true);
  assert.equal(sequence.getState(), 'idle');
  assert.equal(clock.pending(), 0);
  assert.equal(stage.children.length, 0);
  clock.advance(api.IDLE_THRESHOLD_MS * 3);
  assert.equal(sequence.getState(), 'idle');
  hide(false);
  clock.advance(api.IDLE_THRESHOLD_MS - 1);
  assert.equal(sequence.getState(), 'idle');
  clock.advance(1);
  assert.equal(sequence.getState(), 'creeping');
});

test('abort mid-jumpscare leaves the Stage empty with no pending timers or frames', () => {
  const { api, clock, controller, target, stage, toState } = setup();
  toState('jumpscare');
  controller.abort();
  assert.equal(stage.children.length, 0);
  assert.equal(clock.pending(), 0);
  target.dispatchEvent(new Event('click'));
  clock.advance(api.IDLE_THRESHOLD_MS * 3);
  assert.equal(clock.pending(), 0);
  assert.equal(stage.children.length, 0);
});

test('abort during a fade-out clears its timers', () => {
  const { clock, stage, controller, target, toState } = setup();
  toState('creeping');
  target.dispatchEvent(new Event('scroll'));
  controller.abort();
  assert.equal(clock.pending(), 0);
  assert.equal(stage.children.length, 0);
});

test('reduced motion: overlay at final extent, opacity-only transitions of at least 600 ms, no extent frames, no transform', () => {
  const { api, clock, sequence, stage } = setup({ reducedMotion: true });
  clock.advance(api.IDLE_THRESHOLD_MS);
  const overlay = ornament(stage, 'darkness');
  assert.equal(overlay.style.background, api.darknessBackground(1));
  clock.advance(FRAME_MS);
  assert.ok(ms(overlay.style.transition) >= 600);
  assert.match(overlay.style.transition, /^opacity /);
  assert.equal(overlay.style.opacity, '1');
  const framesAtStart = clock.rafCalls();
  for (const [state, wait] of [['lurking', api.REDUCED_FADE_MS], ['reaching', api.REDUCED_FADE_MS + api.STAGE_HOLD_MS], ['jumpscare', api.REDUCED_FADE_MS + api.STAGE_HOLD_MS]]) {
    clock.advance(wait);
    assert.equal(sequence.getState(), state);
    assert.equal(overlay.style.background, api.darknessBackground(1));
    const shown = images(stage).filter((image) => image.style.opacity === '1');
    assert.equal(shown.length, 1);
    assert.match(shown[0].style.transition, /^opacity /);
    assert.ok(ms(shown[0].style.transition) >= 600);
  }
  assert.equal(clock.rafCalls(), framesAtStart, 'no animation frames after the first');
  walk(stage, (el) => assert.ok(!el.style.transform, 'no transform'));
});

test('normal motion animates the extent over CREEP_DURATION_MS', () => {
  const { api, clock, stage } = setup();
  clock.advance(api.IDLE_THRESHOLD_MS);
  assert.equal(ornament(stage, 'darkness').style.background, api.darknessBackground(0));
  clock.advance(3000);
  const half = ornament(stage, 'darkness').style.background;
  assert.notEqual(half, api.darknessBackground(0));
  assert.notEqual(half, api.darknessBackground(1));
});

test('a matchMedia change affects only the next sequence', () => {
  const { api, clock, sequence, stage, target, setReduced } = setup({ withMatchMedia: true });
  clock.advance(api.IDLE_THRESHOLD_MS + 1000);
  setReduced(true);
  assert.equal(sequence.getReducedMotion(), true);
  clock.advance(api.CREEP_DURATION_MS - 1000 + FRAME_MS);
  assert.equal(sequence.getState(), 'lurking', 'running sequence kept its full creep');
  assert.ok(ms(images(stage)[0].style.transition) < 600);
  target.dispatchEvent(new Event('click'));
  clock.advance(api.IDLE_THRESHOLD_MS);
  assert.equal(ornament(stage, 'darkness').style.background, api.darknessBackground(1));
  clock.advance(api.REDUCED_FADE_MS);
  assert.equal(sequence.getState(), 'lurking');
  assert.ok(ms(images(stage)[0].style.transition) >= 600);
});

for (const mode of ['error', 'undefined']) {
  test(`${mode === 'error' ? 'an image error' : 'undefined JUMPSCARE_IMAGES'} switches to the SVG ghost with the same timing`, () => {
    const { api, clock, sequence, stage } = setup({ images: mode === 'error' });
    clock.advance(api.IDLE_THRESHOLD_MS);
    if (mode === 'error') {
      assert.equal(images(stage).length, 3);
      assert.doesNotThrow(() => images(stage)[1].dispatchEvent(new Event('error')));
    }
    assert.equal(images(stage).length, 0);
    const svg = svgGhost(stage);
    assert.ok(svg);
    assert.equal(svg.style.opacity, '0');
    clock.advance(api.CREEP_DURATION_MS);
    assert.equal(sequence.getState(), 'lurking');
    assert.equal(svg.style.opacity, '1');
    clock.advance(api.STAGE_FADE_MS + api.STAGE_HOLD_MS - 1);
    assert.equal(sequence.getState(), 'lurking');
    clock.advance(1);
    assert.equal(sequence.getState(), 'reaching');
    clock.advance(api.STAGE_FADE_MS + api.STAGE_HOLD_MS);
    assert.equal(sequence.getState(), 'jumpscare');
    assert.equal(svg.style.opacity, '1');
  });
}

test('an image error during reaching switches to the SVG ghost without a throw', () => {
  const { api, clock, sequence, stage, toState } = setup();
  toState('reaching');
  assert.doesNotThrow(() => images(stage)[0].dispatchEvent(new Event('error')));
  assert.equal(images(stage).length, 0);
  assert.equal(svgGhost(stage).style.opacity, '1');
  clock.advance(api.STAGE_FADE_MS + api.STAGE_HOLD_MS);
  assert.equal(sequence.getState(), 'jumpscare');
});

test('Stage element count, including images, never exceeds 40', () => {
  const { api, clock, stage, controller } = setup();
  api.mountCobwebs(stage, controller.signal);
  for (let t = 0; t < 20000; t += 50) {
    clock.advance(50);
    assert.ok(countAll(stage) <= 40);
  }
  const crowded = setup({ prefill: 37 });
  crowded.clock.advance(60000);
  assert.ok(countAll(crowded.stage) <= 40);
  assert.equal(crowded.sequence.getState(), 'jumpscare', 'states still advance without visuals');
});

test('overlay, ghost, images and SVG are aria-hidden with no text, alt or title', () => {
  for (const options of [{}, { images: false }]) {
    const { stage, toState } = setup(options);
    toState('jumpscare');
    for (const el of [ornament(stage, 'darkness'), ornament(stage, 'ghost'), ...images(stage), svgGhost(stage)].filter(Boolean)) {
      assert.equal(el.getAttribute('aria-hidden'), 'true');
      assert.equal(el.getAttribute('alt'), null);
      assert.equal(el.getAttribute('title'), null);
    }
    walk(stage, (el) => assert.equal(el.textContent, ''));
  }
});

test('overlayAlphaAt: clear Readable_Centre, dark edges, zero beyond 40%, near-black colour', () => {
  const { api } = setup();
  for (let e = 0; e <= 1.0001; e += 0.1) {
    const extent = Math.min(1, e);
    for (let x = 0; x <= 100; x += 2.5) {
      for (let y = 0; y <= 100; y += 2.5) {
        const alpha = api.overlayAlphaAt(x, y, extent);
        if (x >= 35 && x <= 65 && y >= 35 && y <= 65) assert.ok(alpha <= 0.15 + 1e-9, `centre ${x},${y},${extent}: ${alpha}`);
        if (x >= 40 && x <= 60 && y >= 40 && y <= 60) assert.equal(alpha, 0);
      }
    }
    for (const channel of /rgba\((\d+), (\d+), (\d+)/.exec(api.darknessBackground(extent)).slice(1)) assert.ok(Number(channel) <= 16);
  }
  for (const p of [0, 12.5, 50, 87.5, 100]) {
    for (const [x, y] of [[0, p], [100, p], [p, 0], [p, 100]]) assert.ok(api.overlayAlphaAt(x, y, 1) >= 0.95, `edge ${x},${y}`);
  }
  assert.equal(api.overlayAlphaAt(0, 0, 0), 0);
});


test('exactly 4 cobwebs are mounted, each aria-hidden with no text', () => {
  const { api, stage, controller } = setup();
  const webs = api.mountCobwebs(stage, controller.signal);
  assert.equal(webs.length, 4);
  assert.equal(stage.children.length, 4);
  const walk = (el, fn) => { fn(el); el.children.forEach((child) => walk(child, fn)); };
  for (const web of webs) {
    assert.equal(web.getAttribute('aria-hidden'), 'true');
    assert.equal(web.style.pointerEvents, 'none');
    walk(web, (el) => assert.equal(el.textContent, ''));
  }
  controller.abort();
  assert.equal(stage.children.length, 0);
});
