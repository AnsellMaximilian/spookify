import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script, createContext } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-site-theme, Property 2: Assignment is stable under extension
// Validates: Requirements 6.10, 6.11

const source = await readFile(new URL('../src/sites/devpost/coffin-assignment.js', import.meta.url), 'utf8');
const sandbox = createContext({});
new Script(source + '\nglobalThis.exported = { pickKinds, pickRegionKinds, buildAssignmentCss, ASSIGNMENT_POSITIONS_PER_REGION, ASSIGNMENT_MAX_CARDS };')
  .runInContext(sandbox);
const { pickKinds, pickRegionKinds, buildAssignmentCss, ASSIGNMENT_POSITIONS_PER_REGION: PER_REGION, ASSIGNMENT_MAX_CARDS: MAX_CARDS } = sandbox.exported;

// mulberry32: small deterministic seeded RNG returning [0, 1).
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const makeImages = (count) => Array.from({ length: count }, (_, index) => ({ kind: 'kind-' + index, src: 'data:image/png;base64,K' + index }));
const rules = (css) => css.split('\n').filter((line) => line.includes('--devpost-demon-kind'));

const arbitrary = fc.record({
  seed: fc.integer({ min: 0, max: 0xffffffff }),
  kindCount: fc.integer({ min: 1, max: 12 }),
  n: fc.integer({ min: 0, max: PER_REGION }),
  m: fc.integer({ min: 0, max: PER_REGION }),
});

test('the first N kinds are unchanged when extended to N+M positions', () => {
  fc.assert(fc.property(arbitrary, ({ seed, kindCount, n, m }) => {
    const small = pickKinds(seeded(seed), kindCount, n);
    const large = pickKinds(seeded(seed), kindCount, n + m);
    assert.deepEqual(large.slice(0, small.length), small);
    assert.equal(large.length, Math.min(n + m, PER_REGION));
    // Every position, new ones included, resolves to a defined kind.
    for (const kind of large) assert.ok(Number.isInteger(kind) && kind >= 0 && kind < kindCount);
  }), { numRuns: 200 });
});

test('the CSS for N positions is a subset of the CSS for N+M positions', () => {
  fc.assert(fc.property(arbitrary, ({ seed, kindCount, n, m }) => {
    const images = makeImages(kindCount);
    const small = rules(buildAssignmentCss(images, [pickKinds(seeded(seed), kindCount, n)]));
    const largeKinds = pickKinds(seeded(seed), kindCount, n + m);
    const large = rules(buildAssignmentCss(images, [largeKinds]));
    assert.deepEqual(large.slice(0, small.length), small);
    assert.equal(large.length, largeKinds.length);
    for (const rule of large) assert.match(rule, /--devpost-demon-kind: "kind-\d+"/);
  }), { numRuns: 200 });
});

test('region lists never exceed the card cap and are deterministic per seed', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 0xffffffff }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 0, max: 6 }), (seed, kindCount, regions) => {
    const first = pickRegionKinds(seeded(seed), kindCount, regions);
    assert.deepEqual(pickRegionKinds(seeded(seed), kindCount, regions), first);
    assert.ok(first.reduce((sum, list) => sum + list.length, 0) <= MAX_CARDS);
  }), { numRuns: 100 });
});
