# Implementation Plan: dev.to Site Theme

## Overview

Build `src/sites/devto/` as a hand-tuned Spookify package, in JavaScript and CSS with no new dependencies. The order is: survey the live page, scaffold, write the CSS half, write the script half (cobwebs and idle sequence), add unit tests, then verify and record evidence in `NOTES.md`. The design has no Correctness Properties section, so there are no property tests. The Idle_Sequence and cobweb logic get example-based `node:test` unit tests.

Constraints that apply to every task: no new permissions, no network calls, no `@import`, no remote or extension URLs in CSS, no text in the Stage, no page DOM writes from scripts, and no authenticated HTML committed to the repository.

## Tasks

- [x] 1. Survey dev.to with the `inspect-page` skill
  - [x] 1.1 Survey the logged-out state with Chrome DevTools MCP
    - Load the `inspect-page` skill and follow it. Use `https://dev.to/` and at least one article, tag, profile, search and sign-in page.
    - Record design tokens and the colour-mode root attribute, stable hooks (attributes, roles, semantic elements), Post_Image elements (feed cover, article cover), Accent_Colour carriers (active tab, notification dot), CSP (`img-src` and whether `data:` is allowed), client-side navigation behaviour, Shadow DOM findings, and which Covered_Page_Types were reached.
    - Check available Colour_Modes and record which were reached.
    - Write findings to a draft survey section in `src/sites/devto/NOTES.md` (created in task 2.1; hold findings in a scratch note until then if needed). Do not save page HTML into the repository.
    - _Requirements: 1.2, 2.10, 4.1, 4.6, 4.7, 4.8, 5.4, 6.14, 8.4, 14.5, 17.1, 17.2, 17.6, 17.7_

  - [x] 1.2 Survey the logged-in state when a session is available
    - Survey the signed-in header (notifications, profile menu, create-post entry), dashboard, settings, reading list, notifications and article editor.
    - Record only selectors and token names, never usernames, emails, avatar URLs, cookies, tokens or page HTML.
    - If no session is available, record the logged-in Covered_Page_Types as not checked and make no claim that they work.
    - _Requirements: 3.2, 3.3, 3.5, 3.8, 16.3, 17.1, 17.6, 17.7_

- [x] 2. Scaffold the package
  - [x] 2.1 Run `npm run new:site -- devto https://dev.to/ --state "logged out, light mode"`
    - Confirm `src/sites/devto/` contains `site.json`, `theme.css`, `NOTES.md` and nothing outside the allowed file set.
    - Set `name`, `description`, `matches: ["https://dev.to/*"]`, `survey.url`, `survey.date` and `survey.state` from the survey.
    - Move the survey findings from task 1 into `NOTES.md`.
    - Create `src/sites/devto/fixtures/` with reduced, logged-out-only DOM skeletons that contain no user data, and confirm `fixtures/` is not emitted to `dist/`.
    - _Requirements: 1.1, 1.2, 1.6, 16.4, 16.5_

- [x] 3. Write the CSS half
  - [x] 3.1 Write token overrides and shared chrome in `theme.css`
    - Override dev.to's colour design tokens on the colour-mode root first (charcoal and near-black surfaces, thin dim borders, muted grey text, single dark-red Accent_Colour).
    - Style header, navigation, footer, page background and base typography. Cover each available Colour_Mode.
    - Use element rules only where no token exists, and note each such case for `NOTES.md`.
    - Select only anchored hooks in the preference order of the design. Never select by visible text.
    - _Requirements: 2.1, 2.8, 2.9, 4.1, 4.4, 4.5, 6.1, 6.2, 6.3, 6.4, 6.10_

  - [x] 3.2 Write per-page-type sections in `theme.css`
    - Add one scoped block each for home feed (cards, sidebars, tabs), article (title, prose, code, comments, reactions, author sidebar), tag, profile, organization, search, listings, podcasts, videos, reading list, dashboard, settings, notifications, article editor, and sign-in or sign-up.
    - Keep the editor text area, preview and toolbar usable. Use no `display: none`, `visibility: hidden` or `pointer-events: none` on interactive or content elements.
    - Leave user-uploaded images (other than Post_Images) and embedded media unaltered.
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 3.2, 3.3, 5.7, 6.12, 12.1, 12.2, 12.3, 12.5, 14.1, 14.2_

  - [x] 3.3 Add texture, ornament, contrast, motion and print rules to `theme.css`
    - Add grain, scanline and vignette through pseudo-elements on a few large structural anchors, and a lighter worn-panel texture on card and panel anchors.
    - Add decorative `::before` and `::after` ornaments with empty `content: ""` on header, feed cards, article and footer. Make them `pointer-events: none`, placed so they never cover interactive controls. Use inline SVG or `data:` art only if the CSP check allows it.
    - Add contrast-safety rules for text, links, form controls, borders, code and syntax tokens, and a visible `:focus-visible` outline. Check that textures do not lower contrast below 4.5:1 (text) and 3:1 (large text, boundaries, focus).
    - Add a `prefers-reduced-motion: reduce` block that disables any theme animation or transition, and an empty or resetting `@media print` block.
    - Use no `@import`, remote URLs or extension URLs.
    - _Requirements: 5.2, 5.3, 6.5, 6.6, 6.7, 6.8, 6.9, 6.11, 6.13, 7.1, 7.2, 7.7, 7.8, 7.9, 7.10, 9.4, 9.7, 11.6, 12.6, 12.7, 15.7_

  - [x] 3.4 Write `static-filter.css`
    - Apply desaturation and raised contrast to anchored Post_Images (feed cover, article cover) and a noise overlay through a pseudo-element on the existing positioned wrapper.
    - Use a `data:` SVG noise only if the CSP survey allows it. Otherwise use a CSS-only noise approximation.
    - Keep `pointer-events: none` on the overlay, keep image size and surrounding layout unchanged, and never touch `src`, `srcset` or `alt`.
    - If a flicker is added, cap it at 3 flashes per second and disable it under `prefers-reduced-motion: reduce`.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 9.7_

  - [x] 3.5 Complete `site.json` anchors and style delivery
    - Set `styles` to `["theme.css", "static-filter.css"]`.
    - Declare every selector used in either stylesheet in `anchors` with a tier. Set `min` to at least 1 for anchors found in both states and 0 for logged-in-only anchors. Add a `note` for each `fragile` anchor.
    - Include anchors for Post_Images and Accent_Colour carriers.
    - Set `styleOrigin: "user"` only if the survey showed dev.to `!important` rules or inline styles that require it, limit `!important` to those rules, and record the reason for `NOTES.md`.
    - _Requirements: 3.5, 3.6, 4.2, 4.3, 4.6, 4.8, 5.1, 5.5, 5.6, 8.12_

- [x] 4. Write the script half
  - [x] 4.1 Create `ornaments.js` with the corner cobwebs
    - Define named constants at the top of the file, including `IDLE_THRESHOLD_MS = 10000` and `CREEP_DURATION_MS`.
    - Write `mountCobwebs(stage, signal)`: four fixed-position, `aria-hidden`, `pointer-events: none` SVG cobwebs built with DOM APIs, one per viewport corner, each at most 20% of viewport width and height, with no text and no remote assets. Layer them beneath page controls.
    - Read the page only. Never write to it. Cap decoration at 40 stage elements and 200 sampled nodes per pass.
    - _Requirements: 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.11, 7.12, 9.5, 11.5_

  - [x] 4.2 Add the Idle_Sequence state machine to `ornaments.js`
    - Implement `idle`, `creeping` and `risen` states. Start the 10 second timer on start. Treat scroll, click, pointermove, keydown and touchstart as User_Activity using passive listeners bound to `signal`. Activity at any stage cancels the sequence, fades the Darkness_Overlay out, retreats the Ghost and restarts the timer.
    - Draw the Darkness_Overlay with edge gradients or a radial mask that grows from the edges over `CREEP_DURATION_MS` with `requestAnimationFrame`. Keep the centre 50% of the viewport at no more than 50% darkness and keep page text at 4.5:1 contrast outside the outer 25%.
    - Draw the Ghost as inline SVG rising from the bottom. Make the overlay and Ghost `aria-hidden`, `pointer-events: none`, not focusable, and text-free.
    - Pause on `visibilitychange` to hidden and reset and restart on visible. Cap animation at 3 flashes per second.
    - Under reduced motion, use a simple opacity transition and show the Ghost in its final position. Listen to the `matchMedia` change event (bound to `signal`) so the next sequence uses the new preference.
    - On abort, clear timers and animation frames, and make late callbacks no-ops by checking `signal.aborted`.
    - _Requirements: 9.5, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 10.12, 10.13, 10.15, 10.16, 10.17, 10.18, 10.19, 10.20, 10.21, 11.2, 11.3, 11.7, 11.8, 14.3_

  - [x] 4.3 Wire `startSite(context)` and declare the script
    - Define `startSite({ stage, signal, reducedMotion, addStyles })` in `ornaments.js`. Call `addStyles` with stage CSS for cobwebs, overlay and Ghost, including an `@media print` rule that hides the stage and a reduced-motion rule. Mount the cobwebs and arm the Idle_Sequence.
    - Use no WebExtension APIs and no network calls.
    - Add `"scripts": ["ornaments.js"]` to `site.json`.
    - _Requirements: 1.6, 11.1, 11.4, 12.8, 14.3, 14.4, 16.1_

  - [x] 4.4 Write unit tests for the script in `tests/devto-ornaments.test.mjs`
    - Load `ornaments.js` with `node:vm`, in the style of `tests/runtime.test.mjs`, with a hand-rolled fake clock, fake `requestAnimationFrame`, fake stage and fake event target. Add no dependencies.
    - Test that the timer reaches `creeping` at the threshold and `risen` after `CREEP_DURATION_MS`.
    - Test that each of scroll, click, pointermove, keydown and touchstart resets the sequence from `idle`, `creeping` and `risen`.
    - Test that hidden pauses and visible resets, that abort clears every handle and removes overlay and Ghost, and that reduced motion skips the extent animation.
    - Test that exactly 4 cobwebs are mounted, each `aria-hidden="true"` with no text, and that `IDLE_THRESHOLD_MS` and `CREEP_DURATION_MS` are top-level named constants.
    - _Requirements: 7.3, 7.7, 7.8, 9.5, 10.1, 10.2, 10.3, 10.4, 10.6, 10.7, 10.8, 10.15, 10.16, 10.17, 10.20_

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Build and automated browser verification
  - [x] 6.1 Run `npm run verify` and fix failures
    - Confirm the Devto_Package validates, appears in `dist/chrome/`, `dist/edge/` and `dist/firefox/`, excludes `fixtures/`, and needs no new entry in `config/permissions.json`. Confirm `src/core/resolve.js` selects it for `dev.to` and not for other hosts, adding a case to `tests/resolve.test.mjs` if none covers it.
    - Review official documentation only if an API, option or support assumption changed, and record the result in `config/browser-apis.json` or `NOTES.md`.
    - _Requirements: 1.3, 1.4, 1.5, 15.1, 15.2, 15.5, 16.5, 17.3, 17.8_

  - [x] 6.2 Run `npm run test:browsers` and `npm run test:extension`
    - Run `npm run test:browsers` for Chromium, Edge and Firefox where available. Run `npm run test:extension` for the real extension load in Playwright Chromium, to apply and clear the Devto_Package without errors.
    - Record which browsers actually ran and which did not. Do not infer three-browser success from matching build files.
    - _Requirements: 13.1, 13.2, 13.4, 13.5, 13.6, 15.3, 15.4, 15.6_

- [x] 7. Live-page verification and evidence
  - [x] 7.1 Verify on the live site per the `add-site-theme` skill
    - With the Chrome DevTools MCP, apply the built extension on dev.to and check every reachable Covered_Page_Type in each reachable state at 375 px and 1280 px: anchor `min` counts, contrast ratios, focus visibility, no new horizontal scroll or clipped text, controls operable, and editor usable.
    - Check that visible text is identical before and after application, and that clearing restores the DOM and sampled computed styles (including Post_Images).
    - Check client-side navigation keeps the styles and cobwebs, and that a full page load removes the package.
    - Mark any page, state or Colour_Mode not reached as not checked.
    - _Requirements: 2.8, 4.6, 6.7, 6.8, 6.9, 6.10, 6.11, 9.6, 12.1, 12.2, 12.5, 12.6, 13.3, 14.1, 14.2, 14.3, 14.5, 17.4_

  - [x] 7.2 Exercise the Idle_Sequence, cobwebs and Static_Filter live
    - Run the full path of idle threshold, creep and Ghost rise. Test each of scroll, click, pointer move, key press and touch at the idle wait, the creep and the Ghost rise.
    - Test reduced motion on and off for the Idle_Sequence, Static_Filter and cobwebs, tab-hidden pause and resume, clearing during a sequence (no residual darkening), applying another package over devto, and print preview.
    - Run these in each reachable of logged-out and logged-in states. Name any test not run in a browser as unverified.
    - _Requirements: 7.12, 8.10, 10.6, 10.7, 10.8, 10.13, 10.14, 10.15, 10.16, 10.17, 12.8, 13.4, 13.5, 13.8, 17.9, 17.10, 17.11, 17.12, 17.13, 17.15_

  - [x] 7.3 Finalize `NOTES.md` and run the `browser-compatibility` skill
    - Complete `NOTES.md` with: surveyed URLs and date, tokens, hooks with tiers and reasons, CSP findings, `styleOrigin` reason, navigation and Shadow DOM findings, states and Colour_Modes checked and not checked, a dated verification log entry for each test in 7.1 and 7.2 with browser and page state, the visible-text check, and the statement that a full page load removes the package and the user reapplies it from the Popup.
    - Load and complete the `browser-compatibility` skill. Run `npm run verify` again.
    - Write the final report listing the actual browsers and extension paths exercised, and which live-site claims were checked and which were not.
    - _Requirements: 2.10, 3.8, 4.7, 5.4, 5.6, 6.14, 14.5, 15.6, 17.2, 17.3, 17.5, 17.6, 17.7, 17.9, 17.10, 17.11, 17.12, 17.13, 17.14, 17.15_

- [x] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP.
- Tasks 1, 7.1 and 7.2 need a live browser through the Chrome DevTools MCP. A logged-in session may not be available, in which case those states stay listed as not checked.
- The design has no Correctness Properties section, so no property-based tests are planned.
- Do not commit authenticated HTML, the reference screenshot, or user-identifying data.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1"] },
    { "id": 3, "tasks": ["3.1", "4.1"] },
    { "id": 4, "tasks": ["3.2", "4.2"] },
    { "id": 5, "tasks": ["3.3", "4.3"] },
    { "id": 6, "tasks": ["3.4"] },
    { "id": 7, "tasks": ["3.5", "4.4"] },
    { "id": 8, "tasks": ["5"] },
    { "id": 9, "tasks": ["6.1"] },
    { "id": 10, "tasks": ["6.2"] },
    { "id": 11, "tasks": ["7.1"] },
    { "id": 12, "tasks": ["7.2"] },
    { "id": 13, "tasks": ["7.3"] },
    { "id": 14, "tasks": ["8"] }
  ]
}
```
