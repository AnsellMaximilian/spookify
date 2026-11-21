---
name: browser-compatibility
description: Complete a Spookify implementation with permission review, official API documentation, shared browser output checks, and browser smoke tests. Use for mode, runtime, popup, extension API, manifest, and build changes.
---

# Finish the feature for all three browsers

Own compatibility as part of the requested implementation. The user should be able to discuss the effect or game without separately requesting Edge and Firefox ports. Read `docs/compatibility.md` for the supported baseline, documentation routing, and test boundaries.

- Keep mode logic browser-neutral. All WebExtension calls live in `src/platform/extension.js`, using the existing `browser`/`chrome` adapter. The API scanner is a project convention check, not a complete JavaScript analyzer.
- Review new or changed WebExtension APIs, DOM/CSS features, and lifecycle behavior. For a pose, color, or text change with no API change, reuse the existing documented baseline instead of repeating research.
- Query MDN MCP for web-platform support and Firefox/WebExtension differences; Microsoft Learn MCP for Edge API support and extension guidance; Google Developer Knowledge MCP for Chrome docs if enabled, otherwise fetch the exact Chrome Developers page with Kiro's web tools. Context7 serves library documentation. Consult exact official pages if MCP coverage is incomplete. Do not treat an unavailable lookup as successful verification.
- Keep the manifest's permission lists exactly aligned with `config/permissions.json`, including a specific reason and source links. Review arguments and options, not just API names. Do not add `tabs`, persistent host access, background scripts, or an external runtime dependency merely for a visual mode. If a requested feature needs them, implement the necessary adapter and target changes and explain the resulting access.
- Add a new adapter call to `config/browser-apis.json` with its required permissions and a documentation link for each browser. Put only actual manifest differences in `targets/<browser>.json`; null removes a key and nested objects merge. Background contexts, if ever needed, require reviewing Chromium service-worker and Firefox background-script support.
- Run `npm run verify`. Run `npm run test:browsers` when the development dependencies and browser binaries are installed. Resolve regressions in the shared code or target patch as appropriate. For injection/API changes, also load the real extension and check popup launch and clear: the fixture suite does not prove extension permissions or store acceptance.
- Check launch, switching modes, repeated launch, Quit/Esc, replay, source-page interaction, focus, resize cleanup, and reduced motion. Extend a meaningful behavior test when introducing a new capability.

Report the actual checks and any browser or MCP that could not be exercised. Update `docs/compatibility.md` only when the baseline or an API decision changes. Complete this review once for the current implementation; do not trigger another review merely by summarizing it.
