import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';
// Feature: devpost-hackathon-detail-theme, Property 4: Visit determinism from seed and content
// A reload of the same page with the same Visit shows the Symbols on the same paragraphs.
const source = await readFile(new URL('../src/sites/devpost-hackathon/symbols.js', import.meta.url), 'utf8');
const { selectRitualParagraphs } = new Script(source + '\n;({ selectRitualParagraphs });').runInNewContext({});
// Compare across the vm realm boundary by structure.
const plain = (value) => JSON.parse(JSON.stringify(value));
test('Property 4: same seed and same paragraph count give identical placements', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 1000 }), fc.integer({ min: 0, max: 0xffffffff }), (n, seed) => {
    const first = plain(selectRitualParagraphs(n, seed));
    assert.deepEqual(plain(selectRitualParagraphs(n, seed)), first);
    assert.deepEqual(plain(selectRitualParagraphs(new Array(n).fill(null), seed)), first);
  }), { numRuns: 300 });
});
test('different seeds move the Symbols on a long page', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 20; seed += 1) seen.add(JSON.stringify(plain(selectRitualParagraphs(60, seed).placements)));
  assert.ok(seen.size > 10, 'seeds give different layouts');
});
