# Design Document

## Overview

This design turns `src/generic/` from a placeholder into the working fallback package every http/https page without a site package receives. It follows the package contract exactly as `docs/architecture.md` and `src/core/runtime.js` define it: `site.json`, one stylesheet delivered through `scripting.insertCSS`, and script files that together define `startSite(context)`. Because the generic package has no `survey`, no `matches`, and no `NOTES.md` requirement, it must be safe on a page the project has never seen, which keeps its CSS half far smaller than `devto`'s and pushes almost all of the interesting behaviour into the Stage.

The package has three independent layers, matching the three parts named in the requirements:

1. **Page-safe CSS** (Requirement 2) — `accent-color` on `:root` only, delivered with `scripting.insertCSS`, `styleOrigin: "author"`. No structural selector, no property applied to `:root`/`html`/`body` that would change stacking or containing blocks for the page's own fixed content.
2. **Cobwebs** (Requirement 3) — four fixed-to-viewport decorations mounted once in the Stage, drawn as inline SVG, swaying slowly, `aria-hidden`, `pointer-events: none`.
3. **The Creature and the Darkness** (Requirements 4–9) — a timed, escalating encounter: the Creature rises from a random viewport side, gets darker and more intense the longer it is ignored, and if ignored past `Ignore_Limit` the Darkness takes over the viewport until the user taps it back or escapes.

All three layers run inside the Shadow DOM stage `runtime.js` already creates for any package with a script. The package never touches the page DOM except to read `matchMedia`, `document.hidden`, and viewport size, consistent with the architecture's "page is read-only" rule and Requirement 11.4. No bitmap, remote file, or `data:` image is used anywhere (Requirement 3.2, 4.1, 7.3, 11.6); every visual is inline SVG or CSS.

No change is needed to the engine, the platform adapter, `resolve.js`, or `scripts/build.mjs`. `resolve.js` already treats the generic package as the catch-all (`catalog.find((entry) => entry.kind === 'generic')`), and `scripts/lib/project.mjs` already allows a generic package's `site.json` to have no `matches` and no `NOTES.md`. The only build-affecting change is the content of `src/generic/site.json` (dropping the placeholder `description`, adding a second declared script) and `src/generic/theme.css`.

## Architecture

```mermaid
flowchart TD
    subgraph Build-time
      SJ[site.json] --> V[scripts/lib/project.mjs validation]
      CSS[theme.css] --> V
      CW[cobwebs.js] --> V
      CR[creature.js] --> V
      V --> Dist[dist/&lt;browser&gt;/themes/generic/* and spookify.js bundle]
    end

    subgraph "Runtime, per tab, Unknown_Page"
      Popup[Popup: apply, no site matched] --> Resolver[src/core/resolve.js: resolveSite]
      Resolver -->|no site matches, falls back| Generic[Generic_Package]
      Popup --> Adapter[src/platform/extension.js]
      Adapter -->|scripting.insertCSS theme.css, author origin| Page[Unknown_Page document]
      Adapter -->|scripting.executeScript engine bundle| Engine[src/core/runtime.js]
      Engine -->|creates| Host[spookify-layer Shadow DOM host]
      Host --> Stage[stage div]
      Engine -->|calls| StartSite[startSite(context)]
      StartSite -->|places, once| Cobwebs[4 corner Cobwebs]
      StartSite -->|drives| Encounter[Creature + Darkness state machine]
    end

    Page -. CSS only, no script access .- Host
```

### File layout

```
src/generic/
  site.json
  theme.css        accent-color on :root. Nothing else.
  cobwebs.js        mountCobwebs(stage, signal, reducedMotion): 4 fixed corner Cobwebs
  creature.js       startSite(context): wires cobwebs + the Creature/Darkness state machine
```

`cobwebs.js` is split out from `creature.js` so the much larger, timer-driven Creature/Darkness logic (the part Requirement 14 asks to keep in pure, independently testable functions) stays in its own file, mirroring how `devto` keeps `jumpscare-images.js` separate from `ornaments.js`. Both are declared in `site.json` `scripts`, in that order, and are concatenated into one scope by the build exactly as `devto`'s two scripts are (`scripts/lib/project.mjs`'s `loadPackage`), so `creature.js` can call `mountCobwebs` directly.

## Components and Interfaces

### `site.json`

```json
{
  "name": "Generic",
  "description": "Fallback theme for any page without its own Spookify package: cobwebs in the corners and a creature that rises if you ignore it too long. Escape with the Esc key or 'Clear page' in the popup at any time.",
  "styles": ["theme.css"],
  "styleOrigin": "author",
  "scripts": ["cobwebs.js", "creature.js"]
}
```

No `matches`, `excludeMatches`, `persist`, or `survey` — `loadPackage` rejects the first two for a generic package (Requirement 1.2) and `survey`/`NOTES.md` are not required for `kind: 'generic'`. `anchors` is omitted: the package selects nothing in the page DOM (Requirement 1.8, 11.9), so there is nothing to declare. The description names the Escape_Hatch and the Popup clear route directly, satisfying Requirement 9.8 without a code comment.

### `theme.css` (Requirement 2)

```css
/* No ::selection rule: the page keeps control of selection colours. */
:root {
  accent-color: #7c1fa0;
}
```

(The package sets no `::selection` colours, because a fixed pair can fall below readable contrast on pages that set only one selection colour, Requirement 2.5. `accent-color` is applied as `:root { accent-color: ... }`, the one non-selector target Requirement 2.3 permits since `accent-color` does not affect stacking or containing blocks.) No `@import`, no structural selector, no `display`/`visibility`/`filter`/`transform`/`opacity`/`mix-blend-mode`/`backdrop-filter` on `:root`/`html`/`body` (Requirement 2.2, 2.3). Because it is a plain stylesheet, it reapplies automatically to any node the page adds later with no script (Requirement 2.7), and `removeCSS` with the same file and origin undoes it exactly (Requirement 2.8).

### `cobwebs.js`

```js
function mountCobwebs(stage, signal, reducedMotion) {
  const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
  for (const corner of corners) {
    const svg = buildCobwebSvg(corner);   // inline SVG, no bitmap, no data: image
    svg.setAttribute('aria-hidden', 'true');
    svg.style.pointerEvents = 'none';
    stage.append(svg);
  }
  if (!reducedMotion) startSway(signal);  // CSS animation class toggled via addStyles, rAF-free
}
```

- Four elements, created once per `startSite` call, each capped to 20% viewport width/height via `vmin`-based `max-width`/`max-height` that also satisfies the narrow-viewport rule (Requirement 3.3, 3.10) because `vmin` already tracks the smaller axis.
- Sway is a CSS `@keyframes` rule (added through `context.addStyles`) limited to ≤3° rotation and ≤2% translation, which the build does not need a pure function for — it is a fixed authored animation, not a generated value. Under `reducedMotion` the rule is replaced by a static transform (Requirement 3.9).
- Positioned with `position: fixed` inside the stage, the same technique `devto`'s cobwebs use, so corner attachment survives resize with no `ResizeObserver` (Requirement 3.8).
- Layered below the Creature/Darkness by DOM order and a lower `z-index` inside the stage (Requirement 3.7).

### `creature.js` — `startSite(context)` and the Encounter state machine

```js
function startSite({ stage, signal, reducedMotion, addStyles }) {
  addStyles(STAGE_CSS);
  mountCobwebs(stage, signal, reducedMotion);
  const encounter = createEncounter({ stage, signal, reducedMotion, addStyles });
  encounter.arm();
}
```

`createEncounter` takes an injectable clock and random source exactly like `devto`'s `createIdleSequence` test harness, so Requirement 14.7 ("accept an injected clock and random source in tests... `Math.random`/`performance.now` only as defaults") is satisfied the same way: `{ now = performance.now, setTimer = setTimeout, clearTimer = clearTimeout, raf = requestAnimationFrame, cancelRaf = cancelAnimationFrame, random = Math.random }` are all optional parameters.

*State machine* (states map directly to the Glossary):

```mermaid
stateDiagram-v2
    [*] --> waiting
    waiting --> entering: Spawn_Interval elapsed, Creature_Side chosen
    entering --> shown: entry transition complete, Ignore_Time starts
    shown --> retreating: Creature_Tap (Ignore_Time < Ignore_Limit)
    shown --> darkening: Ignore_Time reaches Ignore_Limit
    retreating --> waiting: retreat transition complete, new Spawn_Interval
    darkening --> clearing: Clear_Tap reaches Tap_Goal
    darkening --> waiting: Escape_Hatch, 60s timeout, or tab hidden
    clearing --> waiting: fade-out complete, new Spawn_Interval
    shown --> waiting: Escape_Hatch or tab hidden
    entering --> waiting: tab hidden
```

Named constants at the top of `creature.js` (Requirement 14.1): `SPAWN_MIN_MS = 8000`, `SPAWN_MAX_MS = 20000`, `IGNORE_LIMIT_MS = 8000`, `TAP_GOAL = 12`, `TAP_GAP_MS = 600`, `REDUCED_TAP_GAP_MS = 1500`, `DARKNESS_TIMEOUT_MS = 60000`, `ENTRY_TRANSITION_MS = 600` (reduced-motion floor), `RELAPSE_TRANSITION_MS = 400`, `DARKNESS_FILL_MS = 800`, `MAX_STAGE_ELEMENTS = 40`.

**Pure functions** (Requirement 14.2), each taking only time/random values as arguments so they can be tested without a DOM, a timer, or a browser:

- `pickCreatureSide(random)` → one of `'bottom' | 'left' | 'top' | 'right'` (Requirement 14.5).
- `pickSpawnInterval(random)` → a number in `[SPAWN_MIN_MS, SPAWN_MAX_MS]` (Requirement 14.6).
- `escalation(ignoreProgress)` → `{ eyeIntensity, bodyLuminance }`, both derived from `ignoreProgress` clamped to `[0, 1]` (Requirement 5.2–5.6, 14.4).
- `tapState(tapTimestamps, tapGap, tapGoal)` → `{ cleared, count }`, a reduction over a sequence of Clear_Tap timestamps that implements Requirement 8.1–8.4 (Requirement 14.3).
- `clearProgress(count, tapGoal)` → `count / tapGoal`, clamped to `[0, 1]`, used to drive the Darkness's cleared radius (Requirement 8.2).

Everything else — mounting the Creature's SVG, driving CSS transitions, listening for pointer/keyboard events, pausing on `visibilitychange`, the 60-second Darkness timeout, Relapse transitions — is DOM-facing state-machine wiring around these pure functions, following the same pattern `devto`'s `ornaments.js` uses for its `Idle_Sequence`: callbacks scheduled with the injectable `setTimer`/`raf`, each checking `signal.aborted` and the expected predecessor state before touching the stage, so a late callback after a reset or abort is a no-op.

*Creature* (Requirement 4):
- One SVG element (face, optional short neck/chest, ≥2 eyes), built by `buildCreatureSvg(side, ignoreProgress)`, sized to ≤30% viewport width/height and held inside the edge band (Requirement 4.6–4.7). Orientation and entry transform come from the chosen `Creature_Side`.
- Only the Creature's own drawn shape (the SVG's path/shape elements, not its bounding box) gets `pointer-events: auto`; the rest of the stage, including the Creature's own transparent padding, stays `pointer-events: none` (Requirement 6.2), matching the exception already carried in Requirement 11.7.
- Eye glow and movement rate, and body colour, are driven every animation frame by `escalation(ignoreTime / IGNORE_LIMIT_MS)` while `shown` (Requirement 5.2). Flash rate is capped by only updating colour/opacity through CSS custom properties on a throttled rAF, not by rebuilding the SVG, keeping updates well under 3/second (Requirement 5.7, 12.1).
- Under `reducedMotion`, entry and retreat are a single opacity transition ≥600 ms with no translate/scale, and escalation is expressed as discrete stepped eye-brightness/body-darkness states with no continuous movement (Requirement 4.11, 5.8).
- `aria-hidden`, not focusable, `tabindex` never set (Requirement 4.12, 9.5).

*Darkness* (Requirement 7–8):
- A full-viewport overlay, CSS/inline-SVG only, filled from the Creature and the edges to near-black (`rgb(≤16,≤16,≤16)`) at ≥0.95 opacity over ≥800 ms when `darkening` starts (Requirement 7.2).
- While shown, captures pointer presses on the whole viewport (`pointer-events: auto` on the overlay itself) as Clear_Taps, feeding `tapState`; the cleared radius is drawn from `clearProgress`, growing outward from the viewport centre (Requirement 7.5, 8.2, 8.8).
- A gap beyond `tapGap` (`TAP_GAP_MS`, or `REDUCED_TAP_GAP_MS` under reduced motion) triggers a Relapse: `tapState` resets to `{ count: 0 }`, and the overlay animates back to full extent over `RELAPSE_TRANSITION_MS` (Requirement 8.4).
- Reaching `TAP_GOAL` consecutive taps moves to `clearing`: fade the Darkness out, retreat the Creature, remove both, return to `waiting` with a fresh `pickSpawnInterval` (Requirement 8.5).
- A `DARKNESS_TIMEOUT_MS` timer (60 s) started when `darkening` begins forces the same `waiting` transition if it is not cleared first (Requirement 7.10).
- `aria-hidden`, not focusable; keyboard, scroll, and focus events are left unhandled (no `preventDefault`) so they still reach the page (Requirement 7.6, 9.7).

*Shared transitions and escape hatches* (Requirement 6, 9):
- A `keydown` listener bound to `signal`, checking `event.key === 'Escape'`, moves any of `shown`/`darkening`/`entering` back to `waiting` and starts a new Spawn_Interval, without calling `preventDefault`/`stopPropagation` (Requirement 9.1–9.2).
- `visibilitychange`: hidden pauses the Spawn_Interval timer, the Ignore_Time clock, and any running Darkness timers without advancing them; visible ends any in-flight `entering`/`shown`/`darkening`/`retreating`/`clearing` state and starts a fresh Spawn_Interval (Requirement 4.9–4.10).
- `context.signal` abort (page clear, `pagehide`) removes every stage element the Encounter created and cancels every pending timer/rAF — the same dispose path serves the abort listener, Escape, timeout, and successful clear, matching `devto`'s single `dispose()` precedent (Requirement 10.3, 10.10).
- The Popup's "Clear page" route calls the engine's existing `stop()`, which aborts `context.signal` regardless of whether the Darkness is currently capturing pointer events on the page, because `stop()` acts on the Shadow DOM host and the abort controller, not through the page's event path (Requirement 9.3–9.4).

### Pointer-event boundary (Requirement 6.2–6.4, 6.7, 11.7)

The Stage's own CSS keeps `pointer-events: none` as the default on `.stage` and everything in it (already true via the base stylesheet `runtime.js` installs). `creature.js` only ever sets `pointer-events: auto` on two things: the Creature's drawn shape while `shown`, and the Darkness capture layer while `darkening`/`clearing`. Nothing else in the generic package changes `pointer-events`, so a press anywhere else on the stage — including the empty space around the Creature — falls through untouched to the page underneath, and the package never calls `preventDefault`/`stopPropagation`/`stopImmediatePropagation` on events it did not claim (Requirement 6.3–6.4).

## Data Models

The package carries no persisted or transmitted data. The only state is in-memory, held in closures inside `creature.js`:

- **Encounter state** — the enum `waiting | entering | shown | retreating | darkening | clearing`, the current `Creature_Side`, `Ignore_Time`/`Ignore_Progress`, the Clear_Tap timestamp history (bounded: only the tail needed to evaluate `tapState` with `TAP_GOAL` and `TAP_GAP_MS` is kept), and handles for the active timer/rAF.
- **Pure function signatures** — `pickCreatureSide(random: () => number): Side`, `pickSpawnInterval(random: () => number): number`, `escalation(ignoreProgress: number): { eyeIntensity: number, bodyLuminance: number }`, `tapState(tapTimestamps: number[], tapGap: number, tapGoal: number): { cleared: boolean, count: number }`, `clearProgress(count: number, tapGoal: number): number`. These are the only "data model" worth naming, since they are the inputs/outputs property tests exercise directly.
- **`site.json` descriptor** — shape fixed by `scripts/lib/project.mjs`, as shown above.

No database, network payload, or serialization format is introduced.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Requirement 14 asks specifically for the Creature_Side, Spawn_Interval, escalation, and tap-counting rules to live in pure functions that take time and random values as arguments, and states three of their correctness criteria directly (14.3, 14.4, 14.5, 14.6) in "for all" form. These four functions are the only pure, input-varying logic this package introduces, so property-based testing applies exactly to them and nowhere else in the package (everything else is CSS, fixed-trigger DOM/timer wiring, or visual/manual review, per the Testing Strategy below).

### Property 1: Creature side is always one of the four sides, and all four are reachable

*For any* random source, `pickCreatureSide(random)` SHALL return one of `'bottom'`, `'left'`, `'top'`, or `'right'`, and *for any* large sample of calls with varying random values, every one of the four sides SHALL appear at least once.

**Validates: Requirements 4.4, 14.5**

### Property 2: Spawn interval stays within its bounds

*For any* random source, `pickSpawnInterval(random)` SHALL return a value greater than or equal to 8000 and less than or equal to 20000 (milliseconds).

**Validates: Requirements 4.2, 4.3, 14.6**

### Property 3: Escalation is monotonic and bounded at its endpoints

*For all* pairs of Ignore_Progress values `a` and `b` with `0 <= a <= b <= 1`, `escalation(a).eyeIntensity <= escalation(b).eyeIntensity` and `escalation(a).bodyLuminance >= escalation(b).bodyLuminance`; *for all* Ignore_Progress values in `[0, 1]`, `escalation(progress)` SHALL keep the eye colour at a contrast ratio of at least 3:1 against the body colour it reports.

**Validates: Requirements 5.2, 5.3, 5.4, 5.5, 5.6, 14.4**

### Property 4: Tap counting clears if and only if a long-enough unbroken run exists

*For any* sequence of Clear_Tap timestamps, `tapState(sequence, tapGap, tapGoal).cleared` SHALL be true if and only if the sequence contains a run of at least `tapGoal` consecutive taps where every gap between consecutive taps in the run is at most `tapGap`.

**Validates: Requirements 8.1, 8.3, 8.4, 8.5, 14.3**

### Property 5: Clear progress grows monotonically with count and never leaves [0, 1]

*For all* counts `a` and `b` with `0 <= a <= b <= tapGoal`, `clearProgress(a, tapGoal) <= clearProgress(b, tapGoal)`, and *for any* count, `clearProgress(count, tapGoal)` SHALL lie in the closed interval `[0, 1]`.

**Validates: Requirements 8.2, 8.8**

#### Redundancy review

The iff characterization in Property 4 already implies the "count resets to 1 after a gap beyond `tapGap`" and "count reaches `tapGoal` only via an unbroken run" behaviour in Requirement 8.3–8.4, so a separate property restating "a late tap resets the count" would be redundant and is not listed. `clearProgress` is kept as its own property (Property 5) rather than folded into Property 4 because it constrains a different pure function, used only for rendering the cleared radius, over a different domain (a count, not a timestamp sequence). The side-selection and spawn-interval properties (1 and 2) are also kept separate from each other because they constrain different functions over different domains, a discrete 4-way choice versus a bounded continuous range, and neither implies the other.

## Error Handling

| Failure | Handling |
| --- | --- |
| `startSite` throws during setup | `runtime.js` already catches, calls `stop()`, and removes the inserted stylesheet, leaving no partial state (Requirement 10.8, existing engine behaviour). |
| `scripting.insertCSS` partially fails on a restricted page | Out of scope for this package; identical to every other package, exercised by `test:extension`. |
| Stage already has `MAX_STAGE_ELEMENTS` elements when the Encounter wants to create the Creature or Darkness | Skip creating that visual for this cycle; the state machine still advances its timers so the next Spawn_Interval and Ignore_Time behave normally, since this package never creates more than 4 cobwebs + 1 Creature + 1 Darkness regardless, well under the cap, but the guard mirrors `devto`'s `stageHasRoom` defensiveness. |
| Timer or rAF callback fires after `signal` already aborted, or after a state reset (race during teardown) | Every callback checks `signal.aborted` and that the Encounter is still in the expected predecessor state before touching the stage; a late callback is a no-op, matching `devto`'s dispose precedent. |
| Tab becomes hidden mid-`entering`/`shown`/`darkening` | Timers pause without advancing; becoming visible again ends the in-flight Appearance/Darkness cleanly and starts a fresh Spawn_Interval (Requirement 4.9–4.10), rather than resuming a stale clock. |
| Reduced-motion preference changes mid-Appearance or mid-Darkness | A `matchMedia` `change` listener bound to `signal` updates a local flag read at the next Appearance/Darkness start; the one in progress keeps its original motion mode (Requirement 12.3). |
| The browser reports the page is printing | A `@media print` rule (added via `context.addStyles`) hides the entire stage, and the Darkness-start code checks the same media query before starting a new Darkness (Requirement 9.9–9.10). |
| `context.signal` aborts mid-Darkness (Popup clear, `pagehide`) | The abort listener removes the Darkness and Creature immediately, regardless of the Darkness's pointer-capture, because `stop()` acts on the Shadow DOM host directly and does not go through the page's event path (Requirement 9.3–9.4, 10.10). |
| A full page load occurs while the package is applied | Already handled by the engine (`pagehide` → `stop()`— `runtime.js`'s existing `pagehide` listener) and the platform adapter; the user reapplies from the Popup, matching the architecture's lack of a `persist` option for the generic package (Requirement 10.11). |

## Testing Strategy

**Why most of this package is not property-based tested.** The CSS layer (Requirement 2) and the Cobweb/Creature/Darkness visuals are fixed-authored CSS and SVG, checked by static review, build validation, and live verification against real pages — there is no meaningful "for all generated inputs" space for a stylesheet or a hand-drawn SVG shape. The Encounter's DOM-facing wiring (entry/retreat transitions, pointer targeting, Escape, visibility pausing, the 60-second Darkness timeout) is a small, enumerable state machine whose transitions are each triggered by one event type; like `devto`'s `Idle_Sequence`, these are better covered by direct example-based tests of each transition at specific time boundaries than by randomized generation over a state space that does not grow with input size. This falls under "UI rendering and layout" and "configuration validation", both excluded from PBT per the design guidance.

**Where PBT does apply**, per Requirement 14 and the Correctness Properties above: the four pure functions `pickCreatureSide`, `pickSpawnInterval`, `escalation`, and `tapState`/`clearProgress` have large or infinite input spaces (arbitrary random draws, arbitrary timestamp sequences, a continuous progress value) with universal properties that should hold across all of them — exactly where PBT is the right tool. These use `fast-check` (already a dev dependency, used nowhere else yet in this repo but available), with a minimum of 100 runs per property, matching the project's general PBT configuration requirement.

**Property tests** (`tests/generic-creature-properties.test.mjs`, Node's `node:test` + `fast-check`):

- **Feature: generic-site-theme, Property 1: Creature side is always one of the four sides, and all four are reachable** — `fc.assert(fc.property(fc.integer(), ...))` feeding a seeded random source into `pickCreatureSide`, asserting membership in the 4-element set across ≥100 runs, plus one fixed-count sample (e.g. 500 draws) asserting all four sides appear.
- **Feature: generic-site-theme, Property 2: Spawn interval stays within its bounds** — `fc.property(fc.double({ min: 0, max: 1 }), ...)` asserting the result is within `[8000, 20000]` across ≥100 runs.
- **Feature: generic-site-theme, Property 3: Escalation is monotonic and bounded at its endpoints** — `fc.property(fc.tuple(fc.double({ min: 0, max: 1 }), fc.double({ min: 0, max: 1 })), ...)` sorting the pair and asserting the monotonic and contrast-floor claims, ≥100 runs.
- **Feature: generic-site-theme, Property 4: Tap counting clears if and only if a long-enough unbroken run exists** — `fc.property(fc.array(fc.nat({ max: 60000 })).map((xs) => xs.sort()), ...)` generating arbitrary non-decreasing timestamp arrays (deduplication tolerant), asserting `tapState(...).cleared` matches an independently written, deliberately different reference scan for "a run of `tapGoal` consecutive gaps ≤ `tapGap` exists" (a small model-based check), ≥100 runs.
- **Feature: generic-site-theme, Property 5: Clear progress grows monotonically with count and never leaves [0, 1]** — `fc.property(fc.tuple(fc.nat({ max: 12 }), fc.nat({ max: 12 })), ...)` sorting the pair and asserting monotonicity and the `[0, 1]` bound, ≥100 runs.

**Unit tests** (`node:test`, following `tests/devto-ornaments.test.mjs`'s hand-rolled fake-clock/fake-DOM style, no new dependency beyond `fast-check` above):

- The Encounter state machine, loaded via `node:vm` with a stub cobweb mount: `waiting → entering → shown` after a Spawn_Interval; `shown → retreating → waiting` on a Creature_Tap before `Ignore_Limit`; `shown → darkening` exactly at `Ignore_Limit`; `darkening → clearing → waiting` after `TAP_GOAL` consecutive Clear_Taps within `TAP_GAP_MS`; a Relapse when a gap exceeds `TAP_GAP_MS` with the count below `TAP_GOAL`; the 60-second forced dismissal; Escape from each of `entering`/`shown`/`darkening`; `visibilitychange` pausing and resuming; aborting `signal` mid-`darkening` leaving the stage empty.
- Pointer targeting: a synthetic press on the Creature's drawn shape is claimed (not forwarded), a synthetic press elsewhere on the stage is left unclaimed (no `preventDefault` called), mirroring Requirement 6.2–6.4.
- Reduced-motion mode: entry/retreat use a single opacity transition ≥600 ms with no `transform` change, and escalation outputs step rather than animate continuously.
- Named-constant lock-in: a focused source-text assertion that `SPAWN_MIN_MS`, `SPAWN_MAX_MS`, `IGNORE_LIMIT_MS`, `TAP_GOAL`, `TAP_GAP_MS`, `REDUCED_TAP_GAP_MS`, and `DARKNESS_TIMEOUT_MS` are top-level named constants with the required values (Requirement 14.1).
- Cobweb mounting: given a fake `stage` and `signal`, exactly 4 elements are appended, each `aria-hidden="true"`, `pointer-events: none`, sized within the 20%-viewport cap.

**Existing project-level checks, run as-is, no new tooling**:

- `npm run verify` — validates `site.json` (no `matches`/`excludeMatches`/`persist` for a generic package, no `NOTES.md` requirement), the "only declared files" rule, the no-`@import`/no-remote-`url()` rule in `theme.css`, that the concatenated `cobwebs.js` + `creature.js` define `startSite`, and runs the new unit and property tests above (`node --test` already picks up any file under `tests/`).
- `npm run test:browsers` — the fixture page exercises `theme.css`, `cobwebs.js`, and `creature.js` through the shared engine in Chromium, Edge, and Firefox.
- `npm run test:extension` — a real extension load in Playwright Chromium applies and clears the generic package on a page with no site match, proving `insertCSS`/`removeCSS` and the resolver's fallback end to end.

**Manual / live verification** (per Requirement 15, required before this feature is considered done, not part of this design document's code):

- Test on at least five real Unknown_Pages of different kinds (a text article, a web app with fixed headers, a page with an iframe, a page with a strict CSP, a page with a dark colour mode), recording page, browser, and result.
- Exercise Creature entry from each of the four Creature_Sides, escalation, a Creature_Tap before `Ignore_Limit`, Darkness start, Clear_Tap clearing, a Relapse, the Escape_Hatch, the 60-second dismissal, and Popup clearing during the Darkness.
- Exercise `prefers-reduced-motion` behaviour for the Cobwebs, the Creature, and the Darkness.
- Confirm visible page text matches before and after application, and that clearing restores the DOM and sampled computed styles exactly.
- Confirm tab-hidden pause/resume, same-document navigation keeping Cobwebs and the Spawn_Interval running, a full page load dropping the theme, and clearing mid-Appearance/mid-Darkness leaving no residue.
- Review official documentation for any API or option this package newly relies on (pointer events across the three browsers, `prefers-reduced-motion`, `accent-color` support), recording the result in `config/browser-apis.json` or the final report, and state which actual browsers and extension paths were exercised versus left unverified.
- Update `docs/architecture.md`'s "The generic package" section to describe the delivered behaviour instead of "a placeholder... styles nothing yet".
