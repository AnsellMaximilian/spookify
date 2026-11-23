/**
 * Property-based tests for luminance.js — Halloweefy mode.
 *
 * Uses fast-check and Node's built-in test runner.
 * Functions are loaded via node:vm to match the project's existing pattern
 * (luminance.js uses plain globals, not ES module exports).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

const source = await readFile(new URL('../src/modes/halloweefy/luminance.js', import.meta.url), 'utf8');

function loadLuminance() {
  const ctx = {};
  new Script(source).runInNewContext(ctx);
  return { relativeLuminance: ctx.relativeLuminance, linearizeSRGB: ctx.linearizeSRGB };
}

const { relativeLuminance, linearizeSRGB } = loadLuminance();

/**
 * Property 1: Relative luminance is bounded
 * Validates: Requirements 3.2
 *
 * For any integer triple (r, g, b) each in [0, 255],
 * relativeLuminance(r, g, b) must return a value in [0.0, 1.0].
 */
test('Property 1: relativeLuminance is bounded in [0.0, 1.0] for all integer RGB triples', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      (r, g, b) => {
        const L = relativeLuminance(r, g, b);
        assert.ok(typeof L === 'number' && !Number.isNaN(L), `relativeLuminance(${r}, ${g}, ${b}) is not a number`);
        assert.ok(L >= 0.0, `relativeLuminance(${r}, ${g}, ${b}) = ${L} is below 0.0`);
        assert.ok(L <= 1.0, `relativeLuminance(${r}, ${g}, ${b}) = ${L} is above 1.0`);
      }
    ),
    { numRuns: 100 }
  );
});
