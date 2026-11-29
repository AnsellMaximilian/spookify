import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 8: Ritual progress is a bounded, absorbing state machine
// Validates: Requirements 11.4, 11.5, 12.7, 12.8, 13.1, 13.2, 13.3, 13.4, 13.7, 13.8

// Load both scripts into one context, as the build concatenates them into one scope.
const context = {};
for (const file of ['method-rules.js', 'ritual.js']) {
  new Script(await readFile(new URL('../src/sites/devpost-hackathon/' + file, import.meta.url), 'utf8')).runInNewContext(context);
}
const { judge, requiredTabForStep } = context;

const kinds = ['horned-widow', 'pale-hollow', 'wrapped-brute'];
const tabs = ['overview', 'resources', 'rules'];

const initial = fc.record({
  demonKind: fc.constantFrom(...kinds),
  sequence: fc.tuple(fc.constantFrom(0, 1, 2), fc.constantFrom(0, 1, 2), fc.constantFrom(0, 1, 2)),
}).map((v) => ({ ...v, step: 0, mistakes: 0, stage: 1, outcome: 'active' }));

// A click descriptor: satisfying, or wrong in symbol, tab, or both.
const clickKind = fc.constantFrom('ok', 'badSymbol', 'badTab', 'badBoth');

function makeClick(state, how) {
  const step = Math.min(state.step, 2);
  const symbol = state.sequence[step];
  const tab = requiredTabForStep(state.demonKind, step);
  const otherSymbol = (symbol + 1) % 3;
  const otherTab = tabs[(tabs.indexOf(tab) + 1) % 3];
  if (how === 'ok') return { symbolKind: symbol, tab };
  if (how === 'badSymbol') return { symbolKind: otherSymbol, tab };
  if (how === 'badTab') return { symbolKind: symbol, tab: otherTab };
  return { symbolKind: otherSymbol, tab: otherTab };
}

test('Property 8: ritual progress is a bounded, absorbing state machine', () => {
  fc.assert(fc.property(initial, fc.array(clickKind, { maxLength: 30 }), (start, hows) => {
    let state = start;
    for (const how of hows) {
      const before = state;
      const click = makeClick(before, how);
      const after = judge(before, click);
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
      } else {
        assert.equal(after.step, 0, 'a Mistake resets step to 0');
        assert.equal(after.mistakes, before.mistakes + 1);
        assert.equal(after.outcome, after.mistakes === 3 ? 'dead' : 'active');
      }
      if (after.outcome === 'exorcised') assert.ok(before.outcome === 'exorcised' || (satisfied && before.step === 2));
      if (after.outcome === 'dead') assert.ok(before.outcome === 'dead' || (!satisfied && before.mistakes === 2));
      state = after;
    }
  }), { numRuns: 300 });
});

test('three correct clicks exorcise; three mistakes kill', () => {
  const start = { demonKind: 'horned-widow', sequence: [0, 1, 2], step: 0, mistakes: 0, stage: 1, outcome: 'active' };
  let s = start;
  for (let i = 0; i < 3; i += 1) s = judge(s, makeClick(s, 'ok'));
  assert.equal(s.outcome, 'exorcised');
  s = start;
  for (let i = 0; i < 3; i += 1) s = judge(s, makeClick(s, 'badBoth'));
  assert.equal(s.outcome, 'dead');
  assert.equal(s.mistakes, 3);
});
