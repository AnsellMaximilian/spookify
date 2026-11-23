# Implementation Plan: Halloweefy Mode

## Overview

Implement the Halloweefy ambient mode as four JavaScript files inside `src/modes/halloweefy/`, following the same structural pattern as the existing Haunt mode. The mode injects a Theme Layer stylesheet into the host page for palette overrides and mounts a Canvas overlay inside the runtime-supplied Shadow DOM stage for cobwebs and bat animation. A runtime-supplied `AbortSignal` drives all cleanup.

## Tasks

- [x] 1. Scaffold mode directory and register the mode
  - Create `src/modes/halloweefy/mode.json` with the metadata from the design: `name`, `description`, `category`, `sigil`, `controls`, `modal: false`, `order: 15`, and `scripts` array listing all four JS files in dependency order (`luminance.js`, `theme.js`, `overlay.js`, `index.js`)
  - Create stub `src/modes/halloweefy/index.js` that declares a no-op `startMode(context)` so the build can verify the entry point immediately
  - Create empty stub files `luminance.js`, `theme.js`, `overlay.js` in the same directory to satisfy the `scripts` list
  - _Requirements: 1.1, 1.2, 9.1_

- [x] 2. Implement luminance.js — WCAG math and batched DOM classifier
  - [x] 2.1 Implement `linearizeSRGB(c)` — piecewise sRGB linearization for a single channel integer in [0, 255]
    - Apply the WCAG 2.1 formula: `c/255 ≤ 0.04045 ? c/255/12.92 : ((c/255+0.055)/1.055)^2.4`
    - _Requirements: 3.2_
  - [x] 2.2 Implement `relativeLuminance(r, g, b)` — combine three linearized channels using WCAG weights (0.2126, 0.7152, 0.0722)
    - _Requirements: 3.2_
  - [x] 2.3 Implement `classifyLuminance(L)` — returns `'light'` (L ≥ 0.4), `'mid'` (0.1 ≤ L < 0.4), or `'dark'` (L < 0.1)
    - _Requirements: 3.3_
  - [x] 2.4 Implement `parseCSSColor(str)` — extract integer `{r, g, b}` from `rgb(…)` / `rgba(…)` strings; return `null` for transparent (`rgba(0,0,0,0)`) or unrecognized syntax
    - _Requirements: 3.1_
  - [x] 2.5 Implement `classifyElements()` — two-phase batched classifier (all reads before any writes)
    - Phase 1: `querySelectorAll('*')`, skip excluded tags (`form`, `input`, `select`, `textarea`, `[role="alert"]`, `[role="status"]`, `svg[data-chart]`, `canvas`, `img`, `video`, `picture`, `iframe`), skip hidden elements, cap at 500
    - Phase 2: assign unique `data-hw-id` attributes and return `Array<{ selector: string, bucket }>` — no style writes in this phase
    - _Requirements: 3.1, 3.7, 3.8, 3.9_
  - [x] 2.6 Write property test for `relativeLuminance` bounds (Property 1)
    - **Property 1: Relative luminance is bounded**
    - For any integer triple (r, g, b) each in [0, 255], `relativeLuminance(r, g, b)` must return a value in [0.0, 1.0]
    - **Validates: Requirements 3.2**
  - [x] 2.7 Write property test for `classifyLuminance` exhaustiveness (Property 2)
    - **Property 2: Luminance classification is total and exhaustive**
    - For any float L in [0.0, 1.0], `classifyLuminance(L)` must return exactly one of `'light'`, `'mid'`, `'dark'`
    - **Validates: Requirements 3.3**
  - [x] 2.8 Write property test for luminance-to-palette mapping (Property 3)
    - **Property 3: Luminance bucket determines palette assignment correctly**
    - For any L in [0.0, 1.0], the bucket from `classifyLuminance(L)` must map to the correct background and text token per the design table
    - **Validates: Requirements 3.3, 3.4, 3.5, 3.6**
  - [x] 2.9 Write property test for element sample cap (Property 4)
    - **Property 4: Element sample count is capped at 500**
    - `classifyElements()` must return at most 500 entries regardless of document size
    - **Validates: Requirements 3.7**

- [x] 3. Implement theme.js — palette constants, CSS rule assembly, inject and clean up
  - [x] 3.1 Define `HALLOWEEN_PALETTE` constant object with all 8 named tokens from the design (`bgDeep`, `bgElevated`, `bgMid`, `textBody`, `textBone`, `accentOrange`, `linkDarkBg`, `linkLightBg`)
    - _Requirements: 2.1_
  - [x] 3.2 Implement the CSS rule string builder — assemble all base rules in a single concatenated string:
    - `:root` CSS custom property declarations for all 8 tokens
    - `html, body` background/color base overrides (bgMid, textBody)
    - `h1, h2, h3` color (`accentOrange`) and font-family (`Cinzel`, `Georgia`, serif)
    - `a` default link color (`linkDarkBg`)
    - `::selection` with orange background and dark text
    - `img, video { filter: brightness(0.85) }`
    - SVG icon remap `svg:not([data-hw-chart])` color to `textBone`
    - `body` cursor override
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 5.2, 6.1_
  - [x] 3.3 Append per-element scoped rules from `classifyElements()` output — one `[data-hw-id="N"] { background-color: …; color: … }` rule per sample record; write all rules into the same `<style>` element in one `textContent` assignment
    - _Requirements: 3.4, 3.5, 3.6, 4.7_
  - [x] 3.4 Implement `buildThemeLayer(signal)` — create `<style data-spookify="halloweefy">`, append to `document.head`, register abort handler that removes the element and strips all `[data-hw-id]` attributes from sampled elements
    - _Requirements: 1.4, 2.8, 4.7, 10.1, 10.5_
  - [x] 3.5 Write property test for no Protected_Properties in CSS output (Property 5)
    - **Property 5: Theme Layer contains no Protected_Properties**
    - The assembled CSS string must not contain `display`, `position`, `float`, `grid-template`, `width`, `height`, `padding`, `margin`, `border-width`, `font-size`, `line-height`, or `z-index` as property names in any rule
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.5, 4.6**
  - [x] 3.6 Write property test for media element constraints (Property 6)
    - **Property 6: Media elements receive only the allowed filter — no color overrides**
    - In the generated CSS string, `img` and `video` selectors must only appear with `filter: brightness(0.85)`; `iframe` must not appear in any filter rule; neither may appear in a `background-color`, `color`, or `border-color` rule
    - **Validates: Requirements 5.1, 5.2, 5.3**

- [x] 4. Checkpoint — verify scaffold and theme layer build cleanly
  - Run `npm run verify` to confirm that the mode is discovered, the entry point exports `startMode`, and no syntax errors exist in luminance.js and theme.js
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Implement overlay.js — cobwebs, candlelit glow, and bat animation
  - [x] 5.1 Implement `drawCobwebs(ctx, width, height)` — draw a corner cobweb in each of the four viewport corners
    - For each corner: fill a radial gradient glow (`rgba(255,140,0,0.12)` → transparent, radius 180 px) centered at the corner
    - Draw 5–7 spoke lines from the corner origin fanning across the 90° quadrant for that corner
    - Connect spokes with concentric arc segments at ~32 px intervals up to 240 px from the corner
    - Stroke in `rgba(220,220,200,0.55)`, `lineWidth: 0.8`
    - _Requirements: 7.1, 7.2, 7.3, 7.4_
  - [x] 5.2 Implement bat state initialization — `createBat(width, height)` returns a `Bat` object with randomized `x`, `y`, `vx` (±[40,120]), `vy` (±[20,60]), `phase`, and `size` (0.7–1.3)
    - _Requirements: 8.2, 8.5, 8.7_
  - [x] 5.3 Implement `drawBat(ctx, bat)` — render one bat using Canvas 2D bezier wings within a 40×20 px bounding box
    - Body: small rounded rectangle 8×5 px
    - Left wing tip Y offset: `Math.sin(bat.phase) * 8`; right wing tip Y offset: `Math.sin(bat.phase + Math.PI) * 8`
    - _Requirements: 8.5_
  - [x] 5.4 Implement `respawnBat(bat, width, height)` — when a bat's position is outside the viewport, spawn it on the opposite edge with velocity directed toward the interior
    - Exited left → spawn at `x = width + 20`; right → `x = -20`; top → `y = height + 20`; bottom → `y = -20`
    - Re-randomize velocity on respawn within [40, 120] px/s for `|vx|`
    - _Requirements: 8.6, 8.7_
  - [x] 5.5 Write property test for bat respawn positioning (Property 9)
    - **Property 9: Bat respawn lands on the opposite edge**
    - For any viewport size and any bat position outside the viewport, `respawnBat` must return a position on the opposite edge with velocity directed inward
    - **Validates: Requirements 8.6**
  - [x] 5.6 Write property test for bat speed range (Property 10)
    - **Property 10: Bat speed is within the declared range**
    - For any newly spawned or respawned bat, `|vx|` must be in [40, 120]
    - **Validates: Requirements 8.7**
  - [x] 5.7 Implement `animateBats(ctx, width, height, signal, reducedMotion)` — full rAF-driven bat animation loop
    - Normal: maintain array of 6 `Bat` objects; each frame advance positions by `vx * dt`, `vy * dt`; advance `phase` by `dt * 8`; call `respawnBat` for any bat outside viewport; clear canvas (bat region only) and redraw all bats; request next frame
    - Reduced motion: spawn 2 bats at fixed positions (20% and 75% of width, 15% from top), draw once, skip rAF loop
    - Cancel rAF loop on `signal` abort
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.6, 8.8_
  - [x] 5.8 Write property test for bat count cap (Property 8)
    - **Property 8: Bat count never exceeds the cap**
    - For any number of simulated frames, the active bat array length must never exceed 6
    - **Validates: Requirements 8.2**
  - [x] 5.9 Implement `startOverlay(stage, signal, reducedMotion, addStyles)` — create and size the canvas, call `drawCobwebs` once, inject the CSS pulse animation into the Shadow DOM via `addStyles`, call `animateBats`
    - Canvas element: `position:absolute; inset:0; width:100%; height:100%; pointer-events:none`, `aria-hidden: true`
    - Cobweb pulse CSS (via `addStyles`): `@media (prefers-reduced-motion: no-preference) { .hw-overlay { animation: hw-pulse 5s ease-in-out infinite alternate; } } @keyframes hw-pulse { from { opacity:0.75; } to { opacity:1; } }`
    - Set `className = 'hw-overlay'` on the canvas element
    - _Requirements: 7.2, 7.5, 7.6_

- [x] 6. Wire index.js — `startMode` entry point
  - [x] 6.1 Implement the final `startMode({ stage, signal, reducedMotion, addStyles })` function in `index.js`
    - Call `buildThemeLayer(signal)` and `startOverlay(stage, signal, reducedMotion, addStyles)` in sequence
    - Wrap both calls in a try/catch — if either throws, re-throw so the runtime's error handler calls `stop()` and cleans up partial state
    - Remove the stub no-op declared in task 1
    - _Requirements: 1.1, 1.3, 1.6, 9.2_
  - [x] 6.2 Write property test for full cleanup after signal abort (Property 11)
    - **Property 11: Full cleanup after signal abort leaves no traces**
    - After `startMode(context)` followed by `signal.abort()`: no `<style data-spookify="halloweefy">` in `document.head`, no `[data-hw-id]` attributes on any element, no pending rAF callbacks from the mode
    - **Validates: Requirements 1.4, 4.8, 10.1, 10.2, 10.5**

- [ ] 7. Final checkpoint — full verification
  - Run `npm run verify` to confirm all Node tests pass, build output is correct for all three browser targets, and no declared API or permission violations are present
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP; the mode will function without the property tests
- Property tests use `fast-check` as a dev-only dependency; add it to `devDependencies` if not already present
- The `addStyles` context function scopes CSS to the Shadow DOM; it is correct for cobweb animation but not for host-page color overrides (those must go through `buildThemeLayer`)
- The build concatenates scripts in `mode.json` `scripts` order — `luminance.js` must precede `theme.js` and `overlay.js` because `index.js` calls functions defined in all three
- All cleanup is driven by the runtime-supplied `AbortSignal`; do not add a redundant `keydown` Esc listener in the mode (the runtime provides it for `modal: false` modes)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.2", "2.3", "2.4"] },
    { "id": 2, "tasks": ["2.5"] },
    { "id": 3, "tasks": ["2.6", "2.7", "2.8", "2.9", "3.1"] },
    { "id": 4, "tasks": ["3.2"] },
    { "id": 5, "tasks": ["3.3"] },
    { "id": 6, "tasks": ["3.4", "5.1", "5.2"] },
    { "id": 7, "tasks": ["3.5", "3.6", "5.3", "5.4"] },
    { "id": 8, "tasks": ["4"] },
    { "id": 9, "tasks": ["5.5", "5.6", "5.7"] },
    { "id": 10, "tasks": ["5.8", "5.9"] },
    { "id": 11, "tasks": ["6.1"] },
    { "id": 12, "tasks": ["6.2"] },
    { "id": 13, "tasks": ["7"] }
  ]
}
```
