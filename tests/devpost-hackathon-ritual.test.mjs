import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';
// Feature: devpost-hackathon-detail-theme, Property 8: Ritual progress is a bounded, absorbing state machine
// Seals are clicked in the demon's cycle, on the Overview only. Clicked paragraphs are recorded as marks.
// Load the scripts into one context, as the build concatenates them into one scope.
const context = {};
for (const file of ['cycles.js', 'ritual.js']) {
  new Script(await readFile(new URL('../src/sites/devpost-hackathon/' + file, import.meta.url), 'utf8')).runInNewContext(context);
}
const { judge, computeSolvable, cycleForDemon } = context;
const kinds = ['horned-widow', 'pale-hollow', 'wrapped-brute'];
const initial = fc.constantFrom(...kinds).map((demonKind) => ({
  demonKind, sequence: cycleForDemon(demonKind), step: 0, marks: [], spent: [], mistakes: 0, stage: 1, outcome: 'active',
}));
// Each click is the right seal or a wrong one, on a fresh paragraph position.
const clickKind = fc.constantFrom('ok', 'bad');
function makeClick(state, how, index) {
  const wanted = state.sequence[Math.min(state.step, 2)];
  return { symbolKind: how === 'ok' ? wanted : (wanted + 1) % 3, index };
}
test('Property 8: ritual progress is a bounded, absorbing state machine', () => {
  fc.assert(fc.property(initial, fc.array(fc.tuple(clickKind, fc.integer({ min: 0, max: 50 })), { maxLength: 30 }), (start, hows) => {
    let state = start;
    for (const [how, index] of hows) {
      const before = state;
      const after = judge(before, makeClick(before, how, index));
      const satisfied = how === 'ok';
      assert.ok(after.stage >= before.stage, 'stage never decreases');
      assert.ok(after.mistakes <= 3 && after.mistakes >= before.mistakes, 'mistakes bounded and monotonic');
      assert.ok(Number.isInteger(after.step) && after.step >= 0 && after.step <= 3, 'step within 0..3');
      if (before.outcome !== 'active') {
        assert.deepEqual(after, before, 'terminal outcomes are absorbing');
      } else if (satisfied) {
        assert.equal(after.step, before.step + 1);
        assert.equal(after.mistakes, before.mistakes);
        assert.equal(after.stage, before.stage);
        assert.equal(after.outcome, before.step + 1 === 3 ? 'exorcised' : 'active');
        assert.deepEqual(JSON.parse(JSON.stringify(after.marks)), after.outcome === 'exorcised' ? [] : [...before.marks, index], 'a correct click is marked');
      } else {
        assert.equal(after.step, 0, 'a Mistake resets step to 0');
        assert.deepEqual(JSON.parse(JSON.stringify(after.marks)), [], 'a Mistake clears the marks');
        assert.ok(JSON.parse(JSON.stringify(after.spent)).includes(index), 'the wrong paragraph is spent');
        assert.equal(new Set(after.spent).size, after.spent.length, 'spent positions are distinct');
        assert.equal(after.mistakes, before.mistakes + 1);
        assert.equal(after.outcome, after.mistakes === 3 ? 'dead' : 'active');
      }
      if (after.outcome === 'exorcised') assert.ok(before.outcome === 'exorcised' || (satisfied && before.step === 2));
      if (after.outcome === 'dead') assert.ok(before.outcome === 'dead' || (!satisfied && before.mistakes === 2));
      state = after;
    }
  }), { numRuns: 300 });
});
test('the marks always hold exactly one position per step done', () => {
  fc.assert(fc.property(initial, fc.array(fc.tuple(clickKind, fc.integer({ min: 0, max: 50 })), { maxLength: 30 }), (start, hows) => {
    let state = start;
    for (const [how, index] of hows) {
      state = judge(state, makeClick(state, how, index));
      if (state.outcome === 'active') assert.equal(state.marks.length, state.step);
    }
  }), { numRuns: 200 });
});
test('three correct clicks exorcise; three mistakes kill', () => {
  const start = { demonKind: 'horned-widow', sequence: [0, 1, 2], step: 0, marks: [], mistakes: 0, stage: 1, outcome: 'active' };
  let s = start;
  for (let i = 0; i < 3; i += 1) s = judge(s, makeClick(s, 'ok', i));
  assert.equal(s.outcome, 'exorcised');
  s = start;
  for (let i = 0; i < 3; i += 1) s = judge(s, makeClick(s, 'bad', i));
  assert.equal(s.outcome, 'dead');
  assert.equal(s.mistakes, 3);
});
test('judge never changes its input and ignores a missing click', () => {
  const state = Object.freeze({ demonKind: 'horned-widow', sequence: Object.freeze([0, 1, 2]), step: 1, marks: Object.freeze([4]), mistakes: 0, stage: 1, outcome: 'active' });
  assert.equal(judge(state, null), state);
  assert.deepEqual(JSON.parse(JSON.stringify(judge(state, { symbolKind: 1, index: 9 }))).marks, [4, 9]);
});
test('a page is solvable with at least three eligible paragraphs', () => {
  assert.equal(computeSolvable(3), true);
  assert.equal(computeSolvable(40), true);
  for (const bad of [0, 1, 2, -1, NaN, undefined, null, '5']) assert.equal(computeSolvable(bad), false);
});
