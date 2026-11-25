---
inclusion: always
---
# Project structure

- Packages: `src/generic/` (fallback) and `src/sites/<id>/` (known sites). A package has `site.json`, CSS, optional scripts defining `startSite(context)`, and for sites a `NOTES.md` and optional `fixtures/`. The build discovers them and validates them; do not hand-maintain a list or the popup. Read `docs/architecture.md` for the contract. Use `npm run new:site -- <id> <https-url> --state "<page state>"` to scaffold from `templates/site/`.
- `src/core/resolve.js` maps a URL to a package (shared by popup and build). `src/core/runtime.js` is the page-side engine: package lifecycle, the optional Shadow DOM stage, and `state()`/`stop()`.
- `src/platform/extension.js` is the only place for WebExtension APIs. `src/popup/` is the extension UI. `demo/` is the local fixture page.
- `src/manifest.json` is canonical; `targets/{chrome,edge,firefox}.json` hold actual browser-specific patches.
- `config/permissions.json` documents every requested permission. `config/browser-apis.json` records reviewed adapter APIs. The build validates both.
- `scripts/build.mjs` emits reproducible `dist/<browser>/` folders. `npm run verify` builds, checks output, and runs the Node tests. `npm run test:browsers` exercises the fixture in Chromium, Edge and Firefox. `npm run test:extension` loads the real extension in Playwright Chromium.
- `docs/research/website-modification.md` is the research behind the approach. `docs/architecture.md` is the contract. `docs/compatibility.md` covers browsers and tooling.
- `.kiro/skills/`: `add-site-theme`, `inspect-page`, `browser-compatibility`. Recursive file hooks build on create/save/delete. The completion hook applies the browser-compatibility skill. `.kiro/settings/mcp.json` configures development-time documentation and debugging tools.
- Ignore `dist/` and reports as edit targets.
