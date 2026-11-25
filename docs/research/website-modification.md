# Modifying websites reliably

Research notes for Spookify's direction: theme arbitrary sites, plus hand-tuned themes for known sites, with the AI work done while developing (Kiro) and none at run time. Written 2026-11-25.

Each finding carries one label.

- **Ran here**: observed or executed in this repository or against a live site on the date above.
- **Documented**: stated on an official page listed under Sources.
- **Practice**: widely used engineering practice, not re-checked against a source today. Treat as a default to confirm, not a fact.

## Decisions this research supports

1. Deliver styles as CSS through `scripting.insertCSS`, not by adding `<style>` elements or adopting stylesheets from page scripts. Use JavaScript only for what CSS cannot do.
2. Default to the author style origin. Switch a package to the user origin with `!important` when the site's own `!important` rules or inline styles fight back. The extension check proves this works in Chromium.
3. Hook into a site through the most stable thing it exposes, in this order: design tokens, documented attributes, semantic elements and roles, structure, generated class fragments. Record each hook and its tier in `site.json`.
4. Survey before writing: take the page's real DOM, tokens, CSP and page states, and store what you found.
5. For arbitrary sites, start with effects that do not depend on page structure. Escalate to per-site packages when a site needs more, which is also how Dark Reader is maintained.
6. Keep decoration out of the page's DOM. Put it in the Shadow DOM stage or in pseudo-elements, and never in a way that changes layout or semantics.
7. Verification is layered, and each layer proves something different. Do not claim a layer you did not run.

## 1. Ways an extension can change a page

| Mechanism | What it is | Fit for Spookify | Label |
| --- | --- | --- | --- |
| `scripting.insertCSS` / `removeCSS` | Inject CSS from files or a string into a tab. `removeCSS` only matches a sheet inserted with identical `css`/`files`/`origin`. | Primary. Page CSP does not block it in the Chromium check. | Documented, Ran here |
| Static `content_scripts` with `css` | Declared in the manifest. CSS is injected before any DOM is built. | Needed later to avoid a flash of unthemed content on known sites. Requires host permissions. | Documented |
| `registerContentScripts` | Same as static, registered at run time. `persistAcrossSessions` defaults to true. | Option for user-chosen sites. Removing a registration does not remove styles already injected. | Documented |
| `scripting.executeScript` | Runs JavaScript in the isolated world by default. | Engine and ornament scripts. The page cannot see the engine (checked). | Documented, Ran here |
| `world: "MAIN"` | Runs in the page's world, under the page's CSP. | Avoid. Only worth it to observe page-internal events that DOM events do not expose. | Documented |
| `document.adoptedStyleSheets` from a content script | Constructable stylesheets. | Avoid in the page document. Firefox has had Xray wrapper bugs when extensions assign it (bug 1928865, closed as a duplicate of related bugs). Fine inside our own Shadow DOM stage. | Documented |

Details worth keeping:

- `insertCSS` needs the `scripting` permission and either host permission or `activeTab`. It works only on http, https and file pages. (Documented)
- An `AUTHOR` sheet behaves as if it came after all of the page's author rules, including sheets the page adds later. A `USER` sheet lets the extension prevent the page from overriding it. (Documented)
- Content scripts running in the isolated world get their own CSP, which blocks `eval` and remote scripts. Our packages ship as local files and never fetch code. (Documented)
- Static content script CSS is injected before any DOM is constructed. A toolbar-click injection always runs after first paint, so a known site will flash its normal look for a moment unless it is registered statically. (Documented)
- Assets referenced by CSS through an extension URL must be declared as `web_accessible_resources`. That makes the extension detectable by the sites it visits (Practice). The build rejects extension URLs in package CSS. Use inline SVG or `data:` URLs. (The requirement is Documented; the build rule is ours)

## 2. Winning the cascade

The cascade sorts by origin and importance before it looks at selector specificity. Low to high, ignoring layers: user-agent normal, user normal, author normal, animations, author `!important`, user `!important`, user-agent `!important`, transitions. (Documented)

Consequences:

- Normal author CSS from the extension beats normal page CSS only if it comes later or is more specific. That is a specificity contest. It breaks when the page's CSS grows.
- A user-origin sheet with `!important` beats author `!important` and inline `!important`, whatever the selector specificity. Transitions still beat it. (Documented)
- **Ran here:** in Chromium 159, a `USER` sheet setting `background` and a custom property with `!important` won against a page rule with `!important`, an inline `style` with `!important`, and a page CSP of `default-src 'self'; style-src 'unsafe-inline'`. `removeCSS` restored the page exactly. See `npm run test:extension`.
- Inside cascade layers the order of `!important` reverses, so an early layer wins. Do not mix layers into a package unless the reason is written down.
- Custom properties are resolved per element. If the page declares a token on `body` or on a nested wrapper, an override written only for `:root` loses on those elements. Target every element that re-declares the token (see the GitHub measurements).

Recommended default: use the author origin and low-specificity selectors for decoration that should yield to the page. Use the user origin with `!important` for token overrides and colour, where the goal is for the theme to stay applied. Say which in `NOTES.md`.

Firefox: `USER` origin is documented for `insertCSS` (Firefox 101+). The Chromium check does not cover it. Treat Firefox's behaviour as unverified until an extension check runs there.

## 3. Choosing hooks: stability tiers

Class names generated by CSS-in-JS or CSS Modules change on each front-end release, silently. (Practice, and visible in the GitHub measurements below.) Packages classify every selector they depend on:

| Tier | What it is | Example | Expected life |
| --- | --- | --- | --- |
| `contract` | The site publishes it, or its own components depend on it. Design tokens, documented attributes. | `--bgColor-default`, `[data-color-mode]` | Years |
| `semantic` | HTML elements, ARIA roles and landmarks. | `header[role="banner"]`, `nav`, `button` | Years |
| `structural` | Depends on position or nesting. | `main > section:nth-child(2)` | Months |
| `fragile` | Generated or hashed identifiers, or text content. | `[class*="Primer_Brand__Text-module__Text"]` | Weeks to months |

Rules:

- Use the highest tier that reaches the element. A package that needs `fragile` hooks says why in a `note`; the build requires it.
- Every selector in the CSS appears in `anchors` with a minimum count. A health check can then ask a live page whether the theme still has something to hold on to.
- Prefer one token override to fifty element rules. When a site is built on a design system, overriding its tokens re-themes components the package author never looked at.
- Do not select on visible text. It changes with language and copy edits.

### GitHub, measured

Logged-out home page, fetched 2026-11-25 with `curl` (a browser may be served a different variant).

- `<html>` carries `data-color-mode="light"`, `data-light-theme="light"`, `data-dark-theme="dark"`, plus `data-a11y-animated-images` and `data-a11y-link-underlines`. 23 `<div>` elements and the marketing `<header>` re-declare the same three attributes. So colour tokens are scoped per element, and an override must match every `[data-color-mode]` element rather than only `:root`.
- Colour tokens live in four per-theme stylesheets with hashed file names (`light-…css`, `light_high_contrast-…css`, `dark-…css`, `dark_high_contrast-…css`). The dark one defines tokens such as `--fgColor-accent` and `--button-primary-bgColor-active` under `[data-color-mode=dark][data-dark-theme=dark]` and `[data-color-mode=auto][data-light-theme=dark]`. The attribute names and the token names come from Primer, which documents them. The file names are not stable and must not be used.
- The marketing page uses a second token family: `--brand-color-*` and `--base-color-scale-*`. A package for this page and a package for repository pages need different token sets.
- Component classes are hashed CSS Modules names such as `Primer_Brand__Text-module__Text___XeGJJ`. Only the middle part is readable. `data-component="Octicon"` (64 elements) and `data-testid` (64) are present and are better hooks than the classes.
- Navigation uses Turbo (`data-turbo`, `data-turbo-body`, `data-turbo-permanent` and related attributes are present). Content is replaced without a full page load.
- CSP: `img-src` includes `data:`, `style-src` allows `'unsafe-inline'`. Inline SVG data URLs are therefore safe on this page. Other sites will differ, and a check must look at the CSP of each.

Conclusion for a GitHub package: override Primer tokens in a user-origin sheet that matches `[data-color-mode]`, add decoration with attribute hooks, and treat the `Primer_Brand__*` classes as `fragile`.

## 4. Pages that change after load

- CSS rules apply to nodes added later without any script. A CSS-only package survives Turbo and React re-renders. This is the strongest reason to prefer CSS. (Practice)
- Script is needed to place decoration relative to elements, to react to a route change, or to wait for lazily created elements. Observe a scoped container, not `document`, throttle with `requestAnimationFrame`, and disconnect on the lifetime signal. (Practice)
- Route changes without a page load: the Navigation API is Baseline since January 2026 (Documented) and gives one `navigate` event, but it does not fire on the first load. Many sites also emit their own events (Turbo's `turbo:render` is dispatched on `document`, which an isolated-world script can listen to). Confirm per site. Patching `history.pushState` needs the MAIN world, so avoid it.
- A package must not assume a route. `matches` and `excludeMatches` select pages. Anchors with `min: 0` mark optional parts.

## 5. Shadow DOM, frames and canvas

- Page CSS cannot reach into a shadow root. Custom properties inherit across the boundary, so token overrides still work for components that read tokens. `::part()` reaches only parts the component exposes. (Practice)
- `insertCSS` styles the document. Reaching into an open shadow root needs script that adopts a stylesheet into that root, and that is where the Firefox Xray problem appears. Prefer tokens. Record any component that needs script in `NOTES.md`.
- The base state themes the top frame only. Subframes are a later decision (`allFrames` also needs host access to each frame's origin).
- Canvas and images cannot be restyled by CSS colour rules. Decoration over them is possible; changing them is not.
- The fixture page includes a custom element with an open shadow root so this stays testable.

## 6. Decoration ("ritual symbols here and there")

- Never add elements to the page to hold decoration. Spookify's product rule is that packages theme what is already there.
- Preferred: `::before` and `::after` on anchors. They need no JavaScript, follow layout and scroll, and respect `prefers-reduced-motion` through a media query. They cannot be used on replaced elements such as `<img>` or `<input>`, and they can clash with the site's own pseudo-elements, so check with `get_css_styles`.
- Next: a fixed, pointer-events-none stage inside the Shadow DOM host. Position items from `getBoundingClientRect()` of anchors, reposition with `ResizeObserver` and scroll, and stop on the lifetime signal. This is more code and more ways to drift, so use it only for what pseudo-elements cannot do. The page is read-only: do not add attributes to its elements.
- Draw with inline SVG or CSS gradients. A `data:` URL in page-level CSS depends on the site's `img-src`, so check the target site's CSP.
- Decoration is `aria-hidden`, not focusable, and never covers interactive elements. Cap counts (for example 12 per page) and degrade quietly when an anchor is missing.

## 7. Arbitrary websites

| Approach | How it works | Strength | Weakness |
| --- | --- | --- | --- |
| Whole-page filter | `filter: invert()` or hue shifts on `html`, with a second inversion on media | Works everywhere with no knowledge of the page | Media needs counter-inversion lists, text rendering suffers, colours are not controllable. Dark Reader's own filter mode needs per-site selector lists for exactly this reason. (Documented in its README) |
| Dynamic colour rewriting | Read page CSS, rewrite colours in script, observe changes | Controllable, handles most pages | A large engineering project. Dark Reader needs a very large per-site fix file to keep it usable (`dynamic-theme-fixes.config`, about 43,000 lines today). |
| Token override | Set a design system's custom properties | Tiny and exact | Only works on sites with a known token system. That is a known-site package. |
| Non-structural effects | Selection colour, scrollbar, caret, cursor, `color-scheme`, a vignette or fog stage, tinted focus rings | Safe and cheap on any page. Cannot break layout. | Limited look |

Dark Reader, which solves the same shape of problem, runs a generic engine and a community-maintained per-site fixes file and invites contributions through a developer tool. That supports Spookify's split of a generic package and known-site packages. (Documented)

Recommendation: the generic package begins with non-structural effects. Add a colour approach only after trying it against a fixed set of real pages and recording what broke. Do not start with a filter and patch around it.

## 8. AI at development time

The user's goal is a robust extension that Kiro helps build, not one that calls a model on every page load. That gives:

- Deterministic output: a page renders the same every time, offline, with no data leaving the browser.
- Reviewable output: a package is a diff of CSS and JSON.
- Repairable output: when a site changes, a developer asks Kiro to repair its package against the new page.

What makes AI-written packages reliable is the process around them, not the first draft:

1. **Survey the live page** with Chrome DevTools MCP: `take_snapshot` (accessibility tree), `evaluate_script` (tokens, attributes, shadow roots, class patterns, CSP), `get_css_styles` (the matched cascade, which its docs call authoritative), `take_screenshot`, `list_console_messages`.
2. **Declare anchors** with tiers before writing CSS.
3. **Write the package** with the scaffold (`npm run new:site`).
4. **Verify** on the live page and in the extension (see section 9), including a second page state and a narrow viewport.
5. **Record** the survey state, choices and gaps in `NOTES.md`.

Chrome DevTools MCP now has an Extensions category (`install_extension`, `reload_extension`, `trigger_extension_action`, `list_extensions`, `uninstall_extension`). It is off by default and needs the `--categoryExtensions` flag. It reads only inside the roots the MCP client provides, so the unpacked `dist/chrome` folder under the workspace works. This workspace's MCP config enables the flag. (Documented)

Limits to state honestly: a model can misjudge what looks good, and a live site can differ by login state, region, experiment bucket and viewport. The survey records the state it saw, and "Known gaps" lists what it did not.

## 9. What each check proves

| Check | Proves | Does not prove |
| --- | --- | --- |
| `npm run verify` | Packages follow the contract, permissions and API declarations match, output is current, logic tests pass | Anything in a browser |
| `npm run test:browsers` | The shared engine and package CSS apply, clear and leave a neutral page working in Chrome, Edge and Firefox | Extension injection, permissions, style origin |
| `npm run test:extension` | In Playwright Chromium: real `insertCSS` and `removeCSS`, USER origin precedence, a restrictive page CSP, switching, isolation of the engine | A real toolbar click and `activeTab` (the check uses temporary host access), Edge, Firefox, store review |
| DevTools MCP on a live site | Anchors still match, no CSP violations, the cascade is what the package expects, screenshots | Other users' page variants |
| Loading `dist/<browser>` by hand | The popup, the `activeTab` grant and the resolved package in that browser | Long-term site drift |

Playwright's branded Chrome and Edge channels cannot sideload extensions, which is why the extension check uses the bundled Chromium. Firefox needs its own extension-loading path, which is not built yet.

## 10. Open decisions

- **Apply on load for known sites.** Today a package is applied by clicking the toolbar button, which needs only `activeTab`. Automatic application needs host access for those sites, either as `host_permissions` for a fixed list or as `optional_host_permissions` that the user grants per site. Optional grants keep the install warning small; the cost is a permission prompt and storing which sites are enabled. This also decides whether the first paint flashes. Decide when the first real site package ships.
- **Where site state lives.** A per-site on/off switch needs `storage`, and a registered content script needs persistence rules.
- **Frames.** Top frame only for now.
- **Login-state fixtures.** A logged-in page cannot be fetched without credentials. Surveys of logged-in pages must be done in a browser session the developer controls. Do not commit authenticated HTML.
- **Firefox extension check.** Write one before the first release.
- **Edge.** Same Chromium engine, but nothing here has been run in Edge's extension host.

## Sources

- Chrome `scripting` API: https://developer.chrome.com/docs/extensions/reference/api/scripting
- Chrome content scripts (static, dynamic, `run_at`, CSP, web accessible resources): https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts
- MDN `scripting.insertCSS` (origin, host permission, match-pattern limit): https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/insertCSS
- MDN CSS cascade (origins, importance, layers): https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascade/Introduction
- MDN `adoptedStyleSheets`: https://developer.mozilla.org/en-US/docs/Web/API/Document/adoptedStyleSheets
- Firefox bug 1928865, adoptedStyleSheets in extension content scripts: https://bugzilla.mozilla.org/show_bug.cgi?id=1928865
- MDN Navigation API: https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API
- Primer primitives, colour modes and data attributes: https://primer.style/product/primitives/
- Dark Reader contributing guide (per-site fixes, filter vs dynamic): https://github.com/darkreader/darkreader/blob/main/CONTRIBUTING.md
- Playwright and Chrome extensions: https://playwright.dev/docs/chrome-extensions
- Chrome DevTools for agents, extension tools: https://developer.chrome.com/docs/devtools/agents/extensions
- Chrome DevTools MCP tool reference: https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/tool-reference.md
- Edge extension API support (`scripting` is MV3): https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/api-support
