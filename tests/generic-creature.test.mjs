import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import vm from 'node:vm';

// ---------------------------------------------------------------------------
// Reusable fake environment (tasks 6.1 and 6.2 share these helpers).
// cobwebs.js and creature.js run in one vm scope, as the build concatenates them.
// ---------------------------------------------------------------------------
const FRAME_MS = 16;
const SIDE_RANDOM = { bottom: 0, left: 0.25, top: 0.5, right: 0.75 };

function loadGeneric(globals = {}) {
  const read = (name) => readFileSync(new URL(`../src/generic/${name}`, import.meta.url), 'utf8');
  const names = [
    'createEncounter', 'SPAWN_MIN_MS', 'SPAWN_MAX_MS', 'IGNORE_LIMIT_MS', 'TAP_GOAL', 'TAP_GAP_MS',
    'REDUCED_TAP_GAP_MS', 'DARKNESS_TIMEOUT_MS', 'ENTRY_TRANSITION_MS', 'RELAPSE_TRANSITION_MS',
    'MAX_STAGE_ELEMENTS', 'startSite',
  ];
  const source = `${read('cobwebs.js')}\n${read('creature.js')}\n;({ ${names.join(', ')} });`;
  return vm.runInNewContext(source, { ...globals }, { filename: 'generic-package.js' });
}

class FakeNode {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName;
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.listeners = [];
    this.parentNode = null;
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...children) {
    for (const child of children) { child.parentNode = this; this.children.push(child); }
  }
  remove() {
    if (!this.parentNode) return;
    const siblings = this.parentNode.children;
    siblings.splice(siblings.indexOf(this), 1);
    this.parentNode = null;
  }
  addEventListener(type, listener, options) {
    const entry = { type, listener };
    this.listeners.push(entry);
    const signal = options && options.signal;
    if (signal) signal.addEventListener('abort', () => { this.listeners = this.listeners.filter((e) => e !== entry); }, { once: true });
  }
  // Calls matching listeners; returns the spy event so tests can inspect it.
  dispatch(type, props = {}) {
    const event = {
      type, ...props, calls: [],
      preventDefault() { this.calls.push('preventDefault'); },
      stopPropagation() { this.calls.push('stopPropagation'); },
      stopImmediatePropagation() { this.calls.push('stopImmediatePropagation'); },
    };
    for (const entry of [...this.listeners]) if (entry.type === type) entry.listener(event);
    return event;
  }
}

function findNode(root, predicate) {
  if (predicate(root)) return root;
  for (const child of root.children) {
    const found = findNode(child, predicate);
    if (found) return found;
  }
  return null;
}

// Fake clock with timers and animation frames (frames fire on multiples of FRAME_MS).
function createClock() {
  const clock = {
    time: 0, nextId: 1, timers: new Map(), frames: new Map(),
    now: () => clock.time,
    setTimer(callback, delay) { const id = clock.nextId++; clock.timers.set(id, { at: clock.time + delay, callback }); return id; },
    clearTimer(id) { clock.timers.delete(id); },
    raf(callback) { const id = clock.nextId++; clock.frames.set(id, callback); return id; },
    cancelRaf(id) { clock.frames.delete(id); },
    advance(ms) {
      const target = clock.time + ms;
      for (;;) {
        let nextTimer = null;
        for (const [id, timer] of clock.timers) if (timer.at <= target && (!nextTimer || timer.at < nextTimer.at)) nextTimer = { id, ...timer };
        const nextFrame = clock.frames.size ? (Math.floor(clock.time / FRAME_MS) + 1) * FRAME_MS : Infinity;
        if (nextFrame <= target && (!nextTimer || nextFrame < nextTimer.at)) {
          clock.time = nextFrame;
          const pending = [...clock.frames];
          clock.frames.clear();
          for (const [, callback] of pending) callback(clock.time);
        } else if (nextTimer) {
          clock.time = Math.max(clock.time, nextTimer.at);
          clock.timers.delete(nextTimer.id);
          nextTimer.callback();
        } else break;
      }
      clock.time = target;
    },
  };
  return clock;
}

// Builds an Encounter on fakes. `sides` lists the sides chosen by successive spawns.
// Options: reducedMotion, sides, matchMedia (a function or null), isPrinting (a function, or
// 'auto' to use the package default that asks matchMedia('print')).
function setup({ reducedMotion = false, sides = ['bottom'], matchMedia = null, isPrinting = () => false } = {}) {
  const generic = loadGeneric();
  const clock = createClock();
  const controller = new AbortController();
  const doc = new FakeNode('document', null);
  doc.createElement = (tag) => new FakeNode(tag, doc);
  doc.createElementNS = (_ns, tag) => new FakeNode(tag, doc);
  doc.hidden = false;
  const keys = new FakeNode('keys', doc);
  const stage = new FakeNode('div', doc);
  // Each cycle draws one number for the interval, then one for the side.
  const queue = sides.flatMap((side) => [0, SIDE_RANDOM[side]]);
  const random = () => (queue.length ? queue.shift() : 0);
  const encounter = generic.createEncounter({
    stage, signal: controller.signal, reducedMotion, addStyles() {},
    now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
    raf: clock.raf, cancelRaf: clock.cancelRaf, random,
    eventTarget: keys, doc, matchMedia, isPrinting: isPrinting === 'auto' ? undefined : isPrinting,
  });
  encounter.arm();
  const env = {
    generic, clock, controller, doc, keys, stage, encounter,
    state: () => encounter.state(),
    shape: () => findNode(stage, (node) => node.getAttribute('data-creature-shape') !== null),
    darkness: () => findNode(stage, (node) => node.dataset.spookifyOrnament === 'darkness'),
    creatureEl: () => findNode(stage, (node) => node.dataset.spookifyOrnament === 'creature'),
    pending: () => clock.timers.size + clock.frames.size,
    tap(target) { return target.dispatch('pointerdown', { pointerType: 'touch' }); },
    // Runs to the moment the Creature is shown (spawn interval of 8000 + entry transition).
    toShown() { clock.advance(generic.SPAWN_MIN_MS + generic.ENTRY_TRANSITION_MS); },
    toDarkness() { env.toShown(); clock.advance(generic.IGNORE_LIMIT_MS); },
  };
  return env;
}

// ---------------------------------------------------------------------------
// Task 6.1: state machine
// ---------------------------------------------------------------------------
describe('Encounter state machine', () => {
  for (const side of ['bottom', 'left', 'top', 'right']) {
    test(`waiting -> entering -> shown from the ${side} side`, () => {
      const env = setup({ sides: [side] });
      assert.equal(env.state(), 'waiting');
      env.clock.advance(env.generic.SPAWN_MIN_MS - 1);
      assert.equal(env.state(), 'waiting');
      assert.equal(env.stage.children.length, 0);
      env.clock.advance(1);
      assert.equal(env.state(), 'entering');
      assert.equal(env.stage.children.length, 2, 'creeping dark and Creature');
      assert.equal(env.creatureEl().style[side], '0');
      env.clock.advance(env.generic.ENTRY_TRANSITION_MS);
      assert.equal(env.state(), 'shown');
      assert.equal(env.shape().style.pointerEvents, 'auto');
    });
  }

  test('a Creature tap retreats, removes the Creature and waits again', () => {
    const env = setup();
    env.toShown();
    env.clock.advance(1000);
    const event = env.tap(env.shape());
    assert.equal(env.state(), 'retreating');
    assert.ok(event.calls.includes('preventDefault'), 'claimed press');
    env.clock.advance(env.generic.ENTRY_TRANSITION_MS);
    assert.equal(env.state(), 'waiting');
    assert.equal(env.stage.children.length, 0);
    assert.equal(env.clock.timers.size, 1, 'one new spawn interval');
  });

  test('darkening starts exactly at IGNORE_LIMIT_MS', () => {
    const env = setup();
    env.toShown();
    env.clock.advance(env.generic.IGNORE_LIMIT_MS - 1);
    assert.equal(env.state(), 'shown');
    assert.equal(env.darkness(), null);
    env.clock.advance(1);
    assert.equal(env.state(), 'darkening');
    assert.ok(env.darkness());
    assert.equal(env.darkness().getAttribute('aria-hidden'), 'true');
  });

  test('TAP_GOAL taps within the gap clear the Darkness and return to waiting', () => {
    const env = setup();
    env.toDarkness();
    const { TAP_GOAL, TAP_GAP_MS, ENTRY_TRANSITION_MS } = env.generic;
    for (let i = 0; i < TAP_GOAL; i += 1) {
      assert.equal(env.state(), 'darkening');
      env.tap(env.darkness());
      if (i < TAP_GOAL - 1) env.clock.advance(TAP_GAP_MS / 2);
    }
    assert.equal(env.state(), 'clearing');
    env.clock.advance(ENTRY_TRANSITION_MS);
    assert.equal(env.state(), 'waiting');
    assert.equal(env.stage.children.length, 0);
  });

  test('a gap above the limit relapses, and a later full run still clears', () => {
    const env = setup();
    env.toDarkness();
    const { TAP_GOAL, TAP_GAP_MS, RELAPSE_TRANSITION_MS, ENTRY_TRANSITION_MS } = env.generic;
    for (let i = 0; i < TAP_GOAL - 1; i += 1) { env.tap(env.darkness()); env.clock.advance(100); }
    env.clock.advance(TAP_GAP_MS + RELAPSE_TRANSITION_MS);
    assert.equal(env.state(), 'darkening', 'relapse does not end the Darkness');
    assert.ok(env.darkness());
    for (let i = 0; i < TAP_GOAL; i += 1) { env.tap(env.darkness()); env.clock.advance(100); }
    assert.equal(env.state(), 'clearing');
    env.clock.advance(ENTRY_TRANSITION_MS);
    assert.equal(env.state(), 'waiting');
    assert.equal(env.stage.children.length, 0);
  });

  test('the Darkness is dismissed after 60 seconds', () => {
    const env = setup();
    env.toDarkness();
    env.clock.advance(env.generic.DARKNESS_TIMEOUT_MS - 1);
    assert.equal(env.state(), 'darkening');
    env.clock.advance(1);
    assert.equal(env.state(), 'waiting');
    assert.equal(env.stage.children.length, 0);
    assert.equal(env.clock.timers.size, 1, 'one new spawn interval');
  });
});

describe('Escape', () => {
  const reach = {
    entering: (env) => env.clock.advance(env.generic.SPAWN_MIN_MS),
    shown: (env) => env.toShown(),
    darkening: (env) => env.toDarkness(),
  };
  for (const [name, go] of Object.entries(reach)) {
    test(`Escape from ${name} ends the Appearance without claiming the event`, () => {
      const env = setup();
      go(env);
      assert.equal(env.state(), name);
      const event = env.keys.dispatch('keydown', { key: 'Escape' });
      assert.deepEqual(event.calls, []);
      assert.equal(env.state(), 'waiting');
      assert.equal(env.stage.children.length, 0);
      assert.equal(env.clock.timers.size, 1, 'new spawn interval');
      assert.equal(env.clock.frames.size, 0);
    });
  }

  test('other keys do nothing', () => {
    const env = setup();
    env.toShown();
    env.keys.dispatch('keydown', { key: 'a' });
    assert.equal(env.state(), 'shown');
  });
});

describe('visibility and abort', () => {
  test('hiding the tab pauses every clock, and showing it starts a fresh interval', () => {
    const env = setup();
    env.toShown();
    env.doc.hidden = true;
    env.doc.dispatch('visibilitychange');
    assert.equal(env.pending(), 0);
    env.clock.advance(env.generic.DARKNESS_TIMEOUT_MS * 2);
    assert.equal(env.state(), 'shown', 'no progress while hidden');
    assert.equal(env.darkness(), null);
    env.doc.hidden = false;
    env.doc.dispatch('visibilitychange');
    assert.equal(env.state(), 'waiting');
    assert.equal(env.stage.children.length, 0);
    assert.equal(env.clock.timers.size, 1);
    env.clock.advance(env.generic.SPAWN_MIN_MS);
    assert.equal(env.state(), 'entering', 'spawns again after resume');
  });

  test('a hidden waiting Encounter does not spawn until visible', () => {
    const env = setup();
    env.doc.hidden = true;
    env.doc.dispatch('visibilitychange');
    env.clock.advance(env.generic.SPAWN_MAX_MS * 3);
    assert.equal(env.stage.children.length, 0);
    env.doc.hidden = false;
    env.doc.dispatch('visibilitychange');
    env.clock.advance(env.generic.SPAWN_MIN_MS);
    assert.equal(env.state(), 'entering');
  });

  test('abort during darkening empties the Stage and leaves nothing pending', () => {
    const env = setup();
    env.toDarkness();
    env.tap(env.darkness());
    assert.ok(env.darkness());
    env.controller.abort();
    assert.equal(env.stage.children.length, 0);
    assert.equal(env.clock.timers.size, 0);
    assert.equal(env.clock.frames.size, 0);
    env.clock.advance(env.generic.DARKNESS_TIMEOUT_MS * 2);
    assert.equal(env.stage.children.length, 0);
  });
});

// ---------------------------------------------------------------------------
// Task 6.2: pointer claiming, reduced motion, limits, accessibility, print, constants
// ---------------------------------------------------------------------------
function makeMatchMedia({ reduced = false, printing = false } = {}) {
  const state = { reduced, printing, listeners: [] };
  state.fn = (query) => {
    if (query === 'print') return { matches: state.printing };
    if (query === '(prefers-reduced-motion: reduce)') {
      return {
        matches: state.reduced,
        addEventListener(type, listener, options) {
          if (type !== 'change') return;
          state.listeners.push(listener);
          if (options && options.signal) options.signal.addEventListener('abort', () => { state.listeners = state.listeners.filter((l) => l !== listener); }, { once: true });
        },
      };
    }
    return { matches: false, addEventListener() {} };
  };
  state.setReduced = (value) => { state.reduced = value; for (const l of [...state.listeners]) l({ matches: value }); };
  return state;
}

function walk(root, visit) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

const onlyOpacity = (transition) => /^opacity \d+ms linear$/.test(transition);
const durationOf = (transition) => Number(/(\d+)ms/.exec(transition)[1]);

describe('pointer claiming', () => {
  test('a press on the Creature shape is claimed', () => {
    const env = setup();
    env.toShown();
    const event = env.tap(env.shape());
    assert.ok(event.calls.includes('preventDefault'));
    assert.equal(env.state(), 'retreating');
  });

  test('a press elsewhere on the Stage is not claimed', () => {
    const env = setup();
    env.toShown();
    const targets = [env.stage, env.creatureEl(), env.creatureEl().children[0], env.doc, env.keys];
    for (const target of targets) {
      for (const type of ['pointerdown', 'pointerup', 'click', 'mousedown', 'touchstart']) {
        assert.deepEqual(target.dispatch(type, { pointerType: 'mouse' }).calls, [], `${target.tagName} ${type}`);
      }
    }
    assert.equal(env.state(), 'shown');
    assert.equal(env.stage.listeners.length, 0);
    assert.equal(env.creatureEl().listeners.length, 0);
  });

  test('Clear_Taps from mouse, pen and touch each count once and are not delivered to the page', () => {
    const env = setup();
    env.toDarkness();
    const root = env.darkness();
    // The press is counted; its release and click are only kept from the page.
    assert.deepEqual([...new Set(root.listeners.map((l) => l.type))], ['pointerdown', 'pointerup', 'click']);
    const types = ['mouse', 'pen', 'touch'];
    for (let i = 0; i < env.generic.TAP_GOAL - 1; i += 1) {
      const event = root.dispatch('pointerdown', { pointerType: types[i % 3] });
      assert.ok(event.calls.includes('preventDefault'), `tap ${i + 1} (${types[i % 3]}) prevented`);
      assert.ok(event.calls.includes('stopPropagation'), `tap ${i + 1} (${types[i % 3]}) stopped`);
      assert.equal(env.state(), 'darkening', `not cleared after ${i + 1} taps`);
      env.clock.advance(50);
    }
    root.dispatch('pointerdown', { pointerType: 'touch' });
    assert.equal(env.state(), 'clearing', 'the 12th tap clears, so each earlier tap counted exactly once');
  });
});

describe('reduced motion', () => {
  test('entry and retreat are opacity-only, at least 600 ms, with no transform', () => {
    const env = setup({ reducedMotion: true });
    env.clock.advance(env.generic.SPAWN_MIN_MS);
    const style = env.creatureEl().style;
    assert.equal(style.transform, 'none');
    assert.equal(style.opacity, '0');
    env.clock.advance(FRAME_MS);
    assert.equal(style.opacity, '1');
    assert.ok(onlyOpacity(style.transition), style.transition);
    assert.ok(durationOf(style.transition) >= 600);
    assert.equal(style.transform, 'none');
    env.clock.advance(env.generic.ENTRY_TRANSITION_MS);
    env.tap(env.shape());
    assert.equal(style.opacity, '0');
    assert.ok(onlyOpacity(style.transition), style.transition);
    assert.ok(durationOf(style.transition) >= 600);
    assert.equal(style.transform, 'none');
  });

  test('Tap_Gap is 1500 ms: 1000 ms gaps clear, and the same gaps relapse without reduced motion', () => {
    assert.equal(setup().generic.REDUCED_TAP_GAP_MS, 1500);
    for (const reducedMotion of [true, false]) {
      const env = setup({ reducedMotion, matchMedia: null });
      env.toDarkness();
      const root = env.darkness();
      for (let i = 0; i < env.generic.TAP_GOAL; i += 1) {
        root.dispatch('pointerdown', { pointerType: 'mouse' });
        env.clock.advance(1000);
      }
      if (reducedMotion) assert.ok(['clearing', 'waiting'].includes(env.state()), env.state());
      else assert.equal(env.state(), 'darkening', 'a 1000 ms gap exceeds 600 ms');
    }
  });

  test('Clear_Progress moves in discrete opacity steps, with no movement', () => {
    const mm = makeMatchMedia({ reduced: true });
    const env = setup({ reducedMotion: true, matchMedia: mm.fn });
    mm.setReduced(true);
    env.toDarkness();
    const { fill } = { fill: env.darkness().children[0] };
    assert.equal(env.state(), 'darkening');
    env.clock.advance(FRAME_MS);
    assert.ok(onlyOpacity(fill.style.transition) && durationOf(fill.style.transition) >= 600, fill.style.transition);
    assert.equal(fill.style.clipPath, undefined);
    const seen = new Set();
    const root = env.darkness();
    for (let i = 0; i < 8; i += 1) {
      root.dispatch('pointerdown', { pointerType: 'mouse' });
      seen.add(fill.style.opacity);
      env.clock.advance(1000);
    }
    assert.equal(env.state(), 'darkening');
    for (const value of seen) assert.ok(['0.970', '0.803', '0.637'].includes(value), value);
    assert.ok(seen.size >= 2, 'progress shows more than one step');
    assert.equal(fill.style.opacity, '0.637');
    assert.equal(fill.style.background, 'rgb(10,10,10)', 'no growing hole');
    assert.equal(fill.style.transform, undefined);
  });

  test('a matchMedia change affects only the next Appearance', () => {
    const mm = makeMatchMedia({ reduced: false });
    const env = setup({ matchMedia: mm.fn, sides: ['bottom', 'bottom'] });
    env.toShown();
    const first = env.creatureEl().style;
    assert.match(first.transition, /transform/);
    mm.setReduced(true);
    assert.match(first.transition, /transform/, 'unchanged on change');
    env.tap(env.shape());
    assert.match(first.transition, /transform/, 'retreat keeps its motion mode');
    assert.notEqual(first.transform, 'none');
    env.clock.advance(env.generic.ENTRY_TRANSITION_MS);
    assert.equal(env.state(), 'waiting');
    env.clock.advance(env.generic.SPAWN_MAX_MS);
    const second = env.creatureEl().style;
    env.clock.advance(FRAME_MS);
    assert.ok(onlyOpacity(second.transition), second.transition);
    assert.equal(second.transform, 'none');
  });
});

describe('limits and accessibility', () => {
  for (const prefill of [0, 36, 38, 39]) {
    test(`the Stage never holds more than 40 elements (starting with ${prefill})`, () => {
      const env = setup();
      for (let i = 0; i < prefill; i += 1) env.stage.append(new FakeNode('i', env.doc));
      let max = 0;
      for (let t = 0; t < 120000; t += 100) {
        env.clock.advance(100);
        max = Math.max(max, env.stage.children.length);
        if (env.state() === 'darkening') env.darkness().dispatch('pointerdown', { pointerType: 'mouse' });
      }
      assert.ok(max <= env.generic.MAX_STAGE_ELEMENTS, `max ${max}`);
    });
  }

  test('a full Stage skips the visual but keeps the cycle going', () => {
    const env = setup();
    for (let i = 0; i < 40; i += 1) env.stage.append(new FakeNode('i', env.doc));
    env.clock.advance(env.generic.SPAWN_MAX_MS);
    assert.equal(env.stage.children.length, 40);
    assert.equal(env.state(), 'waiting');
    assert.equal(env.clock.timers.size, 1);
  });

  test('Creature and Darkness are aria-hidden, text-free and have no tabindex', () => {
    const env = setup();
    env.toDarkness();
    for (const root of [env.creatureEl(), env.darkness()]) assert.equal(root.getAttribute('aria-hidden'), 'true');
    let count = 0;
    walk(env.stage, (node) => {
      count += 1;
      assert.equal(node.getAttribute('tabindex'), null, node.tagName);
      assert.equal(node.textContent, undefined, node.tagName);
      assert.notEqual(node.tagName, 'text');
      assert.notEqual(node.tagName, 'a');
    });
    assert.ok(count > 3);
  });
});

describe('print', () => {
  test('startSite adds a print rule that hides the whole Stage', () => {
    const clock = createClock();
    const generic = loadGeneric({
      setTimeout: clock.setTimer, clearTimeout: clock.clearTimer,
      requestAnimationFrame: clock.raf, cancelAnimationFrame: clock.cancelRaf,
      performance: { now: clock.now },
    });
    const doc = new FakeNode('document', null);
    doc.createElement = (tag) => new FakeNode(tag, doc);
    doc.createElementNS = (_ns, tag) => new FakeNode(tag, doc);
    const stage = new FakeNode('div', doc);
    const controller = new AbortController();
    const styles = [];
    generic.startSite({ stage, signal: controller.signal, reducedMotion: false, addStyles: (css) => styles.push(css) });
    const css = styles.join('\n');
    assert.match(css, /@media print\s*\{[^}]*\.stage\s*\{[^}]*display:\s*none/);
    assert.equal(stage.children.length, 4, 'cobwebs mounted');
    assert.equal(clock.timers.size, 1, 'first Spawn_Interval running');
    controller.abort();
  });

  test('a printing page gets no Darkness', () => {
    const env = setup({ isPrinting: () => true });
    env.toShown();
    env.clock.advance(env.generic.IGNORE_LIMIT_MS);
    assert.equal(env.darkness(), null);
    assert.equal(env.state(), 'waiting');
    assert.equal(env.stage.children.length, 0);
  });

  test('the default check asks matchMedia("print")', () => {
    const mm = makeMatchMedia({ printing: true });
    const env = setup({ matchMedia: mm.fn, isPrinting: 'auto' });
    env.toShown();
    env.clock.advance(env.generic.IGNORE_LIMIT_MS);
    assert.equal(env.darkness(), null);
    assert.equal(env.state(), 'waiting');
  });
});

describe('constants', () => {
  test('exist at top level of creature.js with the required values', () => {
    const source = readFileSync(new URL('../src/generic/creature.js', import.meta.url), 'utf8');
    const required = {
      SPAWN_MIN_MS: 8000, SPAWN_MAX_MS: 20000, IGNORE_LIMIT_MS: 8000, TAP_GOAL: 12, TAP_GAP_MS: 600,
      REDUCED_TAP_GAP_MS: 1500, DARKNESS_TIMEOUT_MS: 60000, ENTRY_TRANSITION_MS: 600,
      RELAPSE_TRANSITION_MS: 400, DARKNESS_FILL_MS: 800, MAX_STAGE_ELEMENTS: 40,
    };
    for (const [name, value] of Object.entries(required)) {
      assert.match(source, new RegExp(`^const ${name} = ${value};`, 'm'), name);
    }
  });
});

describe('creeping dark and maroon body', () => {
  const creep = (env) => findNode(env.stage, (node) => node.dataset.spookifyOrnament === 'creep');
  const alphaAtEdge = (background) => Number(/rgba\(8, 0, 6, ([\d.]+)\) 0\.00%/.exec(background)[1]);
  test('the edges darken and the dark spreads inward while the Creature is ignored', () => {
    const env = setup();
    env.toShown();
    const early = creep(env).style.background;
    env.clock.advance(4000);
    const middle = creep(env).style.background;
    env.clock.advance(3500);
    const late = creep(env).style.background;
    assert.ok(alphaAtEdge(early) < alphaAtEdge(middle) && alphaAtEdge(middle) < alphaAtEdge(late));
    assert.equal(creep(env).style.pointerEvents, 'none');
    assert.match(late, /rgba\(8, 0, 6, 0\.000\) 3\d\.\d\d%/, 'reaches into the page, not just the rim');
  });
  test('the body turns from charcoal toward maroon', () => {
    const env = setup();
    env.toShown();
    const stops = () => findNode(env.stage, (node) => node.tagName === 'linearGradient').children.map((s) => s.getAttribute('stop-color'));
    const channels = (value) => value.match(/\d+/g).map(Number);
    const [, calmMid] = stops().map(channels);
    env.clock.advance(7500);
    const [, lateMid] = stops().map(channels);
    assert.ok(lateMid[0] > lateMid[1] * 3, 'red dominates');
    assert.ok(lateMid[0] - lateMid[1] > calmMid[0] - calmMid[1] + 40);
  });
  test('the creeping dark is removed with the Creature', () => {
    const env = setup();
    env.toShown();
    env.clock.advance(1000);
    env.tap(env.shape());
    env.clock.advance(env.generic.ENTRY_TRANSITION_MS);
    assert.equal(creep(env), null);
  });
});

describe('tap feedback', () => {
  test('each counted tap jolts the darkness and grows with progress', () => {
    const env = setup();
    env.toDarkness();
    const root = env.darkness();
    const [fill] = root.children;
    const calls = [];
    fill.animate = (frames) => calls.push(frames);
    root.dispatch('pointerdown', { pointerType: 'mouse' });
    env.clock.advance(100);
    for (let i = 0; i < 5; i += 1) { root.dispatch('pointerdown', { pointerType: 'mouse' }); env.clock.advance(100); }
    assert.equal(calls.length, 6);
    const reach = (frames) => Math.abs(parseFloat(frames[1].transform.slice(10)));
    assert.ok(reach(calls[5]) > reach(calls[0]), 'stronger later');
    assert.match(calls[0][1].transform, /scale\(1\.04\)/, 'scaled so no edge shows');
  });
  test('reduced motion dips the opacity instead of moving', () => {
    const env = setup({ reducedMotion: true, matchMedia: null });
    env.toDarkness();
    const root = env.darkness();
    const [fill] = root.children;
    const calls = [];
    fill.animate = (frames) => calls.push(frames);
    root.dispatch('pointerdown', { pointerType: 'mouse' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0].transform, undefined);
    assert.ok(calls[0][0].opacity < calls[0][1].opacity);
  });
});
