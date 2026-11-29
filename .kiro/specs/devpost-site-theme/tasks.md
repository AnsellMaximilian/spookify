# Implementation Plan: Devpost Site Theme

## Overview

The plan builds `src/sites/devpost/` in JavaScript and CSS (Node.js 22+, no dependencies, Manifest V3). The live-page survey comes first, because every selector, anchor and fixture depends on it. Later tasks build the asset pipeline, package scaffold, theme CSS, demon assignment script and Stage-mounted bestiary, then wire them together. Verification follows the `browser-compatibility` and `add-site-theme` skills. Nothing counts as working until verified, and `NOTES.md` must say so.

## Tasks

- [x] 1. Survey the live Devpost home page (no CSS or anchors before this)
  - [x] 1.1 Run the `inspect-page` skill against `https://devpost.com/`, logged out
    - Survey at desktop width and at 375 px, using the Chrome DevTools MCP
    - Record design tokens, stable hooks (documented attributes, roles, semantic elements), `Content-Security-Policy` (especially `img-src`), navigation behaviour, shadow roots and page states
    - Identify the real hooks for the hackathon listing container, Hackathon_Card (and its layout variants), "Top hackathon themes" list, search form, banner/hero and Help_Button
    - Record card counts and whether cards are real DOM (not canvas), and check whether other Devpost routes need `excludeMatches`
    - Write findings into a working draft at `src/sites/devpost/NOTES.md` (survey section only). Do not commit authenticated HTML or copied `data-*` values
    - _Requirements: 1.3, 1.6, 2.1, 2.3, 2.6, 2.10_

  - [x] 1.2 Confirm design assumptions against the survey
    - Decide whether positional bucket assignment (design: coffin-assignment) is viable for the real card structure and card counts
    - Decide whether the banner phrase can be drawn with `::after` content, or record the Requirement 11.3 omission
    - Decide `styleOrigin` (`author` unless page `!important` rules or inline styles force `user`) and record the reason
    - Decide the Help_Button hook and its tier, or the fallback position
    - List any requirement that becomes a documented gap, and replace the placeholder selectors in the design's notes with the real ones in `NOTES.md`
    - _Requirements: 2.2, 2.4, 2.8, 2.9, 6.13, 11.3, 12.3, 12.4_

- [x] 2. Checkpoint - Review survey results
  - Ensure all findings are recorded in `NOTES.md`. If the survey shows the page differs materially from the design, ask the user whether to update the requirements or design before continuing.

- [x] 3. Asset organisation and downscaling pipeline
  - [x] 3.1 Create `scripts/generate-devpost-images.mjs` and generate `src/sites/devpost/demon-images.js`
    - Read only the three closed-eyes files from `assets/devpost/` (suffixes `-1`, `-2`, `-3`) and leave the open-eyed and half-open files untouched and unused. Note the source location in `NOTES.md`
    - Use only `node:` built-ins (for example `node:zlib` for PNG decode and encode). Model it on `scripts/generate-jumpscare-images.mjs`
    - Downscale each 2172 x 724 source, remove or blend the white background so the demon sits on a dark interior, and keep each emitted `data:` URL at or below 150 KB
    - Emit a frozen array of `{ kind, src }` for `horned-widow`, `pale-hollow` and `wrapped-brute`, plus a per-kind focal point for the polaroid crop
    - Produce byte-identical output across repeated runs, and support a `--check` flag that fails when output is stale or oversized
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 14.4, 14.5_

  - [x] 3.2 Wire the freshness check into `npm run verify`
    - Add the `--check` call for the Devpost images to `scripts/verify.mjs` next to the jumpscare check
    - Add an npm script in `package.json` for regenerating the images
    - _Requirements: 6.6, 18.1_

  - [x] 3.3 Write unit tests for the asset pipeline
    - Test determinism across two runs, the 150 KB cap, `--check` failure on a stale file, and corner alpha showing the background was removed
    - Add the test under `tests/` following the existing test layout
    - _Requirements: 6.4, 6.5, 6.6, 6.8_

- [x] 4. Package scaffold, lore and fixtures
  - [x] 4.1 Scaffold the package and write `site.json` from survey results
    - Run `npm run new:site -- devpost https://devpost.com/ --state "logged out home page"`
    - Set `matches` to `https://devpost.com/*` per Requirement 1.2, and set `excludeMatches` from the survey
    - Declare every selector as an anchor with a tier, `min` from the live counts, and a `note` for every `fragile` anchor. Use no visible text as a hook
    - Fill the `survey` block (URL, date, state) and set `styleOrigin` per task 1.2
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.2, 2.3, 2.4, 2.5, 2.8, 2.9_

  - [x] 4.2 Write `src/sites/devpost/lore.js`
    - Define three frozen Lore_Entry objects (`id`, `name`, `epithet`, `description`, `notes`) for Horned_Widow, Pale_Hollow and Wrapped_Brute
    - Include at least three labelled notes each, under 600 characters per kind, original text, no real people, brands or sponsors, and names matching the Demon_Kind definitions
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9_

  - [x] 4.3 Create fixtures in `src/sites/devpost/fixtures/`
    - Add `home-feed-with-hackathons.html`, `home-feed-empty.html` and `home-feed-narrow-card.html` as reduced DOM skeletons built from the survey structure
    - Include a fake help-button element for placement tests, and a `README.md` describing the states, following `src/sites/devto/fixtures/`
    - Use no authenticated HTML and no `data-*` values copied from live pages
    - _Requirements: 4.7, 4.9, 9.5, 10.5, 18.4_

  - [x] 4.4 Write unit tests for the lore data
    - Check there are exactly three entries, with the required fields, at least three notes, at most 600 characters, and names matching the Demon_Kind ids
    - _Requirements: 15.1, 15.7, 15.9_

- [x] 5. Theme CSS (`src/sites/devpost/theme.css`)
  - [x] 5.1 Write the base mortuary look
    - Grime surfaces from the page's design tokens where present, riveted plate treatments with gradients or inline SVG, and grain, stain and vignette textures with `pointer-events: none`
    - Set `color-scheme`, keep body text at 4.5:1 and large text and control borders at 3:1, and keep layout, order and visible text unchanged
    - Add visible focus indicators, `@media print` that hides ornaments, and `prefers-reduced-motion` handling. Use no `@import`, remote URLs or extension URLs
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 17.1, 17.3, 17.4, 17.5_

  - [x] 5.2 Style hackathon cards as coffins, with case tags, wax seals and sigils
    - Build the Coffin frame, rivets, interior and Coffin_Lid with pseudo-elements, backgrounds or inline SVG, and add no page DOM
    - Slide the lid on `:hover` and `:focus-within` with `transform` and `opacity` only, 300-700 ms. Use an instant change or a cross-fade of at most 150 ms under reduced motion, and a partly open lid under `@media (hover: none)`
    - Paint the Demon_Corpse from custom properties (`--devpost-demon-kind` and image variables supplied by the assignment script), hide it from assistive technology, and fall back to an empty interior if the image is missing
    - Add the parchment Case_Tag using CSS counters (`counter-reset` on the listing container, `counter-increment` on cards), hiding the tag on narrow cards, and the Wax_Seal with a trident Sigil. Add compass-ring and header Sigils. Use `content: ""` except for the case counter
    - Keep decoration non-interactive and away from links and controls, fit 375 px with no horizontal scroll, and apply base styling to card layout variants
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 6.15, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 8.1, 8.2, 8.5, 8.6, 8.7, 8.8_

  - [x] 5.3 Style the Specimen Index, Case Registry and Closed Banner
    - Specimen_Index: drawer-front rows, handles and plate borders, with 3:1 hover and focus highlight, fitting 375 px, and no effect when the list is absent
    - Case_Registry: metal plate and engraved look with a Sigil, 3:1 focus indicator, 4.5:1 placeholder, and no effect when the form is absent
    - Closed_Banner: grime, plate borders and a Sigil, with "Some cases should stay closed." as `::after` generated content placed away from real text and controls, or omitted per the task 1.2 decision
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 10.1, 10.2, 10.3, 10.4, 10.5, 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x] 5.4 Write property test for case numbering
    - **Property 3: Case numbering is unique and sequential**
    - Generate N from 0 to 60 cards in a fixture DOM and assert the computed counter values run 1..N in document order, with at least 100 runs
    - **Validates: Requirements 7.2, 7.3**

- [x] 6. Demon assignment script (`src/sites/devpost/coffin-assignment.js`)
  - [x] 6.1 Implement bucket-shuffled assignment
    - Export a pure function that shuffles a mapping of three buckets to the three Demon_Kinds once per start, produces CSS for N cards (capped at 60) and extends the CSS for added cards without changing earlier ones
    - Call `context.addStyles` with the generated `nth-of-type` rules and the image custom properties from `demon-images.js`. Write no attributes, classes or inline styles onto page elements
    - Add a debounced `MutationObserver` on the listing anchor for added cards (new cards covered within 1 second), bound to `context.signal`, and cap DOM sampling at 200 elements and one scan per frame
    - Do nothing when the listing or card anchors are absent, and record the positional-randomness trade-off in `NOTES.md` per Requirement 6.13
    - _Requirements: 6.9, 6.10, 6.11, 6.12, 6.13, 6.14, 16.3, 16.4, 17.6_

  - [x] 6.2 Write property test for assignment coverage
    - **Property 1: Every card gets exactly one of the three kinds**
    - Generate N from 0 to 60, check every index resolves to one kind and the CSS covers all three residues, with at least 100 runs
    - **Validates: Requirements 6.9, 6.14**

  - [x] 6.3 Write property test for assignment stability
    - **Property 2: Assignment is stable under extension**
    - Generate N and M, extend from N to N+M cards, and check the first N kinds are unchanged and new indexes resolve, with at least 100 runs
    - **Validates: Requirements 6.10, 6.11**

  - [x] 6.4 Write unit tests for the assignment script
    - Cover the cap at 60, the no-op when anchors are missing, no writes to page elements, and abort cleanup of the observer
    - _Requirements: 6.12, 6.13, 6.14, 16.3_

- [x] 7. Stage-mounted bestiary (`src/sites/devpost/bestiary.js`)
  - [x] 7.1 Implement the Bestiary_Button and its positioning
    - Create a `button` in the Stage only, with an accessible name, `aria-haspopup="dialog"`, `aria-expanded`, a 44 x 44 px target and a 3:1 focus indicator
    - Place it at the bottom right, at least 8 px above the Help_Button's measured geometry, updated by `ResizeObserver` and window resize. Fall back to 24 px offsets when the Help_Button is absent, with one `requestAnimationFrame` retry
    - Bind every listener and observer to `context.signal`, and remove the button on abort
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.10, 16.3_

  - [x] 7.2 Implement the Bestiary_Modal book
    - Build a `role="dialog"` `aria-modal="true"` dialog named by a visible heading, with a left Polaroid page (black and white, grain, vignette, white border thicker at the bottom, per-kind focal point, caption from the kind name) and a right Lore_Entry page, written with `textContent`
    - Open with a 300-800 ms book animation using `transform` and `opacity` (instant or at most 150 ms cross-fade under reduced motion)
    - Move focus into the dialog, trap Tab and Shift+Tab, close on Escape, the close control and the backdrop, and return focus to the button. Keep a single instance and a polite live region announcing kind changes
    - Add previous and next controls with arrow-key support, stack pages below 640 px, scroll internally, keep text at 4.5:1, and avoid modifying page elements. Close and remove the dialog safely on abort
    - _Requirements: 12.9, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 13.11, 13.12, 13.13, 13.14, 13.15, 13.16, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 15.10_

  - [x] 7.3 Write unit tests for the bestiary
    - Test focus trap, Escape close, backdrop close, focus return, `aria-expanded` toggling, live-region text, single instance, fallback position without a help button, and abort cleanup
    - _Requirements: 12.4, 12.5, 12.10, 13.4, 13.5, 13.6, 13.7, 13.8, 13.11, 13.15, 13.16_

- [x] 8. Wire the package together
  - Update `src/sites/devpost/site.json` `scripts` to load `demon-images.js`, `lore.js`, `coffin-assignment.js`, `bestiary.js` in dependency order, with `startSite(context)` defined and no WebExtension API calls
  - Confirm the build discovers the package, validates anchors and keeps shipped files under 1 MB, and that clearing or replacing the package leaves no trace
  - _Requirements: 1.4, 1.7, 16.1, 16.2, 16.4, 16.5, 16.6, 16.7, 16.8, 16.9, 17.7, 17.8, 18.1_

- [x] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Complete `NOTES.md`
  - Follow the dev.to `NOTES.md` structure (Summary, What the page offers, Choices, Known gaps, Verification log)
  - Record hook choices with tiers, `img-src` CSP, the `styleOrigin` reason, the bucket-assignment trade-off, the banner-phrase decision and the asset source location
  - Mark nothing as working until verified. List deferred work: detail-page interaction, connection to hackathon pages and the open-eyed variants
  - _Requirements: 2.7, 2.8, 2.10, 6.3, 6.13, 11.3, 18.6, 18.8_

- [x] 11. Browser-compatibility verification
  - Apply the `browser-compatibility` skill. Review `config/permissions.json` and `config/browser-apis.json` (expect no additions) and the official MDN docs for `:focus-within`, `@media (hover: none)`, `ResizeObserver` and generated-content accessibility
  - Run `npm run verify`, `npm run test:browsers` (Chromium, Edge, Firefox) and `npm run test:extension`. Extend the browser tests to cover lid hover, focus-within, assignment distribution, button placement, modal open, Escape close, focus return and reduced motion on the fixtures
  - Check in each browser whether the banner phrase leaks to the accessibility tree, and drop it per Requirement 11.3 if so
  - Record in `NOTES.md` which browsers and extension paths ran, and mark unavailable browsers as unverified
  - _Requirements: 11.3, 17.1, 18.1, 18.2, 18.3, 18.5, 18.6, 18.7_

- [x] 12. Live-site verification with the `add-site-theme` skill
  - Apply the built extension on the live `https://devpost.com/` at desktop and 375 px widths. Check anchors, coffin hover and focus reveal, case numbers, demon assignment, search, banner, bestiary placement above the real help button, modal behaviour, clearing and replacement
  - Record in `NOTES.md` which claims about the live site were checked and which were not
  - _Requirements: 2.7, 16.1, 16.2, 18.6, 18.8, 18.9_

- [x] 13. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Task 1 runs first. No CSS, anchors or fixtures are written before the survey is recorded
- Each task references specific requirements for traceability
- Property tests cover Properties 1 to 3. Property 4 (lore bounds) is covered by the unit test in task 4.4, as the design notes
- The workflow ends at planning. Open this file and use "Start task" to begin implementation

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2"] },
    { "id": 3, "tasks": ["3.1", "4.1", "4.2", "4.3"] },
    { "id": 4, "tasks": ["3.2", "3.3", "4.4", "5.1", "6.1"] },
    { "id": 5, "tasks": ["5.2", "6.2", "6.3", "6.4", "7.1"] },
    { "id": 6, "tasks": ["5.3", "7.2"] },
    { "id": 7, "tasks": ["5.4", "7.3", "8"] },
    { "id": 8, "tasks": ["9"] },
    { "id": 9, "tasks": ["10"] },
    { "id": 10, "tasks": ["11"] },
    { "id": 11, "tasks": ["12"] },
    { "id": 12, "tasks": ["13"] }
  ]
}
```
