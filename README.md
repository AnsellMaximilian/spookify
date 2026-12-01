# Spookify

A browser extension that makes websites Halloween-themed. It has a generic theme for any site and hand-tuned themes for specific, well-known sites such as GitHub.

**Status: 0.1.0, ready for store submission.** A generic theme for any site and hand-tuned themes for Devpost and dev.to. See `docs/store-submission.md` for publishing.

## How it is meant to grow

AI is used while developing, not while browsing. You ask Kiro for a theme in conversation:

> Look at github.com's home page and spookify it. Add some ritual symbols here and there.

Kiro surveys the live page with the Chrome DevTools MCP, records what the theme depends on, writes a package of CSS (and small scripts if needed), checks it on the live page and in the extension, and writes down what it learned. The shipped extension contains only that reviewed output. It makes no network calls and calls no model.

When a site changes and a theme breaks, ask Kiro to repair it the same way.

## Run locally

Use **Node.js 22+** and **Kiro desktop IDE 1.x** (or CLI V3). The runtime and build have no package dependencies.

```sh
npm run verify
npm run demo
```

Open [the fixture page](http://127.0.0.1:4173/). `.nvmrc` selects Node 22 for compatible version managers. Check `node --version` in Kiro's terminal and restart Kiro after changing PATH.

## Load the extension

| Browser | Load |
| --- | --- |
| Chrome 120+ | `chrome://extensions` → Developer mode → Load unpacked → `dist/chrome` |
| Edge 120+ | `edge://extensions` → Developer mode → Load unpacked → `dist/edge` |
| Firefox 140+ | `about:debugging#/runtime/this-firefox` → Load Temporary Add-on → `dist/firefox/manifest.json` |

Pin Spookify if its toolbar icon is hidden. Rebuild and reload the extension after changing source. Firefox temporary installations disappear after restarting Firefox. Replace the development Gecko ID before signing. Use an ordinary HTTP/HTTPS website: browser-internal pages and some privileged sites block injection. Packages apply to the top frame, from the toolbar popup.

## Project layout

| Location | Responsibility |
| --- | --- |
| `src/generic/` | The fallback package for sites without their own |
| `src/sites/<id>/` | One package per known site: `site.json`, CSS, optional scripts, `NOTES.md`, optional `fixtures/` |
| `templates/site/` | Scaffold used by `npm run new:site` |
| `src/core/resolve.js` | Chooses the package for a URL |
| `src/core/runtime.js` | Page-side engine: lifecycle, optional Shadow DOM stage, cleanup |
| `src/platform/extension.js` | The only WebExtension API adapter |
| `src/popup/` | Extension popup |
| `src/manifest.json`, `targets/*.json` | Canonical manifest and actual per-browser patches |
| `config/` | Documented permissions and reviewed browser APIs, validated by the build |
| `scripts/`, `tests/`, `demo/` | Build and checks, Node and browser tests, the fixture page |
| `docs/` | [Architecture](docs/architecture.md), [research](docs/research/website-modification.md), [compatibility](docs/compatibility.md) |
| `.kiro/` | Steering, skills, hooks, MCP configuration |
| `dist/{chrome,edge,firefox}/` | Generated output. Edit source instead |

Add a site by asking Kiro, or scaffold one yourself after surveying the page:

```sh
npm run new:site -- github https://github.com/ --state "logged out, light mode"
```

The build finds it, validates it, and includes it in every browser. Do not register it anywhere else.

## Kiro setup

| Feature | Behavior |
| --- | --- |
| Steering | Product, structure, technology and completion rules are always included. |
| Skills | `/add-site-theme` (create, extend, repair), `/inspect-page` (survey a live page), `/browser-compatibility` (finish engine and platform work for three browsers) |
| Build hooks | Recursive create/save/delete triggers build every target and prune obsolete output. |
| Completion hook | Agent Stop requests one compatibility and package-quality review per implementation, skipping discussion and already-reviewed work. |
| MCP, enabled | Context7 (libraries), MDN, Microsoft Learn (official docs), Chrome DevTools (live sites and the running extension, Extensions category on) |
| MCP, optional | Google Developer Knowledge needs an API key. Sprite Fusion is not needed for CSS or SVG decoration. |

Check Kiro's Hook cards and MCP Servers panel after opening the workspace. A valid config file does not prove a hook fired or a server connected. After editing MCP arguments, restart that server from the panel. If a manual edit or terminal write does not fire a hook, run `npm run build`. `npm run check:mcp` checks initialization and tool discovery for enabled remote servers without running queries.

Sources: [Kiro hooks](https://kiro.dev/docs/hooks/) · [Kiro skills](https://kiro.dev/docs/skills/) · [Kiro MCP configuration](https://kiro.dev/docs/mcp/configuration/) · [MDN MCP](https://developer.mozilla.org/en-US/mcp) · [Microsoft Learn MCP](https://learn.microsoft.com/en-us/training/support/mcp) · [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp)

## Checks

| Command | What it covers |
| --- | --- |
| `npm run verify` | Build, check output, validate packages, permissions and API declarations, run Node tests. Needs only Node.js 22+. |
| `npm run test:browsers` | Fixture page in Chrome, Edge and Firefox. Does not test extension injection. |
| `npm run test:extension` | Real extension load and the real adapter in Playwright Chromium. Chromium only. |
| `npm run test:extension:firefox` | Temporary add-on install and the real adapter in an installed Firefox over WebDriver BiDi (`FIREFOX_BIN` to choose the binary). |

For the browser checks, install the development tooling once:

```sh
npm ci
npm run browsers:install
```

Downloads stay in the ignored `.cache/`. Installed Chrome and Edge are reused for `test:browsers`. Read [what each check proves and does not prove](docs/research/website-modification.md#9-what-each-check-proves). Anything not run should be reported as unverified.

## The previous prototype

The earlier version, with Haunt, Pagefall and Halloweefy modes, is kept at the git tag `archive/modes-prototype`. Run `git show archive/modes-prototype:<path>` or check it out in a separate worktree to look at it.
