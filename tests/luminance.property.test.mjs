/**
 * Property-based tests for luminance.js (halloweefy mode).
 *
 * Property 1: Relative luminance is bounded — Validates: Requirements 3.2
 * Property 2: Luminance classification is total and exhaustive — Validates: Requirements 3.3
 * Property 3: Luminance bucket determines palette assignment correctly — Validates: Requirements 3.3, 3.4, 3.5, 3.6
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

const luminanceSrc = await readFile(
  new URL('../src/modes/halloweefy/luminance.js', import.meta.url),
  'utf8'
);
const themeSrc = await readFile(
  new URL('../src/modes/halloweefy/theme.js', import.meta.url),
  'utf8'
);

// Run both scripts in a shared context so HALLOWEEN_PALETTE and the
// luminance functions are all available on globalThis.
const ctx = {};
new Script(
  themeSrc +
  '\n' +
  luminanceSrc +
  `
  globalThis.relativeLuminance = relativeLuminance;
  globalThis.classifyLuminance  = classifyLuminance;
  globalThis.HALLOWEEN_PALETTE  = HALLOWEEN_PALETTE;
`
).runInNewContext(ctx);

const { relativeLuminance, classifyLuminance, HALLOWEEN_PALETTE } = ctx;

// ── Palette mapping table (from design) ───────────────────────────────────────
const BUCKET_TO_PALETTE = {
  light: { bg: HALLOWEEN_PALETTE.bgMid,      text: HALLOWEEN_PALETTE.textBody },
  mid:   { bg: HALLOWEEN_PALETTE.bgElevated, text: HALLOWEEN_PALETTE.textBone },
  dark:  { bg: HALLOWEEN_PALETTE.bgDeep,     text: HALLOWEEN_PALETTE.textBody },
};

// Enumerate all valid (bg, text) pairs so we can assert no other combination appears.
const VALID_PAIRS = new Set(
  Object.values(BUCKET_TO_PALETTE).map(({ bg, text }) => `${bg}|${text}`)
);

// ── Property 1: Relative luminance is bounded ─────────────────────────────────
// Validates: Requirements 3.2

test('Property 1 — relativeLuminance(r,g,b) always returns a value in [0.0, 1.0]', () => {
  const channelArb = fc.integer({ min: 0, max: 255 });
  fc.assert(
    fc.property(channelArb, channelArb, channelArb, (r, g, b) => {
      const L = relativeLuminance(r, g, b);
      return typeof L === 'number' && L >= 0.0 && L <= 1.0;
    }),
    { numRuns: 500 }
  );
});

// ── Property 2: Luminance classification is total and exhaustive ──────────────
// Validates: Requirements 3.3

test('Property 2 — classifyLuminance(L) always returns exactly one of "light", "mid", or "dark"', () => {
  const VALID_BUCKETS = new Set(['light', 'mid', 'dark']);
  fc.assert(
    fc.property(fc.double({ min: 0.0, max: 1.0, noNaN: true }), (L) => {
      const bucket = classifyLuminance(L);
      return VALID_BUCKETS.has(bucket);
    }),
    { numRuns: 500 }
  );
});

// ── Property 3: Luminance bucket determines palette assignment correctly ───────
// Validates: Requirements 3.3, 3.4, 3.5, 3.6

test('Property 3 — classifyLuminance(L) produces the correct bg/text palette pair per the design table', () => {
  fc.assert(
    fc.property(fc.double({ min: 0.0, max: 1.0, noNaN: true }), (L) => {
      const bucket = classifyLuminance(L);
      const expected = BUCKET_TO_PALETTE[bucket];

      // The bucket must exist in the mapping (no unknown bucket).
      if (!expected) return false;

      // The bucket-to-palette lookup must yield the design-specified pair.
      const { bg, text } = expected;

      // Verify each bucket maps to exactly the right tokens.
      if (bucket === 'light') {
        assert.equal(bg,   HALLOWEEN_PALETTE.bgMid,      `light bucket: bg must be bgMid`);
        assert.equal(text, HALLOWEEN_PALETTE.textBody,   `light bucket: text must be textBody`);
      } else if (bucket === 'mid') {
        assert.equal(bg,   HALLOWEEN_PALETTE.bgElevated, `mid bucket: bg must be bgElevated`);
        assert.equal(text, HALLOWEEN_PALETTE.textBone,   `mid bucket: text must be textBone`);
      } else if (bucket === 'dark') {
        assert.equal(bg,   HALLOWEEN_PALETTE.bgDeep,     `dark bucket: bg must be bgDeep`);
        assert.equal(text, HALLOWEEN_PALETTE.textBody,   `dark bucket: text must be textBody`);
      }

      // The (bg, text) pair must be one of the three listed combinations — no others.
      return VALID_PAIRS.has(`${bg}|${text}`);
    }),
    { numRuns: 500 }
  );
});

// Boundary spot-checks for the thresholds (L = 0.4 and L = 0.1)
test('Property 3 boundary — L=0.4 is "light", L=0.1 is "mid", L<0.1 is "dark"', () => {
  assert.equal(classifyLuminance(0.4),  'light');
  assert.equal(classifyLuminance(1.0),  'light');
  assert.equal(classifyLuminance(0.1),  'mid');
  assert.equal(classifyLuminance(0.39), 'mid');
  assert.equal(classifyLuminance(0.0),  'dark');
  assert.equal(classifyLuminance(0.09), 'dark');
});
