---
name: add-site-theme
description: Create, extend or repair a Spookify package for a specific website or for the generic fallback, from a request like "look at github.com's home page and spookify it, add ritual symbols here and there". Covers survey, anchors, writing, verification and notes. Use for any change under src/sites/ or src/generic/.
---
# Add or change a site package

Read `docs/architecture.md` (the package contract) and `docs/research/website-modification.md` (why) first. The package is reviewed CSS, JSON and small scripts. Nothing calls a model at run time.

## 1. Pin down the request
- Which site and which pages or states (logged out, dark mode, a repository page, a narrow viewport)? Take the page named in the request. If a state matters and is unclear, ask one short question; otherwise state the assumption in `NOTES.md`.
- What look is wanted? Colours, atmosphere, decoration (ritual symbols, cobwebs, candles), motion. Decoration attaches to real elements and never changes meaning or layout. See the Ornaments section of `docs/architecture.md`.

## 2. Survey the live page
Apply `../inspect-page/SKILL.md`. Do not write CSS from memory of what a site looks like. Leave the survey with: the page state, the design tokens in play, documented attributes, landmarks, a list of hooks ranked by tier, the page's CSP, whether navigation replaces content without a reload, and any shadow roots or iframes.

## 3. Scaffold or open the package
- New site: `npm run new:site -- <id> <https-url> --state "<page state>"`. It writes `site.json`, `theme.css`, `NOTES.md` from `templates/site/`.
- Existing site: read its `NOTES.md` first, then re-survey the page. Compare to `survey` in `site.json`; if the page changed, say what changed.
- Generic fallback: rules must work on pages you have never seen. No structural selectors, no site assumptions.

## 4. Choose hooks and declare anchors
- Use the most stable tier that reaches each element: `contract` (design tokens, documented `data-*`), `semantic` (elements, roles), `structural`, `fragile` (generated class fragments, needs a `note`).
- If the site has a design system, override its tokens first. Match every element that re-declares a token, not only `:root`.
- List every selector the package uses in `anchors` with a `min` count. Use `min: 0` for optional parts.
- Never select on visible text. Never commit authenticated HTML.

## 5. Write the package
- CSS first. Reach for script only for decoration that pseudo-elements cannot do, or for reacting to page changes. Script defines `startSite(context)` and uses only `stage`, `signal`, `reducedMotion`, `addStyles`.
- `styleOrigin`: `author` by default. `user` with `!important` only when the page fights back; write why in `NOTES.md`.
- Style rules the build enforces: no `@import`, no remote or extension URLs, only declared files.
- Keep contrast readable, keep focus rings, never cover or disable controls, `aria-hidden` on decoration, cap decoration counts, wrap motion in `@media (prefers-reduced-motion: no-preference)`.
- Do not add or rename elements or attributes on the page.

## 6. Verify
Run these, and report the ones you could not run.
1. `npm run verify`.
2. Anchors on the live page. With the DevTools MCP, `evaluate_script` a function that returns the match count for each anchor selector and compare it with `min`.
3. The look on the live page. Load the built extension if the DevTools Extensions tools are available (`install_extension` with the absolute path of `dist/chrome`, then `trigger_extension_action`). If the extension cannot be applied to that tab, inject the package's CSS with `evaluate_script` as an approximation and say so: that proves selectors and look but not injection or the `user` origin.
4. `take_screenshot` before and after, at desktop and narrow widths, and in any second state the survey named. Look at the images.
5. `list_console_messages` for CSP violations and errors. `get_css_styles` on two or three themed elements to confirm the intended rule wins and nothing is `[overloaded]`.
6. Page still works: links, forms, menus, focus order, text selection. Clearing restores the page.
7. `npm run test:browsers` and `npm run test:extension` when browsers are installed. Apply `../browser-compatibility/SKILL.md` if you touched the engine, popup, platform, manifest or build.

## 7. Record
Update `NOTES.md`: surveyed state, hooks used and rejected, ornament decisions, known gaps (states and pages not checked), and a verification log line with date, browser, state, result. Update `survey.date` and `survey.state` in `site.json` only if you re-surveyed.

## Report
Say what the theme does, which pages and states it was checked in, which hooks are `fragile`, what you could not verify (browsers, logged-in state, other pages), and what to ask for next.
