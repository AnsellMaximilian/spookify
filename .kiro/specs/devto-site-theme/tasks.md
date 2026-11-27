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

- [x] 9. Revision: jumpscare image generator and delivery (idle end screen v2)
  - [x] 9.1 Write `scripts/generate-jumpscare-images.mjs`
    - Use Node 22 built-ins only (`node:fs/promises`, `node:path`, `node:url`). Read `assets/devto/jumpscare/01-lurking.webp`, `02-reaching.webp`, `03-jumpscare.webp` in that fixed order and exit non-zero if one is missing.
    - Write `src/sites/devto/jumpscare-images.js` deterministically (fixed order, `\n` line endings, no timestamps): a "GENERATED, do not edit, run `npm run generate:devto-images`" header and one `const JUMPSCARE_IMAGES = Object.freeze([{ stage, src }, ...])` with `data:image/webp;base64,` sources for lurking, reaching, jumpscare.
    - Compute the encoded size as the sum of the `src` string lengths, print it, and exit non-zero above 700000 bytes.
    - Add `--check` mode: regenerate in memory, compare with the committed file, and exit non-zero with "run npm run generate:devto-images" on a difference.
    - Never read or write `dist/`, and never touch `src/sites/devto/` beyond the one generated file.
    - _Requirements: 18.1, 18.2, 18.3, 18.6, 16.2, 10.5_

  - [x] 9.2 Wire the generator into `package.json` and `scripts/verify.mjs`
    - Add `"generate:devto-images": "node scripts/generate-jumpscare-images.mjs"` to `package.json` scripts.
    - Add `['scripts/generate-jumpscare-images.mjs', '--check']` as the first step in `scripts/verify.mjs`, before the build.
    - Do not change `scripts/build.mjs`, `scripts/lib/project.mjs`, `src/manifest.json`, `targets/*.json`, `config/permissions.json` or `config/browser-apis.json`.
    - _Requirements: 18.2, 18.8, 15.5, 17.3_

  - [x] 9.3 Generate `jumpscare-images.js` and declare it in `site.json`
    - Run `npm run generate:devto-images` and commit the generated `src/sites/devto/jumpscare-images.js`.
    - Set `site.json` `scripts` to `["jumpscare-images.js", "ornaments.js"]`, with `jumpscare-images.js` first. Keep the package folder limited to `site.json`, `NOTES.md`, declared `.css` and `.js` files and `fixtures/`.
    - Confirm the file contains no `http`, `chrome-extension` or `moz-extension` URL and that the measured encoded size is at or below 700000 bytes. Note the size for `NOTES.md`.
    - _Requirements: 1.6, 18.1, 18.2, 18.3, 18.6, 18.8, 16.2_

- [x] 10. Revision: update `ornaments.js` for the new idle sequence
  - [x] 10.1 Update constants and the Darkness_Overlay profile
    - Set top-level named constants: `IDLE_THRESHOLD_MS = 5000`, `CREEP_DURATION_MS = 6000`, `STAGE_HOLD_MS = 1000`, `STAGE_FADE_MS = 400` (at least 300), `REDUCED_FADE_MS = 600` (at least 600), `FADE_OUT_MS = 400`, `OVERLAY_DEPTH_PERCENT = 40`, `OVERLAY_EDGE_ALPHA = 0.97`. Keep `MAX_STAGE_ELEMENTS = 40` and `MAX_SAMPLED_NODES = 200`.
    - Replace the overlay with four per-edge `linear-gradient`s in near-black `rgb(6, 0, 12)`, with stops and alpha scaled by extent: alpha 0.97 at the edge, 0.55 at 20%, 0.15 at 30%, 0.07 at 35%, 0 at 40%. Expose pure `darknessBackground(extent)` and `overlayAlphaAt(xPercent, yPercent, extent)` helpers so tests can sample the profile.
    - Keep alpha at or below 0.15 everywhere in the Readable_Centre (35% to 65% on both axes), including where two gradients overlap.
    - _Requirements: 10.1, 10.3, 10.12, 10.21, 10.22, 10.23, 17.17_

  - [x] 10.2 Replace the state machine and build the Ghost from the three images
    - Use five states: `idle`, `creeping`, `lurking`, `reaching`, `jumpscare`. Drop `risen`. Move from `creeping` to `lurking` when the creep ends, advance `lurking` to `reaching` to `jumpscare` after `STAGE_HOLD_MS` plus a `STAGE_FADE_MS` crossfade each, and stay in `jumpscare` until User_Activity. Never show a stage out of order.
    - On sequence start create, only in the Stage, the overlay and one ghost container with three `<img>` elements (from `JUMPSCARE_IMAGES`) hidden at opacity 0. Each image is `aria-hidden="true"`, has no `alt` or `title`, is not focusable, has `draggable=false` and `pointer-events: none`. No object URLs, `Blob`s or network calls.
    - Count the ghost container and its images toward the 40 element cap. If there is no room, walk the states without creating visuals.
    - CSP fallback: on the first image `error`, or when `JUMPSCARE_IMAGES` is undefined or has fewer than three entries, drop the images and show the inline SVG ghost for every stage with the same state timing, and raise no error.
    - Make every timer and animation frame callback check `signal.aborted` and that the state is the expected predecessor, so late callbacks are no-ops. Keep the five User_Activity listeners and the `visibilitychange` handling, all bound to `signal`.
    - _Requirements: 9.5, 10.2, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 10.13, 10.15, 10.16, 10.19, 10.23, 10.24, 10.25, 7.11, 18.5, 18.7, 18.10, 18.11_

  - [x] 10.3 Add reduced motion handling and a single cleanup path
    - Read the Reduced_Motion_Preference once per sequence start and update it from a `matchMedia` change listener bound to `signal`, for the next sequence only.
    - When reduced, paint the overlay at final extent with one opacity transition of `REDUCED_FADE_MS`, request no extent animation frames, and show each stage in its final position and size through an opacity-only transition of at least 600 ms. Use no translate, scale or shake, and keep the 1000 ms hold. Keep a `prefers-reduced-motion` rule in the stage CSS that limits `transition-property` to `opacity`.
    - Implement one `dispose()` used by reset, the hidden-tab pause and the `signal` abort. It clears all timers and the animation frame, removes `error` handlers first, removes the overlay and the ghost container with all images, and nulls references, so clearing mid-sequence leaves no darkening or image residue.
    - Keep the `@media print` rule that hides the Stage.
    - _Requirements: 10.17, 10.18, 10.20, 11.3, 11.6, 11.7, 11.8, 12.8, 13.2, 13.8, 18.9_

- [x] 11. Revision: unit tests
  - [x] 11.1 Update `tests/devto-ornaments.test.mjs` for 5 seconds and the new states
    - Load `jumpscare-images.js` and `ornaments.js` together in the same `vm` scope, as the build concatenates them, with a stub `JUMPSCARE_IMAGES` of tiny `data:` URLs.
    - Replace the 10 s and `risen` expectations: state is `idle` at 4999 ms and `creeping` at 5000 ms. After `CREEP_DURATION_MS` the state is `lurking`, then `reaching`, then `jumpscare` in order, each held at least 1000 ms before the next fade, and `jumpscare` does not advance.
    - Fire each of scroll, click, pointermove, keydown and touchstart during `idle`, `creeping`, `lurking`, `reaching` and `jumpscare`. Each cancels the sequence, removes the images after the fade-out, restarts the 5000 ms timer, and the next sequence starts at `lurking`.
    - Test hidden pause and visible reset, and abort mid-`jumpscare` leaving the Stage empty with no pending timers or animation frames.
    - Test reduced motion (overlay at final extent, opacity transition of at least 600 ms, no extent animation frame, no transform, `matchMedia` change affecting only the next sequence). Test that a fake `error` on an image and an undefined `JUMPSCARE_IMAGES` both switch to the SVG ghost with the same timing and no throw.
    - Test that the Stage element count, including images, never exceeds 40, that images and overlay are `aria-hidden` with no text, `alt` or `title`, and that the constants exist at top level with the required values and lower bounds.
    - Sample `overlayAlphaAt` over a grid for extents 0 to 1: at most 0.15 in the Readable_Centre, at least 0.95 at the edges at extent 1, zero beyond 40% from every edge, and colour channels at most 16.
    - Keep the existing cobweb tests (4 cobwebs, `aria-hidden`, no text).
    - _Requirements: 7.3, 7.8, 7.11, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.12, 10.15, 10.16, 10.17, 10.18, 10.20, 10.23, 10.24, 10.25, 18.5, 18.9, 18.10_

  - [x] 11.2 Write `tests/jumpscare-images.test.mjs`
    - Regenerating in memory equals the committed `src/sites/devto/jumpscare-images.js`.
    - Exactly three entries in the order lurking, reaching, jumpscare. Every `src` starts with `data:image/webp;base64,`.
    - The total encoded size is at most 700000 bytes. The file has no `http`, `chrome-extension` or `moz-extension` URL.
    - `site.json` lists `jumpscare-images.js` before `ornaments.js` in `scripts`, and `src/sites/devto/` contains no binary file.
    - Use only `node:test` and `node:assert`.
    - _Requirements: 18.1, 18.2, 18.3, 18.6, 18.8, 10.5, 16.2_

- [x] 12. Revision: documentation
  - [x] 12.1 Update `NOTES.md` and `docs/architecture.md`
    - In `src/sites/devto/NOTES.md` record: the delivery decision (generated declared script with `data:` URLs), why alternatives were rejected, the generator and `npm run generate:devto-images`, that the roughly 630 KB of image text is in every `dist/<browser>/spookify.js`, and that `fixtures/` and `assets/` are not shipped. Leave results that need live checks as "pending" until task 14.3.
    - In `docs/architecture.md` add one sentence: a declared package script may be generated from source art, with a freshness check run by `npm run verify`.
    - _Requirements: 14.5, 17.2, 17.8, 18.1, 18.2, 18.3, 18.8_

- [x] 13. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 14. Revision: re-verification
  - [x] 14.1 Run `npm run verify` and the browser tests
    - Run `npm run verify` (including the generator `--check`) and fix failures. Confirm the package still builds into `dist/chrome/`, `dist/edge/` and `dist/firefox/`, excludes `fixtures/` and `assets/`, and needs no new permission or `web_accessible_resources` entry.
    - Run `npm run test:browsers` and `npm run test:extension`. Record which browsers and extension paths actually ran and which did not.
    - _Requirements: 15.2, 15.3, 15.4, 15.5, 15.6, 17.3, 18.2, 18.8_

  - [x] 14.2 Check the 5 second path and CSP on the live site
    - With the Chrome DevTools MCP on dev.to (logged out, and logged in if a session exists), check the `img-src` CSP for `data:` and whether the three images show or the SVG fallback runs. Measure the encoded image size.
    - Run the full path of 5 s wait, creep, lurking, reaching and jumpscare. Redo the timing and replace any 10 s entries. Check each of scroll, click, pointer move, key press and touch at the idle wait, the creep and each of the three stages restarts the timer and the next sequence starts at lurking.
    - Measure at final extent: Overlay_Depth, opacity at the viewport edge, maximum opacity in the Readable_Centre, and text contrast in the Readable_Centre. Check that controls stay clickable through the overlay and Ghost.
    - Check reduced motion on and off, tab-hidden pause and resume, clearing during `jumpscare` with no residue, and client-side navigation.
    - Mark any page, state, browser or test not run as unverified.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.6, 10.7, 10.8, 10.12, 10.13, 10.15, 10.16, 10.17, 10.22, 10.23, 10.25, 13.8, 17.4, 17.9, 17.10, 17.11, 17.12, 17.13, 17.15, 17.16, 17.17, 18.4, 18.5, 18.6_

  - [x] 14.3 Finalize `NOTES.md` and complete the `browser-compatibility` skill
    - Record in `NOTES.md` the `img-src` result, the measured encoded size, the 5 s verification log with date, browser and page state (replacing 10 s entries), the activity-reset matrix, the overlay measurements, reduced-motion results, and every unverified browser, state or page.
    - Load and complete the `browser-compatibility` skill and run `npm run verify` again.
    - Write the final report naming the actual browsers and extension paths exercised and which live-site claims were checked and which were not.
    - _Requirements: 15.6, 17.2, 17.3, 17.5, 17.6, 17.7, 17.9, 17.10, 17.11, 17.12, 17.13, 17.15, 17.16, 17.17, 18.4, 18.6_

- [x] 15. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks 1 to 8 are the completed original package work and are unchanged. Tasks 9 to 15 are the revision for requirements 10 and 18 (5 s threshold, three-stage Ghost from local images).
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
    { "id": 14, "tasks": ["8"] },
    { "id": 15, "tasks": ["9.1", "10.1"] },
    { "id": 16, "tasks": ["9.2", "9.3", "10.2"] },
    { "id": 17, "tasks": ["10.3", "11.2", "12.1"] },
    { "id": 18, "tasks": ["11.1"] },
    { "id": 19, "tasks": ["13"] },
    { "id": 20, "tasks": ["14.1"] },
    { "id": 21, "tasks": ["14.2"] },
    { "id": 22, "tasks": ["14.3"] },
    { "id": 23, "tasks": ["15"] }
  ]
}
```
