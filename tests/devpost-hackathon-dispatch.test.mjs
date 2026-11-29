import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

// Feature: devpost-hackathon-detail-theme, Property 9: Click dispatch classification is a pure function of target shape
// Validates: Requirements 12.1, 12.2, 12.3, 12.4

const source = await readFile(new URL('../src/sites/devpost-hackathon/dispatch.js', import.meta.url), 'utf8');
const { classifyDispatchTarget, dispatchActionFor, isDispatchActivationKey } = new Script(
  source + '\n;({ classifyDispatchTarget, dispatchActionFor, isDispatchActivationKey });',
).runInNewContext({});

const shape = fc.record({ paragraph: fc.boolean(), symbol: fc.boolean(), interactive: fc.boolean() });

test('Property 9: classification follows target shape, interactive wins, click and key agree', () => {
  fc.assert(fc.property(shape, (s) => {
    const kind = classifyDispatchTarget(s);
    if (!s.paragraph) assert.equal(kind, 'unrelated');
    else if (s.interactive) assert.equal(kind, 'interactive');
    else if (s.symbol) assert.equal(kind, 'symbol-paragraph');
    else assert.equal(kind, 'plain-paragraph');

    // Pure: same input, same output.
    assert.equal(classifyDispatchTarget({ ...s }), kind);

    const click = dispatchActionFor(kind, 'click');
    const key = dispatchActionFor(kind, 'key');
    assert.equal(click, key);
    assert.equal(click, kind === 'symbol-paragraph' ? 'evaluate' : kind === 'interactive' ? 'pass' : 'ignore');
  }), { numRuns: 200 });
});

test('Property 9: unknown trigger is ignored and missing shape is unrelated', () => {
  assert.equal(classifyDispatchTarget(null), 'unrelated');
  fc.assert(fc.property(
    fc.constantFrom('symbol-paragraph', 'plain-paragraph', 'interactive', 'unrelated'),
    fc.string().filter((t) => t !== 'click' && t !== 'key'),
    (kind, trigger) => assert.equal(dispatchActionFor(kind, trigger), 'ignore'),
  ), { numRuns: 100 });
});

test('Property 9: only unmodified Enter or Space activates', () => {
  fc.assert(fc.property(
    fc.record({
      key: fc.oneof(fc.constantFrom('Enter', ' ', 'Spacebar', 'Tab', 'a', 'Escape'), fc.string()),
      ctrlKey: fc.boolean(), altKey: fc.boolean(), metaKey: fc.boolean(), shiftKey: fc.boolean(),
    }),
    (e) => {
      const modified = e.ctrlKey || e.altKey || e.metaKey || e.shiftKey;
      const expected = !modified && (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar');
      assert.equal(isDispatchActivationKey(e), expected);
    },
  ), { numRuns: 200 });
});
