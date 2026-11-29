# Design Document

## Overview

This design adds `src/sites/devpost/`, a site package that themes the logged-out Devpost home page (`https://devpost.com/`) as a demon mortuary: a "Specimen Index" of hackathon-coffins, each holding a sleeping demon revealed on hover, plus a Shadow-DOM "demon bestiary" modal reached from a second floating button above Devpost's own help button.

**The live Devpost home page has not yet been surveyed with the `inspect-page` skill.** Every selector, token name and count named below is a *placeholder* taken from the user's reference mockup, the requirements glossary and generic knowledge of Devpost's markup (a React/Rails app with Bootstrap-derived class names), not from an actual DevTools inspection. None of it should be trusted. Task 1 of the implementation (see Testing Strategy / build-order note) is the survey itself, run with the `inspect-page` skill against the real page at a normal viewport and at 375 px, logged out. Its output replaces every placeholder selector in this document and in `site.json` before any styling is written, following the same shape as `src/sites/devto/NOTES.md`. If the survey finds the home page's structure differs materially from what is assumed here (for example, cards rendered inside a canvas, or no stable container for the "Top hackathon themes" list), the affected requirement becomes a documented gap in `NOTES.md` per Requirement 1.6, not an invented workaround.

Everything else in this design — the coffin mechanism, the random-assignment technique, the asset pipeline, the Stage-mounted bestiary, the banner-phrase handling, and the case-numbering rule — is decided now because it does not depend on Devpost's actual class names; it depends only on the project's own runtime contract (`src/core/runtime.js`), the CSS/DOM techniques available, and the three Closed_Eyes_Artwork files already in `assets/devpost/`.

## Architecture

The package follows the standard shape from `docs/architecture.md` and mirrors `src/sites/devto/`:

```
src/sites/devpost/
  site.json              descriptor: matches, anchors (placeholders until surveyed), survey block
  theme.css               grime, plates, coffin, case tag, wax seal, specimen index, case registry, banner (author origin)
  coffin-assignment.js    scripted random Demon_Kind assignment + CSS custom properties (no DOM mutation of page nodes)
  bestiary.js             Bestiary_Button + Bestiary_Modal, Stage-mounted
  demon-images.js         GENERATED: data: URLs for the three Closed_Eyes_Artwork files
  lore.js                 the three Lore_Entry objects (name, epithet, description, notes)
  NOTES.md                survey findings, hook choices, verification log, deferred items
  fixtures/               reduced DOM skeletons: home-feed-with-hackathons.html, home-feed-empty.html, home-feed-narrow-card.html
```

`scripts/generate-devpost-images.mjs` (new, modeled on `scripts/generate-jumpscare-images.mjs`) reads the three PNGs from `assets/devpost/`, downsizes and re-encodes them, strips the white background, and writes `demon-images.js`. `npm run verify` runs it with `--check` the same way it runs `generate-jumpscare-images.mjs --check` (`scripts/verify.mjs:5`).

### Component / data flow

```mermaid
flowchart TD
    subgraph Build time
      A[assets/devpost/*.png] -->|generate-devpost-images.mjs| B[demon-images.js data: URLs]
    end
    subgraph Page runtime - startSite context
      C[theme.css via insertCSS] --> D[Hackathon_Card restyled as Coffin]
      E[coffin-assignment.js] -->|sets --devpost-demon-kind custom property per card, scoped by nth-of-type cycling in Stage-authored stylesheet| D
      F[bestiary.js] --> G[Bestiary_Button in Stage]
      G --> H[Bestiary_Modal in Stage]
      H --> I[lore.js]
      H --> B
      D --> B
    end
```

### Why scripted assignment lives off the page DOM

Requirement 6.13 requires the Demon_Assignment to avoid writing attributes/classes/styles onto page elements unless no CSS-only mechanism exists, and to record the actual mechanism in `NOTES.md`. CSS alone cannot make a per-card *random* choice among three images: `nth-of-type` / `nth-child` selectors can only make deterministic, position-based choices (card 1 always kind A, card 2 always kind B, ...), which is not randomness. Reaching real randomness per card requires script. The design resolves this trade-off as follows:

- `coffin-assignment.js` reads the existing Hackathon_Card anchor nodes (read-only) once at start, and for each one computes `Math.random()` into one of three Demon_Kinds.
- Instead of writing a class or attribute onto the page's own card element (forbidden path), the script writes the mapping into an **inline `<style>` sheet it owns inside the Shadow DOM stage via `context.addStyles`**, using `:nth-of-type` selectors scoped with `:has()`-free structural counting it computes itself, OR — the mechanism actually chosen — an **adopted stylesheet rule keyed by a `CSS.highlights`-free technique**. Concretely: the script assigns each card's Demon_Corpse image by position using `nth-of-type` rules it generates into a `context.addStyles` sheet, e.g. `.hackathon-grid > *:nth-of-type(3n+1) { --devpost-demon-kind: 0 }`, after first **shuffling which Demon_Kind maps to which `3n+k` bucket** with `Math.random()`. This keeps the "no attributes/classes/styles on page elements" rule intact (the rule lives in the Stage's own stylesheet, targeting page elements only by position, never mutating them) while still being randomly assigned per page load, satisfying 6.9.
  - Trade-off accepted: true per-card independent randomness (each card an independent coin flip) is not reachable without writing per-element state. Bucket-shuffled positional randomness is the documented compromise, written into `NOTES.md` under Requirement 6.13 with this exact reasoning, and revisited if the live survey shows card counts too small to make buckets meaningful (for example fewer than 3 cards — see Property 5 / Requirement 6.14 handling below).
  - For Requirement 6.10 (cards added after initial application get an assignment within 1s), the script uses a `MutationObserver` on the shared listing container (an Anchor) scoped to added Hackathon_Card nodes, debounced, which regenerates the bucket rules covering the new total card count. Existing cards keep the same bucket (and so the same kind) because the bucket→kind shuffle itself is not re-rolled, only extended — this satisfies 6.11 (stability while applied).
  - Clearing removes the Stage (and the `<style>` sheet with it) via the normal `engine.stop()` path (Requirement 6.12; `runtime.js` tears down the whole `spookify-layer` host on `stop()`), so no trace remains on the page itself in either case, matching Requirement 16.4 regardless of which mechanism is used.
- The Demon_Corpse artwork itself is painted with `background-image: var(--devpost-demon-image-0 | 1 | 2)` CSS custom properties (three fixed images, selected by the `--devpost-demon-kind` index via three conditional rules per bucket) rather than an `<img>` tag added to the page, keeping Requirement 16.4's "no added page DOM nodes" intact; the images come from `demon-images.js`'s `data:` URLs referenced inside `theme.css`/`addStyles` `url()` values.

### Why the Bestiary is Stage-only

Requirements 12 and 13 already mandate this. `runtime.js` creates `spookify-layer`'s shadow root and stage only when the package declares a script (`src/core/runtime.js:27`,`:34-:40`), so `site.json` must list `scripts: ["demon-images.js", "coffin-assignment.js", "bestiary.js", "lore.js"]` (concatenated in that order per `scripts/lib/project.mjs`'s loading convention, matching the comment style in `src/sites/devto/ornaments.js`).

### Positioning the Bestiary_Button from the Help_Button's measured geometry

Devpost's own (?) help button is page DOM, outside the Shadow DOM stage, so its position must be read, not assumed:

1. On `startSite`, `bestiary.js` queries the Help_Button anchor (selector to be confirmed by the survey; placeholder `a[href*="intercom" i], [data-testid*="help" i], .intercom-launcher-frame` — one of these is typically how Devpost's chat/help widget is hosted, but this is **unverified** and must be replaced after the survey, see Requirement 12.4's fallback).
2. If found, `getBoundingClientRect()` on it gives `top`/`right`. The Bestiary_Button is placed with `position: fixed`, `right` equal to the Help_Button's `right` offset, `bottom` computed so the button's bottom edge sits at least 8px above the Help_Button's top edge (Requirement 12.2).
3. A `ResizeObserver` observes `document.documentElement` (and, if obtainable, the Help_Button element itself) and a `resize` listener on `window`, both bound to `context.signal`, recompute the offset (Requirement 12.3).
4. If the Help_Button anchor is absent (its `min` is declared `0` in `site.json` since third-party help widgets are frequently blocked, slow to mount, or absent for logged-out users), the button falls back to a fixed `bottom: 24px; right: 24px;` (Requirement 12.4).
5. Because the help widget can itself be injected asynchronously by a third party after `startSite` runs, the observer setup also retries the initial lookup once via a single `requestAnimationFrame` after mount, capped at one retry to respect Requirement 17.6's per-frame scan cap; if still absent, it proceeds with the default offset and keeps listening for layout changes in case the widget mounts later.

### Touch-device behaviour

Requirement 5.8 requires the lid partly open with no hover. The CSS uses:

```css
@media (hover: none) {
  .devpost-coffin::after /* lid */ { transform: translateX(-35%); }
}
```

so the Demon_Corpse is partly visible by default on touch devices, matching the "screen door" affordance used by many hover-reveal mobile patterns, without requiring a tap-to-reveal gesture (which would need script and risk interfering with the card's own link). `:focus-within` reveal still applies identically on touch (e.g. external keyboard, switch access). The Bestiary_Button and modal controls use normal `button` elements, which already support touch without special-casing, and the 44×44px pointer target (Requirement 12.7) covers touch accessibility guidance directly.

### Banner phrase handling

Requirement 11.2–11.3 forbid adding a text node or element to the page DOM to show "Some cases should stay closed." The design uses a CSS `::before`/`::after` generated-content string on the banner Anchor:

```css
.devpost-banner::after {
  content: "Some cases should stay closed.";
  position: absolute; /* placed in unused banner padding, never over existing text/controls */
  ...
  pointer-events: none;
}
```

This is standard CSS generated content: it paints text visually but adds no DOM node and no accessible-tree text node by default in all three target engines, provided the pseudo-element is also marked to be excluded from accessibility (Chromium, Firefox and Safari all omit anonymous `::before`/`::after` pseudo-elements from the accessibility tree unless they're the *only* content of an otherwise-empty element with specific roles; to be safe and explicit per Requirement 11.2's "hidden from assistive technology," the rule additionally sets `speak: none` is not reliable cross-engine, so the containing selector instead applies `::before`/`::after` only on a wrapper that is not itself exposed, and the design marks the rule's target with `content` only — no `role` or `aria-*` is added since that would require touching page DOM, which is forbidden by Requirement 16.4). If the browser-compatibility review (required by the `tech` rule after any engine-facing change) finds any of the three browsers exposes generated content text to assistive tech in a way that cannot be suppressed without touching page DOM, Requirement 11.3 is triggered: the phrase is dropped and the decision recorded in `NOTES.md`, and the banner keeps its grime/plate/Sigil styling only.

This is the one requirement in the set where the resolution is conditional on a check that happens during implementation (an accessibility-tree inspection in each engine), not a pure design decision; the design commits to attempting the CSS-only phrase first and falling back per 11.3 if verification shows it leaks to assistive tech.

### Case numbering

Requirement 7.3 requires unique sequential CASE NO. labels 1..N in document order. The design uses a **CSS counter**, not page data:

```css
.devpost-coffins-list { counter-reset: devpost-case; }
.devpost-coffin { counter-increment: devpost-case; }
.devpost-coffin .case-tag::before { content: "CASE NO. " counter(devpost-case, decimal-leading-zero); }
```

counted on the shared listing container Anchor (reset) and each Hackathon_Card Anchor (increment), which guarantees sequential, unique, document-order numbers regardless of how many cards exist, with zero script and zero reliance on page data fields that may or may not carry a stable numeric id. This satisfies 7.2's "produced by CSS counters or from existing page data" by choosing the CSS-counter branch outright, avoiding a dependency on an unverified Devpost field.

## Components and Interfaces

### `site.json` (shape; selectors are placeholders pending survey)

```json
{
  "name": "Devpost",
  "description": "Spookified Devpost home page: a demon mortuary of coffin-styled hackathon cards.",
  "matches": ["https://devpost.com/"],
  "excludeMatches": [],
  "styles": ["theme.css"],
  "styleOrigin": "author",
  "scripts": ["demon-images.js", "lore.js", "coffin-assignment.js", "bestiary.js"],
  "survey": { "url": "https://devpost.com/", "date": "PENDING-SURVEY", "state": "logged out" },
  "anchors": [
    { "name": "hackathon listing container", "selector": "PLACEHOLDER", "tier": "structural", "min": 1, "note": "Unverified: survey has not run." },
    { "name": "hackathon card", "selector": "PLACEHOLDER", "tier": "structural", "min": 0, "note": "Unverified: survey has not run. min 0 until confirmed present on every load." },
    { "name": "top hackathon themes list", "selector": "PLACEHOLDER", "tier": "structural", "min": 0, "note": "Unverified: survey has not run." },
    { "name": "hackathon search form", "selector": "PLACEHOLDER", "tier": "structural", "min": 0, "note": "Unverified: survey has not run." },
    { "name": "home banner / hero", "selector": "PLACEHOLDER", "tier": "structural", "min": 0, "note": "Unverified: survey has not run." },
    { "name": "Devpost help button", "selector": "PLACEHOLDER", "tier": "fragile", "min": 0, "note": "Likely a third-party widget (Intercom-style), may load asynchronously or be absent; geometry is measured defensively with a documented fallback (see design)." }
  ]
}
```

Every placeholder is replaced, and tiers/notes revised, once the `inspect-page` survey runs; `min` counts are set from live counts per the project's anchor rules, not guessed. This file cannot be finalized before that survey.

### `coffin-assignment.js`

- `assignDemonKinds(context, cardAnchorSelector, listAnchorSelector)`: reads cards via `context` is not how page DOM is reached (scripts get the page `document` directly per `startSite(context)`'s contract — `context` provides only `stage/signal/reducedMotion/addStyles`; the page document is the global `document`, consistent with `src/sites/devto/ornaments.js` reading `document` directly). Counts cards (capped at 60 per Requirement 6.14 — cards beyond 60 get no Demon_Corpse styling, falling back to base coffin look, consistent with 6.15's "missing artwork" fallback), shuffles a 3-bucket mapping with `Math.random()`, and calls `context.addStyles(cssText)` once with the generated `nth-of-type` bucket rules plus the three `--devpost-demon-image-N` custom property declarations (pointing at `demon-images.js` data URLs) on `:host`.
- A `MutationObserver`, bound to `signal`, watches the listing Anchor's `childList`, debounced 250ms, and re-runs assignment extension logic for newly seen cards beyond the previous count (see Architecture section).

### `bestiary.js`

- `createBestiaryButton(stage, signal, reducedMotion)` returns the button element, appended to `stage`, wired to open/close the modal; measures the Help_Button per the Architecture section.
- `createBestiaryModal(stage, signal, reducedMotion, lore, images)` builds the dialog (hidden by default), implements roving focus trap, Escape/backdrop/close-button close, live-region announcement on kind change, and the open/close book animation (`transform`/`opacity` only, honoring reduced motion per Requirement 13.12).
- Both pieces mount once per `startSite` call and are torn down implicitly when `runtime.js` removes the `spookify-layer` host on `stop()`; `bestiary.js` additionally guards against the "second open request" case (Requirement 13.16) with a module-scoped `isOpen` flag closed over by the `startSite` call.

### `lore.js`

Exposes a frozen array of three `{ id, name, epithet, description, notes: [{label, text}, ...] }` objects for Horned_Widow, Pale_Hollow and Wrapped_Brute, each under 600 characters (Requirement 15.7), written by hand (original, invented text per 15.5), consumed by `bestiary.js` via text-node assignment (`textContent`, never `innerHTML`, per 15.10).

### `demon-images.js` (generated)

Same shape as `jumpscare-images.js`: a frozen array `[{ kind: 'horned-widow', src: 'data:image/...' }, ...]`, produced by `scripts/generate-devpost-images.mjs`.

## Data Models

```js
// lore.js
DemonKind = {
  id: 'horned-widow' | 'pale-hollow' | 'wrapped-brute',
  name: string,        // e.g. "Horned Widow"
  epithet: string,     // short subtitle
  description: string,
  notes: [{ label: string, text: string }],  // >= 3 entries (habitat, temperament, warning, ...)
}

// demon-images.js
DemonImage = { kind: 'horned-widow' | 'pale-hollow' | 'wrapped-brute', src: string /* data: URL, <=150KB */ }

// runtime bucket assignment (in-memory only, never persisted, never written to page DOM)
BucketAssignment = { cardIndexModulo3: 0 | 1 | 2 } -> DemonKind.id  // shuffled once per startSite() call
```

No data crosses the Engine/package boundary beyond what `context` already defines (`stage`, `signal`, `reducedMotion`, `addStyles`). No network calls, no `localStorage`, no messaging to `src/platform/extension.js` (Requirement 16.5).

## Correctness Properties

This feature is UI theming: CSS visual treatment of real page elements, a Shadow-DOM modal, and one scripted random-assignment routine. Property-based testing is appropriate only for the one piece of pure, input-varying logic in the design — the bucket-shuffle assignment algorithm — and for the Lore_Entry/Polaroid data shape checks. Everything else (contrast ratios, layout at fixed viewports, animation timing, ARIA wiring, build/anchor validation) is best verified with unit/example tests, fixture-based snapshot-style checks, and the project's existing browser test suite, consistent with how `tests/devto-ornaments.test.mjs` already tests `src/sites/devto/ornaments.js`'s cobweb/idle-sequence logic.

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Every card gets exactly one of the three kinds

For all card counts N from 0 to 60, running the bucket-shuffle assignment produces a mapping that is defined (resolves to exactly one of the three Demon_Kind ids) for every card index from 0 to N-1, and the generated CSS text contains exactly 3 bucket selector groups covering all residues mod 3.

**Validates: Requirements 6.9, 6.14**

### Property 2: Assignment is stable under extension

For all card counts N and any additional count M >= 0, computing the assignment for N cards and then extending it to N+M cards leaves the Demon_Kind resolved for every original card index unchanged, while every new card index in [N, N+M) resolves to a defined kind.

**Validates: Requirements 6.10, 6.11**

### Property 3: Case numbering is unique and sequential

For all card counts N from 0 to 60, rendering the fixture and reading the computed `counter()` value on each card's case tag in document order yields the sequence 1, 2, ..., N with no repeats and no gaps.

**Validates: Requirements 7.2, 7.3**

### Property 4: Lore entries stay within bounds

For each of the three Lore_Entry objects in `lore.js`, the concatenated description and notes text is at most 600 characters, contains no blocked real-world name from a small denylist (sponsor/brand names are not applicable here since the check is structural: the three invented names and no others), and has at least three labelled notes.

**Validates: Requirements 15.1, 15.7**

### Reflection on Redundant Properties

Initial candidates also included "assignment never writes attributes/classes/styles to page elements" and "clearing removes all assignment state." Both reduce to inspecting the same generated-CSS artifact and the Shadow-DOM teardown path already covered by Property 1/2 plus the existing `runtime.js` lifecycle tests (`tests/runtime.test.mjs`), so they are folded into example-based integration tests (Testing Strategy, below) rather than kept as separate properties — they are single fixed assertions about one code path, not behavior that varies meaningfully across generated inputs.

## Error Handling

- **Missing listing/card anchors** (survey shows 0 cards, or the structure differs): `coffin-assignment.js` and `theme.css` degrade to no-ops; no error is thrown, matching Requirement 1.6/2.9's "anchor absent -> nothing drawn" pattern already used in `src/sites/devto`.
- **Missing Help_Button anchor**: default fixed offset, Requirement 12.4; no error, no retry loop beyond the single `requestAnimationFrame` check (Architecture section).
- **Image load failure** (`demon-images.js` entry fails to decode, or a generated `background-image` 404s — unreachable for `data:` URLs but defensively handled): CSS `background-image` simply fails to paint; the design adds no JS `onerror` handling since there's no `<img>` element, and the Coffin interior is still readable (Requirement 6.15).
- **`startSite` throws** (e.g., a bug in `coffin-assignment.js`): per `runtime.js`'s existing `try { ... } catch (error) { stop(); throw error; }` (`src/core/runtime.js:44-48`), the host and inserted styles are removed and the exception propagates to the platform adapter; the design adds no additional handling beyond keeping script logic defensive (guard every `querySelector`/`getBoundingClientRect` null case) so this path is rarely hit.
- **Oversized generated asset**: `scripts/generate-devpost-images.mjs --check` fails the build (mirrors `generate-jumpscare-images.mjs`'s `MAX_ENCODED_BYTES` check) if any `data:` URL exceeds 150KB (Requirement 6.4) or the file is stale (Requirement 6.6).
- **Two packages claiming the same `matches`**: handled by existing build validation (`docs/architecture.md`, "Style rules enforced by the build"); no new logic needed, just the usual `matches` declaration.
- **Second Bestiary open request while open**: no-op, guarded by the module-scoped `isOpen` check (Requirement 13.16).

## Testing Strategy

**Unit / example tests** (Node's built-in test runner, matching `tests/devto-ornaments.test.mjs`'s pattern of loading the script with `node:vm`):
- `coffin-assignment.js`: bucket CSS generation shape, extension behavior example, cap-at-60 example, missing-anchor no-op example.
- `bestiary.js`: focus trap keeps focus inside on Tab/Shift+Tab (jsdom-style DOM example), Escape closes, backdrop click closes, focus returns to the button on close, `aria-expanded` toggles, live region text updates with the new kind's name, second-open-is-no-op example.
- `lore.js`: the three entries exist, with the required field shape and the three canonical ids/names matching Requirement 6.1's kind names (Requirement 15.9).
- `demon-images.js` / `generate-devpost-images.mjs`: generated output is byte-identical across repeated runs (Requirement 6.5), each entry ≤150KB (Requirement 6.4), `--check` fails on staleness (Requirement 6.6), background removed (visual spot check documented in `NOTES.md`, not automated — pixel-level transparency can be asserted by checking the decoded image's corner alpha in a small Node test using a minimal PNG parse, if feasible; otherwise documented as a manual check in `NOTES.md`).
- `site.json` / anchors: existing build validation (`scripts/build.mjs`, exercised by `npm run verify`) covers schema, uniqueness of `matches`, anchor shape; no bespoke test needed beyond what `tests/build.test.mjs` already exercises for every package.

**Property-based tests** (fast-check, already a dependency per `package.json`, minimum 100 runs, each tagged with its design property):
- Property 1 and Property 2 (bucket assignment) as a single fast-check test each, generating random `N` in `[0, 60]` (and `M` in `[0, 20]` for Property 2), tagged:
  - **Feature: devpost-site-theme, Property 1: Every card gets exactly one of the three kinds**
  - **Feature: devpost-site-theme, Property 2: Assignment is stable under extension**
- Property 3 (case numbering) as a fast-check test driving a generated fixture DOM (jsdom or the project's existing fixture-rendering helper) with random `N`, tagged:
  - **Feature: devpost-site-theme, Property 3: Case numbering is unique and sequential**
- Property 4 (lore bounds) is better suited to a plain example test since the three Lore_Entry objects are fixed, hand-written data with no input space to range over; it is implemented as a unit test, not a property test, despite being listed as a correctness property above (the universal quantifier ranges over the fixed set of three authored entries, which a property test would not exercise any more thoroughly than an example test enumerating all three).

**Fixture-based / integration tests** (Node test runner + the project's fixture convention, `src/sites/devpost/fixtures/`):
- `home-feed-with-hackathons.html`: several cards, a themes list, a search form, a banner — used by the coffin/lid/specimen-index/case-registry/banner checks.
- `home-feed-empty.html`: zero cards — exercises the "no cards" and "themes list absent" no-op paths (Requirements 4.*, 9.5, 10.5).
- `home-feed-narrow-card.html`: a card missing an expected child element — exercises Requirement 4.7's graceful degradation and 7.7's "omit case tag if too narrow."

**Browser tests** (`npm run test:browsers`, extending the fixture harness the same way `devto` is covered): lid hover reveal, `:focus-within` reveal, reduced-motion instant/cross-fade behavior, Bestiary button placement relative to a mock help-button element, modal open/close/Escape/focus-return, and the touch (`hover: none`) partial-reveal state, run in Chromium, Edge and Firefox per Requirement 18.5.

**Live-site verification** (required before the work is called done, per Requirement 18.9 and the `tech`/`product` rules): the `inspect-page` skill survey (not yet run — see Overview) comes first and produces the real anchors; after implementation, the `add-site-theme` skill's verification steps are run against the live `https://devpost.com/` at desktop and 375px widths, through the built extension, and `NOTES.md` is updated with exactly what was checked and what was not, following the dev.to `NOTES.md` structure (Summary / What the page offers / Choices / Known gaps / Verification log).

**Explicitly out of scope for PBT**: the contrast-ratio requirements (3.6, 7.6, 9.4, 10.3, 10.4, 13.14, 17.3), the viewport/layout requirements (4.8, 9.6, 13.13), and the pure ARIA/animation-timing requirements are UI-rendering concerns better served by the fixture/browser tests above plus manual contrast computation recorded in `NOTES.md`, consistent with how `src/sites/devto/NOTES.md` records "computed from hex values, not measured on the page" for its own contrast claims — this design makes the same honesty commitment and will record actual measured results, not computed estimates, once the live page is surveyed.
