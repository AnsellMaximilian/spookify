# Implementation Plan: Generic Site Theme

## Overview

Turn `src/generic/` from a placeholder into the working fallback package, in plain JavaScript and CSS with no new runtime dependencies. The order is: package definition and page-safe CSS, cobwebs, the pure Encounter functions, the Encounter state machine, tests, documentation, then verification with the completion steps from the steering rules. No change is planned to `src/core/`, `src/platform/`, `scripts/build.mjs`, the manifest, `config/permissions.json` or `config/browser-apis.json`, unless the documentation review in task 8.1 finds a new API or support assumption.

The design has a Correctness Properties section (five properties over the pure functions), so those get property tests with `fast-check`, which is already a dev dependency. The state machine, cobwebs and CSS get example-based `node:test` unit tests, in the style of `tests/devto-ornaments.test.mjs`.

Constraints that apply to every task: no new permissions, no network calls, no `@import`, no remote, extension or `data:` image URLs, no text in the Stage, no page DOM writes from scripts, no `preventDefault`/`stopPropagation` on events the package did not claim, no more than 40 Stage elements, and no authenticated page HTML committed to the repository.

## Tasks

- [x] 1. Define the package and its page-safe CSS
  - [x] 1.1 Update `src/generic/site.json`
    - Set `name` to "Generic" and `description` to the design text: fallback theme, cobwebs, creature, and the Escape key and "Clear page" in the popup as the ways out. The description must not call the package a placeholder.
    - Set `styles` to `["theme.css"]`, `styleOrigin` to `"author"`, and `scripts` to `["cobwebs.js", "creature.js"]` in that order.
    - Declare no `matches`, `excludeMatches`, `persist`, `survey` or `anchors` (the package selects nothing in the page DOM beyond `:root`). Add no `NOTES.md`. Keep the folder limited to `site.json`, declared `.css` and `.js` files and optional `fixtures/`.
    - _Requirements: 1.1, 1.2, 1.5, 1.6, 1.7, 1.8, 9.8_

  - [x] 1.2 Write `src/generic/theme.css`
    - Replace the placeholder content with `:root { accent-color: ... }` only. Set no `::selection` colours; the page keeps control of selection. Nothing else.
    - Use no structural selectors, generated class fragments, `display: none`, `visibility: hidden`, `@import`, remote or extension URLs. Apply no `filter`, `transform`, `opacity`, `mix-blend-mode` or `backdrop-filter` to `:root`, `html` or `body`.
    - _Requirements: 1.8, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 13.3_

- [x] 2. Write the cobwebs
  - [x] 2.1 Create `src/generic/cobwebs.js`
    - Define `mountCobwebs(stage, signal, reducedMotion)`. Build four inline SVG cobwebs with DOM APIs, one per viewport corner (`top-left`, `top-right`, `bottom-left`, `bottom-right`), `position: fixed`, `aria-hidden="true"`, `pointer-events: none`, with no text, bitmap, remote asset or `data:` image.
    - Cap each cobweb at 20 percent of the viewport width and height with `vmin`-based `max-width`/`max-height`, so narrow viewports under 480 px also stay within 20 percent of the width. Layer them beneath the Creature and Darkness by DOM order and a lower `z-index`.
    - Return the stage CSS the cobwebs need (sway `@keyframes` limited to 3 degrees rotation and 2 percent translation) as a string for `creature.js` to pass to `addStyles`, or expose it as a top-level constant. Under reduced motion, use a static transform and no animation.
    - Define no `startSite` in this file, and no listeners or timers, so there is nothing to clean up beyond the Stage itself.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 11.2, 11.3, 11.5, 11.6, 11.7_

  - [x] 2.2 Write unit tests for the cobwebs in `tests/generic-cobwebs.test.mjs`
    - Load `cobwebs.js` with `node:vm` and a hand-rolled fake stage, no new dependencies.
    - Test that exactly 4 elements are appended, one per corner, each `aria-hidden="true"`, `pointer-events: none`, with no text content.
    - Test the 20 percent size cap, and that reduced motion produces no animation.
    - _Requirements: 3.1, 3.3, 3.5, 3.6, 3.9, 11.3_

- [x] 3. Write the pure Encounter functions in `src/generic/creature.js`
  - [x] 3.1 Add named constants and the pure functions
    - At the top level of `creature.js` define `SPAWN_MIN_MS = 8000`, `SPAWN_MAX_MS = 20000`, `IGNORE_LIMIT_MS = 8000`, `TAP_GOAL = 12`, `TAP_GAP_MS = 600`, `REDUCED_TAP_GAP_MS = 1500`, `DARKNESS_TIMEOUT_MS = 60000`, `ENTRY_TRANSITION_MS = 600`, `RELAPSE_TRANSITION_MS = 400`, `DARKNESS_FILL_MS = 800`, `MAX_STAGE_ELEMENTS = 40`.
    - Implement `pickCreatureSide(random)` (returns `bottom`, `left`, `top` or `right`), `pickSpawnInterval(random)` (within `[SPAWN_MIN_MS, SPAWN_MAX_MS]`), `escalation(ignoreProgress)` (clamps to `[0, 1]`, returns `{ eyeIntensity, bodyLuminance }`, eye intensity non-decreasing and body luminance non-increasing, eye colour at least 3:1 against the body colour, eye movement at most 1 cycle per second at 0 and 3 at 1), `tapState(tapTimestamps, tapGap, tapGoal)` (returns `{ cleared, count }`) and `clearProgress(count, tapGoal)` (clamped to `[0, 1]`, non-decreasing in `count`).
    - Keep these functions free of DOM, timers and globals. They take time and random values only as arguments. `Math.random` and `performance.now` appear only as defaults for the injectable options in task 4.
    - _Requirements: 4.4, 4.2, 4.3, 5.2, 5.3, 5.4, 5.5, 5.6, 8.1, 8.2, 8.3, 8.4, 8.5, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7_

  - [x] 3.2 Write property test for creature side
    - **Property 1: Creature side is always one of the four sides, and all four are reachable**
    - In `tests/generic-creature-properties.test.mjs` with `node:test` and `fast-check` (at least 100 runs). Assert membership for any random value in `[0, 1)`, plus a fixed sample of 500 draws that contains every side.
    - Load `creature.js` through `node:vm`, concatenated after a stub `cobwebs.js`, as the build does.
    - **Validates: Requirements 4.4, 14.5**

  - [x] 3.3 Write property test for spawn interval
    - **Property 2: Spawn interval stays within its bounds**
    - For any random value in `[0, 1)`, the result is at least 8000 and at most 20000.
    - **Validates: Requirements 4.2, 4.3, 14.6**

  - [x] 3.4 Write property test for escalation
    - **Property 3: Escalation is monotonic and bounded at its endpoints**
    - For any pair `a <= b` in `[0, 1]`, eye intensity does not decrease and body luminance does not increase. For any progress, the eye/body contrast ratio is at least 3:1.
    - **Validates: Requirements 5.2, 5.3, 5.4, 5.5, 5.6, 14.4**

  - [x] 3.5 Write property test for tap counting
    - **Property 4: Tap counting clears if and only if a long-enough unbroken run exists**
    - Generate non-decreasing timestamp arrays (sort numerically, not lexically). Compare `tapState(...).cleared` against a separately written reference scan for a run of `tapGoal` taps with every gap at most `tapGap`. Cover both `TAP_GAP_MS` and `REDUCED_TAP_GAP_MS`.
    - **Validates: Requirements 8.1, 8.3, 8.4, 8.5, 14.3**

  - [x] 3.6 Write property test for clear progress
    - **Property 5: Clear progress grows monotonically with count and never leaves [0, 1]**
    - For any counts `a <= b` up to `TAP_GOAL`, `clearProgress(a) <= clearProgress(b)`, and every result lies in `[0, 1]`.
    - **Validates: Requirements 8.2, 8.8**

- [x] 4. Write the Encounter state machine and `startSite`
  - [x] 4.1 Add `createEncounter` with the Creature and the spawn/ignore/retreat flow
    - In `creature.js`, add `createEncounter({ stage, signal, reducedMotion, addStyles, now, setTimer, clearTimer, raf, cancelRaf, random })` with injectable clock, timers, animation frame and random source, defaulting to `performance.now`, `setTimeout`, `clearTimeout`, `requestAnimationFrame`, `cancelAnimationFrame` and `Math.random`.
    - Implement the states `waiting`, `entering`, `shown`, `retreating`, `darkening`, `clearing`. After a Spawn_Interval, choose a side, build the Creature with `buildCreatureSvg(side, ignoreProgress)` (inline SVG, face with at most a short neck and upper chest, two or more eyes, at most 30 percent of the viewport per axis and 9 percent of the viewport area, held in the edge band so no part enters the middle 40 percent perpendicular to its side, head oriented toward the centre), and slide it in. Never run two Creatures at once.
    - While `shown`, drive eye glow, eye movement rate and body colour from `escalation(ignoreTime / IGNORE_LIMIT_MS)` through CSS custom properties on a throttled animation frame, at most 3 flashes per second.
    - Give only the Creature's drawn shape `pointer-events: auto`, with a touch target of at least 44 by 44 CSS px. A Creature_Tap before `IGNORE_LIMIT_MS` retreats and removes the Creature, ends the Appearance and schedules a new Spawn_Interval. Claim only events that land on the shape, and never call `preventDefault`, `stopPropagation` or `stopImmediatePropagation` on any other event.
    - Mark the Creature `aria-hidden="true"`, not focusable, no `tabindex`. Leave scrolling, keyboard input and focus unchanged.
    - Reduced motion: opacity-only entry and retreat of at least 600 ms, no translate, scale or shake, and escalation as discrete steps of eye brightness and body darkness.
    - Every timer and animation frame callback checks `signal.aborted` and that the state is the expected predecessor, so late callbacks are no-ops. If the Stage already holds `MAX_STAGE_ELEMENTS`, skip the visual for that cycle and still advance the timers.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.11, 4.12, 5.1, 5.2, 5.7, 5.8, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 11.5, 11.6, 11.7, 12.1, 12.2, 12.5, 12.6, 14.7_

  - [x] 4.2 Add the Darkness, tap clearing, Relapse and timeout
    - When Ignore_Time reaches `IGNORE_LIMIT_MS` with no tap, enter `darkening`. Build a full-viewport overlay from CSS or inline SVG (no bitmap, no text), filled from the Creature and the edges to near-black (each RGB channel at most 16) at opacity of at least 0.95 over at least `DARKNESS_FILL_MS`. Keep the Creature above the Darkness at its darkest and most intense state. Do not start a Darkness when the browser reports printing (`matchMedia('print')`).
    - Give the overlay `pointer-events: auto` while shown, and count each mouse, pen or touch press once as a Clear_Tap using pointer events, feeding `tapState` and `clearProgress`. Do not deliver those presses to the page. Draw the cleared area as a radial gradient growing from the viewport centre with `clearProgress`, staying near-black at the edge until `TAP_GOAL`.
    - A Clear_Tap later than the active Tap_Gap after the previous one restarts the count at 1. When the Tap_Gap passes with no further tap and the count is below `TAP_GOAL`, run a Relapse back to full extent and a count of 0 over `RELAPSE_TRANSITION_MS`. Allow unlimited Relapses. At `TAP_GOAL`, fade the Darkness out, retreat the Creature, remove both, and start a new Spawn_Interval.
    - Start a `DARKNESS_TIMEOUT_MS` timer when the Darkness begins. If it fires, dismiss the Darkness and Creature and start a new Spawn_Interval.
    - Mark the overlay `aria-hidden="true"` and not focusable. Never call `preventDefault` on key, wheel or scroll events, and never trap or move focus.
    - Reduced motion: use `REDUCED_TAP_GAP_MS`, a single opacity transition of at least 600 ms, and stepped opacity for Clear_Progress, with no movement. Limit every fill to at most 3 flashes per second.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 9.5, 9.6, 9.7, 9.9, 12.1, 12.2, 12.7_

  - [x] 4.3 Add escape hatches, visibility pausing, reduced-motion updates, print, and one dispose path
    - Add a `keydown` listener bound to `signal` that, on `Escape`, moves any of `entering`, `shown`, `darkening`, `retreating` or `clearing` to `waiting` and starts a new Spawn_Interval, without calling `preventDefault` or `stopPropagation`.
    - On `visibilitychange` to hidden, pause the Spawn_Interval, Ignore_Time clock and Darkness timers without advancing them. On visible, end any running Appearance or Darkness and start a new Spawn_Interval.
    - Add a `matchMedia('(prefers-reduced-motion: reduce)')` change listener bound to `signal` that updates a local flag read at the next Appearance and Darkness start. The one in progress keeps its motion mode.
    - Implement one `dispose()` shared by Escape, the timeout, a successful clear and the `signal` abort. It cancels every timer and animation frame, removes every Creature and Darkness element, and nulls references, so clearing mid-Appearance or mid-Darkness leaves no residue.
    - Bind every listener to `signal`. Add no focusable elements and no tab stops.
    - _Requirements: 4.9, 4.10, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 10.2, 10.3, 10.10, 12.3_

  - [x] 4.4 Define `startSite(context)` and wire everything together
    - In `creature.js`, define `startSite({ stage, signal, reducedMotion, addStyles })`. Use only those four context members and no WebExtension API or network call.
    - Call `addStyles` with the Stage CSS: cobweb sway, Creature, Darkness, a reduced-motion rule limiting `transition-property` to `opacity`, and an `@media print` rule that hides the whole Stage.
    - Call `mountCobwebs(stage, signal, reducedMotion)`, create the Encounter and arm it so the first Spawn_Interval starts. Place no text in the Stage, and sample no page DOM nodes. A same-document navigation must leave the cobwebs and Spawn_Interval running because nothing reacts to it.
    - Confirm the package works without `JUMPSCARE_IMAGES`-style globals: `creature.js` depends only on `mountCobwebs` from `cobwebs.js`.
    - _Requirements: 3.1, 9.9, 9.10, 10.1, 10.2, 10.3, 10.12, 11.1, 11.2, 11.3, 11.4, 11.9, 13.8, 14.1_

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Write the Encounter unit tests
  - [x] 6.1 Write state machine tests in `tests/generic-creature.test.mjs`
    - Load `cobwebs.js` and `creature.js` together in one `node:vm` scope, as the build concatenates them, with a hand-rolled fake clock, fake timers, fake `requestAnimationFrame`, fake stage and fake event target. Add no dependencies.
    - Test `waiting → entering → shown` after a Spawn_Interval, with an injected random choosing each of the four sides; `shown → retreating → waiting` on a Creature_Tap; `shown → darkening` exactly at `IGNORE_LIMIT_MS`; `darkening → clearing → waiting` after `TAP_GOAL` Clear_Taps within the Tap_Gap; a Relapse when the gap is exceeded below the goal, then a later successful clear; the 60 second forced dismissal.
    - Test Escape from `entering`, `shown` and `darkening`, and that `preventDefault` and `stopPropagation` are not called on Escape.
    - Test `visibilitychange` pausing and resuming, and abort mid-`darkening` leaving the Stage empty with no pending timers or animation frames.
    - _Requirements: 4.2, 4.3, 4.4, 4.9, 4.10, 6.1, 7.1, 7.10, 8.3, 8.4, 8.5, 9.1, 9.2, 10.3, 10.10_

  - [x] 6.2 Write pointer, reduced-motion and limit tests in `tests/generic-creature.test.mjs`
    - Test that a synthetic press on the Creature's shape is claimed, and a press elsewhere on the Stage is left unclaimed with no `preventDefault`, `stopPropagation` or `stopImmediatePropagation` call. Test that Clear_Taps from mouse, pen and touch each count once and are not delivered to the page.
    - Test reduced motion: opacity-only entry and retreat of at least 600 ms with no transform, a Tap_Gap of 1500 ms, stepped Clear_Progress, and a `matchMedia` change affecting only the next Appearance.
    - Test that the Stage element count never exceeds 40, that Creature and Darkness are `aria-hidden` with no text, that no `tabindex` is set, and that print hides the Stage and blocks a new Darkness.
    - Test that the constants exist at top level with the required values, in a focused source-text assertion.
    - _Requirements: 4.11, 4.12, 6.2, 6.3, 6.4, 6.5, 7.7, 7.9, 8.7, 8.9, 9.9, 11.3, 11.5, 12.3, 14.1_

  - [x] 6.3 Write package validation tests in `tests/generic-package.test.mjs`
    - Test that `site.json` has `name`, a non-placeholder `description` that mentions Escape and the popup, a `styles` entry and `scripts` listing `cobwebs.js` before `creature.js`, and no `matches`, `excludeMatches` or `persist`.
    - Test that `theme.css` has no `@import`, `url(`, `display: none`, `visibility: hidden`, or `filter`/`transform`/`opacity`/`mix-blend-mode`/`backdrop-filter` targeting `:root`, `html` or `body`, and that it has no `::selection` rule and still sets `accent-color` on `:root`.
    - Test that `src/generic/` contains only `site.json`, declared files and optional `fixtures/`.
    - Add a case to `tests/resolve.test.mjs` if none covers the generic fallback for an unmatched https URL and the site package winning for a matched one.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 2.2, 2.3, 2.5, 9.8_

- [x] 7. Update the architecture documentation
  - [x] 7.1 Rewrite "The generic package" section in `docs/architecture.md`
    - Replace "a placeholder... styles nothing yet" with the delivered behaviour: page-safe CSS (`accent-color` only), four corner cobwebs, the escalating Creature, the Darkness and tap clearing, the Escape key and popup "Clear page" ways out, reduced-motion behaviour, and that a full page load removes it because the generic package has no `persist`.
    - Describe only what the tests and verification show works. Do not describe unbuilt or unverified behaviour as working.
    - _Requirements: 10.11, 15.10_

- [x] 8. Build, browser verification and completion
  - [x] 8.1 Run `npm run verify` and review documentation for new APIs
    - Run `npm run verify` and fix failures. Confirm the Generic_Package validates, is emitted into `dist/chrome/`, `dist/edge/` and `dist/firefox/`, and needs no new entry in `config/permissions.json` or `web_accessible_resources`.
    - Review official documentation (MDN MCP first, Chrome documentation for extension behaviour) for what the package newly relies on: pointer events, `prefers-reduced-motion`, `accent-color` support in the manifest minimum versions of Chrome, Edge and Firefox. Record the result in `config/browser-apis.json` if an adapter API changed, otherwise in the final report.
    - _Requirements: 1.5, 13.1, 13.2, 13.3, 13.4, 15.1, 15.8_

  - [x] 8.2 Run `npm run test:browsers` and `npm run test:extension`
    - Run `npm run test:browsers` for Chromium, Edge and Firefox where available, and `npm run test:extension` for the real extension load in Playwright Chromium to apply and clear the Generic_Package without errors.
    - Record which browsers and extension paths actually ran and which did not. Do not infer three-browser success from matching build files.
    - _Requirements: 13.5, 13.6, 13.7, 15.9_

  - [x] 8.3 Verify on live Unknown_Pages with the `add-site-theme` skill
    - Load the `add-site-theme` skill and follow its verification section. With the Chrome DevTools MCP, apply the built extension on at least five real pages of different kinds: a text article, a web app with fixed headers, a page with an iframe, a page with a strict CSP, and a page with a dark colour mode. Record page, browser and result for each.
    - Check on each: visible text identical before and after, clearing restores the DOM and sampled computed styles exactly, controls stay operable, no new horizontal scroll, and selected text readable (the package sets no `::selection` colours). Use a short-timer or injected-clock path where the real 8 to 20 second wait would slow the check, and say so in the report.
    - Mark any page or state not reached as not checked.
    - _Requirements: 2.5, 2.6, 10.5, 10.10, 11.8, 15.2, 15.6, 15.9_

  - [x] 8.4 Exercise the Creature, Darkness and cobwebs live
    - Check Creature entry from each of the four sides, escalation, a Creature_Tap before `IGNORE_LIMIT_MS`, Darkness start, clearing by `TAP_GOAL` taps, a Relapse, the Escape key, the 60 second dismissal, and popup "Clear page" during the Darkness.
    - Check reduced motion on and off for the cobwebs, Creature and Darkness, tab-hidden pause and resume, same-document navigation keeping the cobwebs and spawn timer, a full page load removing the package, applying another package over the generic one and the reverse, clearing mid-Appearance and mid-Darkness with no residue, and print preview.
    - Name any test not run in a browser as unverified.
    - _Requirements: 3.8, 3.9, 4.3, 4.4, 4.9, 4.10, 6.1, 7.1, 7.10, 8.4, 8.5, 9.1, 9.3, 9.4, 9.10, 10.6, 10.7, 10.10, 10.11, 10.12, 12.3, 15.3, 15.4, 15.5, 15.7_

  - [x] 8.5 Complete the `browser-compatibility` skill and write the final report
    - Load the `browser-compatibility` skill and complete it for this change: permission review, official API documentation, shared browser output checks, and browser smoke tests. Run `npm run verify` again.
    - Write the final report naming the actual browsers and extension paths exercised, which live-page claims were checked and which were not, the pages tested, and any unverified browser path.
    - _Requirements: 13.7, 15.1, 15.2, 15.8, 15.9_

- [x] 9. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. The completion tasks in section 8 are required by the steering rules and are not optional.
- Tasks 8.3 and 8.4 need a live browser through the Chrome DevTools MCP. Pages or browsers that cannot be reached stay listed as not checked.
- Property tests validate the five universal properties of the pure functions. Unit tests cover the state machine, pointer targeting, reduced motion, cobwebs and package validation.
- Each task references granular acceptance criteria for traceability. Checkpoints keep validation incremental.
- Do not commit authenticated HTML or user-identifying data.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1", "3.1"] },
    { "id": 1, "tasks": ["1.2", "2.2", "3.2", "3.3", "3.4", "3.5", "3.6", "4.1"] },
    { "id": 2, "tasks": ["4.2"] },
    { "id": 3, "tasks": ["4.3"] },
    { "id": 4, "tasks": ["4.4"] },
    { "id": 5, "tasks": ["5"] },
    { "id": 6, "tasks": ["6.1", "6.3", "7.1"] },
    { "id": 7, "tasks": ["6.2"] },
    { "id": 8, "tasks": ["8.1"] },
    { "id": 9, "tasks": ["8.2"] },
    { "id": 10, "tasks": ["8.3"] },
    { "id": 11, "tasks": ["8.4"] },
    { "id": 12, "tasks": ["8.5"] },
    { "id": 13, "tasks": ["9"] }
  ]
}
```
