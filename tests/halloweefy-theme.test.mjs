/**
 * Unit tests for theme.js — buildBaseCSS() and buildElementRules() functions.
 *
 * Verifies that the assembled CSS string:
 *   - contains all 8 CSS custom property declarations on :root
 *   - applies the correct base rules for html/body, headings, anchors,
 *     ::selection, media elements, SVG icons, and body cursor
 *   - contains no Protected_Properties
 *
 * Property-based tests:
 *   - Property 5: Theme Layer contains no Protected_Properties
 *     Validates: Requirements 4.1, 4.2, 4.3, 4.5, 4.6
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import fc from 'fast-check';

const source = await readFile(
  new URL('../src/modes/halloweefy/theme.js', import.meta.url),
  'utf8'
);

function loadTheme() {
  const ctx = {};
  new Script(source).runInNewContext(ctx);
  return {
    buildBaseCSS: ctx.buildBaseCSS,
    buildElementRules: ctx.buildElementRules,
    HALLOWEEN_PALETTE: ctx.HALLOWEEN_PALETTE,
  };
}

const { buildBaseCSS, buildElementRules } = loadTheme();

// Palette values from the design spec — mirrored here as ground truth for tests.
// These are intentionally hardcoded so tests fail if the implementation drifts.
const PALETTE = {
  bgDeep:       '#161013',
  bgElevated:   '#1E1E24',
  bgMid:        '#121214',
  textBody:     '#FFF1DC',
  textBone:     '#E6E1D6',
  accentOrange: '#FF7518',
  linkDarkBg:   '#FF9A40',
  linkLightBg:  '#9A3800',
};

// ── :root custom properties ──────────────────────────────────────────────────

test('buildBaseCSS includes --hw-bg-deep custom property', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('--hw-bg-deep: ' + PALETTE.bgDeep),
    'missing --hw-bg-deep declaration');
});

test('buildBaseCSS includes --hw-bg-elevated custom property', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('--hw-bg-elevated: ' + PALETTE.bgElevated),
    'missing --hw-bg-elevated declaration');
});

test('buildBaseCSS includes --hw-bg-mid custom property', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('--hw-bg-mid: ' + PALETTE.bgMid),
    'missing --hw-bg-mid declaration');
});

test('buildBaseCSS includes --hw-text-body custom property', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('--hw-text-body: ' + PALETTE.textBody),
    'missing --hw-text-body declaration');
});

test('buildBaseCSS includes --hw-text-bone custom property', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('--hw-text-bone: ' + PALETTE.textBone),
    'missing --hw-text-bone declaration');
});

test('buildBaseCSS includes --hw-accent-orange custom property', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('--hw-accent-orange: ' + PALETTE.accentOrange),
    'missing --hw-accent-orange declaration');
});

test('buildBaseCSS includes --hw-link-dark-bg custom property', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('--hw-link-dark-bg: ' + PALETTE.linkDarkBg),
    'missing --hw-link-dark-bg declaration');
});

test('buildBaseCSS includes --hw-link-light-bg custom property', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('--hw-link-light-bg: ' + PALETTE.linkLightBg),
    'missing --hw-link-light-bg declaration');
});

test('buildBaseCSS declares all 8 tokens inside a :root rule', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes(':root'), 'missing :root selector');
  // All tokens should be declared
  const tokens = [
    '--hw-bg-deep', '--hw-bg-elevated', '--hw-bg-mid', '--hw-text-body',
    '--hw-text-bone', '--hw-accent-orange', '--hw-link-dark-bg', '--hw-link-light-bg',
  ];
  for (const token of tokens) {
    assert.ok(css.includes(token), `missing token ${token}`);
  }
});

// ── Base overrides ────────────────────────────────────────────────────────────

test('buildBaseCSS sets html, body background-color to bgMid', () => {
  const css = buildBaseCSS();
  assert.ok(
    css.includes('html, body') && css.includes('background-color: ' + PALETTE.bgMid),
    'missing html/body background-color override'
  );
});

test('buildBaseCSS sets html, body color to textBody', () => {
  const css = buildBaseCSS();
  assert.ok(
    css.includes('color: ' + PALETTE.textBody),
    'missing html/body color override'
  );
});

test('buildBaseCSS sets h1, h2, h3 color to accentOrange', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('h1, h2, h3'), 'missing h1/h2/h3 selector');
  assert.ok(
    css.includes('color: ' + PALETTE.accentOrange),
    'missing heading color override'
  );
});

test('buildBaseCSS sets h1, h2, h3 font-family to Cinzel fallback stack', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('font-family: Cinzel, Georgia, serif'), 'missing font-family declaration');
});

test('buildBaseCSS sets anchor color to linkDarkBg', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes(' a {') || css.includes(' a{'), 'missing anchor selector');
  assert.ok(css.includes('color: ' + PALETTE.linkDarkBg), 'missing anchor color override');
});

test('buildBaseCSS includes ::selection with accentOrange background and bgDeep color', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('::selection'), 'missing ::selection selector');
  assert.ok(
    css.includes('background-color: ' + PALETTE.accentOrange),
    'missing ::selection background-color'
  );
  assert.ok(
    css.includes('color: ' + PALETTE.bgDeep),
    'missing ::selection color'
  );
});

test('buildBaseCSS applies filter: brightness(0.85) to img and video', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('img, video'), 'missing img/video selector');
  assert.ok(css.includes('filter: brightness(0.85)'), 'missing brightness filter');
});

test('buildBaseCSS remaps SVG icon color via svg:not([data-hw-chart])', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('svg:not([data-hw-chart])'), 'missing SVG icon selector');
  assert.ok(css.includes('color: ' + PALETTE.textBone), 'missing SVG color remap');
});

test('buildBaseCSS sets body cursor to default', () => {
  const css = buildBaseCSS();
  assert.ok(css.includes('cursor: default'), 'missing cursor: default declaration');
});

// ── Protected_Properties must be absent ──────────────────────────────────────

const PROTECTED = [
  'display',
  'position',
  'float',
  'grid-template',
  'width',
  'height',
  'padding',
  'margin',
  'border-width',
  'font-size',
  'line-height',
  'z-index',
];

for (const prop of PROTECTED) {
  test(`buildBaseCSS does not set protected property: ${prop}`, () => {
    const css = buildBaseCSS();
    // Match the property name as a CSS property (preceded by { or ; or whitespace, followed by :)
    const pattern = new RegExp(`[{;\\s]${prop}\\s*:`);
    assert.ok(
      !pattern.test(css),
      `CSS string contains protected property "${prop}"`
    );
  });
}

// ── Return type ───────────────────────────────────────────────────────────────

test('buildBaseCSS returns a non-empty string', () => {
  const css = buildBaseCSS();
  assert.ok(typeof css === 'string' && css.length > 0, 'buildBaseCSS did not return a non-empty string');
});

// ── Property 5: Theme Layer contains no Protected_Properties ─────────────────
//
// For any set of sample records passed to buildElementRules(), the full CSS
// string produced by concatenating buildBaseCSS() and buildElementRules(samples)
// must not contain any of the 12 protected CSS property names as CSS property
// names (i.e. preceded by { ; or whitespace and followed by :).
//
// Validates: Requirements 4.1, 4.2, 4.3, 4.5, 4.6

const PROTECTED_PROPERTIES = [
  'display',
  'position',
  'float',
  'grid-template',
  'width',
  'height',
  'padding',
  'margin',
  'border-width',
  'font-size',
  'line-height',
  'z-index',
];

test('Property 5: buildBaseCSS() + buildElementRules(samples) never sets a Protected_Property', () => {
  // Arbitrary sample arrays with any selector string and any valid bucket.
  const sampleArb = fc.array(
    fc.record({
      selector: fc.string(),
      bucket: fc.constantFrom('light', 'mid', 'dark'),
    })
  );

  fc.assert(
    fc.property(sampleArb, (samples) => {
      const css = buildBaseCSS() + buildElementRules(samples);

      for (const prop of PROTECTED_PROPERTIES) {
        // A protected property appearing as a CSS property name is preceded by
        // {, ;, or whitespace and immediately followed by optional whitespace
        // then a colon.
        const pattern = new RegExp(`[{;\\s]${prop}\\s*:`);
        if (pattern.test(css)) {
          throw new Error(
            `Protected CSS property "${prop}" found in assembled CSS output`
          );
        }
      }

      return true;
    }),
    { numRuns: 100 }
  );
});
