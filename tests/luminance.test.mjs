import { test } from 'node:test';
import assert from 'node:assert';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const source = await readFile(
  new URL('../src/modes/halloweefy/luminance.js', import.meta.url),
  'utf8'
);

// Expose module-level functions by running the script in a context that
// captures them on globalThis.
const ctx = {};
new Script(source + `
  globalThis.linearizeSRGB = linearizeSRGB;
  globalThis.relativeLuminance = relativeLuminance;
  globalThis.classifyLuminance = classifyLuminance;
  globalThis.parseCSSColor = parseCSSColor;
`).runInNewContext(ctx);

const { linearizeSRGB, relativeLuminance, classifyLuminance, parseCSSColor } = ctx;

// ── parseCSSColor ─────────────────────────────────────────────────────────────

test('parseCSSColor: parses rgb()', () => {
  assert.deepEqual(parseCSSColor('rgb(255, 128, 0)'), { r: 255, g: 128, b: 0 });
});

test('parseCSSColor: parses rgba() with non-zero alpha', () => {
  assert.deepEqual(parseCSSColor('rgba(10, 20, 30, 0.5)'), { r: 10, g: 20, b: 30 });
});

test('parseCSSColor: returns null for rgba(0,0,0,0) transparent', () => {
  assert.equal(parseCSSColor('rgba(0,0,0,0)'), null);
});

test('parseCSSColor: returns null for unrecognized syntax', () => {
  assert.equal(parseCSSColor('#ff7518'), null);
  assert.equal(parseCSSColor('hsl(30,100%,50%)'), null);
  assert.equal(parseCSSColor(''), null);
  assert.equal(parseCSSColor('transparent'), null);
});

test('parseCSSColor: handles whitespace variations', () => {
  assert.deepEqual(parseCSSColor('rgb( 0 , 0 , 0 )'), { r: 0, g: 0, b: 0 });
  assert.deepEqual(parseCSSColor('rgba( 255 , 255 , 255 , 1 )'), { r: 255, g: 255, b: 255 });
});

test('parseCSSColor: returns null when alpha is exactly 0 (integer form)', () => {
  assert.equal(parseCSSColor('rgba(100,100,100,0)'), null);
});

test('parseCSSColor: non-zero alpha 1 is accepted', () => {
  assert.deepEqual(parseCSSColor('rgba(0, 0, 0, 1)'), { r: 0, g: 0, b: 0 });
});

// ── Property 2: classifyLuminance is total and exhaustive ─────────────────────
// Validates: Requirements 3.3

import * as fc from 'fast-check';

test('classifyLuminance: returns exactly one of light/mid/dark for any L in [0,1] (Property 2)', () => {
  const validBuckets = new Set(['light', 'mid', 'dark']);
  fc.assert(
    fc.property(
      fc.double({ min: 0, max: 1, noNaN: true }),
      (L) => {
        const result = classifyLuminance(L);
        return validBuckets.has(result);
      }
    ),
    { numRuns: 100 }
  );
});

// ── Property 4: Element sample count is capped at 500 ────────────────────────
// Validates: Requirements 3.7

test('classifyElements: returns at most 500 entries regardless of document size (Property 4)', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 1000 }),
      (N) => {
        // Build N mock elements, all visible and with a parseable background-color.
        const elements = Array.from({ length: N }, () => {
          const attrs = {};
          return {
            tagName: 'DIV',
            matches: () => false,
            setAttribute: (k, v) => { attrs[k] = v; },
          };
        });

        // Wire up mock globals into a fresh vm context for classifyElements.
        const vmCtx = {
          document: {
            querySelectorAll: () => elements,
          },
          window: {
            getComputedStyle: () => ({
              visibility: 'visible',
              opacity: '1',
              display: 'block',
              backgroundColor: 'rgb(255, 255, 255)',
              color: 'rgb(0, 0, 0)',
            }),
          },
        };

        new Script(source + `
          globalThis.classifyElements = classifyElements;
        `).runInNewContext(vmCtx);

        const result = vmCtx.classifyElements();
        return result.length === Math.min(N, 500);
      }
    ),
    { numRuns: 100 }
  );
});
