# Implementation Plan: Devpost Hackathon Detail Theme

## Overview

The package is plain JavaScript and CSS at `src/sites/devpost-hackathon/`, with dependency-free Node.js generators and tests. The design uses JavaScript, so no language question applies. The live-page survey comes first because hosts, tab behaviour, tag hooks, CSP and paragraph counts are assumptions until it records them. Pure logic modules (tag table, method rules, ritual state machine, visit state) come next, each with its property tests. Assets, the shared Bestiary source, theme CSS, placement and UI follow. Verification and the browser-compatibility skill close the plan. Nothing is described as working until a recorded check covers it.

## Tasks

- [x] 1. Survey live Hackathon_Pages (first task, blocks all others)
  - Apply the `inspect-page` skill with the Chrome DevTools MCP, logged out, on at least three hackathons, one with no tags
  - Record in `src/sites/devpost-hackathon/NOTES.md`: hosts and paths of the Overview, Resources and Rules tabs, and whether tab changes are full loads or in-page
  - Record the Top_Banner hook, tier and background method, and its size at 1280 px and 375 px
  - Record the First_Tag hook, tag counts, every tag seen on the Home_Package home page and on Hackathon_Pages, and the `<p>` count per tab including tabs with none
  - Record the `Content-Security-Policy` `font-src` and `img-src`, Tab_Navigation, menus and dropdowns with hooks and measured contrast, and the presence of the Help_Button, shadow roots, iframes and client-side navigation
  - Record non-hackathon subdomains for `excludeMatches`
  - Store no authenticated HTML and no copied `data-*` values
  - If an assumption in `requirements.md` or `design.md` proves false, update those documents before dependent tasks start (including the Content_Tab path shapes used by `detectContentTab` and the abort-reason gap in Open Question 3)
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10_

- [x] 2. Scaffold the package and its scope
  - [x] 2.1 Create `src/sites/devpost-hackathon/` and `site.json`
    - Run `npm run new:site -- devpost-hackathon <https-url> --state "<page state>"` using a surveyed URL, then adjust
    - Set `matches` to `https://*.devpost.com/*` and `excludeMatches` to the apex host, `www`, and the surveyed non-hackathon subdomains
    - Declare every selector in `anchors` with tier, survey-derived `min`, and a `note` for each `fragile` anchor
    - Add no visible-text hooks, no permissions, and no WebExtension or network calls
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 1.6, 1.7, 1.8, 1.9_

  - [x] 2.2 Write property test for apex host resolution
    - **Property 1: Apex host never resolves to the Hackathon_Package**
    - Use fast-check over apex and subdomain URLs against the full catalog via `src/core/resolve.js`
    - **Validates: Requirements 1.3, 1.4**

- [x] 3. Implement pure logic modules
  - [x] 3.1 Implement `tag-table.js`
    - `normaliseTag`, frozen `TAG_TABLE` covering every surveyed tag, FNV-1a `hashSequence`, `DEFAULT_SEQUENCE`, `resolveRitualSequence`
    - Document the hash and default for the Bestiary
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.9_

  - [x] 3.2 Implement `method-rules.js`
    - Frozen `METHOD_RULES`, `requiredTabForStep`, `judgeClick` taking the sequence as a parameter
    - Each Demon_Kind uses a distinct three-tab tuple
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.7_

  - [x] 3.3 Implement `ritual.js`
    - Pure `judge` transition: step reset and stage rise on a Mistake, `exorcised` on the third correct step, `dead` on the third Mistake, absorbing terminal outcomes
    - Compute the `solvable` flag from per-tab eligible paragraph counts
    - _Requirements: 11.6, 12.7, 12.8, 13.1, 13.2, 13.3, 13.4, 13.7, 13.8_

  - [x] 3.4 Implement `visit-state.js`
    - `serializeVisit`, `parseVisit` (returns null on malformed JSON, unknown version or out-of-range values), `loadOrCreateVisit`, `clearVisit`, `detectContentTab` (path only)
    - `sessionStorage` under one namespaced key with in-memory fallback and a flag for the live region
    - Seed from `crypto.getRandomValues`, Demon_Kind chosen uniformly
    - Never wire `clearVisit` to the abort signal; record the popup-clear gap in `NOTES.md` (task 11.3)
    - _Requirements: 7.1, 7.2, 7.3, 7.5, 10.7, 10.8, 16.1, 16.2, 16.3, 16.4, 16.6, 16.7, 16.8, 16.9, 16.10, 17.1_

  - [x] 3.5 Write property test for tag resolution determinism
    - **Property 5: Tag resolution is deterministic and total**
    - **Validates: Requirements 10.3, 10.5**

  - [x] 3.6 Write property test for trailing tags
    - **Property 6: Trailing tags never affect the resolved sequence**
    - **Validates: Requirements 10.6**

  - [x] 3.7 Write property test for Method_Rule
    - **Property 7: Method_Rule is total, single-valued and distinct per kind**
    - **Validates: Requirements 11.1, 11.2, 11.7**

  - [x] 3.8 Write property test for the ritual state machine
    - **Property 8: Ritual progress is a bounded, absorbing state machine**
    - **Validates: Requirements 11.4, 11.5, 12.7, 12.8, 13.1, 13.2, 13.3, 13.4, 13.7, 13.8**

  - [x] 3.9 Write property test for Visit_State round trip
    - **Property 10: Visit_State round-trips through serialization**
    - **Validates: Requirements 16.5**

  - [x] 3.10 Write property test for parser rejection
    - **Property 11: The parser rejects corrupted or out-of-range state**
    - **Validates: Requirements 16.4, 16.6**

  - [x] 3.11 Write property test for tab detection
    - **Property 12: Tab detection depends only on the path shape**
    - **Validates: Requirements 17.1**

  - [x] 3.12 Write unit test for the no-tag default
    - `resolveRitualSequence(null)` equals `DEFAULT_SEQUENCE`; sessionStorage-unavailable fallback
    - _Requirements: 10.4, 16.9_

- [x] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Generate images and the scramble font
  - [x] 5.1 Implement the stage image generator and `stage-images.js`
    - Create `scripts/generate-devpost-hackathon-images.mjs` following `generate-devpost-images.mjs` (`node:` built-ins only, deterministic, `--check`, each `data:` URL at most 150 KB)
    - Reuse the Home_Package Stage 1 bytes; encode six new Stage 2 and Stage 3 images
    - Visually verify the file-to-kind-and-stage mapping from the design before accepting it
    - Keep total package size within the build limit by shrinking dimensions, never dropping a stage
    - _Requirements: 8.1, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.7, 9.8_

  - [x] 5.2 Implement the scramble font generator and `scramble-font.js`
    - Create `scripts/generate-devpost-hackathon-font.mjs` (`node:` built-ins, deterministic, `--check`) producing an OFL `woff2` as a `data:` URL
    - Cover A-Z, a-z, 0-9 and common punctuation with unrecognisable glyphs; keep the space advance close to the page font
    - Add the licence file and source note under `assets/devpost/fonts/`
    - If the Survey shows the CSP blocks `data:` fonts, use the permitted delivery instead
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.11_

  - [x] 5.3 Write generator tests
    - Byte-identical repeated runs, per-image size cap, `--check` fails when stale, `woff2` magic bytes and glyph coverage spot checks, following `tests/devpost-images.test.mjs`
    - _Requirements: 5.3, 5.4, 9.4, 9.5_

- [x] 6. Shared Bestiary source
  - [x] 6.1 Implement the shared data and generator
    - Create the single frozen source (lore, stage notes, Method_Rule riddles generated from `method-rules.js`, `SYMBOL_META`, `TAG_TABLE` display data) and `scripts/generate-devpost-bestiary-data.mjs` with `--check`
    - Emit `bestiary-data.js` into both `src/sites/devpost-hackathon/` and `src/sites/devpost/`, replacing the Home_Package's hand-written `lore.js` content
    - Riddles must not state any hackathon's actual sequence
    - _Requirements: 11.3, 18.3, 18.8, 19.2_

  - [x] 6.2 Implement the Hackathon_Package `bestiary.js`
    - Port the Home_Package pattern: Stage button and dialog, focus trap, Escape, `textContent` only, `aria-modal`, previous/next with arrow keys and a page-count live region, pages stacking below 640 px
    - Show Polaroid, lore, three stage images with meanings, Method_Rule riddle, Symbols, and the paginated Tag_Table with the unlisted-tag and no-tag rules
    - Mark the current Visit's demon only after its banner was seen; sit above the measured Help_Button with a fallback offset
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.9, 18.10, 18.11, 18.12, 20.6_

  - [x] 6.3 Update the Home_Package Bestiary to the shared source
    - Switch `src/sites/devpost/bestiary.js` to the generated data and show the extended content with no Visit-specific information
    - Existing Home_Package Bestiary tests must still pass
    - _Requirements: 19.1, 19.3, 19.4_

  - [x] 6.4 Write Bestiary tests
    - DOM-stub tests for the new package following `tests/devpost-bestiary.test.mjs`, a generator `--check` staleness test, and a test that the riddles and Tag_Table derive from the same frozen structures the game uses
    - _Requirements: 18.8, 19.2, 19.3_

- [x] 7. Theme, symbols and click handling
  - [x] 7.1 Implement `symbols.js`
    - Three inline-SVG Symbol_Kinds as `::before` rules, at least 24 px, distinct shape, ring and red treatment, empty text alternative, confirmed state distinguishable without colour
    - `selectRitualParagraphs`: seeded, at most 200 sampled elements, at most 60 Symbols, one correct paragraph per step on its required tab when an eligible paragraph exists
    - Reuse the `adoptStandard`/`adoptInPageRealm` fallback pair from `coffin-assignment.js`; add no element, attribute or class to the page
    - Bounded `MutationObserver` re-placement within 1 second for in-page tab changes
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 7.4, 17.3_

  - [x] 7.2 Implement `dispatch.js` click and keyboard handling
    - Classify targets (symbol paragraph, plain paragraph, interactive descendant, unrelated) and map click or Enter/Space to evaluate, pass through, or ignore
    - Keyboard path through the Stage without adding tab stops or attributes to page elements; listeners bound to the lifetime signal; polite live-region confirmations
    - Never intercept navigation clicks
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.9, 12.10, 12.11, 17.5_

  - [x] 7.3 Write `theme.css`
    - Restyle page surfaces with the materials the Home_Package uses; copy shared material files with a build freshness check if needed
    - Contrast at least 4.5:1 for text and 3:1 for borders and focus, opaque menu and dropdown panels, visible focus, Tab_Navigation outside the Scrambled_Region
    - Scramble rule applies the font to the Scrambled_Region only; ornaments hidden in `@media print`; no `@import` or remote URLs
    - Use `styleOrigin: "user"` only where the Survey proves needed and explain it in `NOTES.md`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.6, 5.7, 5.10, 5.12_

  - [x] 7.4 Write property test for scrambling
    - **Property 2: Scrambling never changes a text node's content**
    - **Validates: Requirements 5.1, 5.10**

  - [x] 7.5 Write property test for placement caps
    - **Property 3: Symbol placement respects the sampling and count caps**
    - **Validates: Requirements 6.7**

  - [x] 7.6 Write property test for placement determinism
    - **Property 4: Visit determinism from seed and content**
    - **Validates: Requirements 7.3, 7.4**

  - [x] 7.7 Write property test for click dispatch
    - **Property 9: Click dispatch classification is a pure function of target shape**
    - **Validates: Requirements 12.1, 12.2, 12.3, 12.4**

- [x] 8. Banner, Death_Screen and wiring
  - [x] 8.1 Implement `banner.js`
    - Attach the stage image to the real Top_Banner or a Stage element positioned from its geometry, covering the original image without removing it
    - Keep banner text readable and interactive, no horizontal scroll at 375 px, `transform` and `opacity` only, 300 to 800 ms (at most 150 ms with reduced motion)
    - Hidden from assistive technology with a polite live-region state text; Stage fallback when the anchor is missing; keep the Visit running if an image fails
    - Banished state: dimmed or sealed Stage 1 image
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 15.3_

  - [x] 8.2 Implement `death-screen.js`
    - Full-viewport Stage overlay with `role="alertdialog"`, `aria-modal="true"`, visible heading, focus moved in and trapped
    - "Start again" (new kind and seed, rescramble, Stage 1 image) and "Clear theme" (calls `clearVisit`, restores the page)
    - Opacity-only fade, 300 to 1200 ms, at most 150 ms with reduced motion; text at least 4.5:1; shown again on reload while the outcome is `dead`
    - _Requirements: 13.5, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.10, 20.6_

  - [x] 8.3 Implement `startSite` wiring and finish `site.json`
    - Anchor check first, then resume or create the Visit, read the First_Tag or use the recorded one, scramble, place Symbols, bind handlers, run `judge`, persist before showing changes
    - Exorcism: restore fonts, remove Symbols, banished banner, announce, mark the Bestiary demon as banished, keep the rest of the theme
    - Cap Stage elements; stop timers and frames on abort; never write page attributes, classes, inline styles or other storage; list scripts in order in `site.json`
    - _Requirements: 1.7, 5.7, 5.8, 5.9, 7.2, 12.7, 13.6, 13.8, 15.1, 15.2, 15.4, 15.5, 15.6, 15.7, 16.2, 16.8, 17.2, 17.4, 17.6, 20.1, 20.2, 20.3, 20.4, 20.5, 20.7, 21.1, 21.3, 21.4_

  - [x] 8.4 Write property test for clearing
    - **Property 13: Clearing removes everything this package wrote, regardless of prior progress**
    - Use the DOM-stub harness from the Bestiary tests across active (0, 1, 2 mistakes), exorcised and dead states
    - **Validates: Requirements 21.1, 21.2, 21.5**

  - [x] 8.5 Write unit tests for Death_Screen and Exorcism
    - Focus entry and wrap, restart reseeds, clear removes stage and key, Exorcism terminal effects and single announcement, the engine-abort path keeps the Visit key
    - _Requirements: 14.2, 14.3, 14.5, 14.6, 15.1, 15.2, 16.8_

- [x] 9. Add fixtures
  - Create reduced skeletons under `src/sites/devpost-hackathon/fixtures/`: Overview, Resources and Rules tabs, a hackathon with no tags, and a tab with no paragraphs, derived from the Survey with no authenticated HTML
  - Wire them into the browser fixture tests
  - _Requirements: 22.2, 22.3_

- [x] 10. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Verification and browser compatibility
  - [x] 11.1 Register generators in the verify flow and run it
    - Add the three new generators' `--check` runs to `scripts/verify.mjs`, then run `npm run verify` and fix failures
    - No new entries in `config/permissions.json`; add adapter calls to `config/browser-apis.json` only if an engine or adapter change occurred
    - _Requirements: 1.9, 9.6, 19.2, 22.1_

  - [x] 11.2 Apply the `browser-compatibility` skill
    - Review official docs (MDN and Microsoft Learn MCPs; Google Developer Knowledge or official Chrome pages as fallback) for `sessionStorage`, `@font-face` data URLs, `ResizeObserver`, `:focus-within` and `adoptedStyleSheets` in Firefox content scripts
    - Run `npm run test:browsers` (Chromium, Edge, Firefox) and `npm run test:extension` (Playwright Chromium) on the fixtures
    - Check apply, clear, replace, reduced motion, tab changes and the Firefox style fallback; do not infer three-browser success from build files
    - _Requirements: 22.1, 22.6, 22.7_

  - [x] 11.3 Finalize `NOTES.md` with an honest status
    - Record the image-to-kind-and-stage mapping, Visit_State as the one storage exception readable by page scripts, the popup-clear gap (Open Question 3), the visual-only scramble accessibility gap, and which tab-navigation behaviour was found and how to re-apply on each tab
    - Record measured contrast ratios and states not verified, font space-width tolerance, the Top_Banner fallback, and the `styleOrigin` reasoning if used
    - List the browsers and extension paths actually run, which live-site claims were checked and which were not; mark nothing working without a recorded check
    - _Requirements: 3.5, 4.6, 4.7, 5.4, 5.12, 8.10, 9.1, 16.11, 17.7, 22.4, 22.5, 22.7_

- [x] 12. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property tests validate the 13 universal correctness properties in `design.md`; unit tests cover examples and edge cases
- Task 1 blocks everything: later tasks use survey results for anchors, tag tables, tab paths and the CSP
- Requirement 21.1 and 21.5 for popup clearing depend on an engine abort reason that does not exist; task 11.3 records this gap rather than changing the engine

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "3.1", "3.2", "3.3", "3.4"] },
    { "id": 3, "tasks": ["3.5", "3.6", "3.7", "3.8", "3.9", "3.10", "3.11", "3.12"] },
    { "id": 4, "tasks": ["4"] },
    { "id": 5, "tasks": ["5.1", "5.2", "6.1", "7.1", "7.2"] },
    { "id": 6, "tasks": ["5.3", "6.2", "6.3", "7.3", "7.5", "7.6", "7.7"] },
    { "id": 7, "tasks": ["6.4", "7.4", "8.1", "8.2", "9"] },
    { "id": 8, "tasks": ["8.3"] },
    { "id": 9, "tasks": ["8.4", "8.5"] },
    { "id": 10, "tasks": ["10"] },
    { "id": 11, "tasks": ["11.1"] },
    { "id": 12, "tasks": ["11.2"] },
    { "id": 13, "tasks": ["11.3"] },
    { "id": 14, "tasks": ["12"] }
  ]
}
```
