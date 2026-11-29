import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 5: Tag resolution is deterministic and total
// Validates: Requirements 10.3, 10.5

const context = {};
new Script(await readFile(new URL('../src/sites/devpost-hackathon/tag-table.js', import.meta.url), 'utf8')).runInNewContext(context);
const { resolveRitualSequence } = context;

const rawTag = fc.oneof(
  fc.string({ maxLength: 40 }),
  fc.string({ unit: 'binary', maxLength: 40 }),
  fc.stringMatching(/^[ \t\r\n\u00a0\u2003]{0,6}$/),
  fc.constantFrom('', ' ', 'Web', 'WEB', '  Machine Learning/AI  ', 'GAMING', 'ünïcödé', '\u{1F383}', 'ǅ', 'İ', '\ud800'),
  fc.constantFrom('web', 'gaming', 'fintech', 'iot').chain((tag) =>
    fc.tuple(fc.stringMatching(/^[ \t]{0,3}$/), fc.array(fc.boolean(), { minLength: tag.length, maxLength: tag.length }), fc.stringMatching(/^[ \t]{0,3}$/))
      .map(([pre, flags, post]) => pre + [...tag].map((ch, i) => (flags[i] ? ch.toUpperCase() : ch)).join('') + post)),
);

test('Property 5: resolveRitualSequence is deterministic and total', () => {
  fc.assert(fc.property(rawTag, (raw) => {
    const first = Array.from(resolveRitualSequence(raw));
    const second = Array.from(resolveRitualSequence(raw));
    assert.equal(first.length, 3);
    assert.ok(first.every((value) => value === 0 || value === 1 || value === 2));
    assert.deepEqual(second, first);
  }), { numRuns: 500 });
});

test('Property 5: null and undefined resolve to a valid sequence', () => {
  for (const raw of [null, undefined]) {
    const sequence = Array.from(resolveRitualSequence(raw));
    assert.deepEqual(sequence, [0, 1, 2]);
  }
});
