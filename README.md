# Spookify

A Halloween-themed browser extension that transforms arbitrary websites into spooky versions of themselves. Apply it to any website you visit and watch it get haunted — layouts stay intact, all functionality keeps working, the vibe does not.

Modes operate on real page content: they restyle, overlay, and interact with what's already there. No fake elements, no synthetic DOM nodes to substitute for sparse pages.

- **Haunt** wraps any page in drifting fog and ghosts while it stays fully usable.
- **Pagefall** turns real visible page elements into ledges and drops a stickman through them before fire catches up.

One mode runs at a time. Clear it from the popup or overlay, or press Esc. Pagefall also supports replay. Modes run locally; MCP services are development tools only.

## Run locally

Use **Node.js 22+** and **Kiro desktop IDE 1.x** (or CLI V3). The runtime and build have no package dependencies.

```sh
npm run verify
npm run demo
```

Open [the playground](http://127.0.0.1:4173/). It uses the same generated runtime and mode catalog as the extension.

The `.nvmrc` selects Node 22 for compatible version managers. Check `node --version` in Kiro's terminal and restart Kiro after changing PATH; the file does not switch an existing process from an older Node version.

## Load the extension

| Browser | Load |
| --- | --- |
| Chrome 120+ | `chrome://extensions` → Developer mode → Load unpacked → `dist/chrome` |
| Edge 120+ | `edge://extensions` → Developer mode → Load unpacked → `dist/edge` |
| Firefox 140+ | `about:debugging#/runtime/this-firefox` → Load Temporary Add-on → `dist/firefox/manifest.json` |

Pin Spookify if its toolbar icon is hidden. Rebuild and reload the extension after changing source. Firefox temporary installations disappear after restarting Firefox. Replace the development Gecko ID before signing.

Use an ordinary HTTP/HTTPS website. Browser-internal pages and some privileged sites, including extension stores, block injection. The extension targets the current viewport in the top frame.

Pagefall controls: **A/D** or **←/→** move; **W**, **↑**, or **Space** jump; **S** or **↓** drop; **Esc** quits. Fire burns the overlay's ledges; original website content stays intact.

## Develop through a normal Kiro conversation

For example:

> Add a cobweb mode with subtle webs in the corners. Keep links usable and clear the effect on Esc.
> Add a cursed-cursor mode that replaces the cursor with a flickering flame and leaves scorched marks on click.
> Make text on the page look like it's bleeding.

Kiro's steering tells the agent to implement the feature once and own browser compatibility. The add-mode skill explains the `mode.json` + `startMode(context)` contract. A completion hook prompts the agent to review permissions and changed APIs, use official documentation, and run available checks. You do not need to separately request Chrome, Edge, and Firefox implementations.

The core constraint for all modes: work with real page content. A mode that needs geometry uses real elements. A mode that changes appearance reskins what's actually there. Never inject fake content to compensate for pages that don't have enough.

Modes are automatically discovered under `src/modes/<id>/`. The popup, playground, and all browser bundles use the generated catalog. [Mode authoring contract](docs/modes.md) · [Compatibility workflow and limits](docs/compatibility.md)

| Location | Responsibility |
| --- | --- |
| `src/modes/haunt/`, `src/modes/pagefall/` | Mode descriptors, drawings, effects, and game logic |
| `src/core/runtime.js` | Shared overlay, switching, cleanup, Quit, replay, focus |
| `src/platform/extension.js` | Shared WebExtension API adapter |
| `src/popup/`, `src/ui/` | Popup and catalog renderer |
| `src/manifest.json`, `targets/*.json` | Canonical manifest and actual per-browser patches |
| `config/permissions.json`, `config/browser-apis.json` | Permission reasons and reviewed browser APIs |
| `scripts/`, `tests/` | Build, verification, fixture server, behavior tests |
| `.kiro/` | Hooks, steering, workspace skills, MCP config |
| `dist/{chrome,edge,firefox}/` | Generated output; edit source instead |

Browser-specific manifest patches merge nested objects; `null` removes a key. Chrome and Edge currently have empty patches. Firefox adds Gecko metadata and removes the Chromium minimum-version field. Shared code is identical across targets.

## Kiro experiments included

| Feature | Behavior |
| --- | --- |
| Build hooks | Recursive create/save/delete triggers build every target. They also discover new modes and prune obsolete output. |
| Completion hook | Agent Stop requests one compatibility review for an implementation, skipping discussion and already-reviewed work. |
| Steering | Product, structure, technology, and the agent's cross-browser completion responsibility are always included. |
| Skills | `/add-mode`, `/browser-compatibility`, `/page-platforms`, `/stickman-animation`, `/pixel-fire-vfx` |
| Documentation MCPs | Context7, official MDN, and official Microsoft Learn enabled |
| Debugging MCP | Official Chrome DevTools enabled, isolated profile; statistics and CrUX lookups disabled |
| Optional MCPs | Sprite Fusion and Google Developer Knowledge configured disabled |

The current hooks use `.kiro/hooks/*.json` with `version: v1`. Check Kiro's Hook cards and MCP Servers panel after opening the workspace. These configuration files do not prove a hook fired or a server connected. If a manual edit, terminal write, or outside editor does not fire a hook, run `npm run build`.

`npm run check:mcp` checks initialization and tool discovery for enabled remote documentation servers. It sends protocol metadata only and does not run documentation queries, generate assets, or launch Chrome. Local-server availability and Kiro's own connections still need the MCP panel.

Context7 covers libraries. MDN provides web-platform documentation and compatibility data; Microsoft Learn covers Edge guidance. Chrome DevTools inspects a running browser. Google's Developer Knowledge MCP covers Chrome documentation but requires credentials; setup and direct-doc fallbacks are in [the compatibility guide](docs/compatibility.md). Sprite Fusion remains optional for asset generation and may require credits. Do not store credentials in this repository.

Sources: [Kiro hooks](https://kiro.dev/docs/hooks/) · [Kiro skills](https://kiro.dev/docs/skills/) · [Kiro MCP configuration](https://kiro.dev/docs/mcp/configuration/) · [MDN MCP](https://developer.mozilla.org/en-US/mcp) · [Microsoft Learn MCP](https://learn.microsoft.com/en-us/training/support/mcp) · [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp)

## Checks

`npm run verify` builds and checks all three targets, enforces documented permissions/API declarations, and runs the Node behavior tests. It works without installing developer packages.

For browser smoke tests, install the development-only tooling and Firefox test binary. Use your installed Chrome and Edge:

```sh
npm ci
npm run browsers:install
npm run test:browsers
```

The test-browser download stays in the ignored project cache; installed Chrome and Edge are reused. The same fixture suite runs in Chrome, Edge, and Playwright Firefox. Every discovered mode joins the launch/clear check. It also covers page preservation, ambient interaction, switching, focus restoration, repeated launch, resize cleanup, reduced motion, and Pagefall outcome/replay. GitHub Actions runs verification and installs the test browsers on pushes/PRs.

Fixture tests exercise the generated runtime, not installed-extension permissions. When changing injection or APIs, also smoke-test the actual popup and clear action in each loaded extension. See [verification boundaries](docs/compatibility.md#verification-boundaries). Available automation reduces porting work; an agent must still report any browser or connection it could not verify.

## How the stickman works

Pagefall uses plain JavaScript and Canvas 2D. `src/modes/pagefall/effects.js` draws the stickman's head and limbs each frame; velocity, a sine-wave stride, facing, and landing compression select the pose. `requestAnimationFrame` drives the simulation and drawing. Half-resolution Canvas scaled with pixelated rendering provides the pixel look. Fire, embers, and debris are also procedural. Sprite Fusion and the animation skills are development aids; no generated sprite sheet or animation engine is required.

