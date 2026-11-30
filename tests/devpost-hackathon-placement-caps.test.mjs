import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';
// Feature: devpost-hackathon-detail-theme, Property 3: Symbol placement respects the sampling and count caps,
// and always gives the player each of the three seals when there are three paragraphs to put them on.
const source = await readFile(new URL('../src/sites/devpost-hackathon/symbols.js', import.meta.url), 'utf8');
const { selectRitualParagraphs } = new Script(source + '\n;({ selectRitualParagraphs });').runInNewContext({});
const count = fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 80 }), fc.integer({ min: 0, max: 1000 }));
// Paragraphs may be given as a plain count or as an array of that length.
const paragraphs = count.chain((n) => fc.constantFrom(n, new Array(n).fill(null)));
const size = (value) => (Array.isArray(value) ? value.length : value);
test('Property 3: placement samples at most 200 paragraphs and places at most 9 Symbols on distinct ones', () => {
  fc.assert(fc.property(paragraphs, fc.integer({ min: 0, max: 0xffffffff }), (list, seed) => {
    const { placements, sampled } = selectRitualParagraphs(list, seed);
    assert.ok(Number.isInteger(sampled) && sampled >= 0 && sampled <= 200, 'sampled <= 200');
    assert.ok(sampled <= size(list));
    assert.ok(placements.length <= 9 && placements.length <= 60, 'at most 9 placements');
    assert.ok(placements.length <= sampled, 'cannot place more than was sampled');
    const seen = new Set();
    let previous = -1;
    for (const p of placements) {
      assert.ok(p.index >= 0 && p.index < sampled, 'index refers to a sampled paragraph');
      assert.ok(!seen.has(p.index), 'no paragraph used twice');
      assert.ok(p.index > previous, 'sorted by position');
      assert.ok([0, 1, 2].includes(p.symbolKind));
      seen.add(p.index);
      previous = p.index;
    }
  }), { numRuns: 300 });
});
test('three or more paragraphs always carry every seal; fewer than three carry none', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 400 }), fc.integer({ min: 0, max: 0xffffffff }), (n, seed) => {
    const { placements } = selectRitualParagraphs(n, seed);
    if (n < 3) {
      assert.equal(placements.length, 0);
      return;
    }
    assert.equal(placements.length, Math.min(n, 9));
    assert.deepEqual([...new Set(placements.map((p) => p.symbolKind))].sort(), [0, 1, 2]);
    if (n >= 9) for (const kind of [0, 1, 2]) assert.equal(placements.filter((p) => p.symbolKind === kind).length, 3);
  }), { numRuns: 300 });
});
test('very large pages hit the caps exactly', () => {
  const r = selectRitualParagraphs(5000, 7);
  assert.equal(r.sampled, 200);
  assert.equal(r.placements.length, 9);
});
test('an empty page places nothing', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(selectRitualParagraphs(0, 1))), { placements: [], sampled: 0 });
});
