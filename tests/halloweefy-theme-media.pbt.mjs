/**
 * Property-based test for theme.js — Property 6.
 *
 * Property 6: Media elements receive only the allowed filter — no color overrides
 *
 * In the generated CSS string:
 *   - `img` and `video` selectors must only appear with `filter: brightness(0.85)`
 *     and must not appear in any rule that sets `background-color`, `color`, or
 *     `border-color`.
 *   - `iframe` must not appear in any filter rule.
 *
 * Validates: Requirements 5.1, 5.2, 5.3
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
  };
}

const { buildBaseCSS, buildElementRules } = loadTheme();

// ── Arbitraries ───────────────────────────────────────────────────────────────

// Generate a valid bucket string.
const bucketArb = fc.constantFrom('light', 'mid', 'dark');

// Generate a sample record as classifyElements() would produce: a [data-hw-id] selector
// and a luminance bucket. The selector is an attribute selector so it cannot accidentally
// introduce img/video/iframe substrings into the selector string.
const sampleArb = fc.record({
  selector: fc.nat({ max: 999 }).map(n => `[data-hw-id="${n}"]`),
  bucket: bucketArb,
});

// Array of 0–80 sample records (similar to Property 5 generator).
const samplesArb = fc.array(sampleArb, { minLength: 0, maxLength: 80 });

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Extract the individual CSS rules from a full CSS string.
 *
 * Splits on `}` to get rule blocks; each block is "selector { declarations".
 * Returns an array of { selector: string, declarations: string } objects.
 */
function parseRules(css) {
  return css
    .split('}')
    .map(block => block.trim())
    .filter(block => block.length > 0 && block.includes('{'))
    .map(block => {
      const braceIndex = block.indexOf('{');
      return {
        selector: block.slice(0, braceIndex).trim(),
        declarations: block.slice(braceIndex + 1).trim(),
      };
    });
}

/**
 * Returns true if the selector "mentions" one of the given tag names.
 *
 * We check for the tag name appearing as a whole word in the selector so that
 * e.g. `[data-hw-id="img"]` does NOT match `img` (the tag).
 * A tag name appears as a CSS element selector when it is bounded by:
 *   - start of string, whitespace, comma, or `{`
 *   - end of string, whitespace, comma, `{`, `[`, `.`, `#`, `:`, or `>`
 */
function selectorMentionsTag(selector, tag) {
  // \b doesn't work well for CSS because '-' is not a word boundary char,
  // but tag names (img, video, iframe) are ASCII letters only, so \b is fine.
  const re = new RegExp(`(?:^|[\\s,{>+~])${tag}(?=$|[\\s,{\\[.#:>+~)])`, 'i');
  return re.test(selector);
}

/**
 * Returns true if the declarations string sets one of the named CSS properties.
 * Matches `property:` preceded by start-of-string, semicolon, or whitespace.
 */
function declarationsInclude(declarations, property) {
  const re = new RegExp(`(?:^|[;\\s])${property}\\s*:`, 'i');
  return re.test(declarations);
}

// ── Property 6 ────────────────────────────────────────────────────────────────
// Validates: Requirements 5.1, 5.2, 5.3

test('Property 6 — img and video appear only in filter rules, not color/background rules; iframe never appears in a filter rule', () => {
  fc.assert(
    fc.property(samplesArb, (samples) => {
      const css = buildBaseCSS() + buildElementRules(samples);
      const rules = parseRules(css);

      for (const { selector, declarations } of rules) {
        // ── Requirement 5.2 / 5.1 ─────────────────────────────────────────────
        // img and video must NOT appear in any rule that sets background-color,
        // color, or border-color.
        for (const mediaTag of ['img', 'video']) {
          if (selectorMentionsTag(selector, mediaTag)) {
            assert.ok(
              !declarationsInclude(declarations, 'background-color'),
              `"${mediaTag}" selector contains background-color: selector="${selector}" declarations="${declarations}"`
            );
            assert.ok(
              !declarationsInclude(declarations, 'border-color'),
              `"${mediaTag}" selector contains border-color: selector="${selector}" declarations="${declarations}"`
            );
            // "color" on its own must not appear as a standalone property (not
            // as part of background-color / border-color — those are caught above).
            // We match "color:" only when not preceded by "background-" or "border-".
            const standaloneColorRe = /(?:^|[;{\s])(?!background-|border-)color\s*:/i;
            assert.ok(
              !standaloneColorRe.test(declarations),
              `"${mediaTag}" selector contains standalone color: selector="${selector}" declarations="${declarations}"`
            );
          }
        }

        // ── Requirement 5.3 ───────────────────────────────────────────────────
        // iframe must not appear in any filter rule.
        if (selectorMentionsTag(selector, 'iframe')) {
          assert.ok(
            !declarationsInclude(declarations, 'filter'),
            `"iframe" selector contains a filter declaration: selector="${selector}" declarations="${declarations}"`
          );
        }
      }
    }),
    { numRuns: 100 }
  );
});
