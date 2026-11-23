# Design Document

## Overview

Halloweefy is a non-modal ambient Spookify mode that reskins any page with a Halloween palette, draws corner cobwebs, and flies bats across the viewport — all without touching layout, focus, or interactivity. It follows the same structural pattern as the existing Haunt mode: a single `startMode(context)` entry point, a fixed-position Shadow DOM overlay for graphics, and full cleanup driven by the runtime-supplied `AbortSignal`.

What distinguishes Halloweefy from Haunt is a second rendering surface: a **Theme Layer** stylesheet injected directly into the host page's `<head>`. The Theme Layer overrides only cosmetic CSS properties (color, background-color, border-color, filter) derived from a luminance-aware classification of existing computed styles. Everything in the Theme Layer is undone by removing the single `<style>` element when the signal aborts.

The design is split into four concerns that can be developed independently:

1. **Theme Layer** — palette definition, luminance classification, stylesheet injection/removal.
2. **Overlay Layer** — fixed-position Shadow DOM canvas for cobwebs and bat animation.
3. **Bat animation loop** — rAF-driven motion model, spawn/respawn, reduced-motion handling.
4. **Cobweb renderer** — SVG path drawing in Canvas 2D, corner placement, candlelit glow.

---

## Architecture

```mermaid
flowchart TD
    Runtime["Runtime (runtime.js)"] -->|"start(id)"| Mode["startMode(context)\nsrc/modes/halloweefy/index.js"]
    Mode --> TL["buildThemeLayer(signal)\ntheme.js"]
    Mode --> OL["startOverlay(stage, signal, reducedMotion)\noverlay.js"]
    TL --> Classify["classifyElements()\nluminance.js"]
    TL --> StyleEl["<style> in document.head"]
    OL --> Cobwebs["drawCobwebs(ctx)\noverlay.js"]
    OL --> BatLoop["animateBats(ctx, signal, reducedMotion)\noverlay.js"]
    Runtime -->|AbortSignal abort| TL
    Runtime -->|AbortSignal abort| OL
```

The mode directory is `src/modes/halloweefy/` and contains:

| File | Responsibility |
|---|---|
| `mode.json` | Mode metadata (`modal: false`, order, sigil, controls) |
| `index.js` | Entry point — `startMode(context)`, wires theme + overlay |
| `theme.js` | Palette tokens, CSS rule assembly, `<style>` inject/remove |
| `luminance.js` | WCAG relative luminance, 3-bucket classifier, batched DOM reads |
| `overlay.js` | Canvas setup, cobweb drawing, bat animation loop |

The build concatenates scripts in the order declared in `mode.json` (`scripts` array), so definitions are available globally within the mode's function scope without ES module imports.

---

## Components and Interfaces

### mode.json

```json
{
  "name": "Halloweefy",
  "description": "Every site deserves a haunting. Pumpkins, bats, and cobwebs included.",
  "category": "Atmosphere",
  "sigil": "🎃",
  "controls": "Keep browsing · Esc clears the Halloween theme",
  "modal": false,
  "order": 15,
  "scripts": ["luminance.js", "theme.js", "overlay.js", "index.js"]
}
```

`modal: false` means the runtime creates an `<section class="ambient">` shell, registers the Esc key listener (via `signal`), and does not render a top bar or Quit button unless the mode adds them. Halloweefy adds neither.

### index.js — Entry Point

```js
function startMode({ stage, signal, reducedMotion, addStyles }) {
  buildThemeLayer(signal);
  startOverlay(stage, signal, reducedMotion);
}
```

`addStyles` is not used because Halloweefy needs to inject its stylesheet into the **host page's `<head>`**, not the Shadow DOM. The Shadow DOM stylesheet path (`addStyles`) only affects elements inside the shadow root; page-wide color overrides require a `<style>` in `document.head`.

### theme.js — Theme Layer

**Public interface:**
```js
function buildThemeLayer(signal) → void
```

Responsibilities:
1. Define the full CSS rule string using `HALLOWEEN_PALETTE` token values.
2. Create a `<style>` element, set `textContent`, append to `document.head`.
3. Run `classifyElements()` and append per-element override rules to the same `<style>`.
4. Register an abort listener on `signal` that calls `styleEl.remove()`.

The `<style>` element carries a `data-spookify="halloweefy"` attribute so it can be found and removed independently if needed during cleanup verification.

### luminance.js — Luminance Classifier

**Public interface:**
```js
function classifyElements() → Array<{ selector: string, bucket: 'light'|'mid'|'dark' }>
```

Returns an array of CSS selector/bucket pairs ready for the theme builder to convert into override rules. The classifier never writes styles; it only reads.

### overlay.js — Canvas Overlay

**Public interfaces:**
```js
function startOverlay(stage, signal, reducedMotion) → void
function drawCobwebs(ctx, width, height) → void   // pure, called once
function animateBats(ctx, width, height, signal, reducedMotion) → void
```

`startOverlay` creates the canvas, sizes it, calls `drawCobwebs` once, then calls `animateBats` for the ongoing loop.

---

## Data Models

### Halloween Palette Tokens

```js
const HALLOWEEN_PALETTE = {
  bgDeep:       '#161013',
  bgElevated:   '#1E1E24',
  bgMid:        '#121214',
  textBody:     '#FFF1DC',
  textBone:     '#E6E1D6',
  accentOrange: '#FF7518',
  linkDarkBg:   '#FF9A40',
  linkLightBg:  '#9A3800',
};
```

These values are literal constants embedded in the CSS rule string. No runtime variable substitution is needed.

### Luminance Bucket

```
LuminanceBucket = 'light' | 'mid' | 'dark'
```

Mapping from bucket to palette overrides:

| Bucket | Condition | Background override | Text override |
|---|---|---|---|
| `light` | L ≥ 0.4 | `bgMid` (#121214) | `textBody` (#FFF1DC) |
| `mid` | 0.1 ≤ L < 0.4 | `bgElevated` (#1E1E24) | `textBone` (#E6E1D6) |
| `dark` | L < 0.1 | `bgDeep` (#161013) | `textBody` (#FFF1DC) |

### Element Sample Record

```
SampleRecord = {
  element:    Element,         // DOM reference (read phase only)
  bgR, bgG, bgB: number,      // parsed integer RGB components of computed background-color
  fgR, fgG, fgB: number,      // parsed integer RGB components of computed color
  luminance:  number,          // 0–1 relative luminance of background
  bucket:     LuminanceBucket,
}
```

Records are created in the read pass and immediately consumed to build the CSS string. They are not stored after `buildThemeLayer` returns.

### Bat State

```
Bat = {
  x:     number,   // current CSS-pixel X position (center)
  y:     number,   // current CSS-pixel Y position (center)
  vx:    number,   // pixels/second, range ±[40,120]
  vy:    number,   // pixels/second, range ±[20,60]
  phase: number,   // wing-flap phase (radians), advances with time
  size:  number,   // scale factor, 0.7–1.3 for variety
}
```

Up to 6 `Bat` objects live in an array for the duration of the mode. On spawn/respawn each field is independently randomized within documented bounds.

---

## Algorithms

### WCAG Relative Luminance

Given an integer RGB triple `(r, g, b)` in [0, 255]:

```
linearize(c) = c/255 ≤ 0.04045
                 ? c/255 / 12.92
                 : ((c/255 + 0.055) / 1.055) ^ 2.4

L = 0.2126·linearize(r) + 0.7152·linearize(g) + 0.0722·linearize(b)
```

This is the exact WCAG 2.1 formula. The result is a float in [0, 1].

### Luminance Classification and Batched DOM Read

The classifier operates in two strict phases to avoid forced synchronous reflows:

**Phase 1 — Read** (no style writes):
1. Query `document.querySelectorAll('*')`, skip excluded tags (`form`, `input`, `select`, `textarea`, `[role="alert"]`, `[role="status"]`, `svg[data-chart]`, `canvas`, `img`, `video`, `picture`, `iframe`), skip hidden elements (`visibility !== 'visible'`, `opacity === 0`, `display === 'none'`).
2. Cap iteration at 500 elements.
3. For each kept element, call `window.getComputedStyle(element)` and read `background-color` and `color` as strings. Parse the `rgb(r, g, b)` values out with a simple integer regex.
4. Compute luminance and bucket. Record `{ element, bucket }` in the sample array.

**Phase 2 — Build CSS** (no DOM reads):
1. Iterate the sample array and emit scoped CSS rules using a data attribute selector.
2. Assign a unique `data-hw-id` attribute to each sampled element. This attribute is the only direct mutation of host-page elements; it carries no layout impact.
3. Write all rules into one CSS rule string.
4. Set the `<style>` element's `textContent` to the full string in a single assignment.

**Cleanup:** The abort handler removes the `<style>` element and strips all `data-hw-id` attributes from sampled elements by querying `[data-hw-id]` and removing the attribute from each. This satisfies Requirement 10.5 (no data attributes left on host-page elements after abort).

### Cobweb Path Construction

Each corner gets a triangular cobweb within a 240×240 px bounding box. The web is drawn using Canvas 2D:

1. Draw 5–7 radial "spoke" lines from the corner origin outward at angles fanning across the 90° quadrant.
2. Draw concentric arc segments connecting the spokes at increasing distances (every ~32 px): `ctx.arc` on a path connecting adjacent spokes produces the web ring effect.
3. Stroke in `rgba(220, 220, 200, 0.55)` with `lineWidth: 0.8` for a delicate look.
4. Before drawing each cobweb, fill a radial gradient centered at the corner (`rgba(255, 140, 0, 0.12)` → transparent, radius 180 px) for the candlelit glow.

The cobweb canvas is drawn once synchronously in `startOverlay` and never redrawn (corners are static). The opacity-pulse animation is applied via CSS on the canvas element itself:

```js
// injected into shadow DOM via addStyles:
'@media (prefers-reduced-motion: no-preference) { .hw-overlay { animation: hw-pulse 5s ease-in-out infinite alternate; } }'
'@keyframes hw-pulse { from { opacity: 0.75; } to { opacity: 1; } }'
```

Since this targets the Shadow DOM canvas (`addStyles`), it does not affect the host page.

### Bat Motion Model

Each bat moves at constant velocity `(vx, vy)` in CSS pixels/second. `vy` provides gentle drift to avoid monotonous horizontal flight. When a bat exits the viewport (checked each frame), it is respawned on the opposite edge:

- Exited left → spawn at `x = width + 20`, same `y` randomized
- Exited right → spawn at `x = -20`, same `y` randomized
- Exited top → spawn at `y = height + 20`, same `x` randomized
- Exited bottom → spawn at `y = -20`, same `x` randomized

Velocity on respawn is re-randomized in [40, 120] px/s for `|vx|` with sign chosen to move toward the viewport interior.

**Wing flap:** Each bat has a `phase` counter incremented by `dt * 8` (radians/second, ~1.3 flaps/second). The wing draw splits into two triangular bezier wings:
- Left wing tip Y offset = `Math.sin(phase) * 8`
- Right wing tip Y offset = `Math.sin(phase + Math.PI) * 8` (opposite phase for symmetry)
- Body is a small rounded rectangle 8×5 px.
- Total bounding box: 40×20 px.

**Reduced motion:** When `reducedMotion` is true, spawn 2 bats at fixed positions (20% and 75% across the viewport horizontally, 15% from the top), draw them once with wings half-folded, and skip the rAF loop entirely.

### Theme Layer CSS Rule Assembly

The full CSS injected into `document.head` is assembled as a concatenated string in one shot:

```
1. CSS custom property declarations on :root (all 8 palette tokens as var(--hw-*) variables)
2. Base overrides: html, body background/color
3. Heading overrides: h1, h2, h3 color + font-family
4. Anchor overrides: a color (default dark-bg link color)
5. ::selection override
6. Media filter: img, video { filter: brightness(0.85) }
7. SVG icon override: svg:not([data-hw-chart]) (currentColor remap to textBone)
8. Per-element scoped rules from luminance classifier ([data-hw-id="N"] { ... })
```

All rules use a specificity that beats the page's own CSS but stays below `!important` rules (to avoid breaking overrides the page author explicitly forced). The base rules use a single-class specificity level by targeting element selectors; per-element rules use the attribute selector `[data-hw-id]` which has the same specificity class.

---

## Error Handling

| Scenario | Response |
|---|---|
| `getComputedStyle` returns `rgba(0,0,0,0)` (transparent background) | Treat as dark bucket; inherit from parent context |
| `rgb()` parse fails on exotic color syntax | Skip element; do not emit a rule for it |
| Canvas 2D context unavailable | Log a console warning, skip overlay; Theme Layer still runs |
| `document.head` is null (unusual sandboxed context) | Catch the append error; mode degrades to overlay-only |
| `startMode` throws after partial setup | The runtime calls `stop()`, which aborts the signal; abort listeners clean up Theme Layer and cancel rAF |
| Element removed from DOM between read and write phase | The `data-hw-id` attribute write is a no-op on a detached element; the CSS rule emitted is harmless |

---

## Testing Strategy

### Unit Tests

Unit tests (Node.js, no browser) cover:

- `linearizeSRGB(c)` — correct output for `c = 0`, `c = 10`, `c = 128`, `c = 255`, and the piecewise boundary `c ≈ 10` (0.04045 threshold)
- `relativeLuminance(r, g, b)` — white `(255,255,255)` → 1.0, black `(0,0,0)` → 0.0, mid-grey `(128,128,128)` → ~0.216
- `classifyLuminance(L)` — boundary values at exactly 0.4 and 0.1 land in the correct bucket
- `parseCSSColor('rgb(255, 128, 0)')` — correct integer extraction
- `parseCSSColor('rgba(0,0,0,0)')` — transparent → returns null or sentinel
- Bat respawn logic — exits on each of the four edges produces an interior spawn position
- Cobweb spoke angle distribution — 7 spokes within the correct 90° quadrant for each corner

### Property-Based Tests

Property tests use [fast-check](https://github.com/dubzzz/fast-check) (the project's existing test dependency; if not present, it is a dev-only addition) with a minimum of 100 iterations per property. Each test is tagged with the feature name and property number.

### Integration / Smoke Tests

The existing `npm run test:browsers` browser smoke tests automatically exercise mode launch and clear for every mode including Halloweefy, verifying that the runtime lifecycle (start → Esc → cleanup) works in Chromium, Edge, and Firefox. No additional browser test file is needed for Halloweefy beyond confirming:

1. The mode appears in the mode picker.
2. Activating it does not throw.
3. Clearing it removes the Theme Layer `<style>` element.

These are covered by the existing `tests/browser/modes.spec.mjs` fixture.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Relative luminance is bounded

*For any* integer RGB triple (r, g, b) where each component is in [0, 255], `relativeLuminance(r, g, b)` must return a value in the closed interval [0.0, 1.0].

**Validates: Requirements 3.2**

---

### Property 2: Luminance classification is total and exhaustive

*For any* floating-point luminance value L in [0.0, 1.0], `classifyLuminance(L)` must return exactly one of the strings `'light'`, `'mid'`, or `'dark'` — never `null`, `undefined`, or any other value.

**Validates: Requirements 3.3**

---

### Property 3: Luminance bucket determines palette assignment correctly

*For any* luminance value L in [0.0, 1.0], classifying L and then looking up the resulting bucket in the palette mapping must yield the correct background and text token: `light` → (`bgMid`, `textBody`); `mid` → (`bgElevated`, `textBone`); `dark` → (`bgDeep`, `textBody`). No luminance value may map to a palette combination not listed in this table.

**Validates: Requirements 3.3, 3.4, 3.5, 3.6**

---

### Property 4: Element sample count is capped at 500

*For any* DOM element list of arbitrary length N, `classifyElements()` must return an array of length at most 500, regardless of how many elements are present in the document.

**Validates: Requirements 3.7**

---

### Property 5: Theme Layer contains no Protected_Properties

*For any* set of page elements passed through the theme builder, the CSS string produced by `buildThemeLayer` must not contain any rules that set `display`, `position`, `float`, `grid-template`, `width`, `height`, `padding`, `margin`, `border-width`, `font-size`, `line-height`, or `z-index` on any element.

**Validates: Requirements 4.1, 4.2, 4.3, 4.5, 4.6**

---

### Property 6: Media elements receive only the allowed filter — no color overrides

*For any* generated Theme Layer CSS string, `img` and `video` selectors must appear only paired with `filter: brightness(0.85)`, and must not appear in any rule that sets `background-color`, `color`, or `border-color`. `iframe` elements must not appear in any filter rule.

**Validates: Requirements 5.1, 5.2, 5.3**

---

### Property 7: Monochrome SVGs are remapped; multi-color SVGs are not

*For any* inline SVG element, if it is classified as monochrome (no fill or stroke set to a value other than `currentColor`, black, or white), then the generated CSS must include a `color` override for that element. If the SVG is classified as multi-color (contains multiple distinct fill or stroke color values), then the generated CSS must not include any color override for that element.

**Validates: Requirements 6.1, 6.2**

---

### Property 8: Bat count never exceeds the cap

*For any* initial configuration and any number of simulated animation frames, the number of simultaneously active `Bat` objects must never exceed 6.

**Validates: Requirements 8.2**

---

### Property 9: Bat respawn lands on the opposite edge

*For any* viewport dimensions (width, height) and any bat position (x, y) that is outside the viewport rectangle, `respawnBat(bat, width, height)` must return a new position that lies on the edge opposite to the side the bat exited from, with its velocity directed toward the viewport interior.

**Validates: Requirements 8.6**

---

### Property 10: Bat speed is within the declared range

*For any* newly spawned or respawned bat, the absolute value of its horizontal velocity component `|vx|` must be in the closed interval [40, 120] CSS pixels/second.

**Validates: Requirements 8.7**

---

### Property 11: Full cleanup after signal abort leaves no traces

*For any* sequence of `startMode(context)` followed by `signal.abort()`, the following must all hold simultaneously: (a) `document.head` contains no `<style>` element with `data-spookify="halloweefy"`; (b) no element in `document.querySelectorAll('[data-hw-id]')` exists; (c) no pending `requestAnimationFrame` callback scheduled by the mode is still active.

**Validates: Requirements 1.4, 4.8, 10.1, 10.2, 10.5**
