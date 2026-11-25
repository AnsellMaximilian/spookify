import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const source = await readFile(new URL('../src/sites/devto/ornaments.js', import.meta.url), 'utf8');
const exportExpression = '\nglobalThis.exported = { createIdleSequence, mountCobwebs, IDLE_THRESHOLD_MS, CREEP_DURATION_MS };';
const FRAME_MS = 16;
const EVENTS = ['scroll', 'click', 'pointermove', 'keydown', 'touchstart'];

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName;
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.textContent = '';
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((child) => child !== this); this.parentNode = null; }
}

// Hand-rolled clock: timers and animation frames share one queue ordered by due time.
function createClock() {
  let time = 0;
  let nextId = 1;
  const queue = new Map();
  const schedule = (fn, delay) => { const id = nextId++; queue.set(id, { fn, due: time + delay, id }); return id; };
  return {
    now: () => time,
    setTimer: schedule,
    clearTimer: (id) => { queue.delete(id); },
    raf: (fn) => schedule(fn, FRAME_MS),
    cancelRaf: (id) => { queue.delete(id); },
    pending: () => queue.size,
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

function setup({ reducedMotion = false } = {}) {
  const doc = Object.assign(new EventTarget(), { hidden: false, visibilityState: 'visible' });
  doc.createElement = (tag) => new FakeElement(tag, doc);
  doc.createElementNS = (_ns, tag) => new FakeElement(tag, doc);
  const stage = new FakeElement('div', doc);
  const target = new EventTarget();
  const clock = createClock();
  const controller = new AbortController();
  const context = {};
  new Script(source + exportExpression).runInNewContext(context);
  const api = context.exported;
  const sequence = api.createIdleSequence({ stage, signal: controller.signal, reducedMotion, target, ...clock }).arm();
  const hide = (hidden) => { doc.hidden = hidden; doc.visibilityState = hidden ? 'hidden' : 'visible'; doc.dispatchEvent(new Event('visibilitychange')); };
  const toState = (state) => {
    clock.advance(api.IDLE_THRESHOLD_MS);
    if (state === 'risen') clock.advance(api.CREEP_DURATION_MS + FRAME_MS);
  };
  return { api, doc, stage, target, clock, controller, sequence, hide, toState };
}
const ornament = (stage, name) => stage.children.find((child) => child.dataset.spookifyOrnament === name);

test('timing constants are top-level named constants', () => {
  assert.match(source, /^const IDLE_THRESHOLD_MS = \d+;$/m);
  assert.match(source, /^const CREEP_DURATION_MS = \d+;$/m);
  const { api } = setup();
  assert.equal(api.IDLE_THRESHOLD_MS, 10000);
  assert.equal(api.CREEP_DURATION_MS, 6000);
});

test('sequence is creeping at IDLE_THRESHOLD_MS and risen after CREEP_DURATION_MS', () => {
  const { api, clock, sequence, stage } = setup();
  assert.equal(sequence.getState(), 'idle');
  clock.advance(api.IDLE_THRESHOLD_MS - 1);
  assert.equal(sequence.getState(), 'idle');
  clock.advance(1);
  assert.equal(sequence.getState(), 'creeping');
  assert.ok(ornament(stage, 'darkness'));
  clock.advance(api.CREEP_DURATION_MS - FRAME_MS * 2);
  assert.equal(sequence.getState(), 'creeping');
  clock.advance(FRAME_MS * 2);
  assert.equal(sequence.getState(), 'risen');
  assert.ok(ornament(stage, 'ghost'));
});

for (const name of EVENTS) {
  for (const from of ['idle', 'creeping', 'risen']) {
    test(`${name} resets the sequence from ${from}`, () => {
      const { api, clock, sequence, target, stage } = setup();
      if (from === 'idle') clock.advance(5000);
      else if (from === 'creeping') clock.advance(api.IDLE_THRESHOLD_MS + 1000);
      else { clock.advance(api.IDLE_THRESHOLD_MS); clock.advance(api.CREEP_DURATION_MS + FRAME_MS); }
      assert.equal(sequence.getState(), from);
      target.dispatchEvent(new Event(name));
      assert.equal(sequence.getState(), 'idle');
      clock.advance(1000); // retiring visuals finish fading out
      assert.equal(sequence.getState(), 'idle');
      assert.equal(ornament(stage, 'darkness'), undefined);
      assert.equal(ornament(stage, 'ghost'), undefined);
      // A full new threshold is needed again.
      clock.advance(api.IDLE_THRESHOLD_MS - 1001);
      assert.equal(sequence.getState(), 'idle');
      clock.advance(1);
      assert.equal(sequence.getState(), 'creeping');
    });
  }
}

test('activity restarts the full threshold rather than continuing the old one', () => {
  const { api, clock, sequence, target } = setup();
  clock.advance(5000);
  target.dispatchEvent(new Event('click'));
  clock.advance(api.IDLE_THRESHOLD_MS - 1);
  assert.equal(sequence.getState(), 'idle');
  clock.advance(1);
  assert.equal(sequence.getState(), 'creeping');
});

test('hidden visibility pauses the sequence and visible restarts it', () => {
  const { api, clock, sequence, stage, hide } = setup();
  clock.advance(api.IDLE_THRESHOLD_MS + 1000);
  assert.equal(sequence.getState(), 'creeping');
  hide(true);
  assert.equal(sequence.getState(), 'idle');
  assert.equal(clock.pending(), 0);
  assert.equal(stage.children.filter((c) => c.dataset.spookifyOrnament !== undefined).length, 0);
  clock.advance(api.IDLE_THRESHOLD_MS * 3);
  assert.equal(sequence.getState(), 'idle');
  hide(false);
  assert.equal(sequence.getState(), 'idle');
  clock.advance(api.IDLE_THRESHOLD_MS - 1);
  assert.equal(sequence.getState(), 'idle');
  clock.advance(1);
  assert.equal(sequence.getState(), 'creeping');
});

test('abort clears every handle and removes the overlay and the Ghost', () => {
  const { api, clock, sequence, stage, controller, target } = setup();
  clock.advance(api.IDLE_THRESHOLD_MS);
  clock.advance(api.CREEP_DURATION_MS + FRAME_MS);
  assert.equal(sequence.getState(), 'risen');
  assert.ok(ornament(stage, 'darkness') && ornament(stage, 'ghost'));
  controller.abort();
  assert.equal(clock.pending(), 0);
  assert.equal(ornament(stage, 'darkness'), undefined);
  assert.equal(ornament(stage, 'ghost'), undefined);
  target.dispatchEvent(new Event('click'));
  clock.advance(api.IDLE_THRESHOLD_MS * 2);
  assert.equal(clock.pending(), 0);
});

test('abort also clears handles of a fading-out sequence', () => {
  const { api, clock, stage, controller, target } = setup();
  clock.advance(api.IDLE_THRESHOLD_MS + 1000);
  target.dispatchEvent(new Event('scroll')); // starts fade-out timers
  controller.abort();
  assert.equal(clock.pending(), 0);
  assert.equal(stage.children.length, 0);
});

test('reduced motion skips the extent animation', () => {
  const reduced = setup({ reducedMotion: true });
  reduced.clock.advance(reduced.api.IDLE_THRESHOLD_MS);
  const overlay = ornament(reduced.stage, 'darkness');
  assert.match(overlay.style.background, /25\.00%/); // final extent immediately
  reduced.clock.advance(1000);
  assert.equal(reduced.sequence.getState(), 'risen'); // well before CREEP_DURATION_MS
  assert.match(overlay.style.background, /25\.00%/);

  const normal = setup();
  normal.clock.advance(normal.api.IDLE_THRESHOLD_MS);
  assert.match(ornament(normal.stage, 'darkness').style.background, /0\.00%/);
  normal.clock.advance(1000);
  assert.equal(normal.sequence.getState(), 'creeping');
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
