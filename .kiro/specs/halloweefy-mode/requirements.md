# Requirements Document

## Introduction

Halloweefy is a new ambient Spookify mode that reskins any website with a Halloween aesthetic while keeping the original layout, structure, and interactivity intact. It applies a luminance-aware color palette (deep blacks, pumpkin oranges, warm bone whites), draws persistent corner cobwebs, and animates flying bats across the viewport. Unlike the Haunt and Pagefall modes, Halloweefy renders no top panel or controls bar — only the Halloween-themed overlay itself. The mode runs non-modally alongside normal browsing and clears on Esc or when the runtime switches to another mode.

## Glossary

- **Halloweefy_Mode**: The ambient Spookify mode described in this document, identified by the directory name `halloweefy`.
- **Runtime**: The shared `createSpookify` runtime in `src/core/runtime.js` that owns mode lifecycle, overlay mounting, Esc handling, and cleanup.
- **Stage**: The `<div class="stage">` element supplied by the Runtime inside a Shadow DOM host, where all mode-owned visuals are mounted.
- **Shell**: The `<section class="ambient">` container wrapping the Stage for a non-modal mode.
- **Lifetime_Signal**: The `AbortSignal` passed to `startMode` via `signal`; it is aborted when the mode is stopped for any reason.
- **Theme_Layer**: A `<style>` element or constructable stylesheet injected into the host page's `<head>` that carries all Halloween color overrides. Distinct from Shadow DOM styles.
- **Overlay_Layer**: A fixed-position, pointer-events-none canvas or SVG element inside the Stage that renders cobwebs and bats.
- **Luminance_Classifier**: The logic that reads computed background and foreground colors via `window.getComputedStyle` and classifies each element's color context as light, mid, or dark before mapping to the Halloween palette.
- **Halloween_Palette**: The specific set of approved override colors defined in Requirement 2.
- **Reduced_Motion**: The `prefers-reduced-motion: reduce` media query state, sampled once at mode start.
- **Safe_Properties**: CSS properties that Halloweefy_Mode may override: `color`, `background-color`, `border-color`, `box-shadow`, `text-shadow`, `outline`, `font-family` on headings, `cursor` on interactive elements, scrollbar pseudo-elements, and `::selection`.
- **Protected_Properties**: CSS properties that Halloweefy_Mode must never override: `display`, `position`, `float`, `grid`, `width`, `height`, `padding`, `margin`, `border-width`, `font-size`, `line-height`, `z-index` of existing elements, `outline` used as a focus ring.

## Requirements

### Requirement 1: Mode Registration and Lifecycle

**User Story:** As a Spookify user, I want to activate a Halloween reskin from the mode picker, so that I can theme any website for Halloween without leaving the page.

#### Acceptance Criteria

1. THE Halloweefy_Mode SHALL export a synchronous `startMode(context)` function as its entry point, accepting the Runtime-supplied context object.
2. THE Halloweefy_Mode SHALL declare `"modal": false` in its `mode.json`, making it an ambient mode that does not capture focus or block page interaction.
3. THE Halloweefy_Mode SHALL declare no top-panel controls bar; it must not render a `<div class="bar">` or any equivalent header element inside its own code (the Runtime's shared bar is suppressed by omitting the controls content).
4. WHEN the Lifetime_Signal is aborted, THE Halloweefy_Mode SHALL stop all animation frames, clear all timers, disconnect all observers, and remove all Theme_Layer stylesheets from the host page.
5. WHEN the user presses Escape while Halloweefy_Mode is active, THE Runtime SHALL stop the mode, which triggers Lifetime_Signal abortion and full cleanup per criterion 4.
6. IF `startMode` throws during initialization, THEN THE Runtime SHALL call `stop()` to ensure partial cleanup completes.

---

### Requirement 2: Halloween Color Palette

**User Story:** As a Spookify user, I want the page to adopt a consistent Halloween color scheme, so that the entire site feels part of the Halloween aesthetic.

#### Acceptance Criteria

1. THE Halloweefy_Mode SHALL define a Halloween_Palette containing at minimum these named tokens:
   - `--hw-bg-deep`: warm black `#161013` (darkest surface)
   - `--hw-bg-elevated`: dark charcoal `#1E1E24` (card/panel surfaces)
   - `--hw-bg-mid`: deep charcoal `#121214` (default body background)
   - `--hw-text-body`: cream `#FFF1DC` (body reading text on dark backgrounds)
   - `--hw-text-bone`: off-white bone `#E6E1D6` (secondary text, icon fills)
   - `--hw-accent-orange`: pumpkin orange `#FF7518` (headings, active borders, hover glow color)
   - `--hw-link-dark-bg`: light orange `#FF9A40` (links rendered on dark backgrounds)
   - `--hw-link-light-bg`: burnt orange `#9A3800` (links rendered on light backgrounds)
2. THE Halloweefy_Mode SHALL apply `--hw-bg-mid` as the default `background-color` override for `body` and `html`.
3. THE Halloweefy_Mode SHALL apply `--hw-text-body` as the default `color` override for `body`.
4. THE Halloweefy_Mode SHALL override heading elements `h1`, `h2`, `h3` with color `--hw-accent-orange` and a spooky display font (`Cinzel`, `Georgia`, serif fallback).
5. THE Halloweefy_Mode SHALL override `a` (anchor) `color` using `--hw-link-dark-bg` as the default link color, deferring to Requirement 3 for luminance-based per-element refinement.
6. THE Halloweefy_Mode SHALL override `::selection` to use `background-color: #FF7518` with `color: #161013` for visible Halloween-themed text selection.
7. THE Halloweefy_Mode SHALL override `body` cursor to a custom CSS cursor or a `default` cursor with no layout change.
8. THE Theme_Layer SHALL be injected into the host page `<head>` as a `<style>` element, and SHALL be removed in full when Lifetime_Signal is aborted.

---

### Requirement 3: Luminance-Aware Color Classification

**User Story:** As a Spookify user, I want the color overrides to remain readable regardless of the original site's color scheme, so that I can still use the page normally after the Halloween theme is applied.

#### Acceptance Criteria

1. WHEN Halloweefy_Mode starts, THE Luminance_Classifier SHALL sample computed background and foreground colors for a representative set of visible elements using `window.getComputedStyle`.
2. THE Luminance_Classifier SHALL compute relative luminance from each sampled RGB color using the WCAG 2.1 formula: `L = 0.2126·R + 0.7152·G + 0.0722·B` where R, G, B are linearized sRGB components.
3. THE Luminance_Classifier SHALL classify each sampled element's background luminance into one of three buckets: `light` (luminance ≥ 0.4), `mid` (0.1 ≤ luminance < 0.4), or `dark` (luminance < 0.1).
4. WHEN an element's background is classified as `light`, THE Halloweefy_Mode SHALL map its background to `--hw-bg-mid` and its foreground text to `--hw-text-body`.
5. WHEN an element's background is classified as `mid`, THE Halloweefy_Mode SHALL map its background to `--hw-bg-elevated` and its foreground text to `--hw-text-bone`.
6. WHEN an element's background is classified as `dark`, THE Halloweefy_Mode SHALL retain `--hw-bg-deep` as background and apply `--hw-text-body` as foreground text.
7. THE Luminance_Classifier SHALL cap the number of elements sampled in a single pass to 500 to prevent layout thrashing on content-heavy pages.
8. THE Luminance_Classifier SHALL batch all `getComputedStyle` reads before writing any style changes to the Theme_Layer, avoiding forced synchronous reflows.
9. THE Halloweefy_Mode SHALL NOT override Safe_Properties on `form`, `input`, `select`, `textarea`, `[role="alert"]`, `[role="status"]`, `svg[data-chart]`, or `canvas` elements in this first version.

---

### Requirement 4: Safe Property Constraint

**User Story:** As a Spookify user, I want the original site's layout and functionality to remain fully intact, so that I can continue browsing normally while the Halloween theme is active.

#### Acceptance Criteria

1. THE Halloweefy_Mode SHALL override only Safe_Properties and SHALL NOT modify any Protected_Properties on existing page elements.
2. THE Halloweefy_Mode SHALL NOT modify `display`, `position`, `float`, `grid-template`, `width`, `height`, `padding`, `margin`, or `border-width` on any page element.
3. THE Halloweefy_Mode SHALL NOT change `font-size` or `line-height` on navigation bars, buttons, or body text.
4. THE Halloweefy_Mode SHALL NOT reduce the contrast ratio of any focus indicator below 3:1 against its adjacent background, preserving keyboard accessibility.
5. THE Halloweefy_Mode SHALL NOT modify the `z-index` of any existing page element.
6. WHEN overriding `border-color`, THE Halloweefy_Mode SHALL target only `border-color` and SHALL NOT change `border-width` or `border-style`.
7. THE Halloweefy_Mode SHALL apply all overrides via the Theme_Layer stylesheet, never by mutating `element.style` directly on host-page elements.
8. WHEN Lifetime_Signal is aborted, THE Halloweefy_Mode SHALL restore the page to its pre-activation appearance by removing the Theme_Layer and reversing any direct style mutations made during setup.

---

### Requirement 5: Media Element Handling

**User Story:** As a Spookify user, I want photos and videos to remain visually clear, so that the Halloween theme does not destroy the informational value of images.

#### Acceptance Criteria

1. THE Halloweefy_Mode SHALL NOT override `background-color`, `color`, or `border-color` on `img`, `video`, `picture`, or `iframe` elements.
2. THE Halloweefy_Mode SHALL apply `filter: brightness(0.85)` to `img` and `video` elements to give a slightly dimmed, atmospheric appearance.
3. THE Halloweefy_Mode SHALL NOT apply `filter` changes to `iframe` elements.
4. WHEN Lifetime_Signal is aborted, THE Halloweefy_Mode SHALL remove the `filter` rule from the Theme_Layer alongside all other overrides.

---

### Requirement 6: SVG Icon Remapping

**User Story:** As a Spookify user, I want monochrome SVG icons to remain visible after the Halloween palette is applied, so that site navigation icons do not disappear against dark backgrounds.

#### Acceptance Criteria

1. WHEN an inline `svg` element has no `fill` or `stroke` set to a color value other than `currentColor`, black, or white, THE Halloweefy_Mode SHALL override its `color` property to `--hw-text-bone` so that `currentColor` resolves to a readable value.
2. THE Halloweefy_Mode SHALL NOT remap SVG elements that contain multiple fill colors (indicating a logo or illustration rather than a monochrome icon).
3. THE Halloweefy_Mode SHALL apply SVG icon remapping through the Theme_Layer, not by mutating SVG attributes directly.

---

### Requirement 7: Corner Cobwebs

**User Story:** As a Spookify user, I want cobwebs drawn in the corners of the viewport, so that the page gets a classic haunted-house decoration.

#### Acceptance Criteria

1. THE Halloweefy_Mode SHALL render cobwebs in all four viewport corners using SVG or Canvas 2D within the Overlay_Layer inside the Stage.
2. THE Overlay_Layer SHALL be `position: fixed; inset: 0; pointer-events: none; z-index: 999999` so it sits above page content without blocking interaction.
3. THE Halloweefy_Mode SHALL draw each cobweb within a bounding region of at most 240 × 240 px measured from its corner, so it does not cover central reading content.
4. THE Halloweefy_Mode SHALL render a subtle candlelit glow behind each cobweb using a radial gradient with an amber/orange center (`rgba(255, 140, 0, 0.12)`) fading to transparent.
5. WHERE Reduced_Motion is false, THE Halloweefy_Mode SHALL apply a slow CSS opacity pulse (period ≥ 4 s) to the cobweb layer.
6. WHERE Reduced_Motion is true, THE Halloweefy_Mode SHALL render the cobwebs at static full opacity with no animation.
7. WHEN the viewport is resized, THE Runtime SHALL stop the mode (existing behavior); no additional cobweb resize logic is required in Halloweefy_Mode.

---

### Requirement 8: Flying Bat Animations

**User Story:** As a Spookify user, I want animated bats flying across the screen, so that the page has dynamic Halloween atmosphere without requiring user interaction.

#### Acceptance Criteria

1. THE Halloweefy_Mode SHALL animate bats flying across the viewport using Canvas 2D or SVG within the Overlay_Layer.
2. THE Halloweefy_Mode SHALL cap the number of simultaneously active bats at 6.
3. WHERE Reduced_Motion is false, THE Halloweefy_Mode SHALL animate bats using `requestAnimationFrame`, cancelling the frame loop when Lifetime_Signal is aborted.
4. WHERE Reduced_Motion is true, THE Halloweefy_Mode SHALL render at most 2 bats in static positions with no movement animation.
5. THE Halloweefy_Mode SHALL draw each bat using a simple wing-flap sprite or Canvas path, pixel-art or vector, within a 40 × 20 px bounding box.
6. WHEN a bat exits the viewport boundary, THE Halloweefy_Mode SHALL respawn it at a random position on the opposite edge with a randomized trajectory, keeping bat count constant.
7. THE Halloweefy_Mode SHALL vary bat flight speed between 40 and 120 CSS pixels per second so bats do not all move in unison.
8. WHEN Lifetime_Signal is aborted, THE Halloweefy_Mode SHALL cancel all pending `requestAnimationFrame` callbacks for the bat animation loop.

---

### Requirement 9: No Top Panel UI

**User Story:** As a Spookify user, I want the Halloweefy mode to show no header or controls bar, so that the Halloween effect is purely atmospheric and unobtrusive.

#### Acceptance Criteria

1. THE Halloweefy_Mode SHALL NOT render any `<div class="bar">`, mode name label, instructions text, or Quit button inside its own code.
2. THE Halloweefy_Mode SHALL rely on the Runtime's existing Esc key listener (provided for `modal: false` modes) for clearing the mode without adding a duplicate listener.
3. THE Shell container SHALL carry an `aria-label` of `"Spookify: Halloweefy"` (set by the Runtime from `mode.json`), satisfying accessibility labeling without a visible title element.

---

### Requirement 10: Cleanup and Reversibility

**User Story:** As a Spookify user, I want all Halloween theme changes to be fully reversed when I clear the mode, so that the original site appearance is restored.

#### Acceptance Criteria

1. WHEN Lifetime_Signal is aborted, THE Halloweefy_Mode SHALL remove the Theme_Layer `<style>` element from `document.head` within the same synchronous task as the abort handler.
2. WHEN Lifetime_Signal is aborted, THE Halloweefy_Mode SHALL cancel all `requestAnimationFrame` callbacks, `setInterval` timers, and `setTimeout` timers registered during mode startup.
3. WHEN Lifetime_Signal is aborted, THE Halloweefy_Mode SHALL disconnect any `MutationObserver` or `IntersectionObserver` instances it created.
4. WHEN Lifetime_Signal is aborted, THE Halloweefy_Mode SHALL remove the Overlay_Layer from the Stage; the Runtime removes the Stage's host element, so no additional DOM cleanup of host-page elements is required.
5. THE Halloweefy_Mode SHALL NOT leave any `data-` attributes, inline styles, or class names on host-page elements after Lifetime_Signal is aborted.
6. IF the host page navigates away while Halloweefy_Mode is active, THEN THE Runtime's `pagehide` listener SHALL abort the Lifetime_Signal, triggering full cleanup per criteria 1–5.
