---
inclusion: always
---

# Project structure

- Add effects and games in `src/modes/<id>/`, with `mode.json` and local scripts defining `startMode(context)`. Read `docs/modes.md` or use the add-mode skill. The build automatically discovers modes; do not hand-maintain popup buttons or browser bundles.
- `src/core/runtime.js` owns the shared overlay, active mode, lifecycle, Quit, replay, and focus. `src/ui/mode-picker.js` renders the generated catalog. `src/popup/` is the extension UI; `demo/` is the local fixture.
- `src/platform/extension.js` is the only place for WebExtension APIs. `src/manifest.json` is canonical; `targets/{chrome,edge,firefox}.json` hold actual browser-specific patches.
- `config/permissions.json` documents every requested permission. `config/browser-apis.json` records reviewed adapter APIs. The build validates both.
- `scripts/build.mjs` emits reproducible `dist/<browser>/` folders. `npm run verify` builds, checks output, and runs the Node tests. `npm run test:browsers` exercises the fixture in Chromium, Edge, and Firefox when installed.
- Recursive file hooks build on create/save/delete. The completion hook applies the browser-compatibility skill. `.kiro/settings/mcp.json` configures development-time documentation and debugging tools.

