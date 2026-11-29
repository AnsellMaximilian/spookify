import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 10: Visit_State round-trips through serialization
// Validates: Requirements 16.5

// The package script uses top-level declarations; the completion value exposes the pure functions.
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

// Compare through JSON so arrays from the vm realm match host-realm arrays.
const plain = (value) => JSON.parse(JSON.stringify(value));

test('Property 10: parseVisit(serializeVisit(s)) deep-equals s', () => {
  fc.assert(fc.property(visitState, (state) => {
    const parsed = parseVisit(serializeVisit(state));
    assert.notEqual(parsed, null);
    assert.deepEqual(plain(parsed), plain(state));
  }), { numRuns: 300 });
});
