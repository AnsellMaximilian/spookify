# Architecture

Spookify makes websites Halloween-themed. It does this with hand-written, reviewable themes that Kiro helps produce while the project is developed. Nothing calls an AI model while a user browses.

Read [the research](research/website-modification.md) for the reasons behind these choices.

## Packages

A package is one folder that themes one site, or the generic fallback.

| Kind | Location | Applies to |
| --- | --- | --- |
| generic | `src/generic/` | Any http or https page without a site package |
| site | `src/sites/<id>/` | Pages matched by the package's `matches`, for example GitHub |

The build discovers packages. Do not register them anywhere else.

```
src/sites/github/
  site.json     descriptor (required)
  NOTES.md      what the survey found and why the hooks were chosen (required for sites)
  theme.css     one or more stylesheets listed in site.json
  ornaments.js  optional scripts listed in site.json, defining startSite(context)
  fixtures/     optional reduced DOM skeletons and notes; never shipped
```

Only declared `.css` and `.js` files, `site.json`, `NOTES.md` and `fixtures/` are allowed in a package. Images are not shipped; see "Ornaments". A declared package script may be generated from source art (for example `data:` URLs built from files in `assets/`), with a freshness check run by `npm run verify`.

### `site.json`

| Field | Sites | Generic | Meaning |
| --- | --- | --- | --- |
| `name`, `description` | required | required | Shown in the popup |
| `matches` | required, at least one | forbidden | WebExtension match patterns for http(s) hosts. `<all_urls>` is rejected |
| `excludeMatches` | optional | forbidden | Pages the package must not apply to, such as `https://github.com/login*` |
| `styles` | list | list | Ordered CSS files, injected with `scripting.insertCSS` |
| `styleOrigin` | `author` (default) or `user` | same | `user` makes the package's `!important` rules beat the page's. See research section 2 |
| `scripts` | optional | optional | Ordered JS files that together define `startSite(context)` |
| `persist` | optional boolean | forbidden | `true` keeps the theme on every page of the site (see Persistence below). Needs `styleOrigin` `author`, and every `matches` entry listed in the manifest's `optional_host_permissions` |
| `survey` | required: `url` (https), `date` (YYYY-MM-DD), `state` | optional | The page the package was designed against, and in what state (logged out, dark mode, and so on) |
| `anchors` | required, at least one | optional | Every selector the package depends on |

A site package needs at least one style or script.
### Persistence
A toolbar click themes one page, and a full page load drops the injected theme. A package with `persist: true` is also registered as content scripts for its own `matches` (`scripting.registerContentScripts`): its CSS at `document_start`, and `spookify.js` plus a generated `boot/<id>.js` at `document_idle`. The popup asks for the site's optional host permission in the same click that applies the theme. If the user refuses, the page is themed once and the popup says so. Applying another package, or Clear page, unregisters it. Registered CSS cannot be removed with `removeCSS`, so Clear page reloads a page that came back this way. Only one persistent package is registered at a time.

### Anchors

```json
{ "name": "colour-mode scope", "selector": "[data-color-mode]", "tier": "contract", "min": 1 }
```

- `tier` is `contract`, `semantic`, `structural` or `fragile`. Definitions are in the research, section 3.
- `min` is how many matches the live page must have for the theme to be considered working. Use `0` for optional parts.
- `note` is required for `fragile` anchors and says why nothing sturdier exists.
- Every selector in the package's CSS and scripts must appear here. The build checks the shape of anchors; a live check against the real page confirms them.

### Style rules enforced by the build

- No `@import`, and no `url()` that points at the network or at an extension. Use inline SVG or `data:` URLs. This keeps packages offline and avoids `web_accessible_resources`.
- Match patterns must parse, and two packages must not claim the same pattern.
- A script must define `function startSite(context)`, and only `src/platform/` may call extension APIs.

## Resolving a page to a package

`src/core/resolve.js` chooses the package. The popup and the build both use it.

1. Take site packages whose `matches` match the URL and whose `excludeMatches` do not.
2. Prefer the most specific host (exact host, then `*.host`, then any host), then the longer path pattern.
3. If none match, use the generic package.

## Lifecycle

```
popup click
  platform.apply(package)
    clear the previous package: engine.state() reports what was injected, then engine.stop() and removeCSS
    inject spookify.js (engine bundle, isolated world)
    scripting.insertCSS(package styles, origin)
    engine.start(id)           runs startSite(context) when the package has scripts
popup "Clear page"
  platform.clear()             engine.state(), engine.stop(), scripting.removeCSS with the same files and origin
```

- `src/core/runtime.js` is the engine. For a package with scripts it creates a Shadow DOM host `spookify-layer` with a stage, a lifetime `AbortSignal`, and the reduced-motion preference. Packages with only CSS get no host element. The page is not modified.
- `src/platform/extension.js` is the only file that calls WebExtension APIs. It records nothing itself; the engine reports what was injected so `removeCSS` can repeat the identical call.
- Resize does not clear a theme. Leaving the page (`pagehide`) does.
- A failed start removes the styles that were inserted.

### `startSite(context)`

`context` has exactly `stage`, `signal`, `reducedMotion` and `addStyles(css)`. Bind listeners and observers to `signal`. Stop timers and animation frames on abort. Do not touch the page's DOM except to read it. Do not call extension APIs.

## Ornaments

"Add ritual symbols here and there" means decoration attached to real elements, not new page content.

1. `::before` / `::after` on anchored elements, in CSS.
2. If that is not enough: positioned items in the Shadow DOM stage, placed from anchor geometry and updated with `ResizeObserver`.
3. Inline SVG or CSS gradients. `data:` URLs only after checking the site's `img-src`.

Ornaments are `aria-hidden`, never focusable, never over interactive controls, capped in number, and quiet when their anchor is missing. See research section 6.

## The generic package

`src/generic/` is a placeholder. It styles nothing yet. When it gains rules they must work on pages the project has never seen, so they are limited to standard properties, with no structural selectors. Start with non-structural effects (research section 7) and grow from a fixed set of real test pages.

## Verification pipeline

| Command | What it covers |
| --- | --- |
| `npm run verify` | Build, check generated output, packages, permissions, API declarations, Node tests |
| `npm run test:browsers` | Fixture page in Chrome, Edge and Firefox using the generated engine and package CSS |
| `npm run test:extension` | The real adapter and a real extension load in Playwright Chromium |
| DevTools MCP | Live site survey and live site checks, by Kiro, per the `inspect-page` and `add-site-theme` skills |

The fixture links stylesheets directly. It cannot prove injection. See research section 9.

## Adding or changing a site

Say, in a Kiro chat: "Look at github.com's home page and spookify it. Add some ritual symbols here and there." Kiro follows `.kiro/skills/add-site-theme/SKILL.md`: survey, declare anchors, scaffold, write, verify, record. To repair a theme after a site changes, ask the same way: "The GitHub theme looks broken, fix it."

## What does not exist yet

- Any theme content. The generic package is empty and there are no site packages.
- Automatic application when a page loads. Packages apply from the toolbar popup. See research section 10.
- A live anchor health check script. The `anchors` data is ready for one. Build it with the first real site.
- A Firefox extension-level check.
