import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script, createContext } from 'node:vm';

// The hanging chains ship as one file copied into three packages. This checks the copies match, the physics
// behaves (links stay joined, chains hang, wind pushes and then dies away), and the Stage wiring is clean.
const root = new URL('../', import.meta.url);
const packages = ['devpost', 'devpost-hackathon', 'devpost-pages'];
const sources = await Promise.all(packages.map((id) => readFile(new URL(`src/sites/${id}/chains.js`, root), 'utf8')));

test('every package ships the same chains.js and lists it', async () => {
  assert.equal(sources[1], sources[0]);
  assert.equal(sources[2], sources[0]);
  for (const id of packages) {
    const site = JSON.parse(await readFile(new URL(`src/sites/${id}/site.json`, root), 'utf8'));
    assert.ok(site.scripts.includes('chains.js'), `${id} must list chains.js`);
  }
});

function load(extra = {}) {
  const sandbox = { Math, Object, Array, Number, Infinity, ...extra };
  createContext(sandbox);
  new Script(`${sources[0]}\nglobalThis.api = { CHAIN_LINKS, CHAIN_SPACING, createChain, stepChain, chainAtRest, chainLinkPose, chainNextGust, chainRandomSource, startChains };`).runInContext(sandbox);
  return sandbox.api;
}

const settle = (api, chain, gust = null, steps = 200, from = 0) => {
  for (let i = 0; i < steps; i += 1) api.stepChain(chain, gust, from + i / 60);
};

test('a chain hangs straight down and comes to rest', () => {
  const api = load();
  const chain = api.createChain('left');
  settle(api, chain);
  assert.ok(api.chainAtRest(chain));
  assert.ok(chain.points.every((p) => Math.abs(p.x) < 0.5));
  const last = chain.points.at(-1);
  assert.ok(last.y > 100 && last.y < 160, `chain tip at ${last.y}`);
});

test('links keep their length and the top stays pinned under a gust', () => {
  const api = load();
  const chain = api.createChain('right');
  const gust = { start: 0, length: 2.4, strength: 1250, direction: -1, phase: 0 }; // inward for a right chain
  let widest = 0;
  for (let i = 0; i < 180; i += 1) {
    api.stepChain(chain, gust, i / 60);
    for (let k = 1; k < chain.points.length; k += 1) {
      const a = chain.points[k - 1];
      const b = chain.points[k];
      const stretch = Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - api.CHAIN_SPACING);
      assert.ok(stretch < 2.5, `link ${k} stretched by ${stretch}`);
    }
    widest = Math.max(widest, ...chain.points.map((p) => Math.abs(p.x)));
  }
  assert.equal(chain.points[0].x, 0);
  assert.ok(widest > 15, `gust should visibly swing the chain, moved ${widest}px`);
});

test('the wall keeps a chain inside the viewport edge, and the chain settles after the gust', () => {
  const api = load();
  const left = api.createChain('left');
  const gust = { start: 0, length: 2, strength: 1250, direction: -1, phase: 0 };
  for (let i = 0; i < 150; i += 1) api.stepChain(left, gust, i / 60);
  assert.ok(left.points.every((p) => p.x >= left.minX - 1e-9));
  settle(api, left, gust, 900, 2.5);
  assert.ok(api.chainAtRest(left));
});

test('every link has its own pose and neighbours are a quarter turn apart in how they face', () => {
  const api = load();
  const chain = api.createChain('left');
  settle(api, chain);
  const poses = Array.from({ length: api.CHAIN_LINKS }, (_, i) => api.chainLinkPose(chain, i));
  assert.equal(poses.length, 9);
  assert.ok(poses[0].scaleX > poses[1].scaleX, 'even links face the viewer, odd links are edge on');
  assert.ok(poses.every((pose, i) => i === 0 || pose.y > poses[i - 1].y));
});

test('gusts are drawn within their ranges and are reproducible from a seed', () => {
  const api = load();
  const a = api.chainNextGust(api.chainRandomSource(7), 0);
  const b = api.chainNextGust(api.chainRandomSource(7), 0);
  assert.deepEqual({ ...a }, { ...b });
  assert.ok(a.length >= 1.6 && a.length <= 3.2 && a.strength >= 650 && a.strength <= 1250);
  assert.ok(a.direction === 1 || a.direction === -1);
});

class FakeElement {
  constructor() { this.children = []; this.style = {}; this.attrs = {}; this.removed = false; this.className = ''; }
  append(...nodes) { this.children.push(...nodes); }
  setAttribute(name, value) { this.attrs[name] = value; }
  remove() { this.removed = true; }
}

function mount({ reducedMotion }) {
  const frames = [];
  const timers = [];
  const document = { hidden: false, createElement: () => new FakeElement(), addEventListener() {} };
  const api = load({
    document,
    requestAnimationFrame: (fn) => frames.push(fn),
    cancelAnimationFrame() {},
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout() {},
    crypto: { getRandomValues: (array) => { array[0] = 12345; return array; } },
  });
  const controller = new AbortController();
  const stage = new FakeElement();
  const sheets = [];
  api.startChains({ stage, signal: controller.signal, reducedMotion, addStyles: (css) => sheets.push(css) });
  return { api, stage, controller, frames, timers, sheets };
}

test('startChains mounts two aria-hidden chains of separate link elements and removes them on abort', () => {
  const { stage, controller, sheets } = mount({ reducedMotion: false });
  assert.equal(stage.children.length, 2);
  for (const root of stage.children) {
    assert.equal(root.attrs['aria-hidden'], 'true');
    assert.equal(root.children.length, 9);
    assert.ok(root.children.every((link) => /^translate\(/.test(link.style.transform)));
  }
  assert.equal(sheets.length, 1);
  assert.match(sheets[0], /pointer-events: none/);
  controller.abort();
  assert.ok(stage.children.every((root) => root.removed));
});

test('with reduced motion the chains hang still: no frames and no gust timer', () => {
  const { stage, frames, timers } = mount({ reducedMotion: true });
  assert.equal(stage.children.length, 2);
  assert.equal(frames.length, 0);
  assert.equal(timers.length, 0);
});

test('normal motion idles until the first gust, then animates, then stops asking for frames', () => {
  const { frames, timers } = mount({ reducedMotion: false });
  assert.equal(frames.length, 0, 'no frame loop while the air is still');
  assert.equal(timers.length, 1);
  timers.shift().fn();
  assert.equal(frames.length, 1, 'the gust wakes the loop');
  let now = 0;
  let guard = 0;
  while (frames.length && guard < 3000) {
    now += 16.7;
    frames.shift()(now);
    guard += 1;
  }
  assert.ok(guard > 60 && guard < 3000, `loop ran ${guard} frames and stopped`);
});

test('without a stage nothing is mounted and nothing throws', () => {
  const api = load();
  assert.doesNotThrow(() => api.startChains({ stage: null }));
  assert.doesNotThrow(() => api.startChains(undefined));
});

test('cobwebs.js is identical in every package and mounts two static aria-hidden webs in the bottom corners', async () => {
  const webs = await Promise.all(packages.map((id) => readFile(new URL(`src/sites/${id}/cobwebs.js`, root), 'utf8')));
  assert.equal(webs[1], webs[0]);
  assert.equal(webs[2], webs[0]);
  for (const id of packages) {
    const site = JSON.parse(await readFile(new URL(`src/sites/${id}/site.json`, root), 'utf8'));
    assert.ok(site.scripts.includes('cobwebs.js'), `${id} must list cobwebs.js`);
  }
  class El {
    constructor() { this.children = []; this.attrs = {}; this.style = {}; this.removed = false; }
    append(...n) { this.children.push(...n); }
    setAttribute(k, v) { this.attrs[k] = v; }
    remove() { this.removed = true; }
  }
  const document = { createElement: () => new El(), createElementNS: () => new El() };
  const sandbox = { document, Object };
  createContext(sandbox);
  new Script(`${webs[0]}\nglobalThis.startCobwebs = startCobwebs;`).runInContext(sandbox);
  const controller = new AbortController();
  const stage = new El();
  sandbox.startCobwebs({ stage, signal: controller.signal });
  assert.equal(stage.children.length, 2);
  assert.ok(stage.children.every((web) => web.attrs['aria-hidden'] === 'true' && /pointer-events:none/.test(web.style.cssText)));
  assert.match(stage.children[0].style.cssText, /bottom:0;left:0/);
  assert.match(stage.children[1].style.cssText, /bottom:0;right:0/);
  controller.abort();
  assert.ok(stage.children.every((web) => web.removed));
  assert.doesNotThrow(() => sandbox.startCobwebs({ stage: null }));
});
