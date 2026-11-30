# Browser compatibility

Implement features once in shared engine and package code. Chrome is the first development target; Edge and Firefox are supported targets of the same feature. Kiro's always-included steering and completion hook assign the agent responsibility for compatibility, rather than requiring the user to request separate ports.

## Baseline

| Target | Manifest | Shared files | Browser-specific configuration |
| --- | --- | --- | --- |
| Chrome 120+ | Manifest V3 | `spookify.js`, `catalog.json`, `themes/`, `core/resolve.js`, popup, adapter | `targets/chrome.json` is currently empty. |
| Edge 120+ | Manifest V3 | Identical shared files | `targets/edge.json` is currently empty. |
| Firefox 140+ | Manifest V3 | Identical shared files | Gecko ID/minimum version/data declaration; removes `minimum_chrome_version`. |

These are declared minimums, not a claim that every historical browser release has been exercised. Browser tests use installed/current browser versions. Replace the development Gecko ID with your own unique ID before signing.

The requested permissions are `activeTab` and `scripting`, plus one optional host permission, `https://*.devpost.com/*`. It is asked for by the popup only when the user applies a package marked `persist` (the Devpost hackathon theme), so that the theme can come back on every page of the site. There is no install-time host access, background context, `storage`, `tabs` permission, runtime network call, or cross-frame injection. Registered content scripts are the only thing that persists: Chrome and Firefox keep them across restarts, and Firefox clears them when the extension updates, so the user applies the theme again after an update. The popup supports ordinary HTTP/HTTPS pages in the top frame; privileged pages and browser extension stores can deny injection.

`config/permissions.json` must match every generated manifest, including optional and host access. Every permission has a specific reason and documentation. `config/browser-apis.json` records the adapter's API calls, required permissions, and official references for each target:

| Adapter call | Used for | Notes |
| --- | --- | --- |
| `tabs.query` | Read the invoked tab's URL to choose a package | Uses `activeTab`; the broad `tabs` permission is not needed |
| `scripting.executeScript` | Inject the engine, start it, read its state, stop it | Isolated world only |
| `scripting.insertCSS` | Apply a package's stylesheets with its `author` or `user` origin | Chromium and Firefox both document `origin`. `USER` origin exercised in Chromium only (`npm run test:extension`). `AUTHOR` origin also exercised in Firefox 161 (`npm run test:extension:firefox`, devpost) |
| `scripting.removeCSS` | Remove exactly what was inserted | Must repeat the same `files` and `origin`. Cannot remove CSS a registered content script added |
| `permissions.request` | Ask for the site's optional host access when a persistent package is applied | Needs no permission of its own. Must be the first call in the click handler: Firefox accepts it only inside a user action |
| `scripting.registerContentScripts` | Bring a persistent package back on later page loads: CSS at `document_start`, engine and boot file at `document_idle` | Needs `scripting` and the granted host access. Chrome registrations cannot set a CSS origin, so persistent packages use `author` |
| `scripting.getRegisteredContentScripts`, `scripting.unregisterContentScripts` | Replace or remove the registration (ids start with `spookify-auto-`) | Only those ids are touched |
| `tabs.reload` | Reload the tab after Clear page when it was themed by a registered script | Needs no permission |

The build catches direct browser API calls outside `src/platform/`, missing API declarations, and undocumented permissions. This is a convention-based source check, not exhaustive JavaScript analysis or live compatibility detection. An agent must review changed API options and DOM/CSS support as well as API names.

Package styles are delivered as CSS files through `insertCSS`, so they do not depend on constructable stylesheets in the page document. The engine uses Shadow DOM, a constructable stylesheet inside its own shadow root, `AbortSignal`-bound listeners and `pagehide` cleanup.

Page-document `adoptedStyleSheets` from a content script: Firefox refused the assignment with "Accessing from Xray wrapper is not supported" until the 153 branch ([bug 1928865](https://bugzilla.mozilla.org/show_bug.cgi?id=1928865), fixed through [bug 1751346](https://bugzilla.mozilla.org/show_bug.cgi?id=1751346)). The minimum here is 140, so a package that adopts a sheet into the page document (only `devpost` does) must also handle 140 to 152. `devpost` first tries the standard assignment. If that throws, it builds the sheet in the page realm through `window.wrappedJSObject` ([sharing objects with page scripts](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Sharing_objects_with_page_scripts)) and pushes it onto the page's array. Checked in Chromium (`test:extension`) and Firefox 161 (`test:extension:firefox`, which also forces the fallback). Not checked on any Firefox from 140 to 152.

## Documentation tools

| MCP entry | Configured | Purpose |
| --- | --- | --- |
| `context7` | Enabled | Library/framework documentation when a feature needs it. |
| `mdn` | Enabled | Official MDN documentation and browser compatibility data; web-platform and Firefox/WebExtension guidance. The service is experimental. |
| `microsoft-learn` | Enabled | Official Microsoft documentation, including Edge supported APIs and extension porting guidance. |
| `chrome-devtools` | Enabled | Runtime inspection of live sites (snapshot, scripts, matched CSS, screenshots, console) and, with `--categoryExtensions`, loading and triggering the unpacked extension. This is a debugging server, not a documentation search server. It launches an isolated Chrome profile on use. |
| `google-developer-knowledge` | Enabled in config | Official Google documentation search, including `developer.chrome.com`. Needs `GOOGLE_DEVELOPER_KNOWLEDGE_API_KEY`; without it the entry fails to connect and Kiro should use the direct-page fallback. |
| `spritefusion` | Enabled in config | Optional pixel-art generation. May require authorization and credits. Not needed for CSS or SVG decoration. |

Configuration lives in `.kiro/settings/mcp.json`. These services are Kiro development tools; nothing is added to the extension's runtime permissions or network behavior. Authorize optional services in Kiro's MCP Servers panel. Verify tool availability there after opening this workspace; a valid config file alone does not prove a live connection. After changing MCP arguments, such as the `--categoryExtensions` flag, restart that MCP server from the panel.

For the Google documentation MCP, enable the Developer Knowledge API in a Google Cloud project, supply `GOOGLE_DEVELOPER_KNOWLEDGE_API_KEY` in the environment that launches Kiro, and approve that variable in Kiro's MCP environment-variable settings. The config expands the variable into `X-Goog-Api-Key`; do not commit a credential. To use a different user-level entry, remove or rename the workspace entry first because workspace settings take precedence. If unavailable, fetch the exact Chrome Developers pages with Kiro's web tools. Do not silently replace official compatibility evidence with a library answer from Context7.

Use new lookups for new APIs, options, permission requirements, or baseline changes. Reuse the documented baseline for changes confined to CSS, text or art. When MCP content is incomplete, open the official reference page directly; if neither works, report what remains unverified.

Official sources: [MDN MCP](https://developer.mozilla.org/en-US/mcp), [Microsoft Learn MCP](https://learn.microsoft.com/en-us/training/support/mcp), [Google MCP setup](https://developers.google.com/knowledge/mcp), [Google documentation corpus](https://developers.google.com/knowledge/reference/corpus-reference), [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp), [Chrome DevTools for agents: extensions](https://developer.chrome.com/docs/devtools/agents/extensions).

API references: [Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab), [Chrome scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting), [Edge API support](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/api-support), [Edge porting](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/port-chrome-extension), [Firefox insertCSS](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/insertCSS), [Firefox executeScript](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/executeScript), [background manifests](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background), [CSS cascade](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascade/Introduction).

## Automatic workflow

1. Recursive file-save/create/delete hooks run the same build for every target. They watch `src/`, `targets/`, `config/`, and `scripts/`; generated output cannot retrigger the build. A package that is only partly written can fail validation until `site.json`, `NOTES.md` and its files are complete.
2. The Agent Stop hook asks for a completion review of an implementation once. It applies the browser-compatibility skill, reviews relevant APIs and permissions, runs verification, and uses installed browser tests. Discussion-only turns and a completed review are skipped. The always-included steering states the same completion responsibility even if a hook event is missed.
3. GitHub Actions installs developer tooling and runs verification, the fixture suite and the extension check on pushes and pull requests after the project is hosted in GitHub.

The hooks use the [Kiro IDE 1.x / CLI V3 standalone JSON format](https://kiro.dev/docs/hooks/). Live event firing depends on the installed Kiro version and session. Manual/terminal/outside-editor writes may need `npm run build` explicitly. A Node.js 22+ executable must be on the PATH inherited by Kiro; `.nvmrc` documents the selection but does not change an already-running IDE's environment.

## Verification boundaries

`npm run verify` needs only Node.js 22+. It builds, validates syntax/permissions/API declarations/packages, checks generated output, and runs Node tests for package discovery and validation, match resolution, manifest merging, stale output, the scaffold, namespace adapters, failure reporting, switching, and cleanup.

For browser tests:

```sh
npm install
npm run browsers:install
npm run test:browsers
npm run test:extension
```

`test:browsers` uses installed Google Chrome, installed Microsoft Edge, and Playwright's Firefox build against the fixture page. Test-browser downloads stay in `.cache/playwright` unless `PLAYWRIGHT_BROWSERS_PATH` is set. On a CI host, install with `node scripts/browsers.mjs install --with-deps chrome msedge firefox chromium`. Run one project with `npm run test:browsers -- --project=firefox` when diagnosing a target.

The fixture runs the generated engine and catalog and links package CSS directly. It checks that every package applies and clears, leaves the page's text and controls working, applies twice cleanly, and respects reduced motion. The demo server also serves `src/sites/<id>/fixtures/*.html` under `/fixtures/<id>/`, so package specs such as `tests/browser/devpost.spec.mjs` can run against a site skeleton. It does not prove extension permissions, injection, or style origin, and the engine runs in the page realm there, not in a content-script realm.

`test:extension` loads the built extension into Playwright's bundled Chromium and runs the real adapter against a local page with `!important` rules, an inline `!important` style and a restrictive CSP. It uses a temporary copy of the project with host access, because `activeTab` needs a real toolbar click. It also covers persistence for the hackathon package: after apply, a full page load brings the theme back through the registered content scripts, Clear page reloads the page without the registered CSS and unregisters them, and applying another package unregisters them. The temporary copy grants the optional host patterns up front, so the real `permissions.request` resolves without a prompt; the prompt itself is not exercised. It covers Chromium only. Playwright's branded Chrome and Edge channels no longer support the sideloading flags, and Firefox needs its own check. [Playwright extension-testing limitations](https://playwright.dev/docs/chrome-extensions)

`test:extension:firefox` starts an installed Firefox (`FIREFOX_BIN`, else the default install path) headless with WebDriver BiDi. It installs a temporary copy of `dist/firefox` with `webExtension.install`. BiDi cannot open `moz-extension://` pages and `activeTab` needs a real toolbar click, so the copy gets host access for 127.0.0.1 and a temporary background script. That script long-polls the check's local server and runs the real adapter. The check covers apply, repeated apply, clear and switching for `devpost` on its fixture, the page-realm `adoptedStyleSheets` fallback, and whether generated content with an empty alt text reaches accessible names (BiDi accessibility locator, with an unlabelled control that must leak). The same persistence steps run there with `permissions.request` stubbed to true in the temporary driver (the origins are already granted by the temporary host permission), so Firefox's `registerContentScripts`, `unregisterContentScripts` and `tabs.reload` are real but its permission prompt is not. It is not in CI.

Before relying on an injection, permission or adapter change, also load `dist/chrome`, `dist/edge` and `dist/firefox` by hand as described in the README, and use the real popup on an ordinary page and on a restricted page. Check apply, clear and the denied-injection message. DevTools MCP can do this for Chrome when its Extensions category is enabled.

Report the browsers and paths actually tested. Automated tests, source checks and documentation reduce repeated porting work; they cannot guarantee support for every website or future browser release.
