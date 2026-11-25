# Design Document

## Overview

This design adds `src/sites/devto/`, a hand-tuned Spookify site package for dev.to. It follows the existing package contract exactly as `docs/architecture.md` and `src/core/runtime.js` define it: a `site.json` descriptor, one or more CSS files loaded through `scripting.insertCSS`, and one script file that defines `startSite(context)` for the parts CSS cannot do (cobwebs fixed to the viewport and the inactivity end screen).

The package has two independent halves:

1. **CSS-first Haunted Look** — surfaces, borders, text, the single dark-red accent, grain/scanline/vignette texture, worn-panel texture, and the post-image static filter. Delivered entirely as stylesheet rules against anchored selectors and, where dev.to's own tokens or `!important` rules would otherwise win, a `styleOrigin: "user"` sheet. This half needs no script and survives dev.to's client-side navigation (Turbo-style content replacement) for free, because CSS re-applies to new nodes automatically.
2. **Scripted Stage ornaments** — four corner cobwebs fixed to the viewport, and the idle-triggered darkness-and-ghost sequence. Both run inside the Shadow DOM stage that `runtime.js` already creates when a package declares a script, so they cannot touch the page DOM, cannot be read by page scripts, and are torn down completely by the existing `stop()`/`pagehide` path.

No part of this design adds a new mechanism to the engine, the platform adapter, or the build. It is a content package built entirely from primitives `runtime.js`, `resolve.js`, and `scripts/lib/project.mjs` already provide and validate (`styles`, `scripts`, `styleOrigin`, `anchors`, `survey`, `matches`/`excludeMatches`, the `startSite(context)` contract of `{ stage, signal, reducedMotion, addStyles }`).

Because dev.to renders differently logged in vs. logged out, and the survey can only be done in one browser session's logged-in state, the design treats "logged in" selectors as optional anchors (`min: 0`) layered on top of selectors shared by both states (`min` ≥ 1), per Requirement 3.

## Architecture

```mermaid
flowchart TD
    subgraph Build-time
      SJ[site.json] --> V[scripts/lib/project.mjs validation]
      CSS[theme.css + static-filter.css] --> V
      JS[ornaments.js] --> V
      V --> Dist[dist/&lt;browser&gt;/themes/devto/*]
    end

    subgraph Runtime, per tab
      Popup[Popup: apply devto] --> Adapter[src/platform/extension.js]
      Adapter -->|scripting.insertCSS| Page[dev.to document]
      Adapter -->|scripting.executeScript engine bundle| Engine[src/core/runtime.js]
      Engine -->|creates| Host[spookify-layer Shadow DOM host]
      Host --> Stage[stage div]
      Engine -->|calls| StartSite[startSite(context)]
      StartSite -->|places| Cobwebs[4 corner cobwebs]
      StartSite -->|drives| Idle[Idle_Sequence: Darkness_Overlay + Ghost]
      StartSite -.binds to.-> Signal[context.signal]
    end

    Page -. CSS only, no script access .- Host
```

- **CSS half** needs no entry in the flow beyond `insertCSS`; it is pure stylesheet, so it re-applies automatically to any node dev.to inserts later (Requirement 5.7, 14.1–14.2).
- **Script half** (`ornaments.js`) runs once per `startSite(context)` call, inside the existing Shadow DOM host. It never touches `document` except to read it (for anchor geometry and for `visibilitychange`/activity listeners), consistent with Requirement 11.5 and the architecture's "page is read-only" rule.

### File layout

```
src/sites/devto/
  site.json
  NOTES.md
  theme.css          surfaces, borders, text, accent, grain/scanline/vignette, worn panels,
                      header/footer/nav, all Covered_Page_Type sections, ornament pseudo-elements
  static-filter.css   Post_Image desaturation/contrast/noise overlay (kept in its own file so
                      Requirement 8.12's anchor list stays easy to audit independently)
  ornaments.js        startSite(context): corner cobwebs + Idle_Sequence
  fixtures/           reduced, logged-out-only DOM skeletons for local reference (never shipped,
                      never containing session data — Requirement 16)
```

Two stylesheets rather than one is a convenience split, not a new mechanism: both are declared in `styles` and both are inserted/removed together by the existing adapter call (`docs/architecture.md`'s lifecycle section already removes "the same files" as one unit).

## Components and Interfaces

### `site.json`

Matches the schema `scripts/lib/project.mjs` already validates. Key shape (illustrative, final literal values go in the real file):

```json
{
  "name": "dev.to",
  "description": "A decrepit, haunted dev.to: charcoal surfaces, a dark-red accent, grain and a vignette.",
  "matches": ["https://dev.to/*"],
  "excludeMatches": [],
  "styles": ["theme.css", "static-filter.css"],
  "styleOrigin": "user",
  "scripts": ["ornaments.js"],
  "survey": { "url": "https://dev.to/", "date": "YYYY-MM-DD", "state": "logged out, light mode" },
  "anchors": [
    { "name": "colour-mode root", "selector": "html[data-user-theme], html:not([data-user-theme])", "tier": "contract", "min": 1, "note": "actual token attribute confirmed during survey; placeholder until inspect-page runs" }
  ]
}
```

`styleOrigin: "user"` is the expected default for this package (Requirement 5.5) because the look depends on overriding dev.to's own CSS custom properties, which are declared with page specificity that an `author`-origin sheet is not guaranteed to beat as the page's bundles grow. `NOTES.md` records exactly which rules forced this (Requirement 5.6).

Anchors are organized into named groups that mirror the requirements, so the survey and the build check can be cross-referenced section by section:

| Group | Tier(s) expected | `min` | Requirement |
| --- | --- | --- | --- |
| Design tokens (colour root) | `contract` | 1 | 4.5, 4.8, 6.1–6.4 |
| Shared chrome: header, nav, footer | `semantic`/`contract` | 1 | 2.1 |
| Home feed cards, sidebars, tabs | `semantic`/`structural` | 1 | 2.2 |
| Article: title, prose, code, comments, reactions, author sidebar | `semantic`/`structural` | 1 | 2.3 |
| Tag / profile / organization pages | `structural` | 1 | 2.4 |
| Search / listings / podcasts / videos | `structural` | 1 | 2.5 |
| Reading list / dashboard / settings / notifications (logged-in only) | `structural` | 0 | 2.6, 3.3, 3.5 |
| Editor, sign-in/sign-up | `structural`/`semantic` | 0 or 1 | 2.7 |
| Logged-in-only header bits: notification bell, profile menu, create-post entry | `semantic`/`fragile` | 0 | 3.2, 3.5 |
| Post_Image (feed cover, article cover) | `semantic`/`structural` | 1 | 4.8, 8.12 |
| Accent-colour carriers (active tab, notification dot) | `contract`/`semantic` | 1 | 4.8 |

Anchors found only in the Logged_In_State get `min: 0` (Requirement 3.5); anchors present in both states get `min` ≥ 1 (Requirement 3.6). `fragile` anchors (expected for a few dev.to-specific badge/menu classes) each carry a `note`.

### `theme.css`

Organized in sections matching the requirement groups above, in cascade-safe order:

1. **Token overrides** (`:root`/`html[data-user-theme]` or whatever dev.to's survey reveals) — colours for surface, border, text, accent, per Requirement 4.5 ("override tokens in preference to restyling individual elements").
2. **Shared chrome** — header, nav, footer, page background, base typography (Requirement 2.1, 2.8).
3. **Per-page-type sections** — one block per Covered_Page_Type, each scoped by the structural container of that page (Requirement 2.2–2.7).
4. **Texture layer** — grain, scanline, and vignette, applied via pseudo-elements on a small number of large structural anchors (page wrapper, main content column) rather than many small elements, to keep the effect consistent and the anchor list short (Requirement 6.5).
5. **Worn-panel texture** — a second, lighter pseudo-element treatment on card/panel anchors (Requirement 6.6).
6. **Ornament pseudo-elements** — `::before`/`::after` ritual marks on header, feed cards, article, footer anchors (Requirement 7.1–7.2). These are plain decorative pseudo-elements with empty `content: ""` (never text, Requirement 9.4) drawn with CSS gradients/borders or a `data:` SVG background (Requirement 9.7), sized and positioned so they cannot overlap a focusable or clickable descendant (Requirement 7.9) and are `pointer-events: none` plus effectively hidden from assistive tech because generated content carries no accessible text (Requirement 7.8).
7. **Contrast-safety overrides** — explicit text/link/code/focus-ring colours tuned against the new surface colours, including a `:focus-visible` outline-colour rule, verified per Colour_Mode (Requirement 6.7–6.11, 6.14).
8. **Reduced-motion guard** — `@media (prefers-reduced-motion: reduce)` block disabling any CSS transition/animation the theme itself defines (grain flicker if done in CSS, any hover transition added) (Requirement 11.6).
9. **Print guard** — `@media print { }` block that either is empty or explicitly resets any themed property, keeping print styles unchanged (Requirement 12.7); combined with the stage's own `display: none` under print (see `ornaments.js`) this satisfies Requirement 12.8.

All selectors used here are declared in `anchors`. No selector targets visible text (Requirement 4.4). Token overrides are the first and preferred tool per element group; direct element rules are used only where dev.to has no applicable token (recorded per group in `NOTES.md`, Requirement 4.7).

### `static-filter.css`

Implements the Static_Filter (Requirement 8) as a self-contained block:

```css
.devto-post-image-anchor {               /* actual anchor selector from survey */
  filter: grayscale(0.85) contrast(1.15);
}
.devto-post-image-anchor::after {        /* noise overlay, pointer-events: none */
  content: "";
  position: absolute; inset: 0;
  background-image: var(--spookify-noise, none);  /* data: SVG, set only if CSP allows */
  mix-blend-mode: overlay;
  pointer-events: none;
}
```

- The overlay never changes `src`/`srcset`/`alt` (Requirement 8.6) and never changes the image's box size or the surrounding layout (Requirement 8.7) — it is a filter plus an absolutely positioned sibling-layer pseudo-element inside a `position: relative` wrapper that already exists (the card/figure anchor), not a change to the `<img>` itself.
2. If the survey's CSP check finds `img-src` blocks `data:`, the noise background is omitted and the pseudo-element overlay relies on a CSS-only noise approximation (repeating gradient dither) instead (Requirement 8.5).
- Any flicker is implemented as a CSS animation on `opacity` capped at ≤3 cycles/second, disabled entirely under `prefers-reduced-motion: reduce` via the same guard block as `theme.css` (Requirement 8.9–8.10).
- Clearing the package removes this stylesheet with `removeCSS`, which is the entire mechanism for Requirement 8.11 — no JS state to roll back.

### `ornaments.js` — `startSite(context)`

```js
function startSite({ stage, signal, reducedMotion, addStyles }) {
  addStyles(STAGE_CSS);              // cobweb + darkness + ghost rules, scoped to the stage
  const cobwebs = mountCobwebs(stage, signal);
  const idle = createIdleSequence({ stage, signal, reducedMotion });
  idle.arm();
}
```

Two independent sub-components, both bound only to `context.signal` (Requirement 10.19, 11.2) and both reading the page only through `getBoundingClientRect`/event listeners, never writing to it (Requirement 11.5):

**Cobwebs** (Requirement 7.3–7.12, 14.3)
- Four fixed-position elements appended to `stage` once, each `aria-hidden="true"`, `pointer-events: none`, drawn as inline SVG strands via a `<svg>` string or CSS `background-image: url("data:image/svg+xml,...")` with no remote reference.
- Pure `position: fixed` CSS inside the stage keeps them pinned to viewport corners through resize and through client-side navigation — no `ResizeObserver` needed for the cobwebs themselves, since they aren't anchored to page geometry, only to the viewport (Requirement 7.12, 14.3).
- Capped at 4 elements, well inside the shared 40-ornament/200-sample budget (Requirement 7.11).
- Sized at build time to ≤20% viewport width/height via `max-width`/`max-height` in `vmin` units (Requirement 7.5).

**Idle_Sequence** (Requirement 10)
- A small state machine: `idle` → (10s no activity) → `creeping` → (Creep_Duration elapses) → `ghost-risen` → (any activity) → `idle` (reset).
- `Idle_Threshold = 10_000` ms and `CREEP_DURATION_MS` are declared as named constants at the top of the file, per Requirement 10.3's "defined as a constant in the package script".
- Listens for `scroll`, `click`, `pointermove`, `keydown`, `touchstart` on `window`, all bound to `signal`, all passive (Requirement 10.8, 10.19).
- `document.addEventListener('visibilitychange', ...)` pauses the timer when `document.hidden` and resets the sequence on return to visible (Requirement 10.15–10.16); this is a read of document state, not a mutation, so it stays inside the "read-only page" rule.
- Darkness_Overlay and Ghost are plain `div`/`svg` elements in `stage`, `aria-hidden`, never `tabindex`-ed, `pointer-events: none` (Requirement 10.9–10.11).
- Darkness_Overlay is implemented as four edge gradients (or one `radial-gradient` mask) whose size animates from 0 to final extent via a CSS custom property driven by `requestAnimationFrame`, so the center 50% of the viewport never exceeds 50% darkness and the outer 25% keeps the rest of the page at ≥4.5:1 contrast by construction — the overlay's own max opacity at full extent is chosen so that, combined with the page's text colours, contrast at the inner boundary still clears 4.5:1 (checked live, recorded in `NOTES.md`) (Requirement 10.12).
- Any animation frame loop is cancelled via `cancelAnimationFrame` registered as an abort listener on `signal`, and also naturally stops because the whole stage element is removed on `stop()` (Requirement 10.20, 11.3).
- Under `reducedMotion`, the creep is a single opacity transition (not a position/extent animation) and the Ghost renders directly in its final risen position with no animation (Requirement 10.17, 11.8). The module keeps a live `matchMedia('(prefers-reduced-motion: reduce)')` listener (bound to `signal`) so a mid-session preference change affects the next sequence (Requirement 10.18).
- A `print` media check: the stage's base CSS already available from `runtime.js` is `position: fixed`, which is excluded from print by adding `@media print { :host { display: none } }` to the `addStyles` call, satisfying Requirement 12.8.
- Flash rate for any opacity animation is capped at ≤3 Hz by construction (Requirement 10.21).
- Because the engine's own `stop()` already calls `lifetime.abort()` and removes the host element (`src/core/runtime.js`), clearing mid-sequence leaves no residual darkening — the overlay element is destroyed with the host (Requirement 13.8). No extra teardown code is needed beyond what `signal`'s abort listener cancels (timers/rAF), which this design still registers defensively in case of a non-`stop()` code path.

Client-side navigation (Requirement 14): because `startSite` runs once per `start()` call and the engine does not restart on same-document navigation, the cobwebs and the idle timer simply persist — nothing in this script needs to detect route changes. The script's activity listeners already treat any `click`/`pointermove` that precedes a Turbo-style navigation as `User_Activity`, which satisfies 14.3's "treat navigation as activity" in the common case; `NOTES.md` records this as the mechanism (not a dedicated navigation listener) and notes it as the one aspect to double check live, since a navigation with no preceding pointer/key event is a gap.

## Data Models

This package carries no runtime data model of its own — no persisted state, no messages, no schema beyond what `site.json` already defines. The only "data" are:

- **`site.json` descriptor** — shape fixed by `scripts/lib/project.mjs` (`matches`, `excludeMatches`, `styles`, `styleOrigin`, `scripts`, `survey`, `anchors`), already covered above.
- **In-memory Idle_Sequence state** — an enum `idle | creeping | risen`, a `setTimeout` handle, and a `requestAnimationFrame` handle, held in closures inside `ornaments.js`. Not persisted, not exposed, discarded when the stage is torn down.
- **`NOTES.md`** — free-form survey record, structured per the requirements (surveyed URLs/date, tokens, hooks, CSP findings, navigation behaviour, Shadow DOM findings, page states checked, verification log entries for the Idle_Sequence, activity reset, reduced motion, logged-in/out coverage, tab-hidden/navigation/clear-during-sequence, and visible-text-match evidence — Requirement 17.2, 17.9–17.14).

No database, API, or serialization format is introduced, so there is nothing to round-trip and no parser/serializer whose correctness would be meaningfully exercised by property-based testing.

## Error Handling

| Failure | Handling |
| --- | --- |
| An anchor's selector matches nothing on the live page | CSS rules simply apply to zero elements; no error. Ornament placement code in `ornaments.js` checks `querySelector`/`getBoundingClientRect` results and skips silently when an anchor is absent (Requirement 7.10). |
| `startSite` throws during setup (e.g. unexpected DOM shape) | Already handled by `runtime.js`: `start()` catches, calls `stop()`, and removes the inserted styles, leaving no partial state (Requirement 13.6, existing engine behaviour, not new code). |
| `scripting.insertCSS` partially fails (e.g. restricted page) | Out of scope for this package; identical to every other package and already exercised by `test:extension`. |
| CSP blocks a `data:` URL used for noise or SVG art | Design avoids depending on this at all: cobwebs and ghost are drawn with inline SVG markup created via `createElementNS`/`innerHTML`-free DOM construction inside the Shadow DOM stage (not a page-level `url()`), so they are not subject to the page's `img-src`. The Static_Filter's `data:` noise background is the only page-CSP-sensitive asset, and it has an explicit CSS-only fallback (no `data:` URL) if the survey finds `img-src` blocks it (Requirement 8.5). |
| Idle_Sequence timer fires after `signal` already aborted (race during teardown) | All `setTimeout`/`requestAnimationFrame` callbacks check `signal.aborted` before touching the stage, and the abort listener itself clears pending handles, so a late callback is a no-op. |
| Reduced-motion preference changes mid-sequence | `matchMedia` change listener updates a local flag read by the next sequence transition; an in-flight animation is not interrupted mid-frame, only the *next* sequence invocation honors the new preference (matches Requirement 10.18's "next Idle_Sequence" wording). |
| Logged-in-only anchor missing because the maintainer surveyed logged-out only | `min: 0` on those anchors means the build does not fail; `NOTES.md` lists the state as not checked (Requirement 3.8, 17.6). |
| A full page load happens while the package is active | Already handled by the engine (`pagehide` → `stop()`) and the platform adapter; the user must reapply from the Popup. `NOTES.md` states this explicitly (Requirement 14.5). |

## Testing Strategy

**Why property-based testing does not apply**: this package is CSS plus a small amount of DOM-reading, timer-driven script targeting one specific real website's rendered markup. There is no pure function with a meaningful "for all inputs" space here — the "input" is dev.to's actual DOM and CSS, a fixed object to survey and hand-match, not a value space to generate. The closest thing to transformable data, the `Idle_Sequence` state machine, has a small, fully enumerable state space (3 states × a handful of transition triggers) better covered by direct example-based tests of each transition than by randomized generation. This falls under "UI rendering and layout" and "configuration validation" (`site.json` schema, already enforced by `scripts/lib/project.mjs`), both excluded from PBT per the design guidance. Correctness is instead established by the build's existing static validation, targeted unit tests of the Idle_Sequence transitions, and live verification against the real dev.to page and the real extension — because "does this look and read correctly against dev.to's actual markup" is not something a generated input space can stand in for.

The strategy is unit tests for the one piece of nontrivial logic, plus the project's existing layered verification for everything else.

**Unit tests** (Node's built-in `node:test`, matching `tests/runtime.test.mjs`'s style — no new dependency):

- `ornaments.js`'s Idle_Sequence state machine, tested with a fake clock/fake `requestAnimationFrame` (hand-rolled, consistent with the project's "dependency-free" rule):
  - Starting the timer and letting it reach the threshold transitions to `creeping`, then to `risen` after `CREEP_DURATION_MS`.
  - Any of `scroll`/`click`/`pointermove`/`keydown`/`touchstart`, fired at each of `idle` (pre-threshold), `creeping`, and `risen`, cancels the sequence and restarts the timer from zero.
  - `visibilitychange` to hidden pauses the timer; back to visible resets and restarts it.
  - Calling the returned teardown (simulating `signal` abort) clears every pending timer/rAF handle.
  - Under `reducedMotion: true`, the sequence reaches `risen` without issuing an extent-changing animation frame (asserted by not calling the "creep" animator function, only the instant-opacity path).
- A focused test that the module's exported constants (`IDLE_THRESHOLD_MS`, `CREEP_DURATION_MS`) are top-level named constants, not inline magic numbers, to lock in Requirement 10.3's wording as a structural check (simple source-text assertion, similar to how `project.mjs`'s own validators work).
- Cobweb mounting: given a fake `stage` element and `signal`, exactly 4 elements are appended, each `aria-hidden="true"`, no inline text content, `pointer-events: none` in its style.

These unit tests exercise `ornaments.js` directly via `node:vm`, the same technique `tests/runtime.test.mjs` already uses to load `src/core/runtime.js` without a browser — no new test infrastructure.

**Existing project-level checks, run as-is, no new tooling**:

- `npm run verify` — validates `site.json`, `anchors`, `styleOrigin`, the "only declared files" rule, the no-`@import`/no-remote-`url()` rule, and that `ornaments.js` defines `startSite`. Also runs the new unit tests above.
- `npm run test:browsers` — the fixture page exercises `theme.css`/`static-filter.css`/`ornaments.js` in Chromium, Edge, and Firefox via the shared engine.
- `npm run test:extension` — a real extension load in Playwright Chromium applies and clears the devto package, proving `insertCSS`/`removeCSS` and `styleOrigin: "user"` precedence against a real page CSP (using a local fixture standing in for dev.to's CSP shape; the real dev.to CSP is checked live, not in this automated run).

**Manual / live verification** (per the `inspect-page` and `add-site-theme` skills, required by Requirement 17 before this feature is considered done, not part of this design document's code):

- Survey dev.to logged out, and logged in where a session is available, recording tokens, hooks, CSP, navigation behaviour, and Shadow DOM findings in `NOTES.md`.
- Walk every Covered_Page_Type reachable in each state, at 375px and 1280px, checking background/text/link colour, contrast ratios (6.7–6.11), and that the editor and header controls remain usable.
- Exercise the Idle_Sequence end to end (idle → creep → ghost), each of the five activity types at each stage, tab-hidden pause/resume, reduced-motion on and off, and clearing mid-sequence — all logged in `NOTES.md`'s verification log with date, browser, and page state, per Requirement 17.9–17.13.
- Confirm visible text before and after application is identical (Requirement 9.6, 17.14), and confirm clearing restores the DOM and sampled computed styles exactly (Requirement 13.3).
- Record, in `NOTES.md` and the final report, every Covered_Page_Type, state, or browser path not actually exercised (Requirement 17.5–17.6, 17.15), per the workspace rule against inferring three-browser success from matching build files alone.
