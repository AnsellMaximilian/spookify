---
name: browser-compatibility
description: Complete a Spookify implementation with permission review, official API documentation, shared browser output checks, and browser smoke tests. Use for engine, runtime, popup, extension API, manifest, and build changes.
---
# Finish the feature for all three browsers

Own compatibility as part of the requested implementation. The user should be able to discuss the feature or theme without separately requesting Edge and Firefox ports. Read `docs/compatibility.md` for the supported baseline, documentation routing, and test boundaries.

- Keep package and engine logic browser-neutral. All WebExtension calls live in `src/platform/extension.js`, using the existing `browser`/`chrome` adapter. The API scanner is a project convention check, not a complete JavaScript analyzer.
- Review new or changed WebExtension APIs and options (including `origin` for `insertCSS`/`removeCSS`), DOM/CSS features, and lifecycle behavior. For a colour, text or decoration change with no API change, reuse the documented baseline instead of repeating research. CSS features such as `@layer`, `:has()`, `@scope`, `color-mix()` and `mask` need an MDN compatibility check before a package relies on them, because the three browsers update on different schedules.
- Query MDN MCP for web-platform support and Firefox/WebExtension differences; Microsoft Learn MCP for Edge API support and extension guidance; Google Developer Knowledge MCP for Chrome docs if it connects, otherwise fetch the exact Chrome Developers page with Kiro's web tools. Context7 serves library documentation. Do not treat an unavailable lookup as successful verification.
- Keep the manifest's permission lists exactly aligned with `config/permissions.json`, including a specific reason and source links. Review arguments and options, not just API names. Do not add `tabs`, persistent host access, background scripts, `web_accessible_resources`, or a runtime dependency merely to theme a site. If a feature needs one, implement the adapter and target changes and explain the resulting access. Automatic application on page load needs host access: see "Open decisions" in `docs/research/website-modification.md` and ask the user before adding it.
- Add a new adapter call to `config/browser-apis.json` with its required permissions and a documentation link for each browser. Put only actual manifest differences in `targets/<browser>.json`; null removes a key and nested objects merge.
- Run `npm run verify`. Run `npm run test:browsers` and `npm run test:extension` when the development dependencies and browser binaries are installed (`npm run browsers:install`). Resolve regressions in the shared code or target patch as appropriate. For injection or API changes, also load the real extension and check popup apply and clear: the fixture suite does not prove extension permissions, and `test:extension` covers only Chromium with temporary host access.
- Check apply, switching packages, repeated apply, clear, page interaction, focus, and reduced motion. Extend a meaningful behavior test when introducing a new capability.

Report the actual checks and any browser or MCP that could not be exercised. Update `docs/compatibility.md` only when the baseline or an API decision changes. Complete this review once for the current implementation; do not trigger another review merely by summarizing it.
