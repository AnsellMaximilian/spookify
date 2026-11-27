# dev.to

Surveyed 2026-11-25 at https://dev.to/. Page state: logged out, light mode. Tool: Chrome DevTools MCP in an isolated context with no cookies, at 1034x549 and 375x812. Only selectors, token names and counts are recorded here. No page HTML, user data or `data-*` values are kept.

## Summary

- **Surveyed:** 2026-11-25, `https://dev.to/` plus the pages in the table below, logged out, light mode, Chrome only.
- **Checked live (Chrome, injected, not the extension):** nine page types at 1280 px and 375 px, the Idle_Sequence, cobwebs, Static_Filter on one feed cover and one article cover, reduced motion, print media, client-side navigation, clearing and package switching. Details are in the verification log.
- **Not checked:** every logged-in page, dark mode and any other Colour_Mode, Firefox and Edge on dev.to, the real extension on dev.to, real touch input, real tab hiding, a real print preview.
- **Extension path actually exercised:** `npm run test:extension` (built `dist/chrome` in Playwright Chromium, local page) and `npm run test:browsers` (fixture, Chrome, Edge, Firefox). Neither loads dev.to.
- **Visible text:** identical before, with the theme and after clearing on all nine page types at both widths (task 7.1). The package contains no text and every `content` value is `""`.
- **Full page load:** a full page load removes the package. The user reapplies it from the Popup. Client-side navigation (feed to article by a real click) keeps it. Reapply is by design: the package has no host access and no automatic application (Req 14.5).
- **styleOrigin:** `author`. No rule uses `!important`. See Cascade and styleOrigin, and the Choices section.

## What the page offers

### Pages reached

| Covered page type | URL | Reached |
| --- | --- | --- |
| Home feed | `/` | yes (desktop and 375 px) |
| Article | an article under `/aws/` | yes, by client-side navigation from the feed |
| Tag | `/t/javascript`, `/t/discuss` | yes |
| User profile | `/ben` | yes |
| Search results | `/search?q=javascript` | yes |
| Sign-in / sign-up | `/enter` | yes (`/enter?state=new-user` fetched only) |
| Organization | `/devteam` | fetched and counted, not opened |
| Podcasts, videos | `/pod`, `/videos` | fetched and counted, not opened |
| Listings | `/listings` | fetched only. The page says listings were removed |
| Reading list | `/readinglist` | fetched. Logged out it is a shell with no `<main>` |
| Dashboard, notifications | `/dashboard`, `/notifications` | not reachable (redirect to `/magic_links/new`) |
| Settings | `/settings` | not reachable (redirects to `/enter`) |
| Article editor | `/new` | not reachable (shows the sign-in form) |

"Fetched" means `fetch()` plus `DOMParser` from the dev.to origin, used to count hooks. Layout and visuals were not inspected for those pages.

### Colour modes

- Only light mode was reached. A logged-out visitor always gets light. With dark `prefers-color-scheme` emulated, `--body-bg` stayed `rgb(249, 249, 248)`.
- The static stylesheets key dark mode on a `dark-theme` class on `<body>` (24 selectors, mostly `filter: invert(95%)` on icons). `<html>` has no theme attribute and there is no `data-theme`.
- Dark token values are not in the static stylesheets. They are applied at runtime for signed-in users. Not checked: dark token values, other theme classes, the "system" option.
- Plan: write tokens on `:root` for light. Re-declare under `body.dark-theme` only after the signed-in survey. Do not claim dark mode works.

### Design tokens

Three cross-origin stylesheets (`minimal-*`, `views-*`, `crayons-*` on `assets.dev.to`, fingerprinted names). Read them with `fetch`, since `cssRules` throws. About 500 custom properties, with the colour tokens declared on `:root`.

| Group | Tokens |
| --- | --- |
| Page | `--body-bg`, `--body-color`, `--body-color-inverted` |
| Cards | `--card-bg`, `--card-color`, `--card-color-secondary`, `--card-color-tertiary`, `--card-secondary-bg`, `--card-tertiary-bg`, `--card-tertiary-bg-hover`, `--card-border`, `--card-secondary-border`, `--card-shadow`, `--card-shadow-hover` |
| Header, footer | `--header-bg`, `--header-shadow`, `--header-border`, `--footer-bg`, `--footer-color` |
| Palette | `--grey-50` to `--grey-900`, `--red-50` to `--red-900` (as `r, g, b` triples), `--base`, `--base-0` to `--base-100`, `--white`, `--black` |
| Brand | `--accent-brand`, `-lighter`, `-darker` and `-rgb` triples |
| Danger, success, warning | `--accent-danger*`, `--accent-success*`, `--accent-warning*` |
| Links, buttons | `--link-*`, `--link-branded-*`, `--link-current-bg`, `--link-current-color`, `--btn-*`, `--btn-primary-*`, `--button-primary-*`, `--button-secondary-*`, `--button-outlined-*`, `--button-ghost-*`, `--cta-*` |
| Tabs | `--tab-color`, `--tab-color-hover`, `--tab-color-current`, `--tab-bg-hover`, `--tab-bg-current` (declared invalid as `rgb(rgb(...))`) |
| Tags | `--tag-color`, `--tag-bg`, `--tag-prefix` and `-hover` variants |
| Forms | `--form-bg`, `--form-bg-focus`, `--form-border`, `--form-border-hover`, `--form-border-focus`, `--form-placeholder-color`, `--label-primary`, `--label-secondary` |
| Indicators | `--indicator-*`, `--indicator-subtle-*`, `--indicator-danger-*`, `--indicator-info-*`, `--indicator-success-*`, `--indicator-warning-*` |
| Misc | `--modal-bg`, `--modal-backdrop`, `--tooltip-*`, `--snackbar-*`, `--pill-*`, `--toggle-*`, `--code-inline-bg`, `--reaction-*`, `--story-comments-bg*`, `--list-item-bg-hover`, `--focus-ring`, `--banner-bg`, `--color-primary`, `--color-secondary` |
| Leave alone | `--su-*`, `--fs-*`, `--ff-*`, `--radius*`, `--z-*`, `--header-height`, `--site-width` |

Where tokens are declared:

- `:root` in `crayons-*.css`: the main override point.
- Inline `style` on every `a.crayons-tag` (68 of 68 on home): `--tag-bg`, `--tag-prefix`, `--tag-bg-hover`, `--tag-prefix-hover`. Inline custom properties beat a stylesheet rule. Restyle the consuming properties, or use `styleOrigin: "user"` with `!important` for that one rule and record the reason in Choices.
- An inline `<style>` after the stylesheets redeclares `--accent-brand-*-rgb` on `:root`. It wins at equal specificity, so use `:root:root` or `html` to raise specificity if overriding those.
- Component tokens (`--btn-*`, `--link-*`, `--tab-*`, `--cta-*`, `--pill-*`) are declared on `:root`, not scoped to nested elements.

### Hooks

Counts are logged out. H home, A article, T tag, P profile, S search, E sign-in.

Contract-level (ids and documented attributes):

| Selector | Notes |
| --- | --- |
| `body[data-user-status]` | `logged-out` here. Logged-in value unknown |
| `#topbar` | site header, fixed, 56 px. Present on all pages |
| `#page-content` | wrapper. Class is `wrapper <controller> <controller>-<action>` (for example `stories stories-index`, `tagged_articles tagged_articles-index`, `articles_search articles_search-index`, `registrations registrations-new`, `articles articles-new`). Best page-type hook, undocumented, so tier structural |
| `#main-content` | `<main>`. H, T, P 1. Absent on E and `/new` |
| `#footer` | `footer.crayons-footer`, 1 on all |
| `#sidebar-wrapper-left`, `#sidebar-wrapper-right` | sidebars. Left also on tag and profile |
| `#authentication-top-nav-actions` | logged-out header calls to action |
| `#search-input`, `form[role=search]` | header search |
| `#article-show-container` | article root (A 1) |
| `#article-body`, `#comments`, `#comments-container`, `#reaction-butt-like` | article body and interactions (A 1 each) |
| `[data-feed-content-id]` | one per real feed post. H 18, T 15, P 64, S 60. Excludes billboards |
| `[aria-current="page"]` | current tab. H 1, A 0, T 0 |
| `[data-testid]` | cards and sidebar navs. H 20, A 35 |

Semantic: `header`, `footer`, `main`, `aside`, `nav[aria-label]`, `h1`, `pre`, `code`. `header` appears 5 times on home (nested), so scope it with `#topbar`. `main` is missing on sign-in and editor routes. The only explicit roles are `form[role=search]`, `svg[role=img]` (47) and `a[role=button]` (1).

Structural class stems (readable BEM-style names from dev.to's own `crayons` system, not hashes, but renamed in past redesigns, so tier structural and none fragile): `.crayons-story`, `.crayons-story__title`, `.crayons-story__tags`, `.crayons-story__body`, `.crayons-tag`, `.crayons-card`, `.crayons-card--secondary`, `.crayons-btn`, `.crayons-btn--primary`, `.crayons-link`, `.crayons-avatar`, `.crayons-navigation`, `.crayons-navigation__item`, `.crayons-navigation__item--current`, `.crayons-layout`, `.crayons-layout__content`, `.crayons-layout__sidebar-left`, `.crayons-field`, `.crayons-textfield`, `.crayons-notice`, `.crayons-footer`, `.crayons-article`, `.crayons-article__header`, `.crayons-article__body`, `.crayons-article__main`, `.crayons-article-actions`, `.crayons-article-sticky`, `.crayons-reaction`, `.text-styles`, `.highlight`, `.comment`, `.comment-form`, `.profile-header`, `.profile-header__top`, `.profile-header__details`, `.main-search-page`, `.registration`, `.registration__title`, `.registration__actions`.

Notes:

- `.crayons-story` also matches billboard cards (`.crayons-story__billboard.js-billboard`, which have `data-placement-area` and no `data-feed-content-id`). Use `[data-feed-content-id]` for real posts.
- `.crayons-story--featured` marks cards with a cover.
- On `/enter` and `/new`, `section.crayons-layout` inside `#page-content-inner` has a hard white background that ignores `--body-bg`, and so does `body`. This needs an element rule.

### Post_Image elements

| Image | Selector | Count | Notes |
| --- | --- | --- | --- |
| Feed cover | `img.crayons-article__cover__image__feed` | H 1 | inline `background-color` placeholder, no `!important`, has `alt` |
| Feed cover wrapper | `div.crayons-article__cover.crayons-article__cover__image__feed` > `a.crayons-story__cover__image` > `img` | | `div` is `display: block; overflow: hidden; position: static`. No positioned wrapper exists. A noise overlay needs `position: relative` on the `div`, which does not change layout |
| Article cover | `.crayons-article__cover > img.crayons-article__cover__image` | A 1 | `a.crayons-article__cover` is static, `overflow: hidden`. The image has an inline `background-color` |

Not Post_Images, leave unaltered: billboard images, avatars (`.crayons-avatar__image`), profile badge images, `.subscription-icon`, `.community-leader-icon`, in-article images. Most feed cards have no cover (1 of 18 on home), so the filter rarely shows on the feed.

### Accent_Colour carriers

| Carrier | Hook | Notes |
| --- | --- | --- |
| Active tab | `[aria-current="page"]`, `.crayons-navigation__item--current` | H 1 of 3 items. Computed look is bold dark text, not a colour. Tokens `--tab-color-current`, `--link-current-bg`, `--link-current-color` |
| Primary button | `.crayons-btn--primary` | tokens `--btn-primary-bg(-hover)`, `--button-primary-bg(-hover)` |
| Links, focus | `--link-branded-*`, `--form-border-focus`, `--accent-brand`, `--focus-ring` | token level |
| Danger, reaction | `--accent-danger*`, `--reaction-like-color`, `--reaction-like-bg`, `--indicator-danger-*` | token level |
| Notification dot | `.crayons-indicator`, `#notifications-number`, `.js-notifications-count` | 0 matches logged out. Logged-in only, unverified. Use `min: 0` |

### Content-Security-Policy

- `/`, `/enter` and 14 other paths send only `Content-Security-Policy: frame-ancestors https://dev.to`. No `img-src`, `style-src`, `font-src` or `default-src`, and no meta CSP.
- `img-src` is unrestricted, and a `data:image/svg+xml` image loaded with no violation event. `data:` art is allowed, for logged-out responses only. The page uses `data:` URLs in its own tokens (`--select-icon`).
- Other headers: `referrer-policy: strict-origin-when-cross-origin`, `x-content-type-options: nosniff`, HSTS.

### Cascade and styleOrigin

- No `!important` on colour, background, border, filter or box-shadow of the key elements (body, `#topbar`, `#main-content`, `.crayons-story`, `.crayons-card`, current tab, `.crayons-btn--primary`, `a.crayons-link`, `#footer`, `.crayons-tag`, `#search-input`, sidebar). No `@layer`.
- The stylesheets do contain `!important` (173 in `minimal`, 46 in `views`, 29 in `crayons`), for example `.partner-image-dark-mode { display: none !important }`. A full audit is not done.
- Inline styles: 102 elements on home. 68 are the per-tag custom properties, the rest are image `background-color` placeholders. None use `!important`.
- So far the default author origin looks enough. The inline `--tag-*` properties are the one known case where it loses. Decide in task 3.1.

### Client-side navigation

- dev.to uses an InstantClick-style router (`window.InstantClick`, no Turbo). Internal links (feed to article, home to `/t/discuss`) do not reload. `document.body`, `#topbar` and `#footer` stay the same nodes, `#main-content` and `#page-content` are replaced, and `pagehide`, `beforeunload` and `popstate` do not fire.
- `insertCSS` styles and scripted state persist across these navigations. CSS keyed on `#page-content` classes re-evaluates by itself.
- No `pagehide` to detect navigation. Watch `document.title`, `history` or `#page-content` replacement. Which events dev.to dispatches was not tested.
- A full load (typing a URL, `/enter`) removes the package. The user reapplies it from the Popup.
- Not checked: back/forward, whether `/enter`, `/new` and form posts do full loads.

### Shadow DOM, iframes, custom elements

On home, tag, search and sign-in: 0 open shadow roots, 0 custom elements, 0 iframes, 0 `canvas`, 0 `dialog`. Article embeds were not looked for. Embedded iframes must stay unaltered.

### Responsive

At 375x812 on home: `scrollWidth` 375 (no horizontal scroll), left sidebar `display: none`, header fixed at 56 px. At 1034 px `scrollWidth` is 1019, which is the scrollbar gutter.

### Other facts

- `<body class="sans-serif-article-body default-header">` on every page seen. The font class is a user preference.
- `#body-styles` (a `<div>` holding a `<style>`) exists on `/enter`.
- `print-hidden` is on `#topbar` and `#footer`. Do not touch.
- Several `body` `data-*` attributes carry analytics keys and ids. Do not copy them.
- Billboard cards (`.js-billboard`) carry third-party images. Do not apply the Static_Filter to them.

## Choices
Which hooks the theme uses and why, in the order the project prefers: design tokens, documented attributes (`id`, `data-feed-content-id`, `aria-current`), semantic elements, structure (dev.to's readable `crayons-*` class stems), generated class fragments. No hashed or generated class names are used, so no anchor is `fragile`. Rejected hooks: visible text (never used); `.crayons-story` alone for feed posts (it also matches billboards, so `[data-feed-content-id]` is used instead); `:has()` for the cover wrapper (avoided for older browser versions); `styleOrigin: "user"` (nothing needed it). The sections below record each stylesheet's choices, in the order they were written.

### Task 3.1: tokens and shared chrome

Delivery: default author origin, no `!important`. Token overrides use `:root:root` (specificity 0,2,0) so they beat the inline `<style>` that redeclares `--accent-brand-*-rgb` regardless of order.

| Hook | Tier | Why |
| --- | --- | --- |
| `:root:root` custom properties | contract | Design tokens are the preferred hook. About 200 colour tokens are overridden (palette `--grey-*` triples inverted, `--base-*` inverted, `--accent-brand*`, `--body-*`, `--card-*`, `--header-*`, `--footer-*`, `--link-*`, `--btn-*`, `--button-*`, `--cta-*`, `--tab-*`, `--form-*`, `--tag-*`, `--pill-*`, `--modal-*`, `--reaction-*`, `--focus`). Values read from the live `:root` rules, not guessed |
| `html body.dark-theme` custom properties | structural | Dark mode keys on this class. Same values as light. Dark token values are unsurveyed, so this is not verified to take effect |
| `body`, `#page-content-inner section.crayons-layout` | semantic / structural | No token: sign-in and editor layout paint a hard white. Element rule sets `background-color` and `color` |
| `#topbar`, `#footer` | contract | Ids. Tokens already colour them. The rule is a backstop for the background and border |
| `#footer a` | contract | Footer links have no token of their own |
| `a.crayons-tag`, `a.crayons-tag .crayons-tag__prefix` | structural | Inline `--tag-*` custom properties on every tag link beat any stylesheet token. The rule restyles `background-color` and `color`, the consuming properties. No `!important` and no `styleOrigin: "user"` needed |
| `.crayons-btn--primary:not(:focus-visible)` | structural | The dark-red fill has under 3:1 against the page. A 1px inset `box-shadow` in a lighter red gives the boundary. Skipped on focus so the focus ring is untouched |
| `::selection` | semantic | Accent-family selection colour |

Colour choices (contrast computed from the hex values, not yet measured on the page): body `#b4b4b4` on `#121212`, card text `#c4c4c4` and secondary `#9c9c9c` on `#1a1a1a` (all above 5:1), form borders `#6a6a6a` (about 3:1), focus `#c04545` (about 3.5:1 on cards). The Accent_Colour is `#8b1a1a`. Dark red is too dark for text (about 2:1), so link and text uses of the accent take a lighter tint of the same hue, `#e07a7a` (6:1 on `#1a1a1a`; first written as `#d86868`, raised in task 7.1). `color-scheme: dark` is set so native controls and scrollbars match.

Observed live (logged out, light mode, Chrome DevTools MCP, stylesheet injected as a `<style>` element, not through the extension): header, feed cards, sidebars, tabs, buttons and search render dark and readable on the home page. Other pages, dark mode and contrast measurements were not checked.

Known follow-ups for 3.2 / 3.3:
- `--select-icon` is a data-URL arrow in a dark colour. It is not overridden, so select arrows may be low contrast.
- `--red-*`, `--green-*`, `--yellow-*`, `--indigo-*` palette triples are not overridden. Notices, success and warning components may still show saturated hues.
- `filter: invert(95%)` icon rules apply under `body.dark-theme` only. Icons (for example the sidebar emoji) are unchanged in light mode.
- The primary-button box-shadow rule may collide with `.crayons-btn` box-shadow values.

### Selectors used so far (for task 3.5 anchors)

| Selector | Tier | `min` | Note |
| --- | --- | --- | --- |
| `:root` | contract | 1 | token root |
| `body.dark-theme` | structural | 0 | only present in dark mode. Logged-out light survey has 0 |
| `body` | semantic | 1 | |
| `#page-content-inner section.crayons-layout` | structural | 0 | present on `/enter` and `/new`, not on home |
| `#topbar` | contract | 1 | |
| `#footer` | contract | 1 | |
| `#footer a` | contract | 1 | |
| `a.crayons-tag` | structural | 1 | |
| `a.crayons-tag .crayons-tag__prefix` | structural | 1 | |
| `.crayons-btn--primary` | structural | 1 | logged-out header has one |

### Task 3.2: per-page-type sections

Delivery unchanged: author origin, no `!important`. Rules set colours only (`background-color`, `color`, `border-color`). None use `display`, `visibility`, `pointer-events`, size or position, so the editor text area, preview and toolbar, comments and reactions keep working. Images are not selected, so user-uploaded images, avatars, billboard images and embedded media are unaltered.

3.1 follow-ups:
- `--select-icon` is overridden with a light chevron `data:` SVG. `data:` images are allowed by the logged-out CSP.
- `--red-*` keeps the accent hue (dark to light). `--green-*`, `--yellow-*`, `--indigo-*` now alias the grey scale, and `--accent-success*` and `--accent-warning*` are light greys. Notices therefore carry no second saturated hue. Not checked live: which components consume these triples.
- The primary-button shadow rule is now `.crayons-btn.crayons-btn--primary:not(:focus):not(:focus-visible):not(:active)`. The extra class beats `.crayons-btn` box-shadow rules and it never replaces dev.to's focus or pressed shadow. Not checked live against hover shadows.

Page-type hooks. A page's block is scoped by the `#page-content` controller or action class. Only the first group was reached logged out. The rest are guessed from dev.to's Rails controller names and are **unverified**; if a class does not exist the rule matches nothing and the shared token theme still applies (requirement 2.9).

| Page type | Hook | Status |
| --- | --- | --- |
| Home feed | `#page-content.stories-index`, `.crayons-story`, `.crayons-story__billboard`, `.crayons-story__title a`, `#sidebar-wrapper-left/right`, `.crayons-navigation__item*` | surveyed |
| Article | `#article-show-container`, `#article-body` (+ `.highlight`, `pre`, `code`, `blockquote`, headings, links), `#comments`, `.comment`, `.comment-form`, `.crayons-article-actions`, `.crayons-reaction`, `#reaction-butt-like`, `.crayons-article-sticky` | ids and fixture classes surveyed. Rouge token spans inside `.highlight` were not inspected; they are flattened to one light grey for contrast |
| Tag | `#page-content.tagged_articles` | surveyed |
| Profile | `.profile-header`, `.profile-header__details` | surveyed (class stems only) |
| Organization | `#page-content.organizations` | unverified |
| Search | `#page-content.articles_search-index`, `.main-search-page` | surveyed |
| Listings | `#page-content.listings` | unverified |
| Podcasts | `#page-content.podcast_episodes` | unverified |
| Videos | `#page-content.videos` | unverified |
| Reading list | `#page-content.reading_list_items` | unverified |
| Dashboard | `#page-content.dashboards` | unverified, logged in only |
| Settings | `#page-content.users-edit` | unverified, logged in only |
| Notifications | `#page-content.notifications`, `.single-notification` | unverified, logged in only |
| Article editor | `#page-content.articles-new` / `.articles-edit`, `.crayons-article-form`, `__toolbar`, `__body` | `articles-new` seen on `/new` logged out (shows sign-in). The form classes are unverified |
| Sign-in / sign-up | `#page-content.registrations`, `.registration`, `.registration__title` | surveyed |
| Shared | `.crayons-notice`, `.crayons-notice--danger`, `.crayons-textfield`, `.crayons-select`, `.crayons-field textarea/select` | notice and form stems from dev.to's crayons system, not individually inspected |

Gaps: provider sign-in buttons with brand colours, the header notification dot and the profile menu are not themed beyond tokens. Dark-theme (`body.dark-theme`) results are not checked. No contrast measured on the page. Nothing in this task was tested in the extension.

Selectors added by 3.2 (for task 3.5 anchors):

| Selector | Tier | `min` | Note |
| --- | --- | --- | --- |
| `.crayons-notice` | structural | 0 | not on the home page |
| `.crayons-notice--danger` | structural | 0 | unverified |
| `.crayons-textfield` | structural | 1 | search and forms |
| `.crayons-select` | structural | 0 | unverified |
| `.crayons-field textarea`, `.crayons-field select` | structural | 0 | unverified |
| `#page-content.stories-index` | structural | 1 on `/` | page-type class, undocumented |
| `.crayons-story`, `.crayons-card` | structural | 1 | |
| `.crayons-story__billboard` | structural | 0 | |
| `.crayons-story__title a` | structural | 1 | |
| `#sidebar-wrapper-left`, `#sidebar-wrapper-right` | contract | 1 | |
| `#sidebar-wrapper-left a`, `#sidebar-wrapper-right a` | contract | 1 | |
| `.crayons-navigation__item`, `.crayons-navigation__item--current` | structural | 1 | |
| `.crayons-navigation__item[aria-current="page"]` | semantic | 0 | 0 on article and tag |
| `#article-show-container` | contract | 0 | article pages only |
| `#article-show-container h1`, `.crayons-article__header h1` | structural | 0 | |
| `#article-body` and descendants `h1`-`h6`, `a:not(.crayons-btn)`, `blockquote`, `hr`, `table`, `th`, `td`, `code`, `pre`, `pre code`, `.highlight`, `.highlight pre code`, `.highlight span` | contract / semantic | 0 | `.highlight` is structural |
| `#comments`, `#comments-container` | contract | 0 | |
| `#comments .comment`, `#comments .comment-form`, `#comments a`, `#comments textarea` | structural | 0 | |
| `.crayons-article-actions`, `.crayons-article-sticky` | structural | 0 | |
| `.crayons-article-sticky .crayons-card`, `#sidebar-wrapper-right .crayons-article-sticky` | structural | 0 | |
| `.crayons-reaction` | structural | 0 | |
| `#reaction-butt-like` | contract | 0 | |
| `#page-content.tagged_articles` (+ `.crayons-card`, `.crayons-story`) | structural | 0 | |
| `.profile-header`, `.profile-header__details` | structural | 0 | profile and org pages |
| `#page-content.organizations` (+ `.crayons-card`, `.profile-header`) | structural | 0 | unverified |
| `#page-content.articles_search-index` (+ `.main-search-page`, `.crayons-card`, `.crayons-story`) | structural | 0 | |
| `#page-content.listings .crayons-card` | structural | 0 | unverified |
| `#page-content.podcast_episodes` (+ `.crayons-card`, `.crayons-story`) | structural | 0 | unverified |
| `#page-content.videos` (+ `.crayons-card`, `.crayons-story`) | structural | 0 | unverified |
| `#page-content.reading_list_items` (+ `.crayons-card`, `.crayons-story`) | structural | 0 | unverified |
| `#page-content.dashboards` (+ `.crayons-card`, `.crayons-story`) | structural | 0 | unverified, logged in |
| `#page-content.users-edit` (+ `.crayons-card`, `.crayons-field`) | structural | 0 | unverified, logged in |
| `#page-content.notifications` (+ `.crayons-card`, `.single-notification`) | structural | 0 | unverified, logged in |
| `#page-content.articles-new`, `#page-content.articles-edit` (+ `.crayons-article-form`, `.crayons-article-form textarea`, `.crayons-article-form input`, `.crayons-article-form__toolbar`, `.crayons-article-form__body`) | structural | 0 | unverified, logged in |
| `#page-content.registrations` (+ `.registration`, `.crayons-card`, `.registration__title`, `a:not(.crayons-btn)`) | structural | 0 | `/enter` only |
| `.crayons-btn.crayons-btn--primary:not(:focus):not(:focus-visible):not(:active)` | structural | 1 | replaces the 3.1 button selector |

### Task 3.3: textures, ornaments, contrast, motion, print

Delivery unchanged: author origin, no `!important`. All art is inline `data:` SVG (the logged-out CSP has no `img-src`, see Content-Security-Policy). Not checked: signed-in CSP. No `@import`, remote or extension URL. Every `content` is `""`.

Texture layers (all `pointer-events: none`, fixed, full viewport):
- `body::before`, `z-index: -1`: heavy vignette (to 85% black), scanlines, grain. It lies behind content, so only the page background between cards shows it and no text sits under it. If `<html>` ever gets its own background, this layer would be hidden. Not checked live.
- `body::after`, `z-index: 999999`: faint vignette (10% black at the corners), scanlines (5% black), grain (about 7% peak white). Worst case at a corner on a scanline is about 14.5% darkening.
- Worn panels: background images only (faint grain and a dim red stain) on cards and panels. No pseudo-element, no position or size change.

Contrast (computed from the hex values with the sRGB formula, **not measured on the page**): muted text tokens lifted to `#a0a0a0` (at least 5:1 on `#1a1a1a` and `#202020`, at least 4.9:1 under the worst-case top layer). Control and button borders `#767676` (about 4:1 on `#161616`, at least 3:1 under the top layer). Focus outline `#e06a6a`, 2px, offset 2px, on `:root:root :focus-visible` (about 5:1 on `#121212`, at least 3.9:1 under the top layer). Syntax tokens under `.highlight` are flattened to `#d8d8d8` on `#0e0e0e`. Dark mode token values are unsurveyed, so the dark-mode claim is unverified.

Ornaments (CSS pseudo-elements, each in padding or on an edge, away from controls):

| Anchor | Pseudo | Placement | If the anchor is missing |
| --- | --- | --- | --- |
| `#topbar` | `::before`, `::after` | 12px mark straddling the bottom edge, 8px from the left. 2px dashed line on the bottom edge. The 56px control row has about 8px above and below it, so the line is clear and the mark enters it by 6px at most | no rule matches, nothing drawn |
| `[data-feed-content-id]` | `::before`, `::after` | 12px mark in the 16px top-left padding, 2px accent line down the left padding. `.crayons-story` is `position: relative` in dev.to's own CSS (checked in the stylesheet), so no position change | same |
| `#article-body` | `::before` | 14px mark outside the top-right corner (-16px), in the padding of `.crayons-article__main`. `#article-body` gets `position: relative`. Not checked live: that the padding is at least 16px on mobile, and that `position: relative` shifts nothing | same |
| `#footer` | `::before`, `::after` | 12px mark in the top padding (20px), 2px dashed line on the top edge. `#footer` gets `position: relative` | same |

Reduced motion: the theme defines no animation. The `prefers-reduced-motion: reduce` block turns off `animation` and `transition` on the theme's pseudo-elements and on cards, tags and tabs. Print: every texture and ornament is reset (`display: none`, `background-image: none`).

Live results for these rules are in the Task 7.1 and 7.2 sections.

Selectors added by 3.3 (for task 3.5 anchors):

| Selector | Tier | `min` | Note |
| --- | --- | --- | --- |
| `body::before`, `body::after` | semantic | 1 | on `body`, already listed |
| `.crayons-story__billboard` | structural | 0 | already listed, gets the worn texture |
| `#article-show-container`, `.profile-header`, `#comments .comment`, `#comments .comment-form` | contract / structural | 0 | already listed, worn texture |
| `#sidebar-wrapper-left .crayons-card`, `#sidebar-wrapper-right .crayons-card` | contract | 1 | worn texture |
| `#topbar::before`, `#topbar::after` | contract | 1 | already listed, ornaments |
| `[data-feed-content-id]` | contract | 1 | H 18, T 15, P 64, S 60. `::before`, `::after` ornaments |
| `#article-body::before` | contract | 0 | article pages only |
| `#footer::before`, `#footer::after` | contract | 1 | already listed, ornaments |
| `:root:root :focus-visible` | semantic | 1 | focus ring |
| `:root:root input`, `:root:root textarea`, `:root:root select` | semantic | 1 | form text colour |
| `#article-body a:not(.crayons-btn):hover`, `#comments a:hover`, `#page-content.registrations a:not(.crayons-btn):hover` | contract / structural | 0 | link hover colour |
| `#article-body pre code span`, `#article-body .highlight pre span` | semantic / structural | 0 | syntax tokens |
| `.crayons-btn--outlined`, `.crayons-btn--secondary.crayons-btn--outlined` | structural | 0 | unverified on the page |
| `.crayons-story`, `.crayons-card`, `a.crayons-tag`, `.crayons-navigation__item` | structural | 1 | in the reduced-motion and print blocks |

### Task 3.4: Static_Filter (`static-filter.css`)

Delivery unchanged: author origin, no `!important`, no `@import`, no remote URL. The file sets only `filter` on the image, and `position` and `::after` on the wrapper. `src`, `srcset` and `alt` are never touched.

- Image: `filter: grayscale(0.85) contrast(1.35) brightness(0.9)`. A filter changes paint only, not size, position or layout.
- Wrapper: `.crayons-article__cover` gets `position: relative`. The survey found both wrappers (feed `div`, article `a`) static with `overflow: hidden` and no offsets, so this moves nothing. It is needed because `<img>` takes no pseudo-element.
- Overlay: `.crayons-article__cover::after`, `content: ""`, absolute with all four offsets 0, `pointer-events: none`, `opacity` 0.3, `mix-blend-mode: overlay`. It adds no size, and the link around the image stays clickable.
- Noise: inline `data:` SVG (`feTurbulence`, fractal noise, desaturated), tiled at 160px. Allowed by the logged-out CSP survey (no `img-src`, a `data:` image loaded with no violation). Signed-in CSP is not checked. A second background layer, a CSS `repeating-linear-gradient` scanline, always draws. If a stricter CSP blocks the `data:` layer, the overlay degrades to scanlines, never to a solid block.
- Flicker: `@keyframes devto-static-flicker`, opacity 0.30 to 0.38 and back, `steps(1, end)`, 1s cycle. That is 2 opacity changes per second, under the cap of 3. Under `prefers-reduced-motion: reduce` the animation is `none` and opacity is fixed at 0.3.
- Clearing: everything lives in the stylesheet, so `removeCSS` restores the image and wrapper.
- Hooks: the wrapper hook is the class `.crayons-article__cover`, structural. It avoids `:has()` so older browser versions are not excluded, and it matches both the feed `div` and the article `a`. Image hooks are the feed image class and the child-combinator article selector. Rejected: scoping to `[data-feed-content-id]` (the article cover is not inside a feed card), and attribute hooks on the image (none exist).
- Excluded: billboard images, avatars, profile badges, in-article images. They are not known to carry `crayons-article__cover*` classes. Not checked: whether a billboard ever reuses them.
- Not checked: the article wrapper's computed `display` (if `inline`, the absolute overlay measures from the first line box, not the image); noise contrast on the page; behaviour in the extension; Firefox and Edge rendering of `mix-blend-mode`. Only 1 of 18 logged-out home cards has a cover, so the filter rarely shows on the feed.

Selectors added by 3.4 (for task 3.5 anchors):

| Selector | Tier | `min` | Note |
| --- | --- | --- | --- |
| `img.crayons-article__cover__image__feed` | structural | 0 | feed cover. 1 on home, absent where no card has a cover |
| `.crayons-article__cover > img.crayons-article__cover__image` | structural | 0 | article cover. Article pages only |
| `.crayons-article__cover` | structural | 0 | wrapper, with the `::after` overlay. Matches feed and article wrappers |

### Task 3.5: `site.json` anchors and styleOrigin

`styles` is `["theme.css", "static-filter.css"]`. `anchors` lists 111 selectors, one per distinct selector in the two stylesheets after dropping pseudo-elements and state pseudo-classes (`::before`, `::after`, `::placeholder`, `:hover`, `:focus`, `:focus-visible`), so each anchor can be run through `querySelectorAll`. A grep-style cross-check of every rule prelude in both files found none undeclared. `::selection` has no element to count and rides on the `body` anchor. `:root:root :focus-visible` rides on `:root:root`.

Tiers: `contract` for ids, `[data-feed-content-id]` and `:root:root` tokens. `semantic` for bare elements and `[aria-current]` (also ids combined with an element). `structural` for anything with a class, including the guessed `#page-content.<controller>` classes. No anchor is `fragile`: every one has an id, attribute or readable `crayons-*` class stem, and none relies on a hashed class. Post_Images are anchored as `img.crayons-article__cover__image__feed`, `.crayons-article__cover > img.crayons-article__cover__image` and the wrapper `.crayons-article__cover`. Accent_Colour carriers are `.crayons-btn.crayons-btn--primary`, `.crayons-navigation__item--current` and the `aria-current` variant, plus the tokens on `:root:root`. The notification dot (`.crayons-indicator`, `#notifications-number`) is not used by any rule, so it is not anchored.

`min`: 22 anchors have `min: 1`. These were counted on the logged-out light home page in the survey (header, footer, tags, primary button, search field, stories, cards, sidebars, tabs, `[data-feed-content-id]`, `input`). The other 89 are 0 because they are article, tag, profile, search, sign-in or form-only, logged-in-only, guessed page-type classes, or dark-mode only. The logged-in state was never surveyed, so no anchor is claimed to be present in both states. Each `min: 0` anchor carries a `note` saying why.

styleOrigin: stays `author` (the default, written explicitly in `site.json`). The survey found no `!important` on colour, background, border, filter or box-shadow of the key elements and no `@layer`. The one known loser, the inline `--tag-*` custom properties on tag links, is handled by restyling `background-color` and `color` on `a.crayons-tag`. Nothing in `theme.css` or `static-filter.css` uses `!important`. This is a static-stylesheet finding. Not checked: signed-in pages and rules inside the logged-out pages not surveyed. The build accepts the package. The live check in task 7.1 should confirm that author-origin rules win on each page type. If any loses to an `!important` or inline style, switch to `"styleOrigin": "user"` and limit `!important` to that rule.

## Ornaments

- **Element-attached (CSS):** pseudo-element marks and lines on `#topbar`, `[data-feed-content-id]`, `#article-body` and `#footer`, plus grain, scanline and vignette layers on `body`. Placement and reasons are in Task 3.3. The Static_Filter overlay on cover images is in Task 3.4.
- **Scripted (`ornaments.js`, in the Shadow DOM stage):** four `aria-hidden`, `pointer-events: none` SVG cobwebs, one per viewport corner, each at most 20vmin (`COBWEB_MAX_SIZE`). The Idle_Sequence starts after `IDLE_THRESHOLD_MS` (5000) of no User_Activity. The Darkness_Overlay creeps in from the edges over `CREEP_DURATION_MS` (6000) to `OVERLAY_DEPTH_PERCENT` (40) per axis. The Ghost then shows three Jumpscare_Stages in order, lurking, reaching, jumpscare. Each fades in over `STAGE_FADE_MS` (400) and is held for `STAGE_HOLD_MS` (1000) before the next. The jumpscare stage stays until User_Activity. Scroll, click, pointermove, keydown and touchstart cancel the sequence. Hiding the tab pauses it. Reduced motion shows the stages with a `REDUCED_FADE_MS` (600) opacity fade and no creep. If the images are missing or blocked, a plain SVG ghost is shown instead.
- **Limits:** at most 40 stage elements (`MAX_STAGE_ELEMENTS`) and 200 sampled nodes (`MAX_SAMPLED_NODES`). Listeners, timers and frames are bound to the lifetime `AbortSignal`. The script reads the page and never writes to it, calls no extension API and makes no network request.
- **No text** is placed in the stage or in any ornament.

## Jumpscare images: delivery

**Decision.** The three Jumpscare_Images (`assets/devto/jumpscare/01-lurking.webp`, `02-reaching.webp`, `03-jumpscare.webp`) ship as one generated, declared script, `jumpscare-images.js`. It holds `data:image/webp;base64,` strings in a frozen `JUMPSCARE_IMAGES` array. `site.json` lists it in `scripts` before `ornaments.js`, so the build concatenates it into the same scope and `ornaments.js` reads the array. No extension URL, remote URL or `web_accessible_resources` is involved.

**Generator.** `npm run generate:devto-images` runs `scripts/generate-jumpscare-images.mjs` (Node built-ins only). Output is deterministic: fixed order, `\n` line endings, no timestamps. It prints the encoded size and fails above 700000 bytes. `--check` regenerates in memory and fails if the committed file differs. `npm run verify` runs `--check` first, so a stale file fails verification. After changing a `.webp`, run the generator and commit the result. Do not edit `jumpscare-images.js` by hand.

**Alternatives rejected.**
- An undeclared image or script file in the package folder: the build rejects any file that `site.json` does not declare.
- `web_accessible_resources` with packaged image files: it adds manifest surface on all three targets.
- Hand-pasted base64 inside `ornaments.js`: it drifts from the source art with nothing to detect it.
- Injecting a virtual script from `loadPackage`: it changes shared build code for one site.

**Size.** The encoded image text is 630,109 bytes (sum of the `src` lengths, as measured by the generator). `jumpscare-images.js` is 630,409 bytes on disk. That text is in every `dist/<browser>/spookify.js` (chrome, edge and firefox), because the engine bundle carries every package script.

**Not shipped.** `fixtures/` and `assets/` are not copied into `dist/`. Only the generated script carries the art.

The 10 s and `risen` entries in the verification log below (Task 7.2 and its table rows) describe the earlier design. They are kept as history. The 5 s record below is the current one.

### Task 14.2 / 14.3: 5 s sequence, images and CSP (current record, 2026-11-25)

Date 2026-11-25. Browser: Chrome 158 (Chrome DevTools MCP, isolated context, no cookies). Page state: logged out, light mode, 1034x549, dev.to home then one article. Built from the current source.

**How it was applied.** `dist/chrome/spookify.js` was evaluated in the page's **main world, not the isolated world** that the real extension uses, and `theme.css` and `static-filter.css` were added as `<style>` elements. Injection through `scripting.insertCSS`, the toolbar action and the isolated world was not exercised on dev.to. Isolation behaviour is covered only by `npm run test:extension` on a local page.

- **img-src result:** the document response carries only `frame-ancestors https://dev.to`, with no `img-src`. The three `data:image/webp` images loaded (1200x800, `complete`), with no `securitypolicyviolation` event and no package console error. Signed-in CSP was not checked.
- **Measured encoded size:** 630,109 bytes (217,719 + 208,883 + 203,507), under the 700,000 limit.
- **SVG fallback (live, simulated block):** a runtime `<meta http-equiv=Content-Security-Policy content="img-src https:">` made the browser block all three `data:` images (3 violation events). The sequence then showed the SVG ghost at the first stage with the same timing (creeping 4.4 s, SVG at 10.4 s) and the JS threw nothing. The only console errors were the browser's own CSP block messages.
- **5 s verification log (2026-11-25, Chrome 158, logged out, light, dev.to home and one article):** full path below. Replaces the 10 s entries as the current record.
- **Full path (real Shift keydown at t=0):** idle at 0.43 s (fade-out removal), creeping 5.03 s, lurking 11.03 s, reaching 12.45 s (+1.42 s = 400 ms fade + 1000 ms hold), jumpscare 13.87 s, stays there. Images show `aria-hidden="true"`, no `alt` or `title`, `pointer-events: none`, `draggable` false.
- **Activity-reset matrix** (5 inputs x 5 stages). **Synthetic:** all 25 cells used dispatched events (`isTrusted` false), and touchstart was synthetic everywhere. **Real (trusted, from the MCP):** keydown, click, pointermove and scroll at `jumpscare` only. Real input at idle, creeping, lurking and reaching, and real touch, were not run. Result: 25 of 25 synthetic events (scroll, click, pointermove, keydown, touchstart, each at the idle wait, the creep, lurking, reaching, jumpscare) cleared the visuals in 413 to 437 ms, restarted the timer (next creeping at 5.01 to 5.04 s) and the next sequence began at lurking (image 0 shown first). Real (trusted) input also seen: keydown at jumpscare, click and pointermove at jumpscare, scroll at jumpscare. Real input at the other stages and real touch: unverified (touchstart is synthetic only).
- **Overlay measurements (Requirement 10.22: the contrast claim covers the overlay only and excludes the stage images, which cover the centre during lurking, reaching and jumpscare)** at final extent, from the live overlay's four gradients: depth 40% of each axis, alpha 0.97 at the viewport edge, 0.999 at corners, max alpha 0.135 in the Readable_Centre (35% to 65%), colour rgb(6, 0, 12). Text contrast with that alpha blended on, 30 centre text nodes at three scroll offsets: minimum 4.76:1 (4.98 and 5.25 at the other two). Assumes flat element backgrounds, and ignores the texture layers and the Static_Filter. **Finding:** during lurking, reaching and jumpscare the images themselves cover the centre of the viewport (screenshot at jumpscare), so page text there is hidden behind the art. The 4.5:1 measurement covers the overlay only.
- **Controls through overlay and ghost:** at jumpscare, `elementFromPoint` on the header search box (under the 0.97 edge band) returned the box, and a real click focused it (and ended the sequence).
- **Reduced motion (emulated):** reduce: creeping began with the overlay already at 0.97 and a 600 ms opacity transition, 1 animation frame requested, stages at +0.63 s, +1.61 s, +1.61 s (600 ms fade + 1000 ms hold), no transforms. no-preference: 341 frames, edge alpha 0 to 0.78 over the creep, 400 ms fades. Switching reduce to no-preference during jumpscare left the running sequence alone and the next one was gradual.
- **Tab hidden:** **simulated** (overrode `document.hidden` and `visibilityState`, dispatched `visibilitychange`). Hide at creep and at jumpscare gave idle with the visuals removed. 7 s hidden produced no sequence. Visible gave creeping 5.03 s later, then lurking first. A second tab did not hide the first. Real hide, minimize, occlusion: unverified.
- **Clearing during jumpscare:** `stop()` plus style removal: host gone at once, 0 images or `data-spookify-ornament` elements after 1 s, no frames and no new sequence over 12 s, body background back to `rgb(249, 249, 248)`.
- **Client-side navigation:** a real click on a feed link loaded an article with no reload (sentinel kept), same host element, 4 cobwebs, and the sequence kept running through lurking, reaching, jumpscare. CSS persistence across navigation was not rechecked here (styles were `<style>` elements).
- **Unverified for the 5 s design:** logged-in state (no session); Firefox on dev.to; Edge on dev.to; the real extension on dev.to (toolbar action, `insertCSS`, isolated world); real touch; a real hidden tab; print preview; dark mode and other Colour_Modes; 375 px; other page types (only home and one article were used); overlay measurements at other viewports; signed-in CSP.

## Known gaps

- Logged-in state was not surveyed (no session available, none attempted). Not checked: signed-in header, notification dot, profile menu, create-post entry, dashboard, settings, reading list, notifications, article editor.
- Unknown until a signed-in survey: the logged-in value of `body[data-user-status]`, logged-in selectors, `#page-content` classes for those pages, signed-in CSP, signed-in `!important` and inline styles, signed-in navigation behaviour.
- Dark mode (and any other theme) token values and visuals. Only light was reached.
- Real content of organization, podcasts, videos, listings and reading list pages (counts only).
- No screenshots saved. No contrast measured yet. Survey used Chrome only, not Firefox or Edge.
- To close the logged-in gap, a maintainer signs in inside a DevTools profile and reruns the survey, recording selectors and token names only.
- Anchors that exist only when signed in must use `min: 0` and be marked unverified.

## Verification log

All entries are 2026-11-25. State is logged out and light mode unless stated. "Injected" means the built engine and CSS were evaluated in the page, not loaded through the extension. Full method and limits are in the Task 6.1, 6.2, 7.1 and 7.2 sections below.

| Test | Browser and path | Page state | Result |
| --- | --- | --- | --- |
| Survey | Chrome DevTools MCP, isolated context | dev.to pages in the table above | done |
| `npm run verify` (6.1) | Node build, all three targets | n/a | pass, 53 tests |
| `npm run test:browsers` (6.2) | Chrome 158, Edge 158, Firefox 159, demo fixture | fixture, not dev.to | 12 of 12 pass |
| `npm run test:extension` (6.2) | real `dist/chrome` extension, Playwright Chromium 159 | local page, not dev.to | pass |
| 7.1 anchors, contrast, focus, layout, controls | Chrome DevTools MCP, injected | nine page types, 1280 px and 375 px | pass after fixes |
| 7.1 visible text before, with theme, after clear | Chrome, injected | nine page types, both widths | identical |
| 7.1 clear restores DOM and computed styles, incl. Post_Images | Chrome, injected | nine page types, both widths | restored |
| 7.1 client-side navigation | Chrome, injected, real click | home to article | styles, stage, cobwebs kept |
| 7.1 full page load | Chrome, injected | article | package gone, user reapplies from the Popup |
| 14.2 5 s sequence full path, activity matrix, overlay, reduced motion, CSP | Chrome 158, injected in the main world | home and one article, logged out, light, 1034 px | pass. Current record, see the 14.2 / 14.3 section |
| 14.1 `npm run verify`, `test:browsers`, `test:extension` (rerun in 14.3) | Node, Chrome 158, Edge 158, Firefox 159 fixture, real `dist/chrome` in Playwright Chromium | fixture and local page, not dev.to | exit 0, 0, 0 (78 tests, 12 of 12) |
| History (10 s design): 7.2 Idle_Sequence full path | Chrome, injected | home | pass (10.0 s, 16.0 s, Ghost 2.5 s). Superseded |
| History (10 s design): 7.2 five activity types at idle, creep, risen | Chrome, injected | home | 15 of 15 reset (synthetic events, plus real key, hover, click). Superseded by the 25-cell matrix |
| 7.2 reduced motion on and off | Chrome, injected | home | pass |
| 7.2 tab hidden and resume | Chrome, injected | home | pass, **simulated** visibility only |
| 7.2 clear during a sequence | Chrome, injected | home | no residue |
| 7.2 apply another package over devto | Chrome, injected | home | stage and styles removed |
| 7.2 print | Chromium (Playwright MCP), full built CSS | home | stage and textures hidden. Real print preview not run |
| 7.2 Static_Filter and cover links | Chromium (Playwright MCP) | home feed cover, article cover | pass |
| 7.2 logged-in runs | none | logged in | **not run** (no session) |
| Firefox and Edge on dev.to | none | any | **not run** |

### Task 6.1: build verification

- `npm run verify` passes (53 Node tests). The build validates the package and lists `devto` in `catalog.json` for chrome, edge and firefox.
- Each of `dist/chrome`, `dist/edge` and `dist/firefox` holds `themes/devto/theme.css` and `static-filter.css`. `ornaments.js` is bundled into `spookify.js`. `fixtures/` and `NOTES.md` are not emitted.
- No new entry in `config/permissions.json`. The package uses only the existing `scripting.insertCSS` path and the engine's stage.
- `https://dev.to/*` matches `dev.to` over https and no other host. `www.dev.to`, `forem.dev`, `notdev.to` and `http://dev.to` fall back to generic. `www.dev.to` is deliberately not matched, because the survey only covered `dev.to`. Covered by a case in `tests/resolve.test.mjs`.
- Documentation review: not repeated. The package adds no extension API. It uses CSS `filter` and `mix-blend-mode`, `data:` SVG, `matchMedia` and the engine's `adoptedStyleSheets`, none of which changed the adapter or `config/browser-apis.json`. Firefox and Edge rendering of `mix-blend-mode` stays not checked until task 6.2 and 7.

### Task 6.2: automated browser runs

Run on Windows, after `npm run build`. Both commands exited 0.

`npm run test:browsers` (Playwright against the local demo fixture, 4 tests per browser, 12 of 12 passed). Each test applies and clears every package in the catalog, which includes `devto`, then checks the original page text, console errors, page controls and reduced motion.

| Browser | Ran | Version | Result |
| --- | --- | --- | --- |
| Chrome (`channel: chrome`, installed) | yes | 158.0.8127.37 | 4 of 4 passed |
| Edge (`channel: msedge`, installed) | yes | 158.0.4370.33 | 4 of 4 passed |
| Firefox (Playwright build, `.cache/playwright`) | yes | 159.0 | 4 of 4 passed |

None were skipped. These runs use the demo page's preview loader (`demo/preview.js`, stylesheet `<link>` elements), not the extension, so they do not exercise `scripting.insertCSS` or the toolbar action. They also do not load dev.to.

`npm run test:extension` (the built `dist/chrome` extension sideloaded in Playwright's bundled Chromium 159.0.8154.6 on a local page): passed. `scripts/extension-check.mjs` now also applies the shipped `devto` package through the real adapter on that page, then clears it. It checks that dev.to's `--body-bg` token is set on `:root`, that the `spookify-layer` stage is mounted by `ornaments.js`, that clearing removes the token and the stage, and that no page errors occur. The page is a local `127.0.0.1` page, not dev.to. Its inline `!important` body background beats the author-origin theme, so the check uses the token rather than the body colour.

Not exercised, so unverified:
- The real extension in Chrome and Edge branded builds. They cannot sideload extensions under automation.
- The real extension in Firefox (no web-ext or add-on install path in the project). Firefox was exercised through the fixture only.
- `scripting.insertCSS` and `removeCSS` in Edge and Firefox.
- Anything on live dev.to. That is task 7.
- Firefox and Edge rendering of `mix-blend-mode` and the noise overlay on a real dev.to cover image.

### Task 7.1: live verification on dev.to (2026-11-25)

Browser: Chrome (Chrome DevTools MCP, isolated context, no cookies, never logged in). Widths: 1280 px (window) and 375 px (viewport emulation, mobile and touch).

**How the package was applied, and what that proves.** `install_extension` was refused (the MCP only accepts paths under its own workspace roots, and `dist/chrome` is outside them). So the real extension, `scripting.insertCSS` and the toolbar action were **not exercised on dev.to**. Instead the built engine `dist/chrome/spookify.js` (which contains `ornaments.js`) and the built `themes/devto/theme.css` plus `static-filter.css` were evaluated in the page, with the CSS in one `<style>` element in author origin, then `__spookify.start("devto")`. That proves selectors, the look, the engine lifecycle, stage and cobwebs on the real page. It does not prove injection, CSS removal on tab navigation, or the `user` origin (the package uses `author`). The injected files were rebuilt from `src/` after each fix.

**Per page and width**, each check ran on the same load: theme applied, measured, cleared.
- Anchors: every `anchors` selector counted against its `min`.
- Contrast: every visible text node (up to 400 distinct) and input text, with the colour composited over the nearest opaque backgrounds, against 4.5:1 (3:1 at 24 px or 18.66 px bold). Computed from page colours. The grain, scanline and vignette layers are not in the numbers. Section 3.3 bounds them (about 14.5% darkening at worst).
- Focus: the first 25 focusable elements focused with `focusVisible`, requiring an outline of at least 3:1 or a box shadow.
- Layout: `scrollWidth` before and after, and elements past the viewport edge.
- Text: `body.innerText` before, with the theme, and after clearing.
- Restore: a hash of the `<html>` outer HTML (stage excluded) and 53 computed style samples (colours, shadow, filter, position, size, `::before` and `::after`) before and after clearing. Widths and heights are binned to 24 px because lazy content moves them a few tenths of a pixel.
- Light surfaces: any visible element with a near-white background.
- Transitions are finished with `getAnimations().finish()` before reading, because a background tab does not advance dev.to's 0.15 s colour transitions.

| Page | State reached | 1280 | 375 |
| --- | --- | --- | --- |
| Home feed `/` | logged out, light | pass | pass |
| Tag `/t/javascript` | logged out, light | pass | pass |
| Article (cover image, comments, code-free) | logged out, light | pass | pass |
| Profile `/ben` | logged out, light | pass | pass |
| Search `/search?q=javascript` | logged out, light | pass | pass |
| Sign-in `/enter` | logged out, light | pass | pass |
| Organization `/devteam` | logged out, light | pass | pass |
| Podcasts `/pod` | logged out, light | pass | pass |
| Videos `/videos` | logged out, light | pass | pass |

"Pass" means, on the final build: visible text identical before, with the theme and after clearing; DOM hash and sampled computed styles restored after clearing (this includes the feed cover and article cover, which had the Static_Filter `filter` while applied); no new horizontal scroll; no text below the contrast thresholds; focus ring visible on all 25 tested elements; every anchor at or above its `min`; one stage with 4 cobwebs. On 1280 `/enter`, `/devteam`, `/pod` and `/videos` the last run was before the `#e07a7a` tint change and the 375-only article rule, which can only raise contrast or change narrow layouts. They were not rerun at 1280 afterwards.

Controls: on `/enter` with the theme applied, the email and password fields accepted input, the "Log in" submit kept its label, and every button, field and checkbox was the top element at its centre point at 375 px and 1280 px (the provider buttons were not hit-tested at 1280, because they were scrolled out of view). The form was never submitted. Not tested: opening menus (hamburger, profile, search suggestions), typing in the header search, reactions and comment forms (need a session). Not shown by the numbers: clipped text was checked only as "no element sticks out past the viewport". Text clipped inside a fixed-height box was not measured.

**Clipping and overflow.** `/videos` and `/search` have tag rows and filter tabs that run past the viewport edge. `scrollWidth` is identical before and after the theme, so they are dev.to's own scroll containers, not new overflow. The tag page's cover band (`.tag-header-cover`) keeps the tag's own bright inline colour (yellow for JavaScript). The same holds for the author card's blue band on articles. Both are content-owned colours and are left alone.

**Defects found and fixed in the package**, each reproduced live, then re-measured after the fix:

| Defect | Where | Measured | Fix |
| --- | --- | --- | --- |
| `.color-base-30` text (comment-header bullet) | article | 1.53:1 | `:root .color-base-30/40/50 { color: #a0a0a0 }`, anchors added |
| `.crayons-btn--ghost-brand` text used the dark accent through its own `--color` | profile ("Show all badges") | 1.87:1 | `:root .crayons-btn--ghost-brand { --color: var(--link-branded-color); --color-hover }`, `.color-accent-brand` too |
| Badges heading: `.bg-accent-brand.color-base-inverted` was near-black on the red fill | profile | 2.02:1 | `:root .bg-accent-brand.color-base-inverted { color: #f2f2f2 }` |
| Checked checkbox: white tick on the light-red fill | `/enter` | about 2.8:1 | `:root .crayons-checkbox:checked` swaps in the same tick path filled `#121212` (5.5:1) |
| "or" divider label had a hard white fill | `/enter` | white box | `#page-content.registrations .registration__hr-label { background-color: var(--card-bg) }` |
| Light-red link tint on `#2a2a2a` cards (secondary button) | article | 4.17:1 | tint raised from `#d86868` to `#e07a7a` everywhere it was used (4.94:1 on `#2a2a2a`, 6.0:1 on `#1a1a1a`) |
| `#article-body::before` mark sat 16px outside the box. At 375 px the page padding is about 12px, so the page grew 4px wide | article, 375 px only | `scrollWidth` 379 | `@media (max-width: 640px) { #article-body::before { right: -8px } }`. Bisected by hiding each pseudo-element in turn |
| `min: 1` on anchors that only exist on some pages (tags, primary button, story, card, sidebar, tab and feed anchors) | sign-in, article, search, profile, reading-list shell | 15 anchors below `min` | set to `min: 0` with a note. Home still has them (checked) |

New anchors for these rules are declared in `site.json`, all `structural`, `min: 0`. `npm run verify` passes (53 tests) after the changes.

**Client-side navigation.** With the theme applied on `/`, a real click on a feed post link (the tool's click, not a synthetic event) went to the article without a reload. `document.body` and `#topbar` were the same nodes, the style element and engine state were still present, 4 cobwebs remained, the `<body>` background stayed dark and `#article-body` was themed. Synthetic `a.click()` and `dispatchEvent` clicks did not navigate client-side (the first did nothing, the second did a full load), so use real clicks for this check. The feed tabs ("Latest") do a full load.

**Full page load.** After a reload of the article, `__spookify`, the stage and the style element were gone and the body background was the original light colour. In this run the CSS was a `<style>` element, so this confirms the engine state and stage reset, not that `scripting.removeCSS`/tab-level `insertCSS` is dropped on navigation. That claim rests on the browser's documented behaviour and was not seen on dev.to. The user reapplies the package from the Popup.

**Not checked (no session, no cookies, never logged in):** every logged-in page and state (dashboard, settings, notifications, article editor and its text area, preview and toolbar, header notification dot and profile menu, comment forms, reactions); the reading list beyond its empty shell; listings (`/listings` redirects to an announcement article); dark mode and every other Colour_Mode (a logged-out visitor only gets light, so dark token values are still unsurveyed and the `body.dark-theme` block is unverified); the sign-in provider buttons' hover states; Firefox and Edge on dev.to; the real extension on dev.to.

Verification log:
- 2026-11-25, Chrome (DevTools MCP, engine and built CSS injected, not the extension), logged out, light, 1280 px and 375 px, nine page types: pass after the fixes above. See the table.
- 2026-11-25, Chrome, logged out, 1280 px, `/`: real-click client-side navigation keeps styles, stage and cobwebs. Full load removes the package (engine state only).

### Task 7.2: Idle_Sequence, cobwebs and Static_Filter live (2026-11-25)

**History.** Idle_Sequence timings, the `risen` state, the 25% overlay depth and the 15-trial activity run in this section describe the earlier 10 s design. The current 5 s record is in "Task 14.2 / 14.3" above. Cobweb, Static_Filter, print, clearing and package-switch results here still apply.

Pages: `https://dev.to/` and one article (client-side navigation from the feed's cover link). State: logged out, light, never logged in. Browsers: Chrome (Chrome DevTools MCP, isolated context) and Chromium (Playwright MCP, used only because the DevTools MCP has no print media emulation). Firefox and Edge were not used on dev.to, so everything below is unverified there.

**How the package was applied, and what that proves.** Same limits as task 7.1: `install_extension` is refused for `dist/` and the DevTools MCP cannot read files outside its roots, so the real extension, `scripting.insertCSS` and the toolbar action were **not exercised on dev.to**. In Chrome DevTools, the engine was run as `src/core/runtime.js` plus `src/sites/devto/ornaments.js` (comments stripped, one line added to expose the sequence object for reading its state, no behaviour change) with a stub catalog entry. The CSS was in `<style>` elements, and "apply another package" replaced them the way the adapter does (stop, drop styles, start). The CSS in that Chrome page was an **abridged** `theme.css` (tokens, body textures, reduced-motion and print blocks, a few page rules) plus the full `static-filter.css`. In Playwright Chromium the full built `theme.css` and `static-filter.css` were used. The real `generic` package is an empty stylesheet with no script. None of this proves injection or CSS removal through the extension APIs. Those stay covered only by `npm run test:extension` (local page, task 6.2).

**Idle_Sequence full path** (Chrome, no reduced motion, sampled every 250 ms): idle until 10.0 s, then `creeping` with the darkness depth rising 0 to 25% and alpha 0 to 0.85 over 6.0 s, then `risen` at 16.0 s with the Ghost sliding from 110% to 0% over about 2.5 s. The overlay never reaches past 25% of either axis, so the centre 50% stays at 0% darkness. Screenshots at the creeping and risen stages show darkened edges and the Ghost at the bottom centre. The Ghost overlaps card text but takes no pointer events. A screenshot taken a moment too early in the creep showed no darkening yet. A second one after the state was `risen` showed it.

**Each activity at each stage** (Chrome, 15 trials: scroll, click, pointermove, keydown, touchstart, each at the idle wait at 5 s, in the creep about 3 s in, and at the risen Ghost 3.5 s after rising): every trial went to `idle` within 100 ms, the overlay faded and the Ghost slid or faded out, both were removed by 800 ms, and the next `creeping` arrived 10.0 to 10.1 s after the activity. Event sources: scroll used `window.scrollBy` (native scroll event). Click, pointermove, keydown and touchstart were **synthetic** events (`isTrusted` false). touchstart used a synthetic `TouchEvent`. **Not run:** real touch input. Trusted input from the MCP was also checked: a real key press (Shift) during the Ghost rise, a real hover over the search box at the risen stage, and a real click on the search box at the idle wait (next creep 9.8 s later, measured from a point a little after the click). All reset the sequence.

**Reduced motion** (`emulate prefersReducedMotion`):

| Item | reduce | no-preference |
| --- | --- | --- |
| Idle_Sequence | at 10.0 s the overlay is at full extent and the Ghost is in its final place at once, fading in by opacity, `risen` by 10.75 s. No creep | gradual creep and rise as above |
| Static_Filter flicker | `animation-name: none`, overlay opacity fixed at 0.3 | `devto-static-flicker` (0.30 / 0.38, 2 changes per second, under the cap of 3) |
| Cobwebs | no animation, `transition-property: opacity` | no animation (the cobwebs never animate) |

Toggling the emulation from reduce to no-preference while a reduced sequence was `risen` applied to the next sequence (activity, then a gradual creep). The filter on the cover image (`grayscale(0.85) contrast(1.35) brightness(0.9)`) is the same in both modes.

**Tab hidden:** a real hidden tab could not be produced. A second tab opened in the same isolated context did not hide the first (`document.hidden` stayed false). So visibility was **simulated** by overriding `document.hidden` and `visibilityState` and dispatching `visibilitychange`. During the creep, hiding gave `idle` with the overlay removed in 100 ms, cobwebs still 4. Staying hidden for 13 s (past the threshold) produced no sequence. Becoming visible gave `idle` and the next `creeping` 10.0 s later. **Real tab-hide, window minimize and occlusion are not verified.**

**Clearing during a sequence:** cleared at the creep (alpha 0.286) and at the risen stage. Immediately, and 1 s and 12 s later: no `spookify-layer`, no style element, body background back to the page's `rgb(249, 249, 248)`, no `body::before`, cover `filter: none`, cover wrapper `position: static`, no `::after` on the wrapper, no new sequence started. Clearing 100 ms after an activity reset (overlay mid-fade-out) also left nothing behind after 1.5 s.

**Applying another package over devto** (`generic`, empty): at the risen stage and at the creep, the stage was removed at once, devto's styles were gone, and the page returned to its original colours. Nothing reappeared 12 s later. Only generic's stylesheet remained.

**Print:** `emulateMedia({ media: 'print' })` in Playwright Chromium with the full built theme and the stage: the `spookify-layer` host and cobwebs went to `display: none` (width 0), the `body::before/::after`, `#topbar::before`, feed-card ornament and worn-panel `background-image` were removed, and everything returned when the media was reset to screen. In Chrome DevTools only a substitute was possible (unwrapping the `@media print` rules): the host and cobwebs went to `display: none`. **Not run:** a real print preview dialog, and print in Firefox or Edge.

**Static_Filter on real covers** (Playwright Chromium, full CSS, logged out): the home feed had 1 cover (`crayons-story--featured`), and the article reached from it had its own cover.
- Both images carry the filter. The wrapper has the same size as the image (477x200 on the feed, 624x262 on the article), `position: relative`, `display: block`, so layout is unchanged. `src` and `alt` are kept.
- The `::after` overlay is absolute, covers the wrapper, `pointer-events: none`, `mix-blend-mode: overlay`, opacity 0.3, and uses the `devto-static-flicker` animation.
- The element at the centre of the cover is the `<img>` inside the cover link, not the overlay, on both pages.
- A real click on the feed cover link navigated client-side to the article (no reload). The styles, the stage and 4 cobwebs persisted, and the body stayed dark.
- A real click on the article cover link was not performed (it points at the image URL). Its hit target is the `<img>` inside the link.
- Rendering of `mix-blend-mode` and the noise in Firefox and Edge: not checked.

**Defect found and fixed.** The worn-panel `background-image` on `.crayons-story`, `.crayons-card` and the other panels never showed on the feed (computed `none`). dev.to's own `.crayons-story { background: var(--card-bg) }` sits in a stylesheet that comes after author-origin styles and has the same specificity, so it reset the image. Fix: the selector lists of that rule and of its `@media print` reset now start with `:root` (specificity 0,2,0). Re-checked: the feed card has the `radial-gradient` image on screen and `none` under print. The `:root` prefix adds no new element hook, so no new anchor. `npm run verify` passes (53 tests). The page's own console showed 1 error during the Playwright run. Its source was not inspected.

**Not checked in 7.2:** every logged-in state (no session); dark and other Colour_Modes; Firefox and Edge on dev.to; the real extension on dev.to; real touch input; real tab hiding; a real print preview; feed covers beyond the 1 that was present; a Static_Filter check on cover images in other page types (tag, profile, search); flicker rate measured in a browser (taken from the keyframes).

Verification log:
- 2026-11-25, Chrome (DevTools MCP, source engine injected, abridged theme + full static-filter), logged out, home: Idle_Sequence full path, 15 activity trials, trusted key/hover/click, reduced motion on/off, simulated visibility, clear at creep and risen, generic over devto: pass (details above).
- 2026-11-25, Chromium (Playwright MCP, full built CSS + engine), logged out, home and article: print media hides the stage and textures, Static_Filter on real feed and article covers, cover links clickable, client-side navigation keeps the package, worn-panel fix verified.
