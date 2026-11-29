import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 6: Trailing tags never affect the resolved sequence
// Validates: Requirements 10.6

const source = await readFile(new URL('../src/sites/devpost-hackathon/tag-table.js', import.meta.url), 'utf8');
const { resolveRitualSequence } = new Script(source + '\n({ resolveRitualSequence });').runInNewContext({});

// Only resolveRitualSequence(firstTag) exists, so a tag list is modelled as [first, ...rest]
// and resolved from its first element, which is how the package reads the tag list.
const resolveList = (tags) => resolveRitualSequence(tags[0]);

const tagText = fc.oneof(fc.string({ maxLength: 20 }), fc.constantFrom('Web', 'gaming', ' Social Good ', 'AR/VR', 'IoT', ''));
const trailing = fc.array(tagText, { maxLength: 30 });

test('Property 6: any trailing tags leave the resolved sequence unchanged', () => {
  fc.assert(fc.property(tagText, trailing, trailing, (first, restA, restB) => {
    const alone = resolveRitualSequence(first);
    assert.deepEqual([...resolveList([first, ...restA])], [...alone]);
    assert.deepEqual([...resolveList([first, ...restA])], [...resolveList([first, ...restB])]);
    // Extra arguments after the First_Tag are ignored as well.
    assert.deepEqual([...resolveRitualSequence(first, ...restA)], [...alone]);
  }), { numRuns: 300 });
});

test('Property 6: changing the First_Tag is the only way the list can change the result', () => {
  assert.deepEqual([...resolveList(['web', 'gaming', 'iot'])], [...resolveList(['web'])]);
  assert.deepEqual([...resolveList([undefined, 'gaming'])], [0, 1, 2]);
});
