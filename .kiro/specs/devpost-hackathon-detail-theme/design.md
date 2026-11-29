# Design Document

## Overview

This design covers `src/sites/devpost-hackathon/`, a new site package that themes one hackathon's Devpost page (`<slug>.devpost.com`) and layers an exorcism puzzle on top of the restyle. It is a sibling of `src/sites/devpost/` (the home page package, `src/sites/devpost/NOTES.md`), reusing its materials, demon lore and font-embedding patterns but not its code (packages cannot import from each other; shared data is copied with a freshness check, the same mechanism `material-assets.css` already uses for the mortuary-kit asset source).

Nothing described here is built. This document resolves the sixteen open questions in `requirements.md` with explicit decisions (see "Decisions" under each section and the summary table at the end of Overview) so that Phase 3 (tasks) has unambiguous instructions. Every claim of "working" waits on the survey (Requirement 2) and on `npm run verify`, `test:browsers`, `test:extension` (Requirement 22); this design states intended behavior, not verified behavior.

### Decisions at a glance

| Open question | Decision |
| --- | --- |
| Hosts and tab pages | `matches: ["https://*.devpost.com/*"]`, `excludeMatches` lists the apex host and every known non-hackathon subdomain; tabs are assumed full page loads until the survey says otherwise, with an in-page fallback path kept in the design |
| Progress across full page loads | `sessionStorage`, one key per origin, namespaced; resumed on every `startSite` call |
| Clear vs. leave | `pagehide` (engine abort) leaves `sessionStorage` alone; the engine passes no abort reason and no `cleared` flag (survey, task 1), so the package cannot detect a popup clear; only the Death_Screen's "Clear theme" control deletes the key (see Components) |
| What a Visit is | A `sessionStorage`-backed record that survives reloads and tab changes until Exorcism, Death_Screen "clear", or explicit theme clearing |
| Demon ↔ symbol vs. tag | First_Tag picks the `Ritual_Sequence` (which three `Symbol_Kind`s, in order); `Demon_Kind` picks the `Method_Rule` (which `Content_Tab` holds the satisfying paragraph for each step) |
| Solvability | The placement algorithm is required to guarantee, for each step, at least one correctly-symboled paragraph on the Method_Rule's required tab whenever that tab has at least one eligible paragraph; "no eligible paragraph on that tab" is a recorded, surfaced failure mode, not silently ignored |
| Reset on Mistake | Progress returns to step 1 of the same `Ritual_Sequence`; Demon_Stage does not reset |
| Mistake definition | Only clicks on Symbol-bearing `Ritual_Paragraph`s that fail the current step; clicks elsewhere are free |
| Tag → sequence mapping | A fixed `TAG_TABLE` (from the Survey's tag list) plus a documented FNV-1a-based hash fallback for unlisted tags, plus one fixed default for "no tag" |
| Success state | Text restored, Symbols removed, banner shows a banished (dimmed/sealed) Stage 1 image; no further unlock |
| Failure recovery | Death_Screen offers "start again" (new Demon_Kind + seed) and "clear theme"; reload re-shows Death_Screen while `Visit_State.outcome === 'dead'` |
| Scramble font | A bundled, remapped OFL glyph font (built the same way `bestiary-fonts.js` is: `woff2` → base64 `data:` via a generator script with a `--check`), not a stock Google font, since no existing Latin OFL font maps letters to unrecognizable glyphs |
| Image mapping and budget | Nine images (3 kinds × 3 stages) reuse the Home_Package's Stage 1 (closed-eyes) sources for Stage 1 and add the half-open and fully-open sources already in `assets/devpost/` for Stage 2/3; a dedicated generator enforces ≤150 KB per image and shares the Home_Package's Stage 1 output bytes rather than re-encoding them |
| Shared Bestiary source | One `assets/devpost/bestiary-data.json`-equivalent frozen JS data module (`lore.js` pattern), copied into both packages by a generator with a `--check` freshness gate, exactly like `material-assets.css`'s relationship to the mortuary kit |

## Architecture

```mermaid
flowchart TD
    subgraph Build time
        SRC[assets/devpost/*.png, fonts/*.woff2] --> GEN1[generate-devpost-hackathon-images.mjs]
        SRC2[Home_Package demon-images.js Stage 1 bytes] --> GEN1
        GEN1 --> IMG[stage-images.js: STAGE_IMAGES data: URLs]
        FONT[assets/devpost/fonts/scramble-*.woff2] --> GEN2[generate-devpost-hackathon-font.mjs]
        GEN2 --> SFONT[scramble-font.js: SCRAMBLE_FONT data: URL]
        BEST[bestiary-data shared module] --> GEN3[generate-devpost-bestiary-data.mjs --check]
        GEN3 --> BD1[src/sites/devpost/bestiary-data.js]
        GEN3 --> BD2[src/sites/devpost-hackathon/bestiary-data.js]
    end

    subgraph Runtime, page-side, isolated world
        START[startSite(context)] --> DETECT{Anchors present?}
        DETECT -- no --> NOOP[do nothing]
        DETECT -- yes --> RESUME[resume or create Visit_State in sessionStorage]
        RESUME --> TAG[read First_Tag, resolve Ritual_Sequence]
        RESUME --> BANNER[show Top_Banner demon at current Demon_Stage]
        RESUME --> SCRAMBLE[apply Scramble_Font to Scrambled_Region]
        RESUME --> PLACE[place Symbols on Ritual_Paragraphs]
        PLACE --> LISTEN[bind click/keyboard handlers to signal]
        LISTEN --> MACHINE[ritual state machine: step, mistakes, stage, outcome]
        MACHINE -->|Exorcism| RESTORE[restore font, remove Symbols, seal banner]
        MACHINE -->|3rd Mistake| DEATH[Death_Screen]
        MACHINE --> PERSIST[write Visit_State to sessionStorage]
    end
```

The package follows the same contract as every package (`docs/architecture.md`): CSS via `scripting.insertCSS`, scripts define `startSite(context)` and get `{ stage, signal, reducedMotion, addStyles }`, no extension API calls, no DOM writes outside the Shadow DOM stage except where Requirement 6.4 explicitly allows a `::before` pseudo-element declared through CSS (generated content, not a DOM write). `sessionStorage` access is the one documented exception to "the page is read-only" (Requirement 16.11): it is a browser storage API, not a page DOM mutation, and is explained in `NOTES.md`.

### File layout

```
src/sites/devpost-hackathon/
  site.json
  NOTES.md
  theme.css                 restyle of page chrome (materials, contrast, print)
  stage-images.js           generated: STAGE_IMAGES (9 data: URLs, 3 kinds x 3 stages)
  scramble-font.js          generated: SCRAMBLE_FONT (one data: URL woff2)
  bestiary-data.js          generated copy of the shared bestiary content
  tag-table.js              TAG_TABLE, hash fallback, DEFAULT_SEQUENCE (hand-written, tested)
  method-rules.js           METHOD_RULES: frozen per-kind step -> Content_Tab table (hand-written)
  symbols.js                SYMBOL_CSS fragment (inline SVG ::before rules) + placement scan
  visit-state.js            serialise/parse/migrate Visit_State, sessionStorage adapter
  ritual.js                 pure state machine: step/mistake/stage/outcome transitions
  banner.js                 Top_Banner mount, stage image swap, reduced-motion timing
  death-screen.js           Death_Screen dialog, focus trap, restart/clear controls
  bestiary.js               Bestiary button + dialog, extended pages (ported pattern from devpost)
  fixtures/
    overview-tab.html
    resources-tab.html
    rules-tab.html
    no-tags.html
    no-paragraphs-tab.html
```

Scripts are concatenated in `site.json` order into one scope (the same mechanism `scripts/lib/project.mjs` uses for `src/sites/devpost/`), so files share plain top-level declarations with no `import`/`export`, matching `coffin-assignment.js`'s header comment convention.

## Components and Interfaces

### `site.json` and package scope (Requirement 1)

- `matches`: `["https://*.devpost.com/*"]`.
- `excludeMatches`: `["https://devpost.com/*", "https://www.devpost.com/*"]` plus every non-hackathon subdomain the Survey records (candidates to confirm: `secure.devpost.com`, `help.devpost.com`, `info.devpost.com`, `kiroween.devpost.com` if it is itself a themed or excluded special case — the home page NOTES.md already names these as "different hosts" under the home package's narrower `matches`, but this package's broader `*.devpost.com` pattern makes an explicit `excludeMatches` necessary here).
- **Decision (apex host exclusion):** `resolve.js`'s specificity rule (`src/core/resolve.js`: exact host beats `*.host` beats `*`) means `https://devpost.com/` is an exact-host match. The Home_Package's `matches` (`https://devpost.com/`, `https://devpost.com/?*`) is exact-host (`weight` tier 3) and strictly wins over this package's `*.devpost.com` pattern (tier 2) for the apex host. `excludeMatches` is still declared for defense in depth and because `resolve.js` checks `excludeMatches` before ranking, per Requirement 1.3's explicit text.
- Anchors: declared per Requirement 1.5 once the Survey confirms selectors (Requirement 2). Design assumes, subject to Survey correction: a Top_Banner id or documented attribute, a tag-list container, a paragraph-bearing content region per tab, and the Tab_Navigation. Every anchor the scripts/CSS reference must appear here or `scripts/lib/project.mjs`'s existing build check fails the package (the same validator that already enforces this for `devpost`).
- No permission is added; `config/permissions.json` stays unchanged (Requirement 1.9).

### Tab detection and navigation (Requirement 17)

**Decision (tab navigation and state persistence):** design for the documented, worse case — full page loads per tab, because `docs/architecture.md` states the engine clears a package on `pagehide` and the project has no auto-reapply yet ("What does not exist yet"). `visit-state.js` persists to `sessionStorage` so a Visit survives that teardown. If the Survey finds the tabs are in fact in-page (SPA-style) navigation, `startSite` still works unmodified: Requirement 17.3's bounded `MutationObserver` path (below) runs either way, and the full-reload path is simply never exercised. The design does not special-case which one is true; `NOTES.md` records which the Survey found (Requirement 17.7).

```js
// tab-detect.js (folded into visit-state.js)
// Path shapes confirmed by the survey (NOTES.md): Overview is `/` only (no `/overview` path),
// Resources is `/resources`, Rules is `/rules`. `/details/*`, `/participants` and the rest are not Content_Tabs.
function detectContentTab(pathname) {
  if (pathname === '/') return 'overview';
  if (/^\/resources\/?$/.test(pathname)) return 'resources';
  if (/^\/rules\/?$/.test(pathname)) return 'rules';
  return null; // not a Content_Tab
}
```

Survey findings that shape this design: tabs are full page loads (no client-side router), so the in-page observer path is unused on the surveyed hackathons. The tag block exists on the Overview only and is absent for a hackathon with no tags. A Resources tab can hold zero `<p>` (robocall), so the `solvable` flag is exercised by real pages. `#challenge-navigation` is a child of `#challenge-header`, so the banner demon must be placed on the logo row (`h1.header-image` or `#logo-container`) and not over the whole `#challenge-header`.

This is pure and testable (Property 9, below) independent of the exact path strings, which the Survey will correct in `tag-table.js`'s sibling constant file before shipping.

For in-page transitions (Requirement 17.3), the design reuses the Shadow-DOM-stage-safe pattern already proven in `coffin-assignment.js`: a single `MutationObserver` on a documented container (not `document.body`), capped at 200 sampled nodes per scan (shared cap with Requirement 6.7), scheduled with `requestAnimationFrame` so re-placement happens within the required 1 second.

### Visit_State and storage (Requirement 16)

```js
// visit-state.js
const VISIT_VERSION = 1;
const STORAGE_KEY = 'spookify:devpost-hackathon:visit:v1'; // scoped by hackathon origin (one key per origin, sessionStorage is already origin-scoped)

function serializeVisit(state) { /* -> JSON string */ }
function parseVisit(raw) {
  // returns null (not a thrown error) for malformed JSON, unknown version,
  // or any field outside its allowed range (Requirement 16.6)
}
function loadOrCreateVisit(storage, now) { /* resume valid state, else create fresh */ }
function clearVisit(storage) { /* removes exactly the one key this package wrote */ }
```

`Visit_State` shape:

```ts
{
  version: 1,
  demonKind: 0 | 1 | 2,          // index into the 3 Demon_Kinds
  seed: number,                   // uint32, drawn from crypto.getRandomValues at Visit start
  firstTag: string | null,        // normalised, recorded once read (Requirement 10.8)
  sequence: [0,1,2] permutation of Symbol_Kind indices (length 3),
  step: 0 | 1 | 2 | 3,             // 3 = Exorcism reached
  mistakes: 0 | 1 | 2 | 3,
  stage: 1 | 2 | 3,
  outcome: 'active' | 'exorcised' | 'dead',
}
```

**Decision (clear vs. leave):** `docs/architecture.md`'s lifecycle section states the engine's `stop()` runs on `pagehide` (navigation away) and the popup's "Clear page" action, with no distinct abort reason passed to the package today (requirements.md Open Question 3 flags this gap). Rather than requesting an engine change, this design keeps the Visit_State write path separate from the abort path entirely: `clearVisit` is called **only** from the Death_Screen's explicit "clear theme" control and is never wired to the `signal`'s `abort` event. This means:
- Navigating tabs or reloading (which aborts the current session) never deletes `Visit_State` — the data simply sits in `sessionStorage` until the next `startSite` call reads it back (Requirement 16.2, 16.8).
- Only clicking "Clear theme" in the Death_Screen, or the popup's clear button re-applying over an already-cleared page, removes the key.
- The popup's "Clear page" control does not, by itself, distinguish "user asked to clear" from "navigating away" at the engine level today; this package cannot tell them apart without an engine change. The design therefore treats **every** `stop()`/abort as "leave" (key kept) and relies on the in-dialog "clear theme" button as the only deletion trigger, which satisfies Requirement 21 (clearing from the popup) only for the specific case the Death_Screen offers. For the general popup "Clear page" button clearing the Visit entirely (Requirement 21.1, 21.5), the design accepts a known gap: the popup-triggered clear removes the CSS/DOM/stage (Requirement 21.1's other items) but **cannot** also be guaranteed to remove the `sessionStorage` key without an engine abort-reason change, because the engine does not currently tell a package *why* it is stopping. `NOTES.md` records this as a known gap per Requirement 16.11, and the task list should flag it back to the maintainer as matching Open Question 3 rather than silently deciding it. Until an engine change lands, the pragmatic behavior is: popup clear removes visible theming; the next popup apply resumes the same Visit (not a new one) unless the player used the Death_Screen's "clear theme", which explicitly calls `clearVisit`.

### First_Tag and Ritual_Sequence (Requirement 10)

```js
// tag-table.js
const TAG_TABLE = Object.freeze({ /* normalised tag -> [symbolIndex, symbolIndex, symbolIndex], from the Survey's tag list */ });
const DEFAULT_SEQUENCE = Object.freeze([0, 1, 2]); // used when there is no tag at all

function normaliseTag(raw) { return String(raw ?? '').trim().toLowerCase(); }

function hashSequence(tag) {
  // FNV-1a 32-bit over the UTF-16 code units of the normalised tag, documented here and in the Bestiary.
  let h = 0x811c9dc5;
  for (let i = 0; i < tag.length; i += 1) { h ^= tag.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  const base = (h >>> 0);
  // Derive 3 distinct symbol indices deterministically from one hash value.
  const first = base % 3;
  const second = (first + 1 + (Math.floor(base / 3) % 2)) % 3;
  const third = 3 - first - second; // the remaining index, since there are exactly 3 symbols
  return [first, second, third];
}

function resolveRitualSequence(firstTag) {
  const tag = normaliseTag(firstTag);
  if (!tag) return DEFAULT_SEQUENCE;
  if (tag in TAG_TABLE) return TAG_TABLE[tag];
  return hashSequence(tag);
}
```

This is a pure function of one string, tested directly (Properties 4–6 below). `TAG_TABLE` is populated during the write phase once the Survey (Requirement 2.3, 2.8) lists the observed tags; it is a plain object literal, not generated code, so it needs no build step.

### Method_Rule and ritual solvability (Requirement 11)

```js
// method-rules.js
// Each Demon_Kind maps each of the 3 Ritual_Sequence steps (0, 1, 2) to the Content_Tab
// that must hold the satisfying Ritual_Paragraph for that step. A frozen, total, single-valued
// function per kind — not a relation — so "exactly one ordered set of tabs satisfies it" holds
// by construction once every kind's table is fully defined for steps 0..2.
const METHOD_RULES = Object.freeze({
  'horned-widow':   Object.freeze(['overview', 'rules', 'resources']),
  'pale-hollow':    Object.freeze(['resources', 'overview', 'rules']),
  'wrapped-brute':  Object.freeze(['rules', 'resources', 'overview']),
});

function requiredTabForStep(demonKind, step) { return METHOD_RULES[demonKind][step]; }
function judgeClick(demonKind, step, paragraph) {
  // paragraph: { symbolKind: 0|1|2, tab: 'overview'|'resources'|'rules' }
  const sequence = /* current Visit's Ritual_Sequence */ null; // supplied by caller
  return paragraph.symbolKind === sequence[step] && paragraph.tab === requiredTabForStep(demonKind, step);
}
```

The three kinds are written so every pair of their three-tab tuples differs in at least one position (checked once at module load in a dev assertion and by Property 7).

**Decision (solvability):** the Symbol placement algorithm (`symbols.js`) is required to place, for the active `Ritual_Sequence` and `Method_Rule`, at least one `Symbol_Kind`-matching `Ritual_Paragraph` on each step's required `Content_Tab`, **provided that tab has at least one real `<p>` of its own to mark** (Requirement 11.6's own qualifier). When a required tab has zero eligible paragraphs, the puzzle for that Visit is unsolvable on that tab; the design surfaces this rather than hiding it: `NOTES.md` must record it as a known risk (Requirement 22.5), and `ritual.js` exposes a `solvable` flag computed at Visit creation from the paragraph counts the package can see, which the Bestiary/live region can mention. This cannot be fully eliminated in code because paragraph availability depends on the live page's real content, which the package cannot change (core principle: "theme what's already there").

### Symbols and placement (Requirement 6)

```js
// symbols.js
const SYMBOL_KINDS = ['a', 'b', 'c']; // maps 1:1 to inline SVG ::before variants in theme.css
const MAX_SYMBOLS = 60;
const MAX_SAMPLED = 200;

function selectRitualParagraphs(paragraphsByTab, sequence, demonKind, rng) {
  // paragraphsByTab: { overview: [...candidateParagraphRefs], resources: [...], rules: [...] }
  // Samples at most MAX_SAMPLED candidates total, assigns at most MAX_SYMBOLS symbols,
  // guaranteeing (paragraph availability permitting) one correct paragraph per step/tab,
  // and distributing any remaining symbol budget as "noise" (paragraphs carrying a Symbol
  // that does not satisfy the current step) using rng() seeded from Visit_State.seed.
}
```

Symbols are attached as generated content (`::before`) keyed by a CSS custom property or attribute-free structural selector (`:nth-of-type`-style indexing, the same technique `coffin-assignment.js` uses for coffin cards) driven by a page-level constructed stylesheet built by this function — never a class or attribute written onto the page (Requirement 6.4, 12.10). Firefox 140–152's `adoptedStyleSheets` content-script restriction (`docs/compatibility.md`) applies here exactly as it does to `devpost`, so `symbols.js` reuses the same `adoptStandard` / `adoptInPageRealm` fallback pair from `coffin-assignment.js` (copied, not imported, per the no-cross-package-import rule) rather than re-deriving it.

### Top Banner and demon stages (Requirements 8, 9)

**Decision (image mapping and size budget):**

| Demon_Kind | Stage 1 (closed) | Stage 2 (half-open) | Stage 3 (fully open) |
| --- | --- | --- | --- |
| `horned-widow` | `Sleeping Horned Demon Sprite-1.png` (reused Stage 1 bytes from `src/sites/devpost/demon-images.js`'s `horned-widow` entry) | `Drowsy horned creature, eyes barely open-8.png` | `Demon sprite with eyes fully open-4.png` |
| `pale-hollow` | `Hornless Three-Eyed Demon at Rest-2.png` (reused) | `Barely Awake Three-Eyed Creature-7.png` | `Three-Eyed Creature with Half-Open Eyes-12.png` |
| `wrapped-brute` | `Single-Horned Creature in Charcoal Burial Wrap-3.png` (reused) | `Drowsy creature with half-open eyes-10.png` | `Two-Horned Demon Behind a Doorway-13.png` |

This mapping is a design decision recorded here and must be re-recorded verbatim in this package's `NOTES.md` (Requirement 9.1) once the generator runs; file-name-to-stage assignment by eye (half-open vs. fully-open) is inherently approximate and must be re-checked visually during the write phase — the table above is a starting assignment, not a verified one. "Reused" Stage 1 bytes means the generator imports the already-built `data:` URL strings from `src/sites/devpost/demon-images.js` (a same-repo read, not a network fetch) instead of re-decoding the PNGs, which avoids double-counting size budget and guarantees the two packages show the same Stage 1 art.

**Size budget:** `generate-devpost-hackathon-images.mjs` follows `generate-devpost-images.mjs`'s existing pattern exactly: decode PNG, remove background, box-downscale with alpha-weighted colour, quantize, re-encode, pick the largest width whose `data:` URL fits a 150 KB cap (`MAX_DATA_URL_BYTES`, Requirement 9.5), and expose `--check` for byte-identical regeneration (Requirement 9.4, wired into `npm run verify` per Requirement 9.6). Nine images at ≤150 KB each is a 1.35 MB ceiling; three of the nine reuse already-built Stage 1 bytes (no new encoding cost), so the real new-encoding budget is six images, consistent with Requirement 9.8's "share data with the Home_Package" resolution. The package's total shipped size still needs checking against the build's package size limit once `scripts/build.mjs` is read for that figure during implementation; if six new images plus the font and Bestiary copy exceed it, dimensions shrink further before any Demon_Stage is dropped (Requirement 9.8 forbids dropping a stage).

```js
// banner.js
const STAGE_DURATION = { normal: [300, 800], reduced: 150 }; // ms, Requirement 8.6-8.7
function showStage(bannerEl, stageImages, demonKind, stage, reducedMotion) { /* swap background, transform/opacity only */ }
```

### Scramble font (Requirement 5)

**Decision (scramble font approach):** no existing OFL Latin text font maps `A`–`Z`, `a`–`z`, `0`–`9` to unrecognizable glyphs — ordinary fonts preserve legibility by design. The approach is to take one well-formed OFL monospace-metrics-compatible font and remap its character-to-glyph table (cmap) so that each Latin letter/digit/common-punctuation code point points at a glyph drawn as a generic occult/ritual mark rather than the letter's real shape, while leaving the `space` glyph's advance width matching the page's normal font (Requirement 5.4). This is a one-time, offline, build-time transform (`generate-devpost-hackathon-font.mjs`, `node:` built-ins only, same constraint as every other generator), producing a `woff2` embedded as `data:` the same way `bestiary-fonts.js` embeds `IM Fell English`/`Metamorphous`. The source font's OFL license file and the remap script are recorded under `assets/devpost/fonts/`, matching the existing `README.md` convention there. If building a cmap remap in pure `node:` built-ins proves too costly during implementation, the fallback (recorded here so it is a known, named fallback rather than a silent scope cut) is a narrower approach: synthesize simple glyph outlines procedurally for the covered code points into a minimal custom `woff2`, still OFL-equivalent because it is wholly original. Either way the font asset itself is verified once (glyph coverage, space metrics) during the write phase, not by a per-run property test (see prework: Testable: no for 5.3/5.4).

CSS applies `font-family` to the `Scrambled_Region` only (Requirement 5.6); DOM text nodes are never touched (Requirement 5.1, verified by Property 1). On Exorcism, the rule is removed by toggling a page-level stylesheet's `disabled` flag or by removing the rule from the constructed stylesheet the package itself owns — never the page's own stylesheet — so clearing the theme later still finds nothing of this package's to remove twice.

### Ritual state machine (Requirements 11–15)

```js
// ritual.js — pure, no DOM, no storage
function judge(state, click) {
  // click: { symbolKind, tab } | null (null paragraph clicks are never passed here, Requirement 12.3)
  if (state.outcome !== 'active') return state; // absorbing: Requirement 13.8
  const correct = judgeClick(state.demonKind, state.step, click);
  if (correct) {
    const step = state.step + 1;
    if (step >= 3) return { ...state, step, outcome: 'exorcised' };
    return { ...state, step };
  }
  const mistakes = state.mistakes + 1;
  const stage = Math.min(3, state.stage + 1);
  if (mistakes >= 3) return { ...state, step: 0, mistakes, stage, outcome: 'dead' };
  return { ...state, step: 0, mistakes, stage };
}
```

`judge` is the single place Requirements 12.7, 12.8, 13.1–13.4, 13.7 and 13.8 are enforced; `ritual.js` has no other mutation path, which is what makes Property 8 (below) a complete characterization rather than a partial one.

### Death_Screen and Bestiary

`death-screen.js` and `bestiary.js` follow the DOM-stub-tested, Shadow-DOM-stage, focus-trap pattern already implemented and tested for `src/sites/devpost/bestiary.js` (see `tests/devpost-bestiary.test.mjs`): `role="alertdialog"`/`role="dialog"`, `aria-modal="true"`, Tab/Shift+Tab wrap, Escape-to-close where applicable, `textContent`-only writes (Requirement 18.12), and the same `computeBestiaryPlacement`-style arithmetic for sitting above the Help_Button (ported, not re-derived, since the fallback offset and gap constants are page-geometry facts, not feature-specific ones).

**Decision (shared Bestiary source):** a single hand-written data module (parallel to `src/sites/devpost/lore.js`'s `DEMON_LORE`) holds `DEMON_LORE` plus the new `METHOD_RULE_HINTS` (riddles, not the literal Method_Rule tables — Requirement 18.3 requires the Bestiary to let players deduce the rule without stating any hackathon's actual sequence) and `SYMBOL_META`. This module lives once, under `src/sites/devpost-hackathon/bestiary-data.js` (the newer, larger package), and a generator script (`generate-devpost-bestiary-data.mjs`, mirroring `generate-devpost-materials.mjs`'s copy-with-check shape) copies the parts the Home_Package needs — `DEMON_LORE` plus the stage-image notes and `TAG_TABLE` display data — into `src/sites/devpost/bestiary-data.js`, replacing today's hand-written `lore.js`. `npm run verify` gains a `--check` step for this generator exactly like the other four Devpost generators already registered in `scripts/verify.mjs`. Both packages' `bestiary.js` import the same frozen shape, so `METHOD_RULES` and the Bestiary's hints cannot drift from each other (Requirement 11.3, 18.8) because the hints are generated from `method-rules.js`'s structure (listing which tabs are involved, never which step maps to which tab for a specific sequence) rather than hand-copied prose.

## Data Models

```ts
type SymbolKind = 0 | 1 | 2; // 'a' | 'b' | 'c'
type ContentTab = 'overview' | 'resources' | 'rules';
type DemonKind = 'horned-widow' | 'pale-hollow' | 'wrapped-brute';

interface VisitState {
  version: 1;
  demonKind: DemonKind;
  seed: number;           // uint32
  firstTag: string | null;
  sequence: [SymbolKind, SymbolKind, SymbolKind];
  step: 0 | 1 | 2 | 3;
  mistakes: 0 | 1 | 2 | 3;
  stage: 1 | 2 | 3;
  outcome: 'active' | 'exorcised' | 'dead';
}

interface RitualParagraphRef {
  symbolKind: SymbolKind;
  tab: ContentTab;
}

interface StageImageSet {
  [demonKind: string]: [string, string, string]; // data: URLs, index 0..2 = stage 1..3
}
```

`VisitState` is the only persisted shape (Requirement 16.6); everything else (`RitualParagraphRef`, placement decisions) is recomputed per page load from the live DOM and the persisted `sequence`/`demonKind`/`firstTag`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Apex host never resolves to the Hackathon_Package

For any URL on the exact apex host (`https://devpost.com/...` or `https://www.devpost.com/...`) and any URL on a `*.devpost.com` subdomain not listed in `excludeMatches`, resolving the URL through `resolve.js` with the full catalog (Home_Package, Hackathon_Package, generic) never selects the Hackathon_Package for the apex URL.

**Validates: Requirements 1.3, 1.4**

### Property 2: Scrambling never changes a text node's content

For any string used as a `<p>` element's `textContent`, applying the Scramble_Font CSS class/rule to its ancestor and later removing that rule leaves `textContent` exactly equal to the original string at every point in between.

**Validates: Requirements 5.1, 5.10**

### Property 3: Symbol placement respects the sampling and count caps

For any number of candidate paragraphs per `Content_Tab` (including zero), `selectRitualParagraphs` samples at most 200 DOM elements in total and assigns a Symbol to at most 60 paragraphs.

**Validates: Requirements 6.7**

### Property 4: Visit determinism from seed and content

For any seed and any fixed set of per-tab paragraph counts, computing the Symbol placement twice with that same seed and those same counts produces an identical assignment of symbols to paragraph positions.

**Validates: Requirements 7.3, 7.4**

### Property 5: Tag resolution is deterministic and total

For any raw tag string (including empty, whitespace-only, mixed-case, and unicode input), `resolveRitualSequence` run twice on the same raw input returns the identical 3-element sequence both times, and that sequence always contains exactly three values drawn from `{0, 1, 2}`.

**Validates: Requirements 10.3, 10.5**

### Property 6: Trailing tags never affect the resolved sequence

For any First_Tag string and any list of zero or more additional tag strings appended after it, `resolveRitualSequence(firstTag)` returns the same result regardless of what (if anything) follows the First_Tag in the source tag list.

**Validates: Requirements 10.6**

### Property 7: Method_Rule is total, single-valued and distinct per kind

For all three `Demon_Kind`s and all three steps (0, 1, 2), `requiredTabForStep(kind, step)` returns exactly one `Content_Tab`, and for any two distinct `Demon_Kind`s the three-tab sequence `[requiredTabForStep(kind, 0..2)]` differs between them in at least one position.

**Validates: Requirements 11.1, 11.2, 11.7**

### Property 8: Ritual progress is a bounded, absorbing state machine

For any sequence of judged clicks (each either satisfying the current step or not, in any order and any length), repeatedly applying `judge`: the `stage` value never decreases, the `mistakes` count never exceeds 3, a `step` regression to 0 occurs on and only on a non-satisfying click, `outcome` becomes `'exorcised'` only immediately after the third satisfying click and `'dead'` only immediately after the third mistake, and once `outcome` is not `'active'` no further click changes `stage`, `mistakes`, or `step`.

**Validates: Requirements 11.4, 11.5, 12.7, 12.8, 13.1, 13.2, 13.3, 13.4, 13.7, 13.8**

### Property 9: Click dispatch classification is a pure function of target shape

For any classification of a click or keyboard-activation target as one of {`Ritual_Paragraph` with a Symbol, `Ritual_Paragraph` without a Symbol, interactive descendant of a `Ritual_Paragraph`, unrelated element}, and for either trigger kind (pointer click or Enter/Space while focused), the dispatcher's action (evaluate against the current step, pass through to the page, ignore) depends only on that classification and is identical for both trigger kinds.

**Validates: Requirements 12.1, 12.2, 12.3, 12.4**

### Property 10: Visit_State round-trips through serialization

For any valid `VisitState` value, parsing the result of serializing it produces a value deeply equal to the original.

**Validates: Requirements 16.5**

### Property 11: The parser rejects corrupted or out-of-range state

For any valid `VisitState` mutated by corrupting its JSON (malformed text), changing its `version` to an unrecognized number, or setting `demonKind`, `stage`, or `mistakes` to a value outside its allowed set/range, `parseVisit` returns null rather than the corrupted value.

**Validates: Requirements 16.4, 16.6**

### Property 12: Tab detection depends only on the path shape

For any URL path matching one of the three documented `Content_Tab` path shapes, and any other path, `detectContentTab` returns the corresponding tab identifier or `null`, and never inspects or depends on page text content (checked by construction: the function receives only a path string).

**Validates: Requirements 17.1**

### Property 13: Clearing removes everything this package wrote, regardless of prior progress

For any point in a Visit (no progress, one or two mistakes, exorcised, or dead) at which the theme is cleared, the resulting state has no `sessionStorage` key this package wrote (when clearing goes through `clearVisit`), no stylesheet, no stage element, and DOM text content identical to a snapshot taken before the theme was ever applied.

**Validates: Requirements 21.1, 21.2, 21.5**

## Error Handling

- **Missing anchors (Requirement 1.7):** `startSite` checks the Top_Banner and tag-list anchors before doing anything else. If either is absent, it returns immediately: no stylesheet beyond nothing, no `Visit_State` write, no stage mount. This mirrors `coffin-assignment.js`'s existing `if (!document.querySelector(...)) return null;` guard.
- **Malformed or version-mismatched `Visit_State` (Requirement 16.4):** `parseVisit` never throws; it returns `null` for any structural problem, and `loadOrCreateVisit` treats `null` as "start a new Visit." Covered by Property 11.
- **`sessionStorage` unavailable (Requirement 16.9):** `visit-state.js` wraps every storage call in `try`/`catch`; on first failure it switches to an in-memory `Map` for the remainder of the page load and flags this in the state the live region reads, so the Bestiary or a live region can tell the player progress will not survive a tab change.
- **Required tab has no eligible paragraphs (Requirement 11.6's limit):** `ritual.js`'s `solvable` flag goes `false`; the design does not crash or silently relabel the puzzle as solved. `NOTES.md` must record which hackathons (if any) hit this during verification.
- **A Demon_Stage image fails to load (Requirement 8.11):** `banner.js` keeps the previous successfully-loaded background (CSS `background-image` degrades to the last valid value automatically when a new `url()` 404s; no JS fallback needed beyond not clearing the old value first) and the Visit continues.
- **`FontFace`/`document.fonts` unsupported:** the scramble rule still applies the `data:`-embedded `@font-face` declaration through plain CSS (not the `FontFace` constructor `bestiary-fonts.js` uses for the Bestiary's decorative faces), so no JS feature-detection branch is needed for the scramble text path itself; only the Bestiary's own already-proven `startBestiaryFonts` pattern needs the `FontFace` guard, and that is reused unchanged.
- **Firefox 140–152 `adoptedStyleSheets` restriction (Requirements 3.3, 6.4, docs/compatibility.md):** `symbols.js` and any page-level stylesheet work copy `coffin-assignment.js`'s `adoptStandard`/`adoptInPageRealm` fallback pair verbatim; if both paths fail, Symbols simply do not appear rather than falling back to a `<style>` element (which Requirement 6.4/12.10 forbid).

## Testing Strategy

**Property tests** (fast-check, matching the project's existing `tests/devpost-*.test.mjs` pattern, minimum 100 runs per property, each tagged `Feature: devpost-hackathon-detail-theme, Property N: <text>`):

- Properties 1, 5, 6, 7, 9, 12 are pure-function tests against small modules (`tag-table.js`, `method-rules.js`, a tab-dispatch helper, `resolve.js`'s existing shared code) and need no DOM.
- Properties 2, 3, 4 need a lightweight DOM/placement harness, following `tests/devpost-assignment-coverage.test.mjs`'s pattern of loading the real source files into a `node:vm` `Script` and exercising the exported pure functions with generated inputs, rather than a real browser.
- Property 8 is the ritual state machine; tested purely in-memory against `ritual.js`'s exported `judge`, generating random click-correctness sequences with `fc.array(fc.boolean())` or richer click descriptors.
- Properties 10 and 11 use `fc.record` to generate valid `VisitState` values (and, for Property 11, a second generator that corrupts one field at a time), the same style as `tests/devpost-case-numbering.test.mjs`'s `fc.asyncProperty` usage, adjusted to synchronous `fc.property` since no I/O is involved.
- Property 13 needs the DOM-stub harness already built for `tests/devpost-bestiary.test.mjs` (fake `document`/`sessionStorage`), run once per terminal state (`active` with 0/1/2 mistakes, `exorcised`, `dead`).

**Unit/example tests** (not property-based, matching the existing Bestiary and placement-geometry test style):

- `computeBestiaryPlacement`-equivalent arithmetic for this package's button, ported assertions from `tests/devpost-bestiary.test.mjs`.
- Death_Screen: focus moves in on open, `role="alertdialog"`, Tab/Shift+Tab wrap, Escape behavior if any, restart clears and reseeds `Visit_State`, "clear theme" calls `clearVisit` and removes the stage.
- Exorcism terminal effects: font rule removed, Symbol stylesheet removed, banner shows the sealed Stage-1-dimmed state, live region announces once.
- Default sequence when there is no tag at all (Requirement 10.4): one concrete example, `resolveRitualSequence(null) === DEFAULT_SEQUENCE`.
- Generator determinism/size checks, following the existing four Devpost generators' own test files (`tests/devpost-images.test.mjs` is the closest analogue): `generate-devpost-hackathon-images.mjs` run twice produces byte-identical output; every emitted image ≤150 KB; `generate-devpost-hackathon-font.mjs` output's `woff2` magic bytes and glyph-coverage spot checks; `generate-devpost-bestiary-data.mjs --check` fails when either copy is stale, mirroring `generate-devpost-materials.mjs`'s own `--check` test.
- `fixtures/` skeletons (Overview, Resources, Rules, no-tags, no-paragraphs tab) exercised by whatever harness Properties 2–4 and 13 use, and later by `test:browsers`/`test:extension` per Requirement 22.1–22.3.

**Integration/browser tests** (not property-based — infrastructure/UI concerns per the PBT decision guide):

- `test:browsers`: fixture pages for the three tab shapes, in Chrome/Edge/Firefox, covering apply/clear/re-apply, reduced motion, and the `adoptedStyleSheets` fallback (same pattern as `devpost`'s existing browser tests).
- `test:extension`: the real adapter and built extension, Playwright Chromium at minimum, covering the 9-stage-image budget actually shipping within the package size limit.
- Live-page checks (Chrome DevTools MCP / Playwright against the real site, logged out) once the Survey (Requirement 2) is complete: tab navigation behavior, CSP for the `data:` font and images, tag-list hook, contrast measurements — all recorded in `NOTES.md` as checked or not checked, never assumed.

PBT does not apply to: the Survey (Requirement 2, process/documentation), static CSS/contrast rules (Requirements 3, 4, fixed literal colour pairs), the font and image assets themselves (Requirements 5.2–5.4, 9.1–9.3, one-time asset verification), Death_Screen/Bestiary DOM rendering and ARIA wiring (Requirements 14, 18, 19 — covered by DOM-stub unit tests matching the existing `devpost` Bestiary suite), and `sessionStorage`/navigation integration specifics (Requirements 16.1–16.3, 16.7–16.11, 17.2, 17.4, 17.6 — covered by integration/unit tests against a storage stub and the fixture-based browser tests).
