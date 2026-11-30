import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 10: Visit_State round-trips through serialization
// Validates: Requirements 16.5

// The package script uses top-level declarations; the completion value exposes the pure functions.
const source = await readFile(new URL('../src/sites/devpost-hackathon/visit-state.js', import.meta.url), 'utf8');
const cyclesSource = await readFile(new URL('../src/sites/devpost-hackathon/cycles.js', import.meta.url), 'utf8');
const loadModule = new Script(cyclesSource + '\n' + source + '\n;({ serializeVisit, parseVisit, VISIT_DEMON_KINDS, VISIT_OUTCOMES, DEMON_CYCLES });').runInNewContext({});
const { serializeVisit, parseVisit, VISIT_DEMON_KINDS, VISIT_OUTCOMES, DEMON_CYCLES } = loadModule;
// A valid Visit: the sequence is the demon's cycle and there is one mark per step done (none once exorcised).
const visitState = fc.record({
  demonKind: fc.constantFrom(...VISIT_DEMON_KINDS),
  seed: fc.integer({ min: 0, max: 0xffffffff }),
  step: fc.integer({ min: 0, max: 3 }),
  mistakes: fc.integer({ min: 0, max: 3 }),
  stage: fc.integer({ min: 1, max: 3 }),
  outcome: fc.constantFrom(...VISIT_OUTCOMES),
}).chain((v) => {
  const count = v.step < 3 ? v.step : 0;
  return fc.tuple(
    fc.uniqueArray(fc.integer({ min: 0, max: 500 }), { minLength: count, maxLength: count }),
    fc.uniqueArray(fc.integer({ min: 501, max: 1000 }), { minLength: 0, maxLength: 3 }),
  ).map(([marks, spent]) => ({ version: 2, ...v, sequence: [...DEMON_CYCLES[v.demonKind]], marks, spent }));
});
// Compare through JSON so arrays from the vm realm match host-realm arrays.
const plain = (value) => JSON.parse(JSON.stringify(value));

test('Property 10: parseVisit(serializeVisit(s)) deep-equals s', () => {
  fc.assert(fc.property(visitState, (state) => {
    const parsed = parseVisit(serializeVisit(state));
    assert.notEqual(parsed, null);
    assert.deepEqual(plain(parsed), plain(state));
  }), { numRuns: 300 });
});
