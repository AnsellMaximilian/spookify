# Browser compatibility

Implement features once in shared mode/runtime code. Chrome is the first development target; Edge and Firefox are supported targets of the same feature. Kiro's always-included steering and completion hook assign the agent responsibility for compatibility, rather than requiring the user to request separate ports.

## Baseline

| Target | Manifest | Shared runtime | Browser-specific configuration |
| --- | --- | --- | --- |
| Chrome 120+ | Manifest V3 | `spookify.js`, popup, catalog, UI, adapter | `targets/chrome.json` is currently empty. |
| Edge 120+ | Manifest V3 | Identical shared files | `targets/edge.json` is currently empty. |
| Firefox 140+ | Manifest V3 | Identical shared files | Gecko ID/minimum version/data declaration; removes `minimum_chrome_version`. |

These are declared minimums, not a claim that every historical browser release has been exercised. Browser tests use installed/current browser versions. Replace the development Gecko ID with your own unique ID before signing.

The only requested permissions are `activeTab` and `scripting`. There are no host permissions, background context, persistent settings, runtime network calls, or cross-frame injection. The popup supports ordinary HTTP/HTTPS pages; privileged pages and browser extension stores can deny injection.

`config/permissions.json` must match every generated manifest, including optional and host access. Every permission has a specific reason and documentation. `config/browser-apis.json` records the adapter's API calls, required permissions, and official references for each target. `tabs.query` uses `activeTab` to read the invoked tab URL; it does not need the broad `tabs` permission for this flow.

The build catches direct browser API calls outside `src/platform/`, missing API declarations, and undocumented permissions. This is a convention-based source check, not exhaustive JavaScript analysis or live compatibility detection. An agent must review changed API options and DOM/CSS support as well as API names.

The shared shell uses Shadow DOM, constructable stylesheets, AbortSignal-bound listeners, Canvas 2D, requestAnimationFrame, and HTML dialogs for modal games. Geometry is read before the dialog opens. Ambient effects preserve page interaction. Cleanup cancels work and restores modal focus; resize ends the current run rather than continuing with stale geometry.

Focus the game surface explicitly after `showModal()`: the browser checks found different initial focus behavior between Chromium and Firefox inside the Shadow DOM. Space must remain a jump control while the game surface is focused; it can still activate Quit or Replay when the user tabs to those buttons.

## Documentation tools

| MCP entry | Default | Purpose |
| --- | --- | --- |
| `context7` | Enabled | Library/framework documentation when a feature needs it. |
| `mdn` | Enabled | Official MDN documentation and browser compatibility data; web-platform and Firefox/WebExtension guidance. The service is experimental. |
| `microsoft-learn` | Enabled | Official Microsoft documentation, including Edge supported APIs and extension porting guidance. |
| `chrome-devtools` | Enabled | Official Chrome runtime inspection, console, screenshots, and performance. This is a debugging server, not a documentation search server. It launches an isolated Chrome profile on use. |
| `google-developer-knowledge` | Disabled | Official Google documentation search, including `developer.chrome.com`. Requires Google credentials. |
| `spritefusion` | Disabled | Optional asset/effect generation. May require authorization and credits. |

Configuration lives in `.kiro/settings/mcp.json`. These services are Kiro development tools; nothing is added to the extension's runtime permissions or network behavior. Enable/authorize optional services in Kiro's MCP Servers panel. Verify tool availability there after opening this workspace; a valid config file alone does not prove a live connection.

For Google documentation MCP, enable the Developer Knowledge API in a Google Cloud project, supply `GOOGLE_DEVELOPER_KNOWLEDGE_API_KEY` in the environment that launches Kiro, approve that variable in Kiro's MCP environment-variable settings, and set that entry's `disabled` to false. The config expands the variable into `X-Goog-Api-Key`; do not commit a credential. To use a different user-level entry, remove or rename the workspace entry first because workspace settings take precedence. If unavailable, Kiro should fetch the exact Chrome Developers pages with its web tools. Do not silently replace official compatibility evidence with a library answer from Context7.

Use new lookups for new APIs, options, permission requirements, or baseline changes. Reuse the documented baseline for changes confined to text, art, or physics constants. When MCP content is incomplete, open the official reference page directly; if neither works, report what remains unverified.

Official sources: [MDN MCP](https://developer.mozilla.org/en-US/mcp), [Microsoft Learn MCP](https://learn.microsoft.com/en-us/training/support/mcp), [Google MCP setup](https://developers.google.com/knowledge/mcp), [Google documentation corpus](https://developers.google.com/knowledge/reference/corpus-reference), [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp).

API references: [Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab), [Chrome scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting), [Edge API support](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/api-support), [Edge porting](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/port-chrome-extension), [Firefox scripting](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/executeScript), [background manifests](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background), [constructable stylesheets](https://developer.mozilla.org/en-US/docs/Web/API/ShadowRoot/adoptedStyleSheets).

## Automatic workflow

1. Recursive file-save/create/delete hooks run the same build for every target. They watch `src/`, `targets/`, `config/`, and `scripts/`; generated output cannot retrigger the build. A partially written mode can fail validation until its descriptor and scripts are complete.
2. The Agent Stop hook asks for a completion review of an implementation once. It applies the browser-compatibility skill, reviews relevant APIs and permissions, runs verification, and uses installed browser tests. Discussion-only turns and a completed review are skipped. The always-included steering states the same completion responsibility even if a hook event is missed.
3. GitHub Actions installs developer tooling and runs verification plus the fixture suite on pushes and pull requests after the project is hosted in GitHub.

The hooks use the [Kiro IDE 1.x / CLI V3 standalone JSON format](https://kiro.dev/docs/hooks/). Live event firing depends on the installed Kiro version and session. Manual/terminal/outside-editor writes may need `npm run build` explicitly. A Node.js 22+ executable must be on the PATH inherited by Kiro; `.nvmrc` documents the selection but does not change an already-running IDE's environment.

## Verification boundaries

`npm run verify` needs only Node.js 22+. It builds, validates syntax/permissions/API declarations, checks generated output, and runs Node tests for mode discovery, manifest merging, stale output, namespace adapters, failure reporting, switching, and cleanup.

For fixture browser tests:

```sh
npm install
npm run browsers:install
npm run test:browsers
```

The default projects use installed Google Chrome, installed Microsoft Edge, and Playwright's Firefox build. Test-browser downloads stay in `.cache/playwright` unless `PLAYWRIGHT_BROWSERS_PATH` is explicitly set. On a CI host, install them with `node scripts/browsers.mjs install --with-deps chrome msedge firefox`. Avoid reinstalling branded browsers over an existing local setup. Run one project with `npm run test:browsers -- --project=firefox` when diagnosing a target.

The fixture runs the exact generated shared runtime and mode catalog. It checks every discovered mode's launch/clear cycle, page preservation, ambient interaction, switching, focus restoration, repeat launch, resize cleanup, and reduced motion. Browser-specific interaction or game rules should receive their own additional behavior tests.

These tests do not load the extension itself. For injection, permissions, or adapter changes, load `dist/chrome`, `dist/edge`, and `dist/firefox` as described in the README and exercise the actual popup on an ordinary page plus a restricted page. Check start/clear and denied-injection messaging. A Chrome DevTools isolated profile does not automatically load the extension. Playwright's branded Chrome/Edge channels also no longer support the sideloading command-line flags, so do not mistake a fixture test for an installed-extension check. [Playwright extension-testing limitations](https://playwright.dev/docs/chrome-extensions)

Report the browsers and paths actually tested. Automated tests, source checks, and documentation reduce repeated porting work; they cannot guarantee support for every website or future browser release.
