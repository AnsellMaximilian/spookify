import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 7: Method_Rule is total, single-valued and distinct per kind
// Validates: Requirements 11.1, 11.2, 11.7

const source = await readFile(new URL('../src/sites/devpost-hackathon/method-rules.js', import.meta.url), 'utf8');
const { METHOD_RULES, requiredTabForStep, judgeClick } = new Script(
  source + '\n;({ METHOD_RULES, requiredTabForStep, judgeClick });',
).runInNewContext({});

const TABS = ['overview', 'resources', 'rules'];
const kinds = Object.keys(METHOD_RULES);
const kindArb = fc.constantFrom(...kinds);
const stepArb = fc.constantFrom(0, 1, 2);
const symbolArb = fc.constantFrom(0, 1, 2);
const tabArb = fc.constantFrom(...TABS);
const sequenceArb = fc.tuple(symbolArb, symbolArb, symbolArb);

test('There are exactly three Demon_Kinds', () => {
  assert.equal(kinds.length, 3);
});

test('Property 7: every kind x step maps to exactly one valid tab (total, single-valued)', () => {
  fc.assert(fc.property(kindArb, stepArb, (kind, step) => {
    const tab = requiredTabForStep(kind, step);
    assert.ok(TABS.includes(tab));
    assert.equal(tab, METHOD_RULES[kind][step]);
    assert.equal(requiredTabForStep(kind, step), tab);
  }), { numRuns: 100 });
  for (const kind of kinds) assert.equal(METHOD_RULES[kind].length, 3);
});

test('Property 7: unknown kinds and out-of-range steps map to null', () => {
  fc.assert(fc.property(
    fc.oneof(
      fc.tuple(kindArb, fc.oneof(fc.integer({ min: 3, max: 50 }), fc.integer({ min: -50, max: -1 }), fc.double({ noInteger: true }))),
      fc.tuple(fc.string().filter((k) => !kinds.includes(k)), stepArb),
    ),
    ([kind, step]) => { assert.equal(requiredTabForStep(kind, step), null); },
  ), { numRuns: 100 });
  assert.equal(requiredTabForStep('toString', 0), null);
});

test('Property 7: the structure is frozen and immutable', () => {
  assert.ok(Object.isFrozen(METHOD_RULES));
  for (const kind of kinds) {
    assert.ok(Object.isFrozen(METHOD_RULES[kind]));
    assert.throws(() => { METHOD_RULES[kind][0] = 'rules'; }, { name: "TypeError" });
    assert.throws(() => { METHOD_RULES[kind].push('x'); }, { name: "TypeError" });
  }
  assert.throws(() => { METHOD_RULES.extra = ['overview', 'rules', 'resources']; }, { name: "TypeError" });
  assert.throws(() => { delete METHOD_RULES[kinds[0]]; }, { name: "TypeError" });
});

test('Property 7: the kinds\' tuples are pairwise distinct', () => {
  fc.assert(fc.property(fc.constantFrom(...kinds.flatMap((a) => kinds.filter((b) => b !== a).map((b) => [a, b]))), ([a, b]) => {
    assert.notDeepEqual([...METHOD_RULES[a]], [...METHOD_RULES[b]]);
  }), { numRuns: 20 });
  assert.equal(new Set(kinds.map((k) => METHOD_RULES[k].join('|'))).size, kinds.length);
});

test('Property 7: judgeClick accepts exactly the matching symbol and tab', () => {
  fc.assert(fc.property(kindArb, stepArb, sequenceArb, symbolArb, tabArb, (kind, step, sequence, symbolKind, tab) => {
    const expected = symbolKind === sequence[step] && tab === METHOD_RULES[kind][step];
    assert.equal(judgeClick(kind, step, { symbolKind, tab }, sequence), expected);
  }), { numRuns: 300 });
});

test('Property 7: judgeClick rejects malformed input', () => {
  fc.assert(fc.property(sequenceArb, tabArb, (sequence, tab) => {
    assert.equal(judgeClick('nope', 0, { symbolKind: sequence[0], tab }, sequence), false);
    assert.equal(judgeClick(kinds[0], 3, { symbolKind: sequence[0], tab }, sequence), false);
    assert.equal(judgeClick(kinds[0], 0, null, sequence), false);
    assert.equal(judgeClick(kinds[0], 0, { symbolKind: sequence[0], tab }, null), false);
  }), { numRuns: 50 });
});
