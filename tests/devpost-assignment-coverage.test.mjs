import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

const source = await readFile(new URL('../src/sites/devpost/coffin-assignment.js', import.meta.url), 'utf8');
// The build concatenates demon-images.js before this file; the stub stands in for it.
const kinds = ['a', 'b', 'c'];
const images = kinds.map((kind, index) => ({ kind, src: 'data:image/webp;base64,AAA' + index }));
const context = { globalThis: null };
context.globalThis = context;
new Script(source + '\nglobalThis.exported = { pickKinds, pickRegionKinds, buildAssignmentCss, ASSIGNMENT_REGIONS, ASSIGNMENT_MAX_CARDS };').runInNewContext(context);
const { pickKinds, pickRegionKinds, buildAssignmentCss, ASSIGNMENT_REGIONS, ASSIGNMENT_MAX_CARDS } = context.exported;

// Seeded mulberry32 in [0, 1).
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ruleLines = (css) => css.split('\n').filter((line) => line.includes('--devpost-demon-kind'));

// Feature: devpost-site-theme, Property 1: Every card gets exactly one of the three kinds
// Validates: Requirements 6.9, 6.14
test('Property 1: every position resolves to exactly one kind and gets exactly one CSS rule', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: ASSIGNMENT_MAX_CARDS }), fc.integer({ min: 0, max: 0xffffffff }), (positions, seed) => {
    const rng = seeded(seed);
    // Split the position count across regions, 20 per region at most.
    const regionKinds = ASSIGNMENT_REGIONS.map((_, region) => pickKinds(rng, 3, Math.max(0, Math.min(20, positions - region * 20))));
    assert.equal(regionKinds.reduce((sum, list) => sum + list.length, 0), positions);
    for (const list of regionKinds) {
      for (const kind of list) assert.ok(Number.isInteger(kind) && kind >= 0 && kind <= 2);
    }
    const lines = ruleLines(buildAssignmentCss(images, regionKinds));
    assert.equal(lines.length, Math.min(positions, ASSIGNMENT_MAX_CARDS));
    const selectors = new Set(lines.map((line) => line.slice(0, line.indexOf(' {'))));
    assert.equal(selectors.size, lines.length, 'one rule per position');
    lines.forEach((line) => assert.equal(line.match(/--devpost-demon-kind: "/g).length, 1));
  }), { numRuns: 200 });
});

test('Property 1: pickRegionKinds covers every region position within the cap', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
    const regionKinds = pickRegionKinds(seeded(seed), 3, ASSIGNMENT_REGIONS.length);
    const total = regionKinds.reduce((sum, list) => sum + list.length, 0);
    assert.equal(total, ASSIGNMENT_MAX_CARDS);
    assert.ok(regionKinds.flat().every((kind) => Number.isInteger(kind) && kind >= 0 && kind <= 2));
    assert.equal(ruleLines(buildAssignmentCss(images, regionKinds)).length, ASSIGNMENT_MAX_CARDS);
  }), { numRuns: 200 });
});
