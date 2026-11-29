import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 4: Visit determinism from seed and content
// Validates: Requirements 7.3, 7.4

const context = {};
for (const file of ['method-rules.js', 'visit-state.js', 'symbols.js']) {
  new Script(await readFile(new URL('../src/sites/devpost-hackathon/' + file, import.meta.url), 'utf8')).runInNewContext(context);
}
const { selectRitualParagraphs } = context;

const kinds = ['horned-widow', 'pale-hollow', 'wrapped-brute'];
const count = fc.oneof(fc.integer({ min: 0, max: 80 }), fc.integer({ min: 0, max: 1000 }));
const input = fc.record({
  byTab: fc.record({ overview: count, resources: count, rules: count }),
  sequence: fc.tuple(fc.constantFrom(0, 1, 2), fc.constantFrom(0, 1, 2), fc.constantFrom(0, 1, 2)),
  demonKind: fc.constantFrom(...kinds),
  seed: fc.integer({ min: 0, max: 0xffffffff }),
});

// Compare across the vm realm boundary by structure.
const plain = (value) => JSON.parse(JSON.stringify(value));

test('Property 4: same seed and same candidate counts give identical placements', () => {
  fc.assert(fc.property(input, ({ byTab, sequence, demonKind, seed }) => {
    const first = plain(selectRitualParagraphs(byTab, sequence, demonKind, seed));
    const second = plain(selectRitualParagraphs({ ...byTab }, [...sequence], demonKind, seed));
    const third = plain(selectRitualParagraphs(byTab, sequence, demonKind, seed));
    assert.deepEqual(second, first);
    assert.deepEqual(third, first);
  }), { numRuns: 300 });
});
