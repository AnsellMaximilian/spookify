import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 11: The parser rejects corrupted or out-of-range state
// Validates: Requirements 16.4, 16.6

const source = await readFile(new URL('../src/sites/devpost-hackathon/visit-state.js', import.meta.url), 'utf8');
const { serializeVisit, parseVisit, VISIT_DEMON_KINDS, VISIT_OUTCOMES } = new Script(
  source + '\n;({ serializeVisit, parseVisit, VISIT_DEMON_KINDS, VISIT_OUTCOMES });',
).runInNewContext({});

const visitState = fc.record({
  version: fc.constant(1),
  demonKind: fc.constantFrom(...VISIT_DEMON_KINDS),
  seed: fc.integer({ min: 0, max: 0xffffffff }),
  firstTag: fc.option(fc.string(), { nil: null }),
  sequence: fc.tuple(fc.integer({ min: 0, max: 2 }), fc.integer({ min: 0, max: 2 }), fc.integer({ min: 0, max: 2 })),
  step: fc.integer({ min: 0, max: 3 }),
  mistakes: fc.integer({ min: 0, max: 3 }),
  stage: fc.integer({ min: 1, max: 3 }),
  outcome: fc.constantFrom(...VISIT_OUTCOMES),
});

// Values that are never valid for an integer range field.
const badInt = (min, max) => fc.oneof(
  fc.integer({ min: max + 1, max: max + 1000 }),
  fc.integer({ min: min - 1000, max: min - 1 }),
  fc.double({ noInteger: true, noNaN: true, min: min - 5, max: max + 5 }),
  fc.constantFrom(null, '1', true, [], {}, NaN, Infinity),
);

const corruptions = [
  fc.record({ state: visitState, value: fc.oneof(fc.integer().filter((n) => n !== 1), fc.constantFrom(null, '1', undefined)) })
    .map(({ state, value }) => ({ ...state, version: value })),
  fc.record({ state: visitState, value: fc.oneof(fc.string().filter((s) => !VISIT_DEMON_KINDS.includes(s)), fc.constantFrom(null, 1, {})) })
    .map(({ state, value }) => ({ ...state, demonKind: value })),
  fc.record({ state: visitState, value: fc.oneof(fc.string().filter((s) => !VISIT_OUTCOMES.includes(s)), fc.constantFrom(null, 1, {})) })
    .map(({ state, value }) => ({ ...state, outcome: value })),
  fc.record({ state: visitState, value: badInt(1, 3) }).map(({ state, value }) => ({ ...state, stage: value })),
  fc.record({ state: visitState, value: badInt(0, 3) }).map(({ state, value }) => ({ ...state, mistakes: value })),
  fc.record({ state: visitState, value: badInt(0, 3) }).map(({ state, value }) => ({ ...state, step: value })),
  fc.record({ state: visitState, value: badInt(0, 0xffffffff) }).map(({ state, value }) => ({ ...state, seed: value })),
  fc.record({ state: visitState, index: fc.integer({ min: 0, max: 2 }), value: badInt(0, 2) })
    .map(({ state, index, value }) => {
      const sequence = [...state.sequence];
      sequence[index] = value;
      return { ...state, sequence };
    }),
  fc.record({ state: visitState, length: fc.constantFrom(0, 1, 2, 4) })
    .map(({ state, length }) => ({ ...state, sequence: Array.from({ length }, () => 0) })),
];

test('Property 11: parseVisit returns null for out-of-range or unknown-version fields', () => {
  fc.assert(fc.property(fc.oneof(...corruptions), (corrupt) => {
    // JSON.stringify turns NaN/Infinity into null and drops undefined, which stay invalid.
    assert.equal(parseVisit(JSON.stringify(corrupt)), null);
  }), { numRuns: 500 });
});

test('Property 11: parseVisit returns null for truncated or garbage text without throwing', () => {
  fc.assert(fc.property(visitState, fc.integer({ min: 0, max: 1000 }), (state, cut) => {
    const text = serializeVisit(state);
    const end = cut % text.length; // strictly shorter, so never complete JSON
    assert.equal(parseVisit(text.slice(0, end)), null);
  }), { numRuns: 300 });

  fc.assert(fc.property(fc.oneof(fc.string(), fc.constantFrom('null', '[]', '1', '"x"', 'true', '{}')), (text) => {
    let result;
    assert.doesNotThrow(() => { result = parseVisit(text); });
    if (result !== null) assert.equal(typeof result, 'object');
  }), { numRuns: 300 });

  fc.assert(fc.property(fc.anything(), (value) => {
    assert.doesNotThrow(() => parseVisit(value));
  }), { numRuns: 200 });
});
