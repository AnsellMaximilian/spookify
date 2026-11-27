# Design Document

## Overview

This design adds `src/sites/devto/`, a hand-tuned Spookify site package for dev.to. It follows the existing package contract exactly as `docs/architecture.md` and `src/core/runtime.js` define it: a `site.json` descriptor, one or more CSS files loaded through `scripting.insertCSS`, and script files that together define `startSite(context)` for the parts CSS cannot do (cobwebs fixed to the viewport and the inactivity end screen). One of those script files, `jumpscare-images.js`, is generated from the three source images in `assets/devto/jumpscare/` (see "Jumpscare image delivery").

The package has two independent halves:

1. **CSS-first Haunted Look** — surfaces, borders, text, the single dark-red accent, grain/scanline/vignette texture, worn-panel texture, and the post-image static filter. Delivered entirely as stylesheet rules against anchored selectors and, where dev.to's own tokens or `!important` rules would otherwise win, a `styleOrigin: "user"` sheet. This half needs no script and survives dev.to's client-side navigation (Turbo-style content replacement) for free, because CSS re-applies to new nodes automatically.
2. **Scripted Stage ornaments** — four corner cobwebs fixed to the viewport, and the idle-triggered sequence: after 5 seconds without activity, darkness creeps in from the edges to a 40% depth, then the Ghost appears in three Jumpscare_Stages (lurking, reaching, jumpscare) drawn from three local images. Both run inside the Shadow DOM stage that `runtime.js` already creates when a package declares a script, so they cannot touch the page DOM, cannot be read by page scripts, and are torn down completely by the existing `stop()`/`pagehide` path.

No part of this design adds a new mechanism to the engine, the platform adapter, `scripts/lib/project.mjs`, or `scripts/build.mjs`. The only new tooling is a standalone generator script plus a freshness check, run by `npm run verify` and `npm test`, for the embedded image data. The package is otherwise built entirely from primitives `runtime.js`, `resolve.js`, and `scripts/lib/project.mjs` already provide and validate (`styles`, `scripts`, `styleOrigin`, `anchors`, `survey`, `matches`/`excludeMatches`, the `startSite(context)` contract of `{ stage, signal, reducedMotion, addStyles }`).

Because dev.to renders differently logged in vs. logged out, and the survey can only be done in one browser session's logged-in state, the design treats "logged in" selectors as optional anchors (`min: 0`) layered on top of selectors shared by both states (`min` ≥ 1), per Requirement 3.

## Architecture

```mermaid
flowchart TD
    subgraph Build-time
      SJ[site.json] --> V[scripts/lib/project.mjs validation]
      CSS[theme.css + static-filter.css] --> V
      JS[ornaments.js] --> V
      IMG[jumpscare-images.js generated] --> V
      V --> Dist[dist/&lt;browser&gt;/themes/devto/* and spookify.js bundle]
    end

    subgraph Dev-time
      Src[assets/devto/jumpscare/*.webp] --> Gen[scripts/generate-jumpscare-images.mjs]
      Gen -->|writes, committed| IMG
      Gen -.->|check mode in verify and node test| IMG
    end

    subgraph Runtime, per tab
      Popup[Popup: apply devto] --> Adapter[src/platform/extension.js]
      Adapter -->|scripting.insertCSS| Page[dev.to document]
      Adapter -->|scripting.executeScript engine bundle| Engine[src/core/runtime.js]
      Engine -->|creates| Host[spookify-layer Shadow DOM host]
      Host --> Stage[stage div]
      Engine -->|calls| StartSite[startSite(context)]
      StartSite -->|places| Cobwebs[4 corner cobwebs]
      StartSite -->|drives| Idle[Idle_Sequence: Darkness_Overlay + Ghost stages]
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
  jumpscare-images.js GENERATED, committed. Declares const JUMPSCARE_IMAGES (three data: URLs).
                      Never hand-edited; produced by scripts/generate-jumpscare-images.mjs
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
  "scripts": ["jumpscare-images.js", "ornaments.js"],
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

### Jumpscare image delivery (Requirement 18)

**Decision: embed the three images as `data:image/webp;base64,...` URLs in a generated, committed, declared script file, `src/sites/devto/jumpscare-images.js`.**

Constraints that force this: `loadPackage` in `scripts/lib/project.mjs` rejects any file in a package folder that is not `site.json`, `NOTES.md`, `fixtures/`, or a declared `.css`/`.js` file; the build ships no binaries; extension URLs would need `web_accessible_resources` (Requirement 18.2, 18.8) and CSS `url()` to the extension is rejected by the build. Package scripts are concatenated into one function scope per package, so a declared script that only declares a constant is visible to `ornaments.js`.

Alternatives considered:

| Option | Verdict |
| --- | --- |
| Keep the images in `src/sites/devto/` as `.webp` | Rejected: build error for undeclared file, and it would need `web_accessible_resources`. |
| `web_accessible_resources` + extension URL | Rejected by Requirement 18.2/18.8: new manifest surface on all three targets, and page-visible resource URLs. |
| Hand-paste base64 into `ornaments.js` | Rejected: a hand-maintained step, unreviewable diff, drifts from the source art. |
| Build step that injects a virtual script inside `loadPackage` | Rejected: changes shared validation code for one package, and the shipped bytes would not exist in the repo to review. |
| **Generator script writes a committed declared `.js` file, with a freshness check** | **Chosen.** Dependency-free Node, output is reviewable, and the `loadPackage` rules need no change. |

**Generator**: `scripts/generate-jumpscare-images.mjs` (Node 22, built-ins only: `node:fs/promises`, `node:path`, `node:url`).

- Reads `assets/devto/jumpscare/01-lurking.webp`, `02-reaching.webp`, `03-jumpscare.webp` in that fixed order and refuses to run if one is missing.
- Writes `src/sites/devto/jumpscare-images.js` deterministically (fixed order, `\n` line endings, no timestamps). Content: a "GENERATED, do not edit, run `npm run generate:devto-images`" header, then `const JUMPSCARE_IMAGES = Object.freeze([{ stage: 'lurking', src: 'data:image/webp;base64,...' }, { stage: 'reaching', ... }, { stage: 'jumpscare', ... }]);`. Only a `const` declaration, so it passes `new Script(...)` and does not disturb the `startSite` check.
- Enforces the budget: it computes the encoded size as the sum of `src` string lengths (the `data:` prefix and base64 text) and exits non-zero above `700000` bytes (Requirement 18.6). Current sources are 472,528 raw bytes, about 630,100 encoded, which is about 90% of the budget. Any larger replacement art fails the generator, not the browser. The measured number is printed so it can be copied into `NOTES.md`.
- `--check` mode regenerates in memory and compares to the committed file, exiting non-zero with "run npm run generate:devto-images" when they differ.

**How it stays out of hand-maintained territory**: `npm run verify` runs the generator's `--check` before the build (added to the list in `scripts/verify.mjs`), and a new `tests/jumpscare-images.test.mjs` runs the same comparison and the size cap under `node --test`. Editing the source art without regenerating fails both. The normal build does not write into `src/`.

**Files that change**

| File | Change |
| --- | --- |
| `scripts/generate-jumpscare-images.mjs` | New. Generator and `--check`. |
| `src/sites/devto/jumpscare-images.js` | New, generated, committed. Must be listed in `site.json` `scripts`, before `ornaments.js`. |
| `src/sites/devto/site.json` | `scripts` becomes `["jumpscare-images.js", "ornaments.js"]`. |
| `src/sites/devto/ornaments.js` | Idle sequence rewrite (below). Reads `JUMPSCARE_IMAGES`; falls back when it is undefined. |
| `package.json` | New script `"generate:devto-images": "node scripts/generate-jumpscare-images.mjs"`. |
| `scripts/verify.mjs` | Add `['scripts/generate-jumpscare-images.mjs', '--check']` as the first step. |
| `tests/jumpscare-images.test.mjs` | New: freshness, size cap, order, only `data:image/webp;base64,` sources. |
| `src/sites/devto/NOTES.md` | Record CSP `img-src` result, measured encoded size, delivery decision. |
| `docs/architecture.md` | One sentence: a declared package script may be generated from source art, with a freshness check. |

No change to `src/manifest.json`, `targets/*.json`, `config/permissions.json`, `config/browser-apis.json`, `scripts/build.mjs`, or `scripts/lib/project.mjs`. `assets/devto/jumpscare/` stays source art and is never read by the build.

**Consequence to record in `NOTES.md`**: the engine bundle `spookify.js` concatenates every package script, so the roughly 630 KB of image text is in each `dist/<browser>/spookify.js` and is parsed every time the popup injects the bundle, on any site, not only dev.to. This is accepted because shipping per-site bundles would be an engine and build change outside this feature. If it proves to be a problem, the follow-up is splitting site scripts out of the shared bundle.

**Runtime use and CSP**

- The images are created only inside the Stage when an Idle_Sequence starts (Requirement 18.7), never as page DOM or in page CSS.
- Each `<img>` is created with `src` from `JUMPSCARE_IMAGES`, `aria-hidden="true"`, no `alt` text and no `title`, `draggable=false`, `decoding="async"`, `pointer-events: none`, not focusable (Requirement 10.24).
- A `data:` image inside the Shadow DOM of an isolated-world content script is still subject to the page's `img-src`. The live survey checks dev.to's `img-src` and records the result in `NOTES.md` (Requirement 18.4). At runtime a blocked image fires `error` on the element. All three images are created at the start of the creep, hidden at opacity 0, so a block shows up during the creep and not mid-stage. On the first `error`, or if `JUMPSCARE_IMAGES` is undefined or short, the Ghost container discards the images and shows the existing inline SVG sheet ghost for every stage, with the same stage timing, and raises no error (Requirement 18.5).
- No object URLs, `Blob`s, `fetch`, or `createImageBitmap` are used, so there is nothing to revoke. Cleanup is element removal (see "Stage resource cleanup").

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

**Idle_Sequence** (Requirement 10, 18)

*State machine.* Five states replace the old three:

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> creeping: 5 s without User_Activity
    creeping --> lurking: Creep_Duration elapsed, overlay at final extent
    lurking --> reaching: Stage_Hold 1000 ms + fade
    reaching --> jumpscare: Stage_Hold 1000 ms + fade
    creeping --> idle: User_Activity / tab hidden / abort
    lurking --> idle: User_Activity / tab hidden / abort
    reaching --> idle: User_Activity / tab hidden / abort
    jumpscare --> idle: User_Activity / tab hidden / abort
```

- `getState()` returns `idle | creeping | lurking | reaching | jumpscare`. `jumpscare` is terminal until activity; it does not loop or advance.
- Named constants at the top of `ornaments.js` (Requirement 10.3, 10.23): `IDLE_THRESHOLD_MS = 5000` (was 10000), `CREEP_DURATION_MS = 6000` (kept), `STAGE_HOLD_MS = 1000`, `STAGE_FADE_MS = 400` (must stay ≥ 300), `REDUCED_FADE_MS = 600` (must stay ≥ 600), `FADE_OUT_MS = 400`, `OVERLAY_DEPTH_PERCENT = 40`, `OVERLAY_EDGE_ALPHA = 0.97`. Existing `MAX_STAGE_ELEMENTS = 40` and `MAX_SAMPLED_NODES = 200` stay.
- Listens for `scroll`, `click`, `pointermove`, `keydown`, `touchstart` on `window`, in capture, passive, all bound to `signal` (Requirement 10.8, 10.19). Any of them in any state calls `resetSequence(true)`: fade the overlay and the ghost out, remove them, restart the 5 s timer (Requirement 10.6, 10.7, 10.25). Because the next sequence is built from scratch, it starts at `lurking` again.
- `document` `visibilitychange`: hidden clears timers and removes visuals without animation and stays `idle`; visible calls `resetSequence(false)` (Requirement 10.15, 10.16). This only reads `document.hidden`.

*Stage timing (default motion).* Times are from the end of the 5 s wait:

| t (ms) | Event |
| --- | --- |
| 0 | Overlay and the three images (or the SVG ghost) are created in the Stage, hidden. Overlay creep starts. |
| 0 to 6000 | Overlay extent 0 to 1 by `requestAnimationFrame`. Images load. A CSP block surfaces here. |
| 6000 | State `lurking`. `01-lurking.webp` fades in over 400 ms, held 1000 ms. |
| 7400 | State `reaching`. Crossfade 400 ms, `01` out and `02-reaching.webp` in, held 1000 ms. |
| 8800 | State `jumpscare`. Crossfade 400 ms to `03-jumpscare.webp`. It stays until activity. |

Each stage is fully shown for at least 1000 ms before the next fade starts, and each fade is at least 300 ms (Requirement 10.23). Stage changes are at least 1.4 s apart, well under 3 flashes per second (Requirement 10.21). The overlay and ghost only ever fade in one direction. Stage advancement uses `setTimer`, not `Date` arithmetic, and each callback checks `signal.aborted` and that the state is still the expected predecessor, so a late callback after a reset is a no-op.

*Darkness_Overlay profile (Requirement 10.12).* Four edge `linear-gradient`s, one per side, near-black `rgb(6, 0, 12)` (every channel ≤ 16). At extent `e` in 0..1, each stop position and each alpha is scaled by `e`. At extent 1:

| Distance from edge (% of that axis) | Alpha of that edge's gradient |
| --- | --- |
| 0 | 0.97 (≥ 0.95 required) |
| 20 | 0.55 |
| 30 | 0.15 |
| 35 | 0.07 |
| 40 (Overlay_Depth) | 0 |

The Readable_Centre starts at 35% on each axis, where one gradient is at most 0.07. At the corners of the Readable_Centre two gradients overlap, and `1 − (1 − 0.07)²` is about 0.135, under the 0.15 limit. Scaling by `e` only shrinks both depth and alpha, so the limit holds at every extent. The profile is a pure function `darknessBackground(extent)` and a pure `overlayAlphaAt(xPercent, yPercent, extent)` used by tests to sample the viewport. Contrast of page text in the Readable_Centre with the overlay applied is measured live and recorded in `NOTES.md` (Requirement 10.22, 17.17).

*Ghost.* One container (`data-spookify-ornament="ghost"`) holds the three `<img>` elements stacked at the bottom centre, each `aria-hidden`, `pointer-events: none`, no `alt` or `title`, and not focusable. The container and overlay are `pointer-events: none`, so every control stays reachable (Requirement 10.9, 10.13, 10.24). Stage visibility is opacity only: the active image is at opacity 1 and the others at 0. In the SVG fallback the container holds the existing sheet ghost and the stage opacity steps are skipped, but states and timing are unchanged.

*Reduced motion (Requirement 10.17, 11.6, 11.8).* The preference is read once per sequence start (`sequenceReduced`), and a `matchMedia` `change` listener bound to `signal` updates it for the next sequence only (Requirement 10.18). When reduced:

- The overlay is painted at final extent (`darknessBackground(1)`) with no creep, shown by one opacity transition of `REDUCED_FADE_MS` (600 ms) from 0 to 1. State moves to `lurking` when that transition ends.
- Each stage is shown in its final position and size by an opacity-only transition of at least 600 ms. No translate, scale, or shake. The 1000 ms hold still applies, so the timeline is overlay 600 ms, then `lurking` 600 ms fade + 1000 ms hold, then `reaching`, then `jumpscare`.
- The default-motion stage fades may use a small upward ease for `lurking` and one scale-up for `jumpscare`. Both are removed under reduced motion. `STAGE_CSS` keeps a `prefers-reduced-motion` rule that limits `transition-property` to `opacity` as a second line of defence.

*Stage resource cleanup (Requirement 10.20, 13.8, 18.9, 18.10).*

- One `dispose()` path serves `resetSequence`, the hidden-tab pause, and the `signal` abort listener. It clears the idle timer, stage timers and the rAF handle, flushes elements still fading out, removes the overlay and the ghost container (which removes all three images), and nulls the references. Image `onerror` handlers are removed first so a late error cannot rebuild a fallback.
- No object URLs, `Blob`s, or extra listeners are created by the delivery mechanism, so nothing else needs releasing. The images are `data:` strings held by `JUMPSCARE_IMAGES` in the script scope, which the engine drops with the bundle.
- Element budget: while a sequence runs the stage holds 4 cobwebs, 1 overlay, and a ghost container with 3 images (or 1 SVG), so 9 direct and nested stage elements against the cap of 40. `stageHasRoom` counts the container and its images, so images count toward the cap (Requirement 18.10). If there is no room, the sequence still walks its states without creating visuals.
- Clearing or `pagehide` during any stage: the engine calls `stop()`, which aborts `context.signal` and removes the host. The abort listener has already removed overlay and images, so no darkening or image residue is left (Requirement 13.8). Verified by checking the Stage is empty and the host is gone mid-`jumpscare`.

*Other behaviour that is unchanged.*
- Darkness_Overlay and Ghost are plain `div`/`svg`/`img` elements in `stage`, `aria-hidden`, never `tabindex`-ed, `pointer-events: none` (Requirement 10.9–10.11).
- A `print` rule in the `addStyles` call hides the stage: `@media print { :host, .stage, .stage * { display: none !important; } }` (Requirement 12.8).
- Timers and animation frames are cancelled by the abort listener, and the stage element is also removed by `stop()` (Requirement 10.20, 11.3).

Client-side navigation (Requirement 14): because `startSite` runs once per `start()` call and the engine does not restart on same-document navigation, the cobwebs and the idle timer simply persist — nothing in this script needs to detect route changes. The script's activity listeners already treat any `click`/`pointermove` that precedes a Turbo-style navigation as `User_Activity`, which satisfies 14.3's "treat navigation as activity" in the common case; `NOTES.md` records this as the mechanism (not a dedicated navigation listener) and notes it as the one aspect to double check live, since a navigation with no preceding pointer/key event is a gap.

## Data Models

This package carries no runtime data model of its own — no persisted state, no messages, no schema beyond what `site.json` already defines. The only "data" are:

- **`site.json` descriptor** — shape fixed by `scripts/lib/project.mjs` (`matches`, `excludeMatches`, `styles`, `styleOrigin`, `scripts`, `survey`, `anchors`), already covered above.
- **In-memory Idle_Sequence state** — an enum `idle | creeping | lurking | reaching | jumpscare`, `setTimeout` handles, and a `requestAnimationFrame` handle, held in closures inside `ornaments.js`.
- **`JUMPSCARE_IMAGES`** — a frozen array of three `{ stage, src }` entries with `data:image/webp;base64,` sources, declared in the generated `jumpscare-images.js`. Total encoded size at most 700000 bytes. Not persisted, not exposed, discarded when the stage is torn down.
- **`NOTES.md`** — free-form survey record, structured per the requirements (surveyed URLs/date, tokens, hooks, CSP findings, navigation behaviour, Shadow DOM findings, page states checked, verification log entries for the Idle_Sequence, activity reset, reduced motion, logged-in/out coverage, tab-hidden/navigation/clear-during-sequence, and visible-text-match evidence — Requirement 17.2, 17.9–17.14).

No database, API, or serialization format is introduced, so there is nothing to round-trip and no parser/serializer whose correctness would be meaningfully exercised by property-based testing.

## Error Handling

| Failure | Handling |
| --- | --- |
| An anchor's selector matches nothing on the live page | CSS rules simply apply to zero elements; no error. Ornament placement code in `ornaments.js` checks `querySelector`/`getBoundingClientRect` results and skips silently when an anchor is absent (Requirement 7.10). |
| `startSite` throws during setup (e.g. unexpected DOM shape) | Already handled by `runtime.js`: `start()` catches, calls `stop()`, and removes the inserted styles, leaving no partial state (Requirement 13.6, existing engine behaviour, not new code). |
| `scripting.insertCSS` partially fails (e.g. restricted page) | Out of scope for this package; identical to every other package and already exercised by `test:extension`. |
| CSP blocks a `data:` URL used for noise | Cobwebs are inline SVG built with `createElementNS` inside the Shadow DOM stage, so they do not depend on `img-src`. The Static_Filter's `data:` noise background has an explicit CSS-only fallback if the survey finds `img-src` blocks it (Requirement 8.5). |
| CSP blocks the `data:` Jumpscare_Images (`img-src`) | The `<img>` fires `error` during the creep. The Ghost container drops the images and shows the inline SVG sheet ghost for all three stages with the same timing, and raises no error (Requirement 18.5). The survey records the `img-src` result in `NOTES.md`. |
| `JUMPSCARE_IMAGES` missing or has fewer than three entries | Treated the same as a CSP block: SVG ghost, no error. |
| Generated `jumpscare-images.js` is stale or over 700000 encoded bytes | `npm run verify` and `node --test` fail with "run npm run generate:devto-images" or the size message. Nothing reaches the browser. |
| Stage has no room for the sequence's elements | The sequence walks its states without creating visuals, so activity handling stays uniform. |
| Idle_Sequence timer or stage-advance callback fires after `signal` already aborted or after a reset (race during teardown) | All `setTimeout`/`requestAnimationFrame` callbacks check `signal.aborted` and that the state is the expected predecessor before touching the stage, and the dispose path clears pending handles, so a late callback is a no-op. |
| Reduced-motion preference changes mid-sequence | `matchMedia` change listener updates a local flag read at the next sequence start; an in-flight sequence is not changed (matches Requirement 10.18's "next Idle_Sequence" wording). |
| Logged-in-only anchor missing because the maintainer surveyed logged-out only | `min: 0` on those anchors means the build does not fail; `NOTES.md` lists the state as not checked (Requirement 3.8, 17.6). |
| A full page load happens while the package is active | Already handled by the engine (`pagehide` → `stop()`) and the platform adapter; the user must reapply from the Popup. `NOTES.md` states this explicitly (Requirement 14.5). |

## Testing Strategy

**Why property-based testing does not apply**: this package is CSS plus a small amount of DOM-reading, timer-driven script targeting one specific real website's rendered markup. There is no pure function with a meaningful "for all inputs" space here — the "input" is dev.to's actual DOM and CSS, a fixed object to survey and hand-match, not a value space to generate. The closest thing to transformable data, the `Idle_Sequence` state machine, has a small, fully enumerable state space (3 states × a handful of transition triggers) better covered by direct example-based tests of each transition than by randomized generation. This falls under "UI rendering and layout" and "configuration validation" (`site.json` schema, already enforced by `scripts/lib/project.mjs`), both excluded from PBT per the design guidance. Correctness is instead established by the build's existing static validation, targeted unit tests of the Idle_Sequence transitions, and live verification against the real dev.to page and the real extension — because "does this look and read correctly against dev.to's actual markup" is not something a generated input space can stand in for.

The strategy is unit tests for the one piece of nontrivial logic, plus the project's existing layered verification for everything else.

**Unit tests** (Node's built-in `node:test`, matching `tests/runtime.test.mjs`'s style — no new dependency):

- `ornaments.js`'s Idle_Sequence state machine, tested with a fake clock/fake `requestAnimationFrame` (hand-rolled, consistent with the project's "dependency-free" rule). `jumpscare-images.js` is loaded first in the same `vm` scope, as the build concatenates them, with a stub `JUMPSCARE_IMAGES` of tiny `data:` URLs:
  - The threshold is 5000 ms: at 4999 ms the state is `idle`, at 5000 ms it is `creeping`.
  - After `CREEP_DURATION_MS` the state is `lurking`; the next stage change is not before 1000 ms of hold, and `reaching` then `jumpscare` follow in that order, never out of order, and `jumpscare` does not advance further.
  - Any of `scroll`/`click`/`pointermove`/`keydown`/`touchstart`, fired at each of `idle` (pre-threshold), `creeping`, `lurking`, `reaching`, and `jumpscare`, cancels the sequence, removes the image elements after the fade-out, and restarts the 5000 ms timer. The following sequence starts again at `lurking`.
  - `visibilitychange` to hidden pauses the timer and removes visuals; back to visible resets and restarts it.
  - Aborting `signal` mid-`jumpscare` clears every pending timer/rAF handle and leaves the stage empty (no overlay, no images, no ghost).
  - Under `reducedMotion: true`, the overlay is at final extent with an opacity-only transition of at least 600 ms, no extent-changing animation frame is requested, and the stage elements never receive a `transform` other than `none`. A `matchMedia` change affects only the next sequence.
  - A fake `error` event on an `<img>` replaces all three images with the SVG ghost, keeps the state timing, and throws nothing. An undefined `JUMPSCARE_IMAGES` does the same.
  - The number of stage elements, counting nested images, never exceeds 40.
- Overlay profile: sampling `overlayAlphaAt(x, y, e)` over a grid for `e` in 0..1 gives alpha ≤ 0.15 everywhere in the Readable_Centre (35% to 65% on both axes), alpha ≥ 0.95 at the edges at `e = 1`, zero alpha beyond 40% from every edge, and colour channels ≤ 16.
- A focused test that `IDLE_THRESHOLD_MS`, `CREEP_DURATION_MS`, `STAGE_HOLD_MS`, `STAGE_FADE_MS` and `REDUCED_FADE_MS` are top-level named constants with the required values and lower bounds (simple source-text assertion), to lock in Requirement 10.3 and 10.23.
- `tests/jumpscare-images.test.mjs`: regenerating in memory equals the committed `jumpscare-images.js`; exactly three entries in the order lurking, reaching, jumpscare; every `src` starts with `data:image/webp;base64,`; total encoded size ≤ 700000; the file contains no `http`, `chrome-extension`, or `moz-extension` URL.
- Cobweb mounting: given a fake `stage` element and `signal`, exactly 4 elements are appended, each `aria-hidden="true"`, no inline text content, `pointer-events: none` in its style.

These unit tests exercise `ornaments.js` directly via `node:vm`, the same technique `tests/runtime.test.mjs` already uses to load `src/core/runtime.js` without a browser — no new test infrastructure.

**Existing project-level checks, run as-is, no new tooling**:

- `npm run verify` — validates `site.json`, `anchors`, `styleOrigin`, the "only declared files" rule, the no-`@import`/no-remote-`url()` rule, and that the concatenated package scripts define `startSite`. It also runs `node scripts/generate-jumpscare-images.mjs --check` first, and then the new unit tests above.
- `npm run test:browsers` — the fixture page exercises `theme.css`/`static-filter.css`/`ornaments.js` in Chromium, Edge, and Firefox via the shared engine.
- `npm run test:extension` — a real extension load in Playwright Chromium applies and clears the devto package, proving `insertCSS`/`removeCSS` and `styleOrigin: "user"` precedence against a real page CSP (using a local fixture standing in for dev.to's CSP shape; the real dev.to CSP is checked live, not in this automated run).

**Manual / live verification** (per the `inspect-page` and `add-site-theme` skills, required by Requirement 17 before this feature is considered done, not part of this design document's code):

- Survey dev.to logged out, and logged in where a session is available, recording tokens, hooks, CSP, navigation behaviour, and Shadow DOM findings in `NOTES.md`.
- Walk every Covered_Page_Type reachable in each state, at 375px and 1280px, checking background/text/link colour, contrast ratios (6.7–6.11), and that the editor and header controls remain usable.
- Check dev.to's `img-src` for `data:` and measure the encoded image size, recording both (Requirement 18.4, 18.6). Measure the overlay depth, edge alpha, Readable_Centre alpha and text contrast at final extent (Requirement 17.17).
- Exercise the Idle_Sequence end to end at the 5 s threshold (idle → creep → lurking → reaching → jumpscare), replacing any earlier 10 s timing entries in `NOTES.md` (Requirement 17.16), each of the five activity types at the idle wait, the creep and each of the three stages, tab-hidden pause/resume, reduced-motion on and off, and clearing mid-sequence — all logged in `NOTES.md`'s verification log with date, browser, and page state, per Requirement 17.9–17.13.
- Confirm visible text before and after application is identical (Requirement 9.6, 17.14), and confirm clearing restores the DOM and sampled computed styles exactly (Requirement 13.3).
- Record, in `NOTES.md` and the final report, every Covered_Page_Type, state, or browser path not actually exercised (Requirement 17.5–17.6, 17.15), per the workspace rule against inferring three-browser success from matching build files alone.
