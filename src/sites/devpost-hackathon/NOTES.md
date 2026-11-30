# Devpost hackathon pages

**Status (honest).** The package `devpost-hackathon` (`https://*.devpost.com/*`, apex and known non-hackathon hosts excluded) is built and passes `npm run verify` and the fixture browser suites. It has been run only against local fixtures and a synthetic contrast page, never against a live hackathon page with the theme applied. Nothing here is marked working on a live site. Items under "Checked" have a recorded run, items under "Not checked" have none. The live-page survey (logged out, Chrome 158 via the Chrome DevTools MCP) happened before any package code existed.

# Update 2026-11-29 (round 4): banner rim moved into the stage, over the image
The page-side ring from round 3 (`.row:has(> #logo-container)::before`, plus `overflow: hidden` on `#logo-container` and `#challenge-header`) is removed from `theme.css`. `banner.js` now draws the rim itself: `.bn-frame` holds `.bn-well` (plate, demon image, seal, clipped to an inner chamfered octagon) and `.bn-rim` on top (steel ring, 14 px thick, 20 px outer chamfer, rivets at the corners and top/bottom midpoints, `clip-path: polygon(evenodd ...)` as for `#main`). Reason: the user wanted the metal on top of the corpse image, and the image lives in the Shadow DOM stage, above any page-side element. The stage host sits under `<html>`, so it cannot inherit `--mk-steel-aged` and `--mk-rivet` from `body:has(#challenge-header)`; `banner.js` copies them from `getComputedStyle(document.body)` at start. The rim is non-interactive and hidden from assistive technology like the rest of the frame. The image stays `object-fit: contain`: the live logo row is about 120 px tall (Kiroween, 1020 px wide, via DevTools), so the corpse is small with black on either side.
- **Checked:** `npm run verify` (226/226), `npm run test:browsers` (83 passed, 1 skipped; Chrome, Edge, Firefox on fixtures), `test:extension` (Chromium), `test:extension:firefox` (161). Screenshots of the real built package on `overview-tab.html` in Chrome at 1280 and 375 px: rim, chamfers and rivets drawn over the image. One test selector changed (seal is inside `.bn-well`).
- **Not checked:** a live hackathon page with the theme (Cloudflare blocked automated Playwright; only the DevTools measurement above), pixel output in Edge and Firefox, whether the page's `#global-nav` clip interacts with the rim. `clip-path` `polygon()` with `calc()`/`var()` and `evenodd` reuse the `#main` ring findings.
- **Menus over the banner.** The stage is above the page, so the open `#global-nav .dropdown` menus went behind the demon frame. `banner.js` now cuts each visible menu's rect out of the frame's `clip-path` (`bannerClipPath`, even-odd polygon) and re-lays out on click, hover, focus and class/style changes inside `#global-nav`. Checked on the fixture in Chrome with a forced-open menu (the hole appears, the menu is fully visible); the real Devpost dropdown markup and hover behaviour were not checked (the `.dropdown` class comes from the earlier survey).
- **Taller strip, thinner rim.** `theme.css` gives `#challenge-header #logo-container` `aspect-ratio: 4 / 1` (3 / 1 at 700 px and narrower), `max-height: 280px`, so the demon strip is taller than the logo and the 3:1 image fills more of it. This is the one deliberate exception to "no size changes" in the theme CSS: the page below moves down by the extra height. The rim is now 10 px thick (20.1 px inner chamfer, 7 px rivets). Fixture screenshots in Chrome at 1280 (1120 x 280), 1024 (1008 x 252) and 375 px (359 x 120): demon reaches most of the width, no new horizontal overflow (the 1298 px scrollWidth at 1280 predates this). Live page not checked; a `min-height` here made the row wider than the phone viewport, so none is used.
- **Thicker lip, left-aligned demon, lid.** Rim is 16 px (24 px outer chamfer, 10 px rivets). The demon image is drawn inside the opening (inset by the rim), left-aligned at its own 3:1 aspect. `bannerParts` (pure, tested) gives the image width and where the lid starts; the lid (`.bn-lid`: steel texture, bevel, two rivets, a red five-point-star sigil in two ticked rings, inline SVG, `aria-hidden`) covers the rest of the opening and runs under the right rim. It is not drawn when less than 24 px would show. The seal for a banished demon is sized to the image only. The rim size lives in `BANNER_RIM` in `banner.js` and is written to the frame as CSS variables. Fixture screenshots in Chrome at 1280, 1024 and 375 px; at 375 px the lid is about 60 px wide and the sigil is small. Not checked: a live hackathon page, Edge and Firefox pixels.
# Update 2026-11-29 (round 5): one cycle per demon, Overview only, marked paragraphs, theme kept across page loads
**This replaces the ritual described further down.** Sections below that mention the First_Tag, the Tag_Table, Method_Rules, per-tab riddles, `method-rules.js` or `tag-table.js` describe the retired mechanic. Those files and the `hackathon first tag` anchor are gone.
- **The mechanic.** Each demon has one fixed cycle of the three seals (`cycles.js`: horned-widow A, B, C; pale-hollow B, C, A; wrapped-brute C, A, B). The player clicks seals on the **Overview tab** in that order. A seal is judged by its kind only (`judgeClick(step, click, sequence)`), so any paragraph carrying the right seal counts. A wrong seal is a Mistake as before: back to step 0, stage up, three Mistakes kill, three correct clicks exorcise. Resources and Rules carry no seals. The scramble font still applies on those tabs, and the Visit continues there.
- **Placement.** `selectRitualParagraphs(count, seed)` picks up to 9 of the first 200 eligible Overview paragraphs without repeats and deals the seals 0, 1, 2, 0, 1, 2... over them in shuffled order, so each seal appears whenever there are three paragraphs. Fewer than three paragraphs place nothing (the page cannot be solved, as before). Same seed and count give the same layout, so a reload shows the same paragraphs.
- **Marked paragraphs.** A correct click records the paragraph's position in `visit.marks`. Marked paragraphs get a gold wash, a 6 px gold edge and glow (background and shadow only, so nothing changes size), the check mark on the seal, `cursor: default`, and a short flash on the newest one (no-preference motion only). They are not in the keyboard list, and a click on one is not judged, so it can't cost a Mistake. A Mistake clears every mark. Print drops the light.
- **Bestiary.** The rite page of each demon shows its cycle: the three seals on a ring joined by arrows (inline SVG built from three indices by `bestiaryCycleMarkup`), START over the first seal, a caption naming the seals in order, and short instructions. The tag table, tag rules and riddle pages are gone (7 pages instead of 11). The home-page package still prints the riddles and the tag table, so `scripts/generate-devpost-bestiary-data.mjs` reads them from the frozen snapshot `assets/devpost/legacy-ritual-rules.mjs` and writes the full data to `src/sites/devpost/` (byte-identical to before apart from a comment) and a slim file (lore, stage notes, seals) to this package.
- **Visit_State** is version 2, key `spookify:devpost-hackathon:visit:v2`: `firstTag` is gone, `marks` is new, and `sequence` must equal the demon's cycle or the stored text is rejected. A v1 key is ignored (a new Visit starts; the old key is left in place, not deleted).
- **Theme kept across page loads.** Devpost tab changes are full page loads, which drop an injected theme. The package now has `"persist": true`. Applying it from the popup asks for the optional host permission `https://*.devpost.com/*` (first call in the click, for Firefox) and registers two content scripts: the theme CSS at `document_start` and `spookify.js` plus `boot/devpost-hackathon.js` at `document_idle`. Clear page unregisters them and reloads a page that came back this way (registered CSS cannot be removed with `removeCSS`). If the user refuses access, the page is themed once and the popup says so. The "Consequence" bullet under "Tab navigation" below is out of date for the same reason. See `docs/architecture.md` (Persistence) and `docs/compatibility.md`.
- **Checked.** `npm run verify` (240), `npm run test:browsers` (86 passed, 1 skipped: Chrome, Edge, Firefox on fixtures, including a real mouse click that lights a paragraph, a second click that does nothing, and a reload that keeps the light), `npm run test:extension` (Chromium: real adapter, real registered content scripts, a full page load brings the theme back, Clear page reloads it plain and later loads stay plain, applying another package unregisters), `npm run test:extension:firefox` (Firefox 161: the same, with `permissions.request` stubbed). Fixture screenshots of the rite page and the lit paragraphs in Chrome.
- **Not checked.** A live hackathon page with any of this; the real permission prompt in Chrome, Edge and Firefox (automation pre-grants or stubs it); Edge's extension host; Firefox 140 to 160; behaviour after an extension update (Firefox clears registered scripts, so the user applies again); a refused prompt in a real browser; the lit paragraphs over the real page's paragraph styles; the 375 px layout of the rite page. Registered scripts apply to every `*.devpost.com` page except the excluded hosts, including hackathon tabs other than Overview, Resources and Rules, where `startSite` runs but places nothing.
- **Follow-up: wrong clicks and the content frame.** A wrong click was not shown at all, so a wrong paragraph could be clicked again and again (each click a Mistake). The paragraph now goes into `visit.spent` (stored with the Visit, optional in older stored text): it is crossed out with a red line, a red wash, a red edge, a red cross on its seal, `cursor: default`, a short red flash (motion allowed), and it is ignored and left out of the keyboard list. A Mistake clears the gold marks but not the red ones; "Start again" starts clean. Cost: a spent paragraph no longer counts, so on a very short Overview (three to five seal paragraphs) a wrong click can leave a seal unavailable; with nine seal paragraphs each seal has three, so two wrong clicks cannot. The coffin frame of `#main` (Resources, Rules, 1270 px and wider) reached 26 px over the tab bar and the footer: `#container:has(#main)` now has 34 px of block padding at that width (fixture: 40 px between tab bar and frame). Checked in Chrome on fixtures at 1280 and 1400 px; not on a live page.
# Update 2026-11-29 (round 3): reverted the rounded coffin corners, framed the banner (and fixed containment)

A rounded-corner version of `#main::before` was tried and reverted at the user's request: the original
chamfered-octagon ring (round 2, below) was preferred as is, so `#main` and `#main::before` are back to
exactly their round-2 CSS. The user then asked for the same metal-ring treatment on the banner, where the
Top_Banner demon lies, then reported the first attempt did not look contained: a gap of plain ribbed wall
showed between the ring and the demon's black backing plate. Three iterations followed before the frame
and the plate shared one box.

- **The containment bug and its cause.** `banner.js`'s `bn-plate` (the demon's black backing) is sized and
  positioned from `#logo-container`'s own `getBoundingClientRect()`, drawn in the Shadow DOM stage above
  everything (`z-index: 2147483647`). The first attempt put the ring on `#challenge-header` with a hand-
  picked inset that did not match `#logo-container`'s real box (survey at 1400 px: `#logo-container` is
  flush with the banner's own top, flush with the 48 px tall `#challenge-navigation` at the bottom, and is
  the only child of a plain Foundation `.row` with a fixed 8 px gutter at every width, not the hand-picked
  numbers first used), leaving ribbed wall visible in the gap.
- **The fix.** `overflow: hidden` and a matching chamfer on `#logo-container` itself clip the plate's own
  corners to the ring's shape, so the plate fills #logo-container's box edge to edge (no separate gutter
  math to keep in sync with the plate, since both now share #logo-container's own box). The ring cannot be
  a pseudo-element of `#logo-container`, because that same `overflow: hidden` would also clip a
  pseudo-element of its own reaching past its box, and the ring has to sit outside the plate's rect (same
  size as the plate, it would be hidden under the plate's own paint, not visible as a border). So the ring
  is a pseudo-element of `#logo-container`'s own parent `.row` (`:has(> #logo-container)` finds the right
  one; it is a grandchild of `#challenge-header` through an unnamed `<header>`, not a direct child, which
  the first `:has()` attempt got wrong and silently matched nothing). `inset: -8px` against the row's own
  already-correct box, the same technique `#main`'s ring already uses against its own panel, just 8 px
  instead of `#main`'s 26 px, because this row's own gutter is a fixed 8 px at every width (unlike
  `#container`'s row, which widens past 1232 px) and 8 px is the most it can take without horizontal
  scroll. `#challenge-header` itself also gained `overflow: hidden`, discovered necessary because
  `#challenge-header`'s own box sits a few pixels inside its parent (the fixture's default `body` margin),
  so without it the -8px ring still poked past `#challenge-header`'s own edge.
- **A pre-existing, unrelated overflow bug found and left alone.** While isolating the above, `#main`'s own
  round-2 ring (`inset: -26px`) was found to cause the same kind of horizontal overflow at 1400 px in the
  `fixtures/overview-tab.html` fixture: `#main`'s row has an 8 px gutter there too, not the 33 px the
  round-2 comment assumed (that figure came from a live-page survey at a different width). Confirmed by
  toggling each ring's `display` independently with `!important` overrides that `#main`'s ring, not this
  round's banner ring, is the cause; the banner ring alone does not overflow at any width checked. `#main`
  was left exactly as round 2 wrote it: the 33 px figure needs a fresh live-page survey to resolve, not a
  guess made against the fixture, and it was not part of what the user asked for this round.
- **Checked:** `npm run verify` (226/226), `npm run test:browsers` (83 passed, 1 skipped), `npm run
  test:extension` (Chromium) and `npm run test:extension:firefox` (Firefox 161), all pass. The actual fix
  was verified against the real `banner.js` script (not CSS alone): `scripts/demo.mjs`'s fixture server
  plus a throwaway Playwright script applied the real built package to `fixtures/devpost-hackathon/overview-tab.html`
  and screenshotted the banner. Confirmed: the black plate now fills `#logo-container`'s box edge to edge
  with no ribbed-wall gap, the ring's rivets and chamfer are computed and present around it, and the ring
  alone (with `#main`'s pre-existing ring hidden) causes no horizontal overflow at 1400 px or 375 px.
  `clip-path: polygon(evenodd, ...)` and `:has()` reuse the compatibility findings already recorded for
  `#main`'s ring and for round 1 respectively, so neither was re-queried.
- **A tooling note, not a product change.** Manual live-page CSS injection (the `<link>`-into-a-live-tab
  workflow used in earlier rounds) stopped working mid-session: requests to the local dev server
  (`.cache/serve.mjs`) hung indefinitely from the page side even though the server answered `curl` directly,
  consistent with Chrome's Private Network Access policy blocking an `https://` page's request to
  `127.0.0.1` without permission this automation could not grant. `.cache/serve.mjs` now sends the PNA
  opt-in headers (`Access-Control-Allow-Private-Network` and an `OPTIONS` preflight response) in case that
  helps in a real browser session with a user able to grant the permission prompt, but it did not resolve
  the issue in this automated session, and the fix above was verified a different way (above). This file
  is dev-only and not part of the shipped extension.
- **Not checked:** Edge or Firefox running the real banner script together with this ring (the Playwright
  check above used the bundled Chromium only, via `channel: 'chromium'`, same as the project's other
  extension checks; the fixture and extension-check suites do cover Edge and Firefox, but they predate this
  specific containment fix only insofar as they assert the general contract, not a pixel-level screenshot of
  the banner). No live hackathon page (only `fixtures/`). No fallback edge for `#challenge-header`'s ring
  below 900 px; the banner keeps its plain look there, as in the previous attempt.

# Update 2026-11-29 (round 2): open coffin, riveted headers, steel sticky bar, bestiary photo swap

User feedback after the round below: make `#main` read as an open coffin with textured edges, give the
markdown section headers metal contrast, theme the sticky registration bar, use the home page's square
photographs in the Bestiary instead of the stage sprites, drop the three stage images from the book, and
move the Rite of banishing onto the (now empty) facing page.

- **Open coffin (`#main`):** the panel itself is a dark, blood-tinted lining (radial red glow top and
  bottom over enamel, deep inset shadow). A `#main::before` pseudo-element draws a ring of textured steel
  cut into a chamfered octagon with one `clip-path: polygon(evenodd, ...)` (outer 44 px chamfer, inner
  26 px thick ring, so the inner chamfer is 44 + 0.414 x 26 = 55 px), with 12 `--mk-rivet` background
  layers around it. The page's own clearfix uses `#main::after`, so `::before` was free. The ring sits
  `-26px` outside the panel and needs 33 px of gutter on each side, which the page only has at 1270 px and
  wider (`@media (min-width: 1270px)`); narrower pages get an inset steel box-shadow edge instead, so the
  ring never causes horizontal scroll. It is `pointer-events: none` and hidden in print.
  A `border-image` bezel approach was tried first and rejected: the width math did not read as a coffin
  shape and the bezel asset's own margin threw off the alignment. A `coffin-bezel` hardware token was
  added to `HACKATHON_TOKENS` for that attempt and removed again once the `clip-path` ring replaced it
  (`scripts/generate-devpost-materials.mjs`, regenerated after the revert).
- **Section headings:** `h3.section-title-left` (next to `span.section-title-line`, a page rule) becomes a
  bolted steel label: two `--mk-rivet` marks, a five-stop steel gradient, bone text with a hard shadow.
  `.section-title-line` becomes a steel bar. `h4.h2-title` (lighter sub-subheads) gets gold text and an
  etched underline rather than a full plate, so not every heading weight looks identical. Contrast: bone
  `#efeadb` on the plate's lightest band (`#5a6256` at the very top edge) is about 5.6:1, about 12:1 over
  the darker middle (comment math in `theme.css`, not independently measured with a contrast tool).
- **Sticky registration bar (`#register-bar`):** a child of `body`, hidden until the page scrolls past the
  hero, then fixed to the top with the page's own white background and dark text. Restyled as a steel
  plate with a `--mk-screw-slotted` screw in each corner, bone title and deadline text, and the same
  blood-red join button used elsewhere. Mirrors the sidebar's treatment, per the request.
- **Bestiary photographs:** the book now shows `BESTIARY_PHOTOS` (the square candid photographs already
  used in the home page Bestiary) instead of a `STAGE_IMAGES` sprite. `scripts/generate-devpost-hackathon-images.mjs`
  gained `readHomeImages()`, splitting the `DEMON_IMAGES` section of `src/sites/devpost/demon-images.js`
  from its `BESTIARY_PHOTOS` section, and copies the photographs byte for byte into `stage-images.js`.
  `bestiary.js` reads them through a new `bestiaryPhoto(demonId)`; the polaroid `<img>` switched from
  `object-fit: contain` / `height: auto` to `cover` / `height: 100%` to match the square crop. The three
  stage sprites are no longer shown in the book (they stay in `stage-images.js` for completeness, since
  the Banner_Demon script still shows them on the page itself).
- **Rite of banishing placement:** the `stages` page kind (three-up sprite stages plus the rite) is gone;
  a `rite` page kind now holds only the Rite of banishing, on the **left** page of its spread, written by a
  renamed `fillBestiaryRite` (was `fillBestiaryStages`). The right page is left empty on purpose (comment
  in `bestiary.js`), per the request rather than filled with anything invented.
- **Anchors:** `site.json` gained entries for `#main h3.section-title-left`, `#main .section-title-line`,
  `#main h4.h2-title`, `#register-bar`, its element-name list, and `#register-bar a.button`.
- **Checked:** `npm run verify` (226 tests, including the regenerated `stage-images.js` now carrying 12
  data URLs: 9 stage sprites plus 3 photographs, and a byte-equality test against the home page's
  `BESTIARY_PHOTOS`), `npm run test:browsers` (83 passed, 1 skipped, Chrome/Edge/Firefox fixtures),
  `npm run test:extension` (Chromium) and `npm run test:extension:firefox` (Firefox 161) all pass.
  The coffin ring, riveted headers and sticky bar were also checked live: CSS injected into
  `codegeist2026.devpost.com` (logged out) via a `<link>` element pointed at a local dev server (not
  through the extension), at about 1400 px wide. Confirmed by screenshot: the ring clips correctly with no
  horizontal overflow (`clientWidth === scrollWidth`), the rivets and steel gradient render on the section
  heading and sticky bar, and the sticky bar's screws and red button match the sidebar. `clip-path` with a
  `polygon(evenodd, ...)` value is Baseline Widely Available (MDN: supported since Chrome 37, Edge 79,
  Firefox 54 for the property, since January 2020 for the fill-rule syntax used here), so no engine gap is
  expected; this check did not use the newer `round` keyword, which Firefox and Safari do not yet support.
- **Not checked:** the coffin ring and new headers in Edge or Firefox on a live page (only Chromium was
  used for the live screenshot check above; the fixture and extension suites above do cover Edge and
  Firefox, but against the local fixture, not a live hackathon page). The narrow-viewport (`<1270px`) inset
  edge was exercised only by code review of the media query, not screenshotted live. The sticky bar's
  calendar/deadline hover and focus states were not re-checked after the steel restyle. The Help-Scout
  launcher's pulse animation was found to extend past `clientWidth` during this round's debugging
  (`BeaconFabButtonPulse`, a third-party element, `position: absolute` inside a clipped ancestor); it does
  not affect `scrollWidth` and predates this change, so it was left alone.

# Update 2026-11-29: hero contrast, riveted sidebar, runic scramble

- **Structure finding (live, codegeist2026 and kiroween):** `#introduction` is a child of `body` that comes before `#container`, not inside it. It holds the title, tagline, join button, eligibility list and `#challenge-information`. The earlier theme and fixtures assumed it was inside `#container`, so the hero kept the page's dark text on the dark wall. `#container` holds `#main > #challenge-description`. The fixture `overview-tab.html` now has the live structure. Consequence: the scramble region and the Symbol paragraphs (`#container p`) do not include the hero text, so title and tagline stay readable.
- **Hero:** bone title and tagline with a hard shadow, gold small-caps eligibility heading. All `#container` content rules now also apply under `#introduction`. The transparent-box rule uses `:where()` so the named plates win on order.
- **Information panel:** shaded steel plate with a slotted screw (`--mk-screw-slotted`, now in the hackathon `material-assets.css`) in each corner as background layers. The white table, host pill and calendar button are restyled (steel, paper, paper). Links are gold, icons muted bone.
- **Scramble font:** replaced the generated diamonds with Noto Sans Runic (Google Fonts, OFL), re-mapped onto Latin characters by `scripts/dev/build-runic-scramble.py`. See `assets/devpost/fonts/README.md`. The font is a development-time build; the shipped file is the committed woff2 as a `data:` URL (about 5 KB).
- **Checked:** live codegeist2026 (logged out, 1280 and about 500 px wide, Chrome via DevTools MCP) with the theme CSS plus the scramble sheet applied as an adopted stylesheet, not through the extension. `npm run verify`, `npm run test:browsers` (Chrome, Edge, Firefox fixtures), `npm run test:extension` (Chromium) and `npm run test:extension:firefox` (Firefox 161) pass. Contrast on the hero and sidebar was judged from screenshots and computed colours, not measured per pixel.
- **Not checked:** other tabs and hackathons with the new CSS, the open calendar menu, hover states, the scramble glyph look in Firefox and Edge on a live page, `!important` in the CORS-blocked page sheets (computed colours matched the theme on the surveyed elements).

Contents: 1 Status and checks, 2 Known gaps, 3 Design decisions (images, storage, navigation, font, banner, styleOrigin), 4 Theme CSS and contrast, 5 Browser verification, 6 Live-page survey (reference data, unchanged).

# 1. Status and checks

| Claim | Evidence | Where |
| --- | --- | --- |
| Package builds, generators are fresh, unit and property tests pass | `npm run verify` | Node |
| Apply, clear, repeat apply, replacement, Visit resume, blocked `sessionStorage`, Bestiary, reduced motion, tab bar clickable, Symbols follow in-page tab changes, tab with no paragraphs | `tests/browser/devpost-hackathon.spec.mjs` on `fixtures/` | installed Chrome, installed Edge, Playwright Firefox |
| Real extension path (`insertCSS`, USER origin, popup adapter): apply, repeat, replace, clear, tab changes | `npm run test:extension` | Playwright Chromium only |
| Same path in a temporary add-on, and the page-realm `adoptedStyleSheets` fallback | `npm run test:extension:firefox` | installed Firefox 161.0 |
| Scramble font loads from its `data:` URL | fixture suite (with `font-src 'self' data:` sent by `scripts/demo.mjs`) | the three browsers above |
| Live pages send no CSP, so `data:` fonts and images are allowed | survey: response headers of 6 documents on 3 hackathons | Chrome DevTools MCP |
| Tab changes are full page loads | survey: one script click on kiroween destroyed the script context | Chrome DevTools MCP, once |

**Not checked** (no recorded run): the theme applied to any live hackathon page (cascade against the CORS-blocked `assets.devpost.com` sheets, any page `!important`); a real full-page tab navigation with the extension; Edge or branded Chrome loading the extension (branded builds cannot sideload; Edge ran the fixture suite only); Firefox before 153 natively (only the forced fallback ran, on 161); reduced motion through the Firefox extension path; screen readers; logged-in pages; hackathons on custom domains; open, hover and focus states of the real dropdowns and mobile accordion; the 375 px layout with the theme; the Top_Banner demon over real banner art; whether `#global-nav` is fixed or sticky (so the banner clip below it is untested); the live page font stack and the font's space width against it; the Help_Button position with the Bestiary button; package size of the built extension (the build defines no limit and none was measured).

# 2. Known gaps

## Popup clear and the Visit key (Open Question 3)
The engine (`src/core/runtime.js`) aborts the lifetime signal with no reason and passes no `cleared` flag, so the package cannot tell a popup clear from `pagehide` or from replacement. Therefore `clearVisit` is never wired to the abort signal, and:
- **Popup "Clear page":** the platform removes the injected theme CSS (`removeCSS`) and the engine stops the package, which removes the Stage, Symbols, banner, Bestiary and the scramble sheet (fixture suite and extension checks: stage and sheets gone, page restored). The **Visit key is kept**, so the next apply resumes the same Visit and a reload after the clear does not erase it. Requirements 21.1 and 21.5 are met for everything except the key. This is a known gap, not a pass.
- **Death_Screen "Clear theme":** erases the Visit key and stops everything the package's scripts own (scramble sheet, Symbols, banner, Bestiary, dispatch, listeners), then dismisses itself. A script cannot remove the theme CSS that the platform injected, so **the theme CSS stays until the popup clears it** (`start.js`, `onClear`). Calling the button "Clear theme" overstates what it does for the CSS.
- **Death_Screen "Start again":** erases the key and creates a new Visit (new kind and seed).
- Closing the gap needs an abort reason or `cleared` flag from the engine. That engine change was not made.

## Visit_State is the one storage exception (Requirement 16.11)
The package never writes page attributes, classes, inline styles, elements, cookies or `localStorage`. The one exception is a single `sessionStorage` key, `spookify:devpost-hackathon:visit:v2`, scoped to the hackathon origin by the browser (one Visit per hackathon host, per tab session). It holds the version, Demon_Kind, seed, step, mistakes, stage and outcome. **Page scripts on the same origin can read, change or delete it** (a content script in the isolated world shares `sessionStorage` with the page). Anyone can therefore read the demon kind and progress, or rewrite the state to win. This is accepted because the game has no stakes. `parseVisit` rejects malformed JSON, unknown versions and out-of-range values, and a rejected value starts a fresh Visit. If `sessionStorage` throws, the Visit lives in memory only and the live region says progress will not carry across tabs. Not checked: other storage a page script may hold.

## Scramble is visual only (Requirements 5.1, 5.10, 5.12)
The font swap changes no text node, so selection, find in page, copy and screen readers still get the real text. Consequence: sighted players cannot read the Scrambled_Region while screen reader users can. The page is not equivalent for the two groups, and no non-visual version of the game exists. Not checked with a screen reader. Printing prints scrambled text while a Visit is active.
**Characters outside the font** (anything beyond printable ASCII and – — ‘ ’ “ ” …, for example accented letters, CJK, emoji) are drawn by `sans-serif`, not by the page's own font, because a font-family list cannot name the page's font. That differs from Requirement 5.11 for those characters, and they stay readable while scrambled. Icon fonts (`i`, `[class*="fa-"]`), form fields and buttons are excluded by the rule.

# 3. Design decisions

## Image to kind and stage (Requirements 9.1 to 9.5)
See the table in "Demon stage images" below. The mapping was made by viewing each PNG, not from file names. It is correct only as far as that viewing was.

## Tab navigation: found and how it is re-applied (Requirements 17.1 to 17.7)
- **Found:** one scripted click on the Overview "Resources" link on kiroween was a full document load (script context destroyed). `window.Turbo` and `window.Turbolinks` are undefined. Rules, other tabs and the other hackathons were loaded by URL, not by click. Participants, Updates and Discussions were not checked.
- **Consequence (superseded by round 5):** `pagehide` stops the engine on every tab change. The extension did not re-inject by itself (no content script was registered, the toolbar action injects). After a tab change the player had to use the popup again. The `sessionStorage` Visit makes the new start resume at the same demon, step, mistakes and stage. So "re-applied on each tab" means: re-applied by the popup, resumed from the Visit. Automatic re-application is not built and not claimed.
- **If a tab changes in-page** (not seen on the surveyed pages): `startSite` still works, and a bounded `MutationObserver` in `symbols.js` re-places Symbols within 1 s. This was exercised only with `pushState` plus a DOM change on fixtures. Fixtures are served under `/fixtures/...`, so tests set the path with `history.replaceState` before starting. A real full-page navigation with the extension was not run.
- Tab identity is by path only (`/` Overview, `/resources`, `/rules`). Everything else, including `/details/*`, is not a Content_Tab. robocall's Resources tab is `/details/resources` and so counts as no tab.

## Font space width (Requirement 5.4)
`scripts/generate-devpost-hackathon-font.mjs`: space and no-break space are empty glyphs with a **278/1000 em** advance (the Arial and Helvetica value). Marks are **560/1000 em**, close to average Arial text, so line lengths stay similar. The tolerance against the page's own font is **not measured**: the survey did not record the live computed font stack, and Circular (if used first by the page) is a little narrower than Arial by the generator's own comment, which is itself unchecked. Expect line breaks to differ from the unscrambled page. The font file is at most 40 KB (`MAX_FILE_BYTES`), original work under the SIL OFL 1.1 (`assets/devpost/fonts/OFL-spookify-scramble.txt`).

## Top_Banner fallback (Requirement 8.10)
See "Banner demon" below. The anchor is `#challenge-header #logo-container`, then `#challenge-header h1.header-image`. With neither present, the demon frame sits at the top of the viewport, centred, at most 560 px wide. The fallback was exercised on fixtures only. The anchors were surveyed on three live hackathons, the frame placement on live art was not checked.

## `styleOrigin`: `author` (Requirement 3.5)
`site.json` says `"styleOrigin": "author"`. Reason: the survey found no `!important` in the per-hackathon `<style>` block, no inline style on `#challenge-header` or its `h1`, and `theme.css` uses id-based selectors with `body:has(#challenge-header)` that outrank the page's class selectors. **Not checked:** the CORS-blocked `assets.devpost.com` sheets. If a live check finds a page `!important` rule on a restyled element, switch the affected rules to `user` and record the reason here.

# 4. Package notes (images, banner, theme CSS)

## Demon stage images (Requirements 9.1-9.5, 9.8)
`stage-images.js` is generated by `node scripts/generate-devpost-hackathon-images.mjs` (`--check` fails when stale or when a `data:` URL exceeds 150 KB). `STAGE_IMAGES[kind]` is `[stage 1, stage 2, stage 3]`. Stage 1 is copied from `src/sites/devpost/demon-images.js`; stages 2 and 3 are encoded from `assets/devpost/`. The file names do not say which demon is which, so the mapping below was checked by viewing each PNG. The design's starting table was wrong in places (`-8` and `-13` are not what it assumed: `-8` is the single-horned brute and `-13` is a square photo, not a sprite).

| Demon_Kind | Stage 1 (closed, reused) | Stage 2 (half open) | Stage 3 (fully open) |
| --- | --- | --- | --- |
| `horned-widow` (two horns, long hair, ragged dress) | `Sleeping Horned Demon Sprite-1` | `Drowsy creature with half-open eyes-10` | `Demon sprite with fully open eyes-5` |
| `pale-hollow` (hornless, three-eyed, grey shift) | `Hornless Three-Eyed Demon at Rest-2` | `Three-Eyed Creature with Half-Open Eyes-12` | `Demon Sprite with All Three Eyes Open-6` |
| `wrapped-brute` (single horn, charcoal wrap) | `Single-Horned Creature in Charcoal Burial Wrap-3` | `Half-open gaze of a horned demon-16` | `Demon sprite with eyes fully open-4` |

Unused: `-7` (pale-hollow, eyes barely open), `-8` (wrapped-brute, barely open), `-9` and `-11` (not viewed). Stages 2 and 3 are 896x299; all nine images are at most 138.6 KB, 1.1 MB in total. `scripts/build.mjs` and `scripts/lib/` define no package size limit, so none was enforced; the extension build size was not measured.

## Banner demon (task 8.1, Requirements 8, 15.3)
`banner.js` draws the demon in the Stage, in a frame positioned from the bounding rect of `#challenge-header #logo-container` (fallback `#challenge-header h1.header-image`), updated on scroll, resize and `ResizeObserver`. The frame has an opaque plate, so the original logo image is covered visually and stays in the page. The tab bar is never covered. If a fixed or sticky `#global-nav` overlaps the frame, the frame is clipped below it. Images cross-fade (opacity, plus a 1.04 to 1 scale when motion is allowed): 600 ms, or 120 ms opacity only with reduced motion. Banished shows the Stage 1 image at 0.4 opacity with a seal.
- **Fallback (Requirement 8.10):** with neither anchor present the frame sits at the top of the viewport, centred, at most 560 px wide. `anchored()` reports which one is in use.
- **Image error (8.11):** a failed image is dropped, the previous image and the plate stay, `bannerSeen()` stays false until an image has drawn.
- Live region: `role="status"` in the Stage; the state text is present at creation (not announced) and changes are announced.
- Not verified: any of this on a live page or in Firefox and Edge; the sticky top bar clip is untested because it was not surveyed whether `#global-nav` is fixed.

## Theme CSS (task 7.3, Requirements 3, 4, 5.1, 5.6, 5.7, 5.10, 5.12)

`theme.css` is plain author-origin CSS delivered by `insertCSS`. Every rule starts with `body:has(#challenge-header)` (or `html:has(...)`), so a page with no hackathon banner matches nothing. It changes colour, background, border, shadow, outline and the heading font only. No padding, margin, size, position of page boxes or order, so the page layout is the page's own. The only added boxes are two pseudo-elements: the viewport vignette (`body::after`, no pointer events, hidden in print).

**Materials.** `material-assets.css` is generated, with `--mk-*` data: URLs for five textures (enamel, steel, paper, ribbed metal, grime), copied from the same kit as the home page package. `scripts/generate-devpost-materials.mjs` now writes both packages' files and `--check` (already in `npm run verify`) fails if either is stale. The copy is 533 KB; hardware tokens were left out to keep it small. `scripts/build.mjs` has no package size limit.

**Surfaces.** Page canvas and body: grime over enamel. Top bar and the three dropdown panels: enamel, with a flat `#14221d` under the texture so the panels are opaque. Banner: ribbed wall (replaces the per-hackathon colour and image; the logo `img` stays). Tab bar: shaded steel plate, opaque; active tab is paper with ink text and a blood-red rule under it, so selection is not colour alone. Content wrapper: enamel; reading panels (`#main`, `#introduction`, `#challenge-description`) enamel plates, sidebar steel. Buttons: blood red with bone text. Tags: paper with ink text. Deadline label: bone on deep green. Form fields: paper with ink text, ink-soft border. Footer: ribbed wall. Tab_Navigation sits in the banner, outside `#container`, and keeps its own colours (Requirement 4.5).

**Contrast, rendered.** Measured with Playwright, Chrome 158 (installed Chrome, `channel: chrome`), on a **synthetic page** that mimics the surveyed structure with the page's light colours as the "page" styles and this theme's real CSS and textures on top. The worst case is the darkest or lightest background pixel (texture specks included) behind each element, with its text hidden, against the computed text colour, ignoring a 6 px edge.

| Element | Text on surface | Worst ratio |
| --- | --- | --- |
| Top bar link, sign-up link | gold `#dcc682` on enamel | 8.04, 10.37 |
| Dropdown item, title, subtitle (open) | gold or `#dfe2d2` on enamel | 9.73, 8.61, 9.80 |
| Tab, active tab | bone on steel plate, ink on paper | 11.46, 7.60 |
| Content paragraph, link, sidebar text, sidebar link | on enamel and steel | 8.47, 7.16, 9.32, 7.83 |
| Button, tag, deadline label | bone on blood, ink on paper, bone on green | 9.12, 7.53, 7.88 |
| Input placeholder (ink, italic) | on paper | 6.15 |
| Footer text, link | on ribbed wall | 8.88, 7.75 |

Borders, focus and selection use flat colours and are computed, not rendered: gold focus ring on enamel about 11:1, ink ring on paper about 10:1 (the ring colour switches on the active tab and form fields), input border ink-soft on paper about 6:1, panel border `#7d8c7e` on enamel about 4:1, steel and enamel separated from the page by an inset line.

**Not verified (Requirement 4.7).** Everything above is on synthetic markup, in Chromium only. Not checked: real hackathon pages with this CSS applied (cascade against the CORS-blocked `assets.devpost.com` sheets, including whether any `!important` rule beats a rule here), the open, hover and focus states of the real dropdowns and mobile accordion, the tab bar over the real banner art (it has its own opaque plate, so it should not depend on it), the 375 px layout, tooltips (no hook found), the real search field and other form fields, the logo `img` on the dark banner (a dark logo on a transparent background may be hard to see; the demon banner of task 8.1 will cover it), Firefox and Edge.

**`styleOrigin`.** Left at `author`. The survey found no `!important` and no inline style on the banner, and the other rules use id-based selectors that outrank the page's class selectors. Nothing proved `user` is needed. If a live check finds a page `!important` rule on a restyled element, switch only the affected rules (and record why here), as Requirement 3.5 asks.

**Anchors added to `site.json`** for the selectors `theme.css` uses: the `html` root, element-name lists inside `#container`, `#global-nav`, `#challenge-navigation` and `#devpost-footer`, `#container a`, `a.button`, `button`, form fields, the dropdown items and the reading panels.

### Scramble hook (for task 8.3)

The scramble rule is deliberately **not** in `theme.css`. Any `font-family` rule on page elements replaces the page's own per-element fonts (and the Font Awesome icon font) for as long as the rule exists, and a `var()` fallback or `inherit` does not make it inert. So the rule and the font travel together in one stylesheet that the script owns, and removing that sheet is the off switch: no page attribute, class or inline style, and nothing left in the page after Exorcism or clear. Task 8.3 should adopt a constructed stylesheet with `adoptSymbolSheet(css)` (from `symbols.js`, same Firefox fallback) with exactly this text (`SCRAMBLE_FONT` is the data: URL from `scramble-font.js`; the CSP allows it, see above), keep the `{ remove }` handle, and call it on Exorcism and on abort:

```css
@font-face { font-family: "Spookify Scramble"; src: url("<SCRAMBLE_FONT>") format("woff2"); font-display: block; }
body:has(#challenge-header) #container *:not(:is(#challenge-header, #challenge-header *, #global-nav *, #devpost-footer *, #beacon-container *, input, select, textarea, button, option, i, [class*="fa-"])) {
  font-family: "Spookify Scramble", sans-serif;
}
```

- **Region (Requirement 5.6):** `#container` minus the banner and tab bar, top bar and dropdowns, footer, Help_Button, form fields, buttons and icon elements. The Bestiary and Death_Screen are in the Shadow DOM stage and are not reached by page rules.
- **Visual only (Requirement 5.1, 5.10, 5.12).** No text node is changed, so selection, find in page and assistive technology still get the original text. This is a **known accessibility gap**: sighted players cannot read the text, screen reader users can, and the page is not equivalent for both.
- **Characters outside the font** use `sans-serif`, not the page's own font, because a family list cannot name "the page's font". This differs from Requirement 5.11 for those characters. The sheet applies at author origin, so it needs the selector above to outrank the page's own font rules (checked against specificity only, not live).
- The sheet is unstyled for print on purpose (scrambled text prints scrambled while a Visit is active).

# 5. Browser verification

## Browser verification (task 11.2)

Run on 2026-11-29 on Windows. Nothing here was run against a live devpost.com page, only against `fixtures/`.

**Documentation checked.** MDN browser-compat data (MDN MCP `get-compat`): `:has()` Chrome 105, Edge 105, Firefox 121; `:focus-within` Chrome 60, Edge 79, Firefox 52; `Document.adoptedStyleSheets` Chrome 73, Edge 79, Firefox 101 (mutable array from Chrome 99, Firefox 101); `ResizeObserver` Chrome 64, Edge 79, Firefox 69; `sessionStorage` supported everywhere, access can throw when storage is blocked (handled in `visit-state.js`, tested above). `@font-face` is long supported. MDN data says nothing about `data:` font URLs, so that claim rests on the runs below. The Firefox content-script `adoptedStyleSheets` restriction (before Firefox 153) is the one already recorded in `docs/compatibility.md`. Not queried: Microsoft Learn MCP and Google Developer Knowledge MCP (Edge here is the Chromium engine, no Edge-specific API was added; no WebExtension API or permission changed).

**What ran and passed**

| Check | Browser | Result |
| --- | --- | --- |
| `npm run test:browsers`, new `tests/browser/devpost-hackathon.spec.mjs` (10 tests) plus the existing suites, 83 passed, 1 skipped (the Chromium-only accessibility tree test) | Playwright `chrome` channel (installed Google Chrome), `msedge` channel (installed Microsoft Edge), Playwright Firefox | passed in all three |
| `npm run test:extension` (real extension, `insertCSS`, USER origin, popup adapter) with the hackathon fixture added | Playwright Chromium only | passed |
| `npm run test:extension:firefox` (temporary add-on over WebDriver BiDi) with the hackathon fixture added | installed Firefox 161.0 | passed |
| `npm run verify` | Node | 225 tests passed |

The hackathon spec covers: apply (stage mounted, page markup unchanged, scramble font loaded from its `data:` URL, Visit stored), Symbols appearing on the overview path and following in-page tab changes within 1.5 s, a tab with no paragraphs, clear (stage and sheets gone, page restored, Visit key kept), applying twice, replacement by `devto`, Visit resume, `sessionStorage` blocked, Bestiary open and Escape, reduced motion (120 ms cross-fade), and the tab bar staying clickable. The two extension checks cover apply, repeat apply, replace, clear, reduced motion (Chromium) and tab changes through the real adapter. The Firefox check also forces the page-realm fallback (`adoptInPageRealm` from the shipped `symbols.js`) in a real content script: it reached page paragraphs and removed cleanly.

**Fixture server change.** `scripts/demo.mjs` now sends `font-src 'self' data:` for fixtures, so the data URL font is not blocked. Live hackathon pages send no CSP header (survey), so this mirrors them.

**Fixture path caveat.** Tab detection reads `location.pathname`, and fixtures are served under `/fixtures/...`. Tests set the path with `history.replaceState` before starting and use `pushState` plus a DOM change to simulate an in-page tab change. A real full-page tab navigation reloads the page and the package starts again; that was not exercised, only the equivalent in-page path.

**Not run / not verified**
- Real Edge or Chrome extension loading. Branded builds cannot sideload; only Playwright Chromium (extension path) and Firefox 161 (extension path) ran. Edge ran the fixture suite only, not the extension path.
- Firefox older than 153 natively. Only the forced fallback path ran, on Firefox 161.
- Reduced motion through the Firefox extension path (Firefox check runs with `ui.prefersReducedMotion` 0). Reduced motion in Firefox was covered by the fixture suite only.
- Live devpost.com pages (CSP, CORS-blocked page sheets, page `!important`, live tab navigation).
- Screen reader behaviour, and the Chromium accessibility-tree test is skipped for Firefox and Edge in the existing suite.
- Popup clear followed by a reload does not clear the Visit (recorded gap, unchanged).

**Source bug found and fixed.** The Home package Bestiary (`src/sites/devpost/bestiary.js`, from task 6.3) added `<details>` sections. The focus trap listed only buttons, and turning the page rebuilt the sections, so focus on a summary was lost and Escape did not return focus to the Stage button. The existing `tests/browser/devpost.spec.mjs` "focus returns" test caught it in all three browsers. Fix: the trap now includes `summary`, and `step()` moves focus to the close button if the page turn dropped it. The DOM stub in `tests/devpost-bestiary.test.mjs` now accepts a comma list of tags.

# 6. Live-page survey (reference data, task 1)

Survey (task 1 of `.kiro/specs/devpost-hackathon-detail-theme/`) plus the scaffold from task 2.1. The folder holds `site.json` (scope and anchors), `material-assets.css` and `theme.css` (task 7.3, section "Theme CSS" at the end). Script wiring is task 8.3. Nothing here is marked as working: the package builds, and the CSS was checked only on a synthetic page (see "Theme CSS").

Surveyed 2026-11-29 (server `date` header) with the Chrome DevTools MCP in isolated profiles. State: logged out, light (the pages ship no dark mode), language `en`, desktop layout width about 1266 to 1274 px (1280 window minus scrollbar) and 360 px (375 window minus scrollbar, width-only emulation `375x812x1`, no mobile flag). Only selectors, counts, hostnames and computed values are recorded. No page HTML, cookie values, `data-*` values, submission slugs or user data are kept.

## Summary

- A hackathon lives on its own `<name>.devpost.com` host. The Overview is `/`, the Resources tab is `/resources`, the Rules tab is `/rules`. Moving between tabs is a **full page load** (no client-side router).
- The banner is `div#challenge-header`. Its background is set by a per-hackathon `<style>` block in `<head>` (not inline, no `!important`). The tab bar `#challenge-navigation` is a **child of `#challenge-header`**, so the banner element also holds the tab labels.
- The First_Tag is the first `.theme-label` inside `#challenge-information`. It exists on the Overview only, and a hackathon with no tags has no tag block at all.
- No `Content-Security-Policy` header (or CSP `<meta>`) on any hackathon document checked. `data:` fonts and images are allowed.
- No shadow roots, no custom elements, no Turbo or Turbolinks. Help Scout Beacon is present on every page.
- `<p>` counts vary a lot per tab and per hackathon: the Resources tab can hold none, the Rules tab can hold about 180. The solvability risk (Requirement 11.6) is real.

## Survey scope and caveats

| Hackathon (host) | Tags | Pages loaded |
| --- | --- | --- |
| `kiroween.devpost.com` | 3 | Overview, Resources, Rules, at 1280 and 375 px |
| `codegeist2026.devpost.com` | 3 | Overview, at 1280 and 375 px, CSP of `/`, `/resources`, `/rules` |
| `robocall.devpost.com` | **0** | Overview at 1280 and 375 px, Resources and Rules, `/details/*` pages |

- Cloudflare returned a "Just a moment" page when a second navigation was made inside one isolated context. A fresh `isolatedContext` per page load worked. The `/api/hackathons` scan (below) logged 25 HTTP 429 responses, so its counts are a lower bound.
- Not checked: logged-in pages, hackathons on custom domains, Participants, Project gallery, Updates, Discussions, FAQ pages of kiroween and codegeist, dark colour scheme (none offered), other locales, A/B variants, any non-hackathon subdomain page loaded directly.

## Hosts, paths and navigation (Requirement 2.1)

| Tab | Host | Path | Notes |
| --- | --- | --- | --- |
| Overview | `<name>.devpost.com` | `/` (query strings such as `?ref_content=...` are possible) | `body#body-challenges.controller-challenges.action-show` |
| Resources | same host | `/resources` | `body#body-pages.controller-pages.action-resources`. The route returns 200 even when the hackathon's tab bar does not list it (robocall) |
| Rules | same host | `/rules` | `body#body-pages.controller-pages.action-rules` |

- The tab bar differs per hackathon. kiroween lists Overview, a "my submissions" link (path starts with `/submit-to/`), `/participants`, `/resources`, `/rules`, `/project-gallery`, `/updates`, `/forum_topics`, `/details/faqs`, `/details/credit-info`. robocall lists `/`, `/participants`, `/rules`, `/project-gallery`, `/updates`, `/forum_topics`, `/details/criteria`, `/details/resources`, `/details/faq`. robocall's Resources tab is a custom page at `/details/resources` (10 `<p>`), not `/resources`. `/details/*` pages are `controller-pages action-show`, not Content_Tabs.
- **Full page load, checked once:** a script click on the Overview "Resources" link on kiroween destroyed the page's script context (a document navigation). No `pushState` wrapper was able to run afterwards. Rules and the other pages were loaded directly by URL. `window.Turbo` and `window.Turbolinks` are undefined, jQuery (`$`) is present. The engine's `pagehide` stop therefore clears the package on every tab change, and the Visit_State must survive in `sessionStorage` (per host, so one key per hackathon).
- Not checked: whether the Participants, Updates or Discussions tabs behave differently.

## Top_Banner (Requirement 2.2)

- **Hook:** `#challenge-header` (`contract`, hand-written id). It exists on Overview, Resources and Rules on all three hackathons. Children: `header > .row > #logo-container > h1.header-image > a > img` (the hackathon logo or banner art, hosted on `cloudfront.net`, has alt text) and `#challenge-navigation`.
- **Background method:** the stylesheet, via a `<style>` block in `<head>` that is per hackathon and targets `#challenge-header` by id (`background: <colour> url(...) center; background-size: cover`). kiroween adds a second `#challenge-header { background-image: url(...) }` rule. robocall sets only `background: #0055a5 no-repeat center` (a solid colour, no image). The element has **no inline `style` attribute** and the block has **zero `!important`**. A theme rule with an id selector placed later wins on specificity ties only by order, so use `#challenge-header` plus a body class, or the `::before` overlay below, rather than relying on order.
- **Colour and image vary per hackathon.** Observed computed colours: `#9943ff` (kiroween), `rgb(0, 62, 84)` (codegeist), `#0055a5` (robocall). The `img` in the h1 is a separate foreground element, 735 x 78 natural on kiroween, so covering "the original banner image" means covering both the element background and the `img`.
- **Sizes (width x height of `#challenge-header`, which includes the 48 px tab bar on desktop):**

| Hackathon | 1280 window | 375 window |
| --- | --- | --- |
| kiroween | 1266 x 168 (`h1` 1170 x 78, `img` 735 x 78) | 360 x 137 (`h1` 360 x 41, `img` 360 x 38) |
| codegeist2026 | 1274 x 246 (`h1` 1170 x 156, `img` 1170 x 156) | 360 x 144 (`h1` 360 x 48, `img` 360 x 48) |
| robocall | 1273 x 246 (`h1` 1170 x 156, `img` 1058 x 156) | 360 x 149 (`h1` 360 x 53, `img` 360 x 53) |

- No horizontal scroll at 375 px on any of the three pages (`scrollWidth` equals the viewport).
- **Consequence for the design:** the banner element holds the tab labels, so a full-size overlay on `#challenge-header` would cover Tab_Navigation (Requirement 4.5). Position the demon image on `#challenge-header h1.header-image` or `#logo-container`, or use the Stage fallback.

## First_Tag and tag counts (Requirement 2.3, 2.8)

- **Hook:** `#challenge-information .theme-label` (`#challenge-information` is a `contract` id, `.theme-label` is a readable class, `structural`). The first match in document order is the First_Tag. Inside `#challenge-information` the tags sit in `section.info > div.info-with-icon > div.info > a > span.label.theme-label`. The tag icon (`i.fas.fa-tag`) is an icon class, not a hook. Each tag is a link to `/hackathons` (the target is not recorded).
- **Where it is:** Overview only. On `/resources` and `/rules` there are **0** `.theme-label` elements and no `#challenge-information` block. So Requirement 10.7 applies on every Content_Tab other than the Overview. (Assumption 17 holds: the tags are in the Overview sidebar.)
- **Counts:** kiroween 3 (Beginner Friendly, Machine Learning/AI, Open Ended). codegeist2026 3 (Machine Learning/AI, Enterprise, Productivity). robocall **0**: the tag row is absent entirely (the same `#challenge-information` block holds only calendar, globe and landmark rows). A scan of the public listing API (`/api/hackathons`, about 1,590 pages of 9) found at most three tags on any hackathon in a sample of 540 ended hackathons: 3 with none, 91 with one, 71 with two, 375 with three. Hackathons with no tags exist (examples: `robocall`, `hajjhackathon`, `gearapp`).
- **`.theme-label` also occurs on the Devpost home page and the listing page** (14 on the home page themes table). The package's `matches` and anchors must be scoped to `#challenge-information` so the class is never read elsewhere.
- **Tags seen on the Home_Package home page (14, in table order):** Beginner Friendly, Machine Learning/AI, Open Ended, Social Good, Education, Web, Design, Productivity, Enterprise, Low/No Code, IoT, Health, Gaming, Databases.
- **Tags seen on Hackathon_Pages and the hackathon listing (29 distinct, alphabetical, includes all 14 above):** AR/VR, Beginner Friendly, Blockchain, COVID-19, Communication, Cybersecurity, Databases, Design, DevOps, E-commerce/Retail, Education, Enterprise, Fintech, Gaming, Health, IoT, Lifehacks, Low/No Code, Machine Learning/AI, Mobile, Music/Art, Open Ended, Productivity, Quantum, Robotic Process Automation, Serverless, Social Good, Voice skills, Web. Two independent scans (540 ended hackathons, then upcoming, open and ended pages up to about page 1490) returned the same 29. The Tag_Table (task 3.1) must cover all 29.
- The listing page also shows sponsor labels such as "Kiro" or "Atlassian" in `.label` elements. Those are not `.theme-label` and are not tags.

## Paragraph structure (Requirement 2.4)

Counts are `<p>` elements outside `#global-nav`, `footer`, `#register-bar`, `#challenge-header`, `#challenge-navigation`, `#beacon-container` and `#lightbox`.

| Hackathon | Overview | Resources | Rules |
| --- | --- | --- | --- |
| kiroween | 45 | 27 | 179 |
| codegeist2026 | 35 | not loaded | not loaded |
| robocall | 13 | **0** (also `/details/resources`: 10) | 174 |

- **Overview regions with `<p>`:** `#challenge-description` (6 to 7), `#challenge-requirements` (5 to 14), prize items (about 17 on kiroween, ids that end in digits, never use), `#judges` (1 to 10), `#challenge-information` (2), `#content-sidebar` (1), `#challenge-eligibility` and `#primary` (robocall). Two non-content `<p>` elements sit on the Overview: `p#date-info-tag.cp-tag` (the "n more days to deadline" label) and 2 `<p>` inside the hidden `#eligibility-countries-modal`. A Ritual_Paragraph should exclude both.
- **Resources and Rules:** all content `<p>` sit inside `#main` (`div#container > div.row` on these tabs). `#introduction` exists only on the Overview.
- **Common container:** `#container` exists on the Overview, Resources and Rules (`div#container`) and contains all content on all three tabs.
- **Tab with none:** robocall `/resources` renders the page chrome and an empty `#main` with no text at all (0 `<p>`, container text length 0). Requirement 11.6's "tab has no eligible paragraph" case is real, so a Method_Rule that requires that tab cannot be solved on that hackathon.
- **Rules is large.** 174 to 179 content `<p>` plus page chrome is close to the 200-element sampling cap (Requirement 6.7), so a scan must stop at the cap and cannot assume it saw every paragraph.

## Content-Security-Policy (Requirement 2.5)

- Document responses for `kiroween.devpost.com/`, `codegeist2026.devpost.com/`, `/resources`, `/rules` and `robocall.devpost.com/`, `/rules` carry **no** `Content-Security-Policy` and no `Content-Security-Policy-Report-Only` header, and the only `<meta http-equiv>` is `X-UA-Compatible`. Read with a same-origin `fetch` in the page, and with the network panel for kiroween's `/`.
- `font-src` and `img-src` are therefore unrestricted by the document. `data:` fonts (Scramble_Font) and `data:` images (stage images) are allowed. Requirement 5.5's alternative delivery is not needed.
- Other headers of note: `x-frame-options: SAMEORIGIN`, `x-content-type-options: nosniff`. Behind Cloudflare.
- Not checked: whether a header is added on other routes or only for some visitors.

## Tab_Navigation, menus and dropdowns (Requirement 2.6)

Contrast ratios below are WCAG ratios computed from computed colours composited over ancestor backgrounds (flat colours only). Items marked "image" sit on a background image whose pixels were not sampled. Measured on codegeist2026 Overview at 1280 px, logged out.

| Element | Hook | Tier | Text on background | Ratio |
| --- | --- | --- | --- | --- |
| Tab bar | `#challenge-navigation` (child of `#challenge-header`) | `contract` | | |
| Tab link | `#challenge-navigation li:not(.active) a` | `structural` | white on dark flat estimate (image) | 14.85 |
| Active tab | `#challenge-navigation li.active a` | `structural` | `rgb(25,35,37)` on `rgb(245,247,247)` | 14.93 |
| Global bar sign-up link | `#signup-link` | `contract` | `rgb(0,62,84)` on white | 11.56 |
| Dropdown panel item | `#global-nav .panel-content a` | `structural` | `rgb(31,120,209)` on `rgb(245,247,247)` | 4.19 (below 4.5) |
| Dropdown product link | `#global-nav a.panel-product` | `structural` | same colours | 4.19 |
| Tag label | `.theme-label` | `structural` | `rgb(31,120,209)` on `rgb(232,245,253)` | 4.05 (below 4.5) |
| Status label | `p#date-info-tag` | `contract` | white on `rgb(35,161,150)` | 3.18 (below 4.5) |
| Sidebar link | `#content-sidebar a` | `structural` | `rgb(31,120,209)` on `rgb(245,247,247)` | 4.19 |
| Button | `a.button` | `structural` | white on `rgb(31,120,209)` | 4.50 |
| Footer text and links | `#devpost-footer` | `contract` | `rgb(35,49,54)` on `rgb(237,241,242)` | 11.81 |
| Description paragraph | `#challenge-description p` | `contract` | `rgb(35,49,54)` on white | 13.43 |

- **Structure:** the tab bar is `div#challenge-navigation.tabbed-navigation > .row > .small-12.columns > div.top-bar[role=navigation] > section.top-bar-section > ul.left > li`. The active tab is `li.active`. At 375 px a `span.toggle-button` is shown and the bar is 80 px tall on codegeist2026. The bar background on kiroween is `rgba(0,0,0,0.3)` over the banner image, so its contrast depends on the hackathon's own banner.
- **Global dropdowns:** `header#global-nav` holds three dropdown panels, `#join-a-hackathon-dropdown`, `#host-a-hackathon-dropdown`, `#resources-dropdown` (`.dropdown.main-menu-dropdown`), each opaque white (`rgb(255,255,255)`) with a `rgba(0,0,0,0.3) 0 1px 3px` shadow, and hidden (`display: none`) until opened. The toggles are `li.has-dropdown.not-click > a.main-link[href="#"]`. Their links use `#` hrefs and must not be intercepted. Mobile accordions use `a.accordion-tab` and `div.mobile`.
- **Not verified:** open menu and dropdown states (the panels were measured closed, so only their computed colours are known), hover and focus states, the register bar (`header#register-bar`, `role=none`, hidden at 1280 px logged out), tooltips, form fields and placeholders (no form field exists on the logged-out Overview), tab-bar text contrast against the real banner image pixels.
- Because banner colours vary per hackathon (see Top_Banner), do not rely on any page colour for contrast. The theme must set its own text and surface colours.

## Help_Button, shadow roots, iframes, navigation (Requirement 2.7)

- **Help_Button:** present on every page loaded. `div#beacon-container` holds `div.BeaconFabButtonFrame` (`position: fixed`, `z-index: 1049`, 60 x 60). At 1280 px: `right: 20px; bottom: 10px`. At 375 px: `right: 40px; bottom: 40px`. The frame class is third-party (`fragile`). Measure it, do not assume.
- **Shadow roots:** none (0 on kiroween Overview, kiroween Rules, robocall, codegeist2026). **Custom elements:** none on kiroween.
- **Iframes:** kiroween Overview has 4: a YouTube embed (770 x 433), a 1 x 1 tracker, a 0 x 0 titled frame, and the 60 x 60 Beacon frame. codegeist2026 has the same four. robocall has three (no video). Resources and Rules have no content iframes. Anything inside an iframe is out of reach of the theme.
- **Client-side navigation:** none found (see Hosts, paths and navigation). The page also appends `div#lightbox` and `div#lightboxOverlay` (an image lightbox) and `div#fb-root` to `<body>`.
- **Class names:** readable and hand-written (`header-image`, `theme-label`, `top-bar-section`). Hashed `data-v-*` style attributes were not looked for on these pages. No custom properties were enumerated: the two same-origin inline sheets and the cross-origin `assets.devpost.com` sheets (CORS blocked, rules not readable) were not scanned for `--*` tokens, so treat the pages as having no design tokens.
- **Cascade:** the per-hackathon `<style>` block has 0 `!important`, and neither `#challenge-header` nor its `h1` has an inline `style`. Whether the CORS-blocked `assets.devpost.com` sheets use `!important` on banner or nav rules was not read. Nothing seen so far requires `styleOrigin: "user"`. Decide at task 7.3 after checking with `get_css_styles` on the elements the theme restyles.

## Candidate anchors from the survey (the package `site.json` now declares its own)

| Selector | Tier | `min` from survey | Note |
| --- | --- | --- | --- |
| `#challenge-header` | contract | 1 | all tabs, all three hackathons |
| `#challenge-header h1.header-image` | structural | 1 | class name is readable, hand-written |
| `#challenge-navigation` | contract | 1 | inside `#challenge-header` |
| `#challenge-navigation li.active` | structural | 1 | |
| `#container` | contract | 1 | content on all three tabs |
| `#main` | contract | 0 | Resources and Rules only |
| `#introduction` | contract | 0 | Overview only |
| `#challenge-description` | contract | 0 | Overview only |
| `#challenge-information .theme-label` | structural | 0 | Overview only, absent when a hackathon has no tags |
| `body.controller-challenges.action-show`, `body.controller-pages.action-resources`, `body.controller-pages.action-rules` | contract (Rails route classes) | 1 each | tab identity; `controller-pages action-show` is a custom `/details/*` page |
| `#global-nav`, `#devpost-footer` | contract | 1 | page chrome, outside the Scrambled_Region |
| `#beacon-container`, `.BeaconFabButtonFrame` | fragile | 0 | third-party, created after load; note required |

## Non-hackathon subdomains for `excludeMatches`

Seen as link targets from the home page and hackathon pages, on a `*.devpost.com` host that is not a hackathon: `secure.devpost.com` (sign-in and registration links), `info.devpost.com` (product, blog, guides links), `help.devpost.com` (help centre link), `assets.devpost.com` (stylesheets and scripts). Also exclude `devpost.com` and `www.devpost.com`. `devpost.team` is a different registrable domain and `*.devpost.com` does not match it. These hosts were identified from links and asset URLs, **not loaded** and checked for anchors. Hackathon hosts seen: `kiroween`, `codegeist2026`, `robocall`, `firebasehybridaihackathon`, `redditgameofday2026`, `cognizant-agenticweb`, `qnx`, `deckthepixels`, `cloud9`, `arbiter-hacks-v1`, `aws-agentic-msp`, `pico-space-program`, `hajjhackathon`, `gearapp`.

## Spec changes caused by this survey

- **`detectContentTab`:** Overview is `/` only. There is no `/overview` path. Resources is `/resources` and Rules is `/rules`. Everything else (`/details/*`, `/participants`, ...) is not a Content_Tab. Updated in `design.md`.
- **Abort reason (Open Question 3):** `src/core/runtime.js` calls `lifetime.abort()` with no reason and passes no `cleared` flag in the context (`stage`, `signal`, `reducedMotion`, `addStyles` only). The design's reference to `context.cleared` was wrong and is removed. The popup-clear gap stands: the package cannot tell a popup clear from `pagehide`, so the Visit_State key survives a popup clear. Recorded for task 11.3.
- **No-tag hackathon has no tag block**, and **Resources can hold 0 `<p>`**. Requirements 10.4 and 11.6 are exercised by real pages, and the fixtures (task 9) must include both.
- **Banner contains the tab bar.** Requirement 8.2 and 8.4 need the overlay positioned on the logo row, not the whole `#challenge-header`.

## Survey: checked and not checked

- **Checked on live pages (logged out, Chrome DevTools MCP, Chrome 158):** everything listed above, for the pages named in "Survey scope".
- **Not checked:** logged-in state, any theme or extension running against these pages (no package existed at survey time), Edge and Firefox on the live pages, open menu and dropdown states, banner pixels behind the tab bar, hackathons on custom domains, the unloaded subdomains, tabs other than Overview, Resources and Rules.


# Update 2026-11-30: handwritten, page-turning Bestiary

- **Font:** all Bestiary text is Caveat (Google Fonts, OFL), embedded in the generated `bestiary-fonts.js` (shared with the home package, `scripts/generate-devpost-fonts.mjs`) and registered through `FontFace` as `Spookify Hand`. The rite filler uses the existing scramble font registered again as `Spookify Book Runes`, so it still renders after the page's scramble sheet is removed on Exorcism.
- **Rite spread:** the left page is seven paragraphs of deterministic scrambled runes (`bestiaryRuneParagraphs`, seeded by demon id, `aria-hidden`). The right page is the cycle diagram, centred, with no explanation and no caption. The visit mark stays on the demon's portrait page only.
- **Page turn:** the real pages are rendered with the new spread at once. A leaf (old page on its front, new facing page on its back) turns over the spine in 720 ms, and an underlay hides the page that stays put. A 870 ms timer or `animationend` removes both. No turn in reduced motion or below 640 px.
- **Controls:** Previous, Next and close are plain text (44 px target kept, visible focus outline).
- **Checked:** unit tests (stubbed DOM), `npm run test:browsers -- -g bestiary` (Chrome, Edge, Firefox, fixture), `npm run test:extension` (Chromium), and screenshots in Chromium with the turn frozen mid-way. Not checked: a live hackathon page, Firefox extension path, visual look in Edge and Firefox.

- **2026-11-30 (later): no visit mark.** The book no longer shows "The demon of this Visit" or "Banished in this Visit". `bestiaryVisitMark` and the `.bestiary-mark` style are gone. `start.js` still passes `getVisit` and calls `refresh`, which are now harmless.

# Update 2026-12-01: Bestiary rebuilt around whole sheets

- **Structure:** the book is two `.bestiary-sheet` elements (left, right). Each sheet holds its own running head (left: title, right: page count and close), its page content and its foot (left: Previous, right: Next). Tab order is now Previous, Close, page controls, Next. Initial focus is still the close button.
- **Page turn:** the leaf is a copy of the whole old sheet (head, page, foot) with the new facing sheet on its back; an underlay copy covers the sheet that stays until the leaf lands. Before this, only the middle row turned and the title bar and the nav bar stayed put.
- **Photo shift (fixed):** the old copies were laid out by different rules from the real pages (the left copy's photo measured 417 px against 366 px for the real one), so the photo jumped at the end of the turn. Copies now fill the same grid cell as the sheet they copy (`grid-column: 1 / 2` or `2 / 3`; a bare `1` ends at `auto`, which is the padding edge for an absolutely positioned item, and made the left copy full width). Covered by "a page turn lifts the whole page..." in `tests/browser/devpost.spec.mjs`.
- **Not rigid any more:** the book keeps a 1.55 : 1 shape and fills the window up to 1100 px (`container-type: size` on the backdrop and book, `cq` units; plain `min()` width and height are the fallback). Type, padding and the photo card scale with it. Gutter shade and grime belong to each sheet, so they turn with it.
- **Below the stack width (720 px home, 640 px hackathon):** one column, sheets become `display: contents`, no page turn. Not checked: a turn in that layout.
- **Checked:** unit tests, `npm run test:browsers -- -g estiary` in installed Chrome, installed Edge and Playwright Firefox on fixtures, `npm run test:extension` (Chromium), screenshots of mid-turn frames at 1280 px (both packages), and open books at 375, 760 and 1600 px. Not checked: live pages, the Firefox extension path, touch.

# Update 2026-12-01: achievements level pill

- **Problem:** on logged-in pages `article#possible-achievements` shows `span.level` pills ("level 18"). The page paints them white. The shared rule that makes spans inherit the theme's light text left light text on white.
- **Fix:** `#possible-achievements .level` becomes a dark steel tag (gradient `#343a33` to `#1f241f`, bone text `#efeadb`, about 9.5:1 at the lighter stop and about 13:1 at the darker, 1px `#7d8c7e` edge). The arrow icon inherits the text colour. Anchor added in `site.json` (structural, min 0).
- **Source of the markup:** supplied by the user, not surveyed live (the block needs a login). `fixtures/overview-achievements.html` reproduces it with placeholder text and the page's white pill, no images.
- **Checked:** `tests/browser/devpost-hackathon.spec.mjs` "achievements block" in Chrome, Edge and Firefox (computed colours, ratio 4.5:1 or better at both gradient stops). A screenshot of the fixture. Not checked: the live logged-in page, the page's real pill CSS (font size, padding), and the badge images' look on the dark panel.

# Update 2026-12-01: a longer Exorcism, a Victory_Screen, no seals page in the book

- **Sequence** (`start.js` `playExorcism`, `exorcism.js`, `victory-screen.js`): the last correct seal saves the Visit as `exorcised`, restores the page text (scramble sheet off, Symbols stopped) and announces once. Then: (1) `window.scrollTo({ top: 0, behavior })` (`smooth`, `auto` under reduced motion), (2) a full-screen flash of the Visit's burning demon (`BURNING_IMAGES[kind]`) for 2.2 s plus 180 ms in and 420 ms out (120 ms fades under reduced motion, no flicker), (3) the corpse in the banner becomes the skeleton (`SKELETON_IMAGE`, one image for all kinds, full strength, the old seal and dimming are gone), (4) 1.6 s later (0.3 s reduced) the Victory_Screen. Total about 4.4 s.
- **Victory_Screen:** `role="dialog"`, "The demon is banished", buttons "Read the page", "Start again", "Clear theme". Escape reads the page. Unlike the Death_Screen it is not shown again on reload: after an Exorcism the page is for reading, and a reload shows the skeleton directly. "Start again" and "Clear theme" behave as on the Death_Screen. The flash never replays on reload.
- **Flash safety:** the only motion is a drop-shadow and brightness alternation at about 0.9 Hz, nowhere near the 3 flashes per second limit. The overlay is `aria-hidden` and holds wheel and touch scrolling; focus is not moved.
- **Images:** `scripts/generate-devpost-hackathon-images.mjs` now also encodes `BURNING` (by exact file name; Flaming Horned Demon Sprite-4 = horned-widow, Panicked Three-Eyed Demon Ablaze-3 = pale-hollow, Panicked Burning Demon Sprite-2 = wrapped-brute, mapping checked by eye) and the Semi-Charred Overhead Skeleton Cutout-1. All are 896 x 299 and under the 150 KB cap (82 to 146 KB). The new files end in `-2`, `-3`, `-4` and `-1`, so the stage sources are now looked up by suffix with those names excluded. `stage-images.js` grew by about 0.5 MB.
- **Bestiary:** the last page (the three seals, with the explanation of each) is gone. The book has 6 pages: a demon page and a rite page per demon. The home page's Bestiary still has its collapsed "The seals" section; it was not part of this request.
- **Checked:** unit tests (timers stepped by hand), `tests/browser/devpost-hackathon.spec.mjs` "exorcism sequence" (full sequence, reduced motion, reload) in Chrome, Edge and Firefox on the fixture, screenshots of the flash, the skeleton and the Victory_Screen in Chromium. Not checked: a live hackathon page (page scroll height, a sticky bar over the banner during the scroll), touch, the looks of the flash at 375 px, screen readers.

# Update 2026-12-01 (later): the burn happens in the coffin, a quieter Victory_Screen

This replaces the full-screen flash and the three-button screen described in the previous update.

- **Burn in the banner:** there is no overlay any more (`exorcism.js` is gone). On the last seal the page scrolls to the top (smooth, or instant under reduced motion) and `banner.burn(visit)` cross-fades the banner's corpse to the demon's burning image (`BURNING_IMAGES[kind]`, same frame, same size, so it lies exactly where the coffin is). It has a slow glow flicker (about 0.9 Hz, `.bn-img.is-burning`; under reduced motion a still glow, `.is-burning-still`). It stays 3.0 s (2.2 s reduced), which includes the scroll. Then `banner.update(visit)` swaps in the skeleton, and 1.6 s later (0.3 s reduced) the Victory_Screen shows.
- **Victory_Screen:** heading "The demon is gone", text "You have exorcised the demon. You can now read the page.", one button "Okay" (Escape does the same). No mention of the skeleton on the screen. It no longer offers "Start again" or "Clear theme": the popup's Clear page and a new Visit key are the only ways back, which is deliberate per the request. Not shown again on reload.
- **Announcement:** "Exorcism complete. The demon is gone and the page is readable again."
- **Checked:** unit tests (timers stepped by hand), `tests/browser/devpost-hackathon.spec.mjs` "exorcism sequence" in Chrome, Edge and Firefox on the fixture (banner burns at the anchor's position at scroll 0, skeleton after, one-button screen, reduced motion, reload), Chromium screenshots of the burning banner and the screen. Not checked: live pages (a sticky top bar over the banner at scroll 0, page height), touch, 375 px.

# Update 2026-12-01: Participants list contrast

- **Problem:** on `/participants` each `div.participant[data-participant-id]` has a role label (`span.role`) and skill, interest and team-status tags (`span.cp-tag`). The page paints them as white pills, and the shared span rule made their text light: light text on white. Tag links (`span.recognized-tag a`) were gold on white.
- **Fix (theme.css section 14):** `span.role` and `span.cp-tag` become dark steel tags (gradient `#343a33` to `#1f241f`, bone text, grey-green edge: about 9.5:1 at the lighter stop). Linked tags keep the gold link colour (about 7:1 at the lighter stop). `span.cp-tag.faded` ("Working solo", "Has a team") is an outline tag in bone on the enamel (about 12:1). Anchors added: participant card (semantic, `[data-participant-id]`), role label and tag (structural).
- **Source of the markup:** one list item supplied by the user (logged in). The live page is behind a Cloudflare bot check that automated browsers do not pass, so it was not surveyed. `fixtures/participants.html` holds two placeholder items with the page's white pills reproduced.
- **Not done:** the Filters sidebar (checkboxes, count badges, "Sort by" control). Its markup was not supplied and is not in the static HTML (it loads by script), so no selectors were written for it. Not checked: the live page, the page's real pill CSS and layout.
- **Checked:** `tests/browser/devpost-hackathon.spec.mjs` "participants list" in Chrome, Edge and Firefox (computed colours against every gradient stop, 4.5:1 or better), a Chromium screenshot of the fixture.

## Hanging chains
`chains.js` (identical copy in devpost, devpost-hackathon and devpost-pages; `tests/devpost-chains.test.mjs` fails if they drift) mounts two short chains in the Shadow DOM stage, one at the left and one at the right edge of the viewport, hanging from the top. They stay fixed to the viewport while the page scrolls. No page selectors are used, so there are no anchors. Each of the 9 links per chain is its own element and its own pair of Verlet points, so the chain bends and whips. Links alternate between face-on and edge-on and twist as they are pushed. A gust of wind starts about 1.8 s after the theme applies, then every 5 to 12 s, with random direction and strength. The right chain gets the same weather 0.18 s later. The frame loop only runs during a gust and while the chains are still settling. Reduced motion: the chains hang still, with no timer and no frames. The elements are `aria-hidden` and `pointer-events: none`, 10 px from the edge, about 130 px long.
Not verified: the real logged-in pages, and the real extension on live Devpost (headless Edge got a bot check). Look was checked by injecting the script into a Devpost tab in Edge, which proves the motion and look but not the injection path.

## Cobwebs
`cobwebs.js` (identical copy in the three Devpost packages, kept in step by `tests/devpost-chains.test.mjs`) draws one SVG web in each bottom corner of the viewport in the stage, after dev.to's web shape: `min(13vmin, 120px)`, 50% opacity, `aria-hidden`, `pointer-events: none`, static, no anchors. They sit under the chains and every other stage item. Known: the bottom-right web can sit over the Help Scout button on the live page; it is faint and does not take clicks. Look not checked on the live page.
