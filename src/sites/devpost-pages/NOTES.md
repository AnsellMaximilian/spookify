# Devpost pages
Surveyed 2026-11-29, logged out, light, Chrome DevTools MCP in isolated profiles at 1034 px wide. Only selectors and counts are recorded. Pages: `/hackathons`, `/software`, `/software/audionova` (a project), `/vvdotcom` (a portfolio).

## What it does
Carries the home page's materials (dark enamel, shaded steel, ivory paper, ribbed metal, grime, slotted screws) to the other public `devpost.com` pages. No demons, coffins, bestiary or scripts: CSS only. Scope is `body.foundation-grid:not(.controller-home)`, so the home page keeps its own package (`devpost`) and `*.devpost.com` hackathon sites keep `devpost-hackathon`. The package is persistent (`persist: true`), because every Devpost page is a full page load. That needed `https://devpost.com/*` in `optional_host_permissions` (the build compares patterns as written).

- Top bar, footer, page bands, forms, tags and buttons follow the hackathon package's treatment.
- Page headers (`.page-header`, `#software-header`, `#portfolio-cover`) are ribbed-metal walls. Tab strips (`#software-nav`, `#portfolio-navigation`) are steel with a paper active tab.
- Cards (`.software-entry`, `.hackathon-tile`), the hackathon filters and the project sidebar are steel plates with slotted screws drawn as background layers.
- The project story (`#app-details-left`) is a sheet of paper with ink text, because authors write for a light page and may embed dark-on-light images and colours.

## Hooks
The page declares no design tokens. Hooks are ids (`contract`), elements, and class names on the page's own components (`structural`, no hashed names). `.foundation-grid` is a framework class on `body`. No `fragile` anchors.

## Page facts
- Server-rendered Rails with Foundation grid; `/hackathons` filters render client-side. Navigation is full page loads.
- Cloudflare returns "Just a moment" on a second navigation in the same isolated context; each page was opened in a fresh context.
- Body classes seen: `controller-searches` (hackathon list), `controller-softwares` (gallery, project), `controller-portfolios` (portfolio).

## Excluded
Home page (own package), `/settings*`, `/portfolio/*`, `/users/*`, `/api/*` (account and redirect pages). Other subdomains are not matched.

## Known gaps
- Not checked: logged-in pages, project pages with unusual author HTML (inline colours beat the package), `/software/built-with/*`, `/teams`, other locales, dark colour-scheme emulation, 375 px width, real touch.
- Hackathon tile and filter selectors come from one survey of `/hackathons`; a second state (an in-person listing, open filter menu) was not seen.
- Contrast figures are computed from flat colours, not measured on rendered textures.

## Verification log
- 2026-11-29, headed Playwright Chromium, logged out, live `/hackathons`, `/software`, `/software/audionova`, `/vvdotcom` at 1280 px, and the same four at 375 px: package CSS injected as a stylesheet (not the extension). Screenshots reviewed, no horizontal overflow, every anchor met its `min`. Console errors: none from the theme (one page-owned permissions-policy warning on the project page).
- Same date: `npm run verify` (257 tests), `npm run test:browsers` (Chromium, Edge, Firefox, fixture pages for other packages), `npm run test:extension` and `npm run test:extension:firefox` pass. They do not load this package on a Devpost page: persistence, the optional host permission prompt and `dist/edge` for this package are untested.

## Hanging chains
`chains.js` (identical copy in devpost, devpost-hackathon and devpost-pages; `tests/devpost-chains.test.mjs` fails if they drift) mounts two short chains in the Shadow DOM stage, one at the left and one at the right edge of the viewport, hanging from the top. They stay fixed to the viewport while the page scrolls. No page selectors are used, so there are no anchors. Each of the 9 links per chain is its own element and its own pair of Verlet points, so the chain bends and whips. Links alternate between face-on and edge-on and twist as they are pushed. A gust of wind starts about 1.8 s after the theme applies, then every 5 to 12 s, with random direction and strength. The right chain gets the same weather 0.18 s later. The frame loop only runs during a gust and while the chains are still settling. Reduced motion: the chains hang still, with no timer and no frames. The elements are `aria-hidden` and `pointer-events: none`, 10 px from the edge, about 130 px long.
Not verified: the real logged-in pages, and the real extension on live Devpost (headless Edge got a bot check). Look was checked by injecting the script into a Devpost tab in Edge, which proves the motion and look but not the injection path.

## Cobwebs
`cobwebs.js` (identical copy in the three Devpost packages, kept in step by `tests/devpost-chains.test.mjs`) draws one SVG web in each bottom corner of the viewport in the stage, after dev.to's web shape: `min(13vmin, 120px)`, 50% opacity, `aria-hidden`, `pointer-events: none`, static, no anchors. They sit under the chains and every other stage item. Known: the bottom-right web can sit over the Help Scout button on the live page; it is faint and does not take clicks. Look not checked on the live page.
