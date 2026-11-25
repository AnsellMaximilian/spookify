---
inclusion: always
---
# Technology and completion rules

Use plain JavaScript, CSS, Manifest V3, and a dependency-free Node.js 22+ build. Browser-test tooling is development-only. Keep shipped code local and offline. Injection uses the browser's default isolated world after a toolbar action.

## Writing packages

- Prefer CSS delivered through `scripting.insertCSS` over script. CSS applies to nodes the page adds later; script must observe and clean up.
- Hook into a site through, in order: design tokens, documented attributes, semantic elements and roles, structure, generated class fragments. Declare every selector in `anchors` with its tier. A `fragile` anchor needs a note.
- Use `styleOrigin: "user"` with `!important` only when the page's own `!important` rules or inline styles would otherwise win. Say why in `NOTES.md`.
- No `@import`, no remote or extension URLs in CSS. Use inline SVG or `data:` URLs, after checking the target site's CSP.
- Treat the source page as read-only. Mount scripted visuals in the supplied Shadow DOM stage. Use the lifetime `AbortSignal` for listeners and observers, and stop frames and timers on abort. Cap decoration counts and DOM sampling. Support reduced motion.
- Never rely on visible text, or on generated class names when a sturdier hook exists. Never commit authenticated page HTML.

## Verification and completion

After an engine, popup, platform, manifest, or build change, complete the browser-compatibility skill without waiting for the user to ask. After a package change, complete the add-site-theme skill's verification. Review docs only for new or changed APIs/options or support assumptions. Prefer the MDN and Microsoft Learn MCPs for their official docs, Google Developer Knowledge when configured for Chrome docs, and direct official-page lookup as fallback. Context7 is for libraries. Chrome DevTools is for inspecting live sites and debugging the running extension. Never infer three-browser success from matching build files alone.

Keep permission additions explained in `config/permissions.json` and adapter calls in `config/browser-apis.json`. Run `npm run verify` and the available browser tests. State which actual browsers and extension paths were exercised, and which claims about a live site were checked and which were not. Do not loop a completed completion review.
