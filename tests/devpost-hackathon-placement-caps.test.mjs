import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 3: Symbol placement respects the sampling and count caps
// Validates: Requirements 6.7

// Load the scripts into one context, as the build concatenates them into one scope.
const context = {};
for (const file of ['method-rules.js', 'visit-state.js', 'symbols.js']) {
  new Script(await readFile(new URL('../src/sites/devpost-hackathon/' + file, import.meta.url), 'utf8')).runInNewContext(context);
}
const { selectRitualParagraphs } = context;

const tabs = ['overview', 'resources', 'rules'];
const kinds = ['horned-widow', 'pale-hollow', 'wrapped-brute'];

// Candidate count per tab: zero, small, around the caps, and far beyond them.
const count = fc.oneof(
  fc.constant(0),
  fc.integer({ min: 0, max: 80 }),
  fc.integer({ min: 0, max: 1000 }),
);
// Candidates may be given as a plain count or as an array of that length.
const candidates = count.chain((n) => fc.constantFrom(n, new Array(n).fill(null)));

const input = fc.record({
  byTab: fc.record({ overview: candidates, resources: candidates, rules: candidates }),
  sequence: fc.tuple(fc.constantFrom(0, 1, 2), fc.constantFrom(0, 1, 2), fc.constantFrom(0, 1, 2)),
  demonKind: fc.constantFrom(...kinds),
  seed: fc.integer({ min: 0, max: 0xffffffff }),
});

const size = (value) => (Array.isArray(value) ? value.length : value);

test('Property 3: placement samples at most 200 elements and places at most 60 Symbols', () => {
  fc.assert(fc.property(input, ({ byTab, sequence, demonKind, seed }) => {
    const { placements, sampled } = selectRitualParagraphs(byTab, sequence, demonKind, seed);
    assert.ok(Number.isInteger(sampled) && sampled >= 0 && sampled <= 200, 'sampled <= 200');
    assert.ok(placements.length <= 60, 'placements <= 60');
    const seen = new Set();
    for (const p of placements) {
      assert.ok(tabs.includes(p.tab));
      assert.ok(p.index >= 0 && p.index < size(byTab[p.tab]), 'index refers to a real candidate');
      const key = p.tab + ':' + p.index;
      assert.ok(!seen.has(key), 'no paragraph used twice');
      seen.add(key);
    }
    assert.ok(placements.length <= sampled, 'cannot place more than was sampled');
  }), { numRuns: 300 });
});

test('all tabs empty places nothing', () => {
  const r = selectRitualParagraphs({ overview: 0, resources: 0, rules: 0 }, [0, 1, 2], 'horned-widow', 1);
  assert.deepEqual({ placements: r.placements.length, sampled: r.sampled }, { placements: 0, sampled: 0 });
});

test('very large tabs hit the caps exactly', () => {
  const r = selectRitualParagraphs({ overview: 5000, resources: 5000, rules: 5000 }, [0, 1, 2], 'pale-hollow', 7);
  assert.equal(r.sampled, 200);
  assert.ok(r.placements.length <= 60);
});
