# Requirements Document

## Introduction

This feature adds a hand-tuned Spookify site package for dev.to at `src/sites/devto/`. The package gives dev.to a decrepit, haunted-interface look in both the logged-out and logged-in states, across most page types: home feed, article, tag, user profile, organization, search, listings, podcasts, videos, reading list, dashboard, settings, notifications, and the article editor.

The look comes from a reference screenshot: desaturated charcoal and near-black surfaces, thin dim borders, muted grey text, a single dark-red accent for active tabs, notification dots and key highlights, grain and scanline texture, a heavy vignette, and subtly worn panels. Only this look is reproduced. The screenshot contains invented text, photos, and elements (for example fake posts, a "people online" line, an idle-timer line, and rewritten comment titles). None of that is reproduced.

The package themes content that dev.to already renders. It adds no content elements, changes no text, and keeps navigation, input, and accessibility working. Delivery is CSS through `scripting.insertCSS` for the look, plus one small script that runs in the Shadow DOM stage for the cobwebs and the inactivity end screen. Applying a package replaces any previous package, and clearing restores the page exactly. The package must work in Chrome, Edge, and Firefox.

Because the toolbar action injects the package, a full page load removes it and the user reapplies it from the Popup. The package is built following the `inspect-page` and `add-site-theme` skills. Survey findings are recorded in `NOTES.md`.

## Glossary

- **Devto_Package**: The Spookify site package in `src/sites/devto/`, made of `site.json`, `NOTES.md`, one or more CSS files, scripts, and optional `fixtures/`.
- **Spookify_Engine**: The page-side runtime in `src/core/runtime.js` that manages package lifecycle, the Shadow DOM stage, `state()`, and `stop()`.
- **Stage**: The Shadow DOM host and shadow root supplied by the Spookify_Engine, where scripted visuals are mounted.
- **Platform_Adapter**: `src/platform/extension.js`, the only code that calls WebExtension APIs.
- **Build**: The `scripts/build.mjs` process that discovers, validates, and emits packages into `dist/<browser>/`.
- **Popup**: The extension toolbar UI in `src/popup/` used to apply and clear packages.
- **Logged_Out_State**: A dev.to page viewed without an authenticated session.
- **Logged_In_State**: A dev.to page viewed with an authenticated session, including the signed-in header, dashboard, settings, reading list, and notifications.
- **Covered_Page_Type**: One of: home feed, article, tag page, user profile, organization page, search results, listings, podcasts, videos, reading list, dashboard, settings, notifications, article editor, and sign-in or sign-up pages.
- **Anchor**: A selector declared in the `anchors` array of `site.json` with a tier (`contract`, `semantic`, `structural`, or `fragile`) and a `min` match count.
- **Design_Token**: A CSS custom property that dev.to defines for colours, such as the variables set under its theme classes on the `html` or `body` element.
- **Haunted_Look**: The visual style of desaturated charcoal and near-black surfaces, thin dim borders, muted grey text, a single dark-red accent, grain and scanline texture, a heavy vignette, and worn panel texture.
- **Accent_Colour**: The single dark-red colour used for active tabs, notification dots, and key highlights.
- **Ornament**: Decoration attached to a real dev.to element through CSS pseudo-elements, or placed in the Stage, that is non-interactive and hidden from assistive technology.
- **Cobweb**: An Ornament drawn as inline SVG or CSS art, placed in the Stage and fixed to one corner of the viewport.
- **Post_Image**: A main post image rendered by dev.to: the cover image of a feed card or the cover image of an article page.
- **Static_Filter**: The visual treatment applied to a Post_Image that desaturates it, raises its contrast, and overlays TV-noise, with an optional subtle flicker.
- **Idle_Sequence**: The scripted end screen in the Stage: after the Idle_Threshold, darkness creeps in from the viewport edges toward the centre and then the Ghost appears in three Jumpscare_Stages.
- **Idle_Threshold**: 5 seconds without User_Activity.
- **User_Activity**: Any scroll, click, pointer move, key press, or touch event on the page.
- **Darkness_Overlay**: The progressive vignette in the Stage that darkens the viewport from its edges toward the centre during the Idle_Sequence.
- **Readable_Centre**: The rectangle of the viewport that spans the middle 30 percent of the viewport width and the middle 30 percent of the viewport height, that is, from 35 percent to 65 percent of each axis measured from the top-left corner.
- **Overlay_Depth**: The distance from a viewport edge to the innermost point where the Darkness_Overlay still has non-zero opacity, expressed as a percentage of the viewport size on the axis perpendicular to that edge.
- **Ghost**: The figure shown in the Stage during the final part of the Idle_Sequence, displayed through the Jumpscare_Stages.
- **Jumpscare_Image**: One of the three local source images `01-lurking.webp`, `02-reaching.webp`, and `03-jumpscare.webp` kept in `assets/devto/jumpscare/`.
- **Jumpscare_Stage**: One of the three steps of the Ghost, shown in this order: lurking (`01-lurking.webp`), reaching (`02-reaching.webp`), and jumpscare (`03-jumpscare.webp`).
- **Stage_Hold**: The minimum time a Jumpscare_Stage stays fully shown before the next Jumpscare_Stage starts, defined as a constant in the package script.
- **Creep_Duration**: The defined time over which the Darkness_Overlay moves from fully transparent to its final extent.
- **Invented_Content**: Any text, image, element, count, or label that dev.to did not render, or any rewrite of text that dev.to did render. Decoration allowed by Requirements 7, 8, 10, and 18 is not Invented_Content.
- **Delivery_Mechanism**: The way the Devto_Package makes the Jumpscare_Images available to the Stage at runtime without a shipped binary file, for example `data:` URLs embedded in a declared script or stylesheet.
- **Colour_Mode**: The light, dark, or other site theme a dev.to user has selected, as exposed by dev.to on the page.
- **Authenticated_HTML**: Any page markup captured while logged in.
- **Reduced_Motion_Preference**: The `prefers-reduced-motion: reduce` media query result.

## Requirements

### Requirement 1: Package definition and discovery

**User Story:** As a Spookify user visiting dev.to, I want the extension to pick the dev.to package automatically, so that I get the hand-tuned theme instead of the generic one.

#### Acceptance Criteria

1. THE Devto_Package SHALL reside in `src/sites/devto/` and contain `site.json`, `NOTES.md`, and at least one declared stylesheet.
2. THE Devto_Package SHALL declare in `site.json` a `matches` entry for `https://dev.to/*` and a `survey` object containing an https `url`, a `date` in YYYY-MM-DD format, and a `state` value.
3. WHEN the Popup resolves a URL whose host is `dev.to`, THE Spookify_Engine resolution logic SHALL select the Devto_Package instead of the generic package.
4. WHEN the Popup resolves a URL whose host is not `dev.to`, THE Spookify_Engine resolution logic SHALL NOT select the Devto_Package.
5. WHEN `npm run verify` runs, THE Build SHALL accept the Devto_Package without validation errors.
6. THE Devto_Package SHALL contain only `site.json`, `NOTES.md`, declared `.css` and `.js` files, and `fixtures/`.

### Requirement 2: Page-type coverage

**User Story:** As a dev.to reader and author, I want the theme to cover most of the site, so that I do not see unthemed pages while browsing.

#### Acceptance Criteria

1. THE Devto_Package SHALL theme the header, navigation, footer, and page background shared by every Covered_Page_Type.
2. THE Devto_Package SHALL theme the home feed, including story cards, sidebars, and feed tabs.
3. THE Devto_Package SHALL theme the article page, including title, body prose, code blocks, comments, reactions bar, and author sidebar.
4. THE Devto_Package SHALL theme tag pages, user profile pages, and organization pages.
5. THE Devto_Package SHALL theme search results, listings, podcasts, and videos pages.
6. THE Devto_Package SHALL theme the reading list, dashboard, settings, and notifications pages.
7. THE Devto_Package SHALL theme the article editor page and the sign-in and sign-up pages.
8. WHEN a dev.to page of a Covered_Page_Type is open, THE Devto_Package SHALL change at least the page background, text colour, and link colour from dev.to's default values.
9. WHEN a dev.to path does not belong to a Covered_Page_Type, THE Devto_Package SHALL still apply the shared header, footer, background, and typography theme.
10. THE Devto_Package SHALL record in `NOTES.md` which Covered_Page_Types were surveyed on the live site and which were not.

### Requirement 3: Logged-out and logged-in states

**User Story:** As a dev.to user, I want the theme to work whether or not I am signed in, so that I get the same haunted look in either state.

#### Acceptance Criteria

1. WHILE the page is in the Logged_Out_State, THE Devto_Package SHALL theme the sign-in and sign-up calls to action, the logged-out header, and the logged-out sidebar content.
2. WHILE the page is in the Logged_In_State, THE Devto_Package SHALL theme the signed-in header, notifications entry, profile menu, and create-post entry.
3. WHILE the page is in the Logged_In_State, THE Devto_Package SHALL theme the dashboard, settings, reading list, and notifications pages.
4. WHEN the user signs in or out and a dev.to page loads with the other state, THE Devto_Package SHALL apply the same theme to the shared parts of the page without a change to `site.json`.
5. THE Devto_Package SHALL declare Anchors for elements that exist only in the Logged_In_State with `min` set to `0`.
6. THE Devto_Package SHALL declare Anchors for elements that exist in both states with `min` set to at least `1`.
7. THE Devto_Package SHALL NOT write to the page any user-specific data such as username, email address, or avatar URL.
8. THE `NOTES.md` file SHALL state which Covered_Page_Types were checked in each of the Logged_Out_State and Logged_In_State and which were not.

### Requirement 4: Hook strategy and anchors

**User Story:** As a maintainer, I want the theme to depend on stable hooks, so that routine dev.to updates do not break it.

#### Acceptance Criteria

1. THE Devto_Package SHALL select page elements using hooks in this order of preference: Design_Tokens, documented attributes, semantic elements and roles, structure, generated class fragments.
2. THE Devto_Package SHALL declare in `anchors` every selector used in its CSS and scripts, with a tier for each.
3. IF an Anchor has the tier `fragile`, THEN THE Devto_Package SHALL include a `note` explaining why no sturdier hook exists.
4. THE Devto_Package SHALL NOT select elements by visible text.
5. WHERE dev.to exposes Design_Tokens that control colours, THE Devto_Package SHALL override those Design_Tokens in preference to restyling individual elements.
6. WHEN the live page is checked, THE Devto_Package SHALL have at least `min` matches for every Anchor that has `min` greater than `0` on the surveyed page.
7. THE `NOTES.md` file SHALL list each hook choice and the reason for the choice, including the tier.
8. THE Devto_Package SHALL declare Anchors for the Post_Image elements of feed cards and article covers, and for the elements that carry the Accent_Colour.

### Requirement 5: CSS-first delivery and style origin

**User Story:** As a maintainer, I want the look delivered as CSS, so that it applies to content dev.to adds later without scripts to observe the page.

#### Acceptance Criteria

1. THE Devto_Package SHALL deliver the Haunted_Look and the Static_Filter through stylesheets listed in `styles` and inserted by the Platform_Adapter with `scripting.insertCSS`.
2. THE Devto_Package SHALL NOT use `@import`, remote URLs, or extension URLs in its CSS.
3. WHERE the Devto_Package uses images or symbols, THE Devto_Package SHALL use inline SVG or `data:` URLs.
4. WHEN the Devto_Package uses a `data:` URL, THE Devto_Package SHALL have verified that the dev.to Content-Security-Policy `img-src` permits `data:` URLs and SHALL record the result in `NOTES.md`.
5. WHERE dev.to inline styles or its own `!important` rules would override the theme, THE Devto_Package SHALL set `styleOrigin` to `user` and use `!important` only on those rules.
6. WHERE `styleOrigin` is `user`, THE `NOTES.md` file SHALL state which dev.to rules or inline styles required it.
7. WHEN dev.to inserts new content after page load, THE Devto_Package SHALL style the new content without script intervention.

### Requirement 6: Haunted look, colour modes and readability

**User Story:** As a dev.to user, I want a decrepit, haunted look that stays readable, so that I can still read articles and use forms.

#### Acceptance Criteria

1. THE Devto_Package SHALL render page and panel surfaces in desaturated charcoal to near-black colours.
2. THE Devto_Package SHALL render panel, card, and input borders as thin, dim lines.
3. THE Devto_Package SHALL render body text and secondary text in muted grey.
4. THE Devto_Package SHALL use the Accent_Colour, a single dark red, for active tabs, notification dots, and key highlights, and SHALL use no other saturated hue for those elements.
5. THE Devto_Package SHALL apply a grain texture, a scanline texture, and a heavy vignette to the page through stylesheet rules on anchored elements or through the Stage.
6. THE Devto_Package SHALL apply a subtly worn or grimy texture to panels and cards.
7. THE Devto_Package SHALL give body text, link text, and form control text a contrast ratio of at least 4.5:1 against their backgrounds, including muted grey text.
8. THE Devto_Package SHALL give large text (at least 24 px, or 18.66 px bold) and interface component boundaries a contrast ratio of at least 3:1 against their backgrounds, including the thin dim borders of form controls and buttons.
9. THE Devto_Package SHALL keep code blocks, syntax-highlighted tokens, and inline code at a contrast ratio of at least 4.5:1.
10. WHILE dev.to is in each available Colour_Mode, THE Devto_Package SHALL meet the contrast ratios in criteria 7 to 9.
11. THE Devto_Package SHALL keep keyboard focus indicators visible with a contrast ratio of at least 3:1 against adjacent colours.
12. THE Devto_Package SHALL keep user-uploaded images other than Post_Images, and embedded media, visible and unaltered in size and position.
13. THE Devto_Package SHALL keep the grain, scanline, and vignette textures from lowering any text below the contrast ratios in criteria 7 to 9.
14. THE `NOTES.md` file SHALL record which Colour_Modes were checked.

### Requirement 7: Ornaments and cobwebs

**User Story:** As a user who wants a haunted feel, I want sticky cobwebs in the viewport corners, so that the page feels aged without losing function.

#### Acceptance Criteria

1. THE Devto_Package SHALL attach Ornaments to real dev.to elements on at least the header, the home feed cards, the article page, and the footer.
2. THE Devto_Package SHALL create element-attached Ornaments only through CSS pseudo-elements on anchored elements.
3. THE Devto_Package SHALL place one Cobweb in the Stage at each of the four corners of the viewport, fixed to the viewport so that the Cobwebs stay in place while the page scrolls.
4. THE Devto_Package SHALL draw each Cobweb as inline SVG or CSS art with no remote asset.
5. THE Devto_Package SHALL limit each Cobweb to at most 20 percent of the viewport width and at most 20 percent of the viewport height.
6. THE Devto_Package SHALL NOT add elements to the dev.to page DOM outside the Spookify_Engine host element.
7. THE Devto_Package SHALL set Ornaments and Cobwebs to ignore pointer events, so that they do not intercept clicks.
8. THE Devto_Package SHALL hide Ornaments and Cobwebs from assistive technology, through `aria-hidden` on stage items or through CSS-generated content that carries no accessible text.
9. THE Devto_Package SHALL position Ornaments and Cobwebs so that no Ornament or Cobweb covers a link, button, input, or other interactive control, and SHALL layer Cobwebs beneath interactive controls where they overlap in a corner.
10. IF the anchor of an Ornament is not present on the page, THEN THE Devto_Package SHALL render no Ornament for that anchor and raise no error.
11. WHERE scripts place Ornaments in the Stage, THE Devto_Package SHALL cap the number of Ornaments, Cobwebs, and Ghost elements together at 40 and the number of sampled DOM nodes per pass at 200.
12. WHEN the viewport is resized, THE Devto_Package SHALL keep each Cobweb attached to its viewport corner.

### Requirement 8: Post image static filter

**User Story:** As a user who wants a haunted feel, I want post and cover images to look like TV static, so that images match the decrepit interface without being altered.

#### Acceptance Criteria

1. THE Devto_Package SHALL apply the Static_Filter to each Post_Image in feed cards and to each article cover image.
2. THE Static_Filter SHALL desaturate the Post_Image, raise the contrast of the Post_Image, and overlay a noise texture on the Post_Image.
3. THE Devto_Package SHALL draw the noise overlay through a CSS pseudo-element or through a `data:` SVG noise URL.
4. WHEN the Devto_Package uses a `data:` SVG noise URL, THE Devto_Package SHALL have verified the dev.to Content-Security-Policy `img-src` result and SHALL record the result in `NOTES.md`.
5. IF the Content-Security-Policy `img-src` of dev.to blocks `data:` URLs, THEN THE Devto_Package SHALL draw the noise overlay without a `data:` URL.
6. THE Devto_Package SHALL NOT change the `src`, `srcset`, or `alt` attribute of any Post_Image.
7. THE Devto_Package SHALL keep the size and position of each Post_Image and the layout of its surrounding card or article unchanged by the Static_Filter.
8. THE Devto_Package SHALL keep the noise overlay on a Post_Image from intercepting pointer events, so that links wrapping the Post_Image stay clickable.
9. WHERE the Static_Filter includes a flicker, THE Devto_Package SHALL limit the flicker to a subtle change in noise opacity of at most 3 flashes per second.
10. WHILE the Reduced_Motion_Preference is `reduce`, THE Devto_Package SHALL render the Static_Filter without any flicker.
11. WHEN the Devto_Package is cleared, THE Post_Image elements SHALL return to their original appearance because the Static_Filter is removed with the stylesheet.
12. THE Devto_Package SHALL declare in `anchors` the selectors used for the Static_Filter, with a tier for each.

### Requirement 9: No invented content

**User Story:** As a maintainer, I want the theme to reproduce only the look, so that the page never shows content dev.to did not render.

#### Acceptance Criteria

1. THE Devto_Package SHALL reproduce only the visual style of the reference screenshot and SHALL NOT reproduce any text, photo, or element that the screenshot shows and dev.to did not render.
2. THE Devto_Package SHALL NOT add Invented_Content to the page, including fake posts, fake counts, presence lines such as "people online", idle-timer text, and replacement titles.
3. THE Devto_Package SHALL NOT rewrite, replace, or hide the text content or image content that dev.to renders.
4. THE Devto_Package SHALL NOT insert text through CSS `content` or through the Stage, except for empty strings used by decorative pseudo-elements.
5. THE Devto_Package SHALL NOT place text of any kind in the Stage, including on the Darkness_Overlay and the Ghost.
6. WHEN the Devto_Package is applied, THE visible text of the dev.to page SHALL match the visible text of the page before application.
7. THE Devto_Package SHALL draw every decoration as inline SVG, CSS art, or `data:` URL art, and SHALL NOT use photographs, except for the three Jumpscare_Images, which Requirement 18 governs.

### Requirement 10: Inactivity end screen

**User Story:** As a user who leaves the page idle, I want darkness to close in and a ghost to rise, so that the haunted theme has a payoff without getting in my way.

#### Acceptance Criteria

1. WHEN the Devto_Package starts, THE Devto_Package SHALL start an idle timer with the Idle_Threshold of 5 seconds.
2. WHEN the idle timer reaches the Idle_Threshold with no User_Activity, THE Devto_Package SHALL start the Darkness_Overlay in the Stage.
3. THE Darkness_Overlay SHALL move from fully transparent to its final extent over a Creep_Duration defined as a constant in the package script, progressing from the viewport edges toward the viewport centre.
4. WHEN the Darkness_Overlay reaches its final extent, THE Devto_Package SHALL show the Ghost in the Stage through the three Jumpscare_Stages in the order lurking, reaching, jumpscare.
5. THE Devto_Package SHALL show the Ghost from the Jumpscare_Images through the Delivery_Mechanism with no remote asset, and SHALL show no Jumpscare_Stage out of order.
6. WHEN User_Activity occurs during any stage of the Idle_Sequence, THE Devto_Package SHALL cancel the Idle_Sequence, fade the Darkness_Overlay out, retreat the Ghost, and restart the idle timer.
7. WHEN User_Activity occurs before the Idle_Threshold, THE Devto_Package SHALL restart the idle timer.
8. THE Devto_Package SHALL treat scroll, click, pointer move, key press, and touch as User_Activity.
9. THE Devto_Package SHALL set the Darkness_Overlay and the Ghost to `pointer-events: none`, so that neither intercepts clicks, taps, or scrolling.
10. THE Devto_Package SHALL hide the Darkness_Overlay and the Ghost from assistive technology with `aria-hidden`.
11. THE Devto_Package SHALL NOT make the Darkness_Overlay or the Ghost focusable, and SHALL NOT move or trap keyboard focus.
12. WHILE the Darkness_Overlay is at its final extent, THE Darkness_Overlay SHALL reach an Overlay_Depth of 40 percent on each axis, SHALL have an opacity of at least 0.95 of a near-black colour (each RGB channel at most 16) at the viewport edge, and SHALL have an opacity of at most 0.15 at every point of the Readable_Centre.
13. THE Devto_Package SHALL keep every control reachable at every stage of the Idle_Sequence, so that a click, tap, scroll, or key press on a control reaches the control and ends the Idle_Sequence.
14. THE Devto_Package SHALL render the Idle_Sequence on every themed dev.to page path in the Logged_Out_State and in the Logged_In_State.
15. WHILE the tab is hidden, THE Devto_Package SHALL pause the idle timer and any running Idle_Sequence.
16. WHEN the tab becomes visible, THE Devto_Package SHALL reset the Idle_Sequence and restart the idle timer.
17. WHILE the Reduced_Motion_Preference is `reduce`, THE Devto_Package SHALL show the Darkness_Overlay through a non-animated state or a simple opacity transition, and SHALL show each Jumpscare_Stage in its final position and size through an opacity-only transition of at least 600 ms, with no translation, scaling, or shaking.
18. WHEN the Reduced_Motion_Preference changes while the Devto_Package is applied, THE Devto_Package SHALL use the new preference for the next Idle_Sequence.
19. THE Devto_Package SHALL bind every listener and observer of the Idle_Sequence to `context.signal`.
20. WHEN `context.signal` aborts, THE Devto_Package SHALL stop every timer and animation frame of the Idle_Sequence and remove the Darkness_Overlay and the Ghost from the Stage.
21. THE Devto_Package SHALL limit the Idle_Sequence to at most 3 flashes per second, where a flash is a change of the relative luminance of at least 10 percent over an area of at least 25 percent of the viewport.
22. WHILE the Darkness_Overlay is at any extent, THE Devto_Package SHALL keep page text inside the Readable_Centre at a contrast ratio of at least 4.5:1 against its background, measured with the Darkness_Overlay applied and without a Jumpscare_Stage covering that text.
23. THE Devto_Package SHALL keep each Jumpscare_Stage fully shown for at least the Stage_Hold of 1000 ms before the next Jumpscare_Stage starts, and SHALL change from one Jumpscare_Stage to the next through a fade of at least 300 ms.
24. THE Devto_Package SHALL make each Jumpscare_Image `aria-hidden`, `pointer-events: none`, not focusable, and free of text, alt text, and title text, and SHALL apply the same rules for overlap with controls as Requirements 10.9 and 10.13 apply to the Ghost.
25. WHEN User_Activity occurs while a Jumpscare_Stage is shown or fading, THE Devto_Package SHALL cancel the Idle_Sequence, remove the Jumpscare_Image from the Stage, and restart the idle timer, so that the next Idle_Sequence starts again at the lurking Jumpscare_Stage.

### Requirement 11: Script lifecycle and page safety

**User Story:** As a maintainer, I want the script to stay inside its boundaries, so that the theme never alters the page or leaks work after clearing.

#### Acceptance Criteria

1. THE Devto_Package SHALL define `startSite(context)` in its script and SHALL declare the script in `site.json`.
2. THE Devto_Package SHALL bind every listener and observer to the `context.signal` AbortSignal.
3. WHEN `context.signal` aborts, THE Devto_Package SHALL stop all timers and animation frames it created.
4. THE Devto_Package SHALL NOT call WebExtension APIs from its scripts.
5. THE Devto_Package SHALL NOT modify the source page DOM from its scripts except to read it.
6. WHILE the Reduced_Motion_Preference is `reduce`, THE Devto_Package SHALL show no CSS animation or transition effects that move, flash, or fade on their own, except the simple opacity transition allowed by Requirement 10.
7. THE Devto_Package SHALL limit any animation to at most 3 flashes per second.
8. WHILE the Reduced_Motion_Preference is `reduce`, THE Devto_Package SHALL render any scripted Ornaments as static.

### Requirement 12: Function and accessibility preserved

**User Story:** As a dev.to user, I want the site to keep working with the theme on, so that I can read, navigate, post, and change settings as before.

#### Acceptance Criteria

1. WHILE the Devto_Package is applied, THE dev.to page SHALL retain its layout structure, navigation links, forms, menus, and keyboard operation.
2. WHILE the Devto_Package is applied, THE dev.to page SHALL keep the header menus, notification dropdown, search box, reaction buttons, comment forms, and editor controls operable.
3. THE Devto_Package SHALL NOT use `display: none`, `visibility: hidden`, or `pointer-events: none` on any element that is interactive or that carries page content.
4. THE Devto_Package SHALL NOT change the text content of any element.
5. WHILE the Devto_Package is applied, THE article editor SHALL keep the text entry area, preview, and toolbar controls usable.
6. WHEN dev.to is viewed at a 375 px wide viewport and at a 1280 px wide viewport, THE Devto_Package SHALL cause no new horizontal scrolling, no overlapping controls, and no clipped text.
7. WHILE the Devto_Package is applied, THE dev.to page SHALL keep its print styles unchanged.
8. WHEN the page is printed, THE Devto_Package SHALL show no Stage content.

### Requirement 13: Clearing and replacement

**User Story:** As a user, I want to remove the theme completely or switch to another package, so that the page returns to normal.

#### Acceptance Criteria

1. WHEN the user selects "Clear page" in the Popup, THE Platform_Adapter SHALL remove the Devto_Package stylesheets with `scripting.removeCSS` using the same files and origin as the insert.
2. WHEN the user selects "Clear page" in the Popup, THE Spookify_Engine SHALL call `stop()` so that every Cobweb, the Darkness_Overlay, the Ghost, every listener, observer, timer, animation frame, and the Shadow DOM host element is removed.
3. WHEN the Devto_Package is cleared, THE dev.to page SHALL have the same DOM and the same computed styles on sampled elements as before application, including Post_Image elements.
4. WHEN the user applies another package while the Devto_Package is applied, THE Platform_Adapter SHALL clear the Devto_Package before the other package starts.
5. WHEN the user applies the Devto_Package while another package is applied, THE Platform_Adapter SHALL clear the other package before the Devto_Package starts.
6. IF the Devto_Package fails to start, THEN THE Spookify_Engine SHALL remove the styles that were inserted by the failed start.
7. WHEN the page fires `pagehide`, THE Spookify_Engine SHALL stop the Devto_Package.
8. WHEN the Devto_Package is cleared during an Idle_Sequence, THE Spookify_Engine SHALL remove the Darkness_Overlay, the Ghost, and every Jumpscare_Image without leaving any darkening or image residue on the page.

### Requirement 14: Client-side navigation and reapplication

**User Story:** As a dev.to user, I want the theme to stay in place as I move between pages, so that I do not have to reapply it for each click.

#### Acceptance Criteria

1. WHEN dev.to navigates between pages in the same document without a full page load, THE Devto_Package SHALL keep its styles applied to the new page content.
2. WHEN dev.to replaces the main content area during navigation, THE Devto_Package SHALL style the replacement content through its stylesheets.
3. WHEN dev.to navigates between pages in the same document without a full page load, THE Devto_Package SHALL keep the Cobwebs in place and keep the idle timer running, and SHALL treat the navigation as User_Activity.
4. WHERE scripts place Ornaments from anchor geometry, THE Devto_Package SHALL update Ornament positions when the anchor is resized, through `ResizeObserver` bound to `context.signal`.
5. WHEN a full page load occurs, THE `NOTES.md` file SHALL state that the package is removed and the user reapplies the package from the Popup, matching the architecture's lack of automatic application.

### Requirement 15: Cross-browser support

**User Story:** As a user of Chrome, Edge, or Firefox, I want the dev.to theme to work in my browser, so that I am not limited to one browser.

#### Acceptance Criteria

1. THE Devto_Package SHALL use only CSS and JavaScript features supported by the minimum versions of Chrome, Edge, and Firefox declared in the manifest targets.
2. WHEN the Build runs, THE Build SHALL emit the Devto_Package into `dist/chrome/`, `dist/edge/`, and `dist/firefox/`.
3. WHEN `npm run test:browsers` runs, THE Devto_Package fixture checks SHALL pass in Chromium, Edge, and Firefox where those browsers are available.
4. WHEN `npm run test:extension` runs, THE real extension load in Playwright Chromium SHALL apply and clear the Devto_Package without errors.
5. THE Devto_Package SHALL NOT require any new extension permission.
6. IF a browser or extension path is not exercised during verification, THEN THE `NOTES.md` file and the final report SHALL name it as unverified.
7. WHERE a CSS feature lacks support in any of the three browsers, THE Devto_Package SHALL use only a fallback that leaves the page readable.

### Requirement 16: Offline, local, and data-safe delivery

**User Story:** As a maintainer, I want the shipped package to be reviewable and safe, so that it behaves the same every time and leaks no user data.

#### Acceptance Criteria

1. THE Devto_Package SHALL make no network requests and call no AI model at runtime.
2. THE Devto_Package SHALL ship only reviewed CSS, JSON, and scripts, including the Jumpscare_Images embedded through the Delivery_Mechanism.
3. THE repository SHALL NOT contain Authenticated_HTML, session cookies, tokens, or user-identifying data from the Logged_In_State survey.
4. WHERE `fixtures/` contains DOM skeletons, THE fixtures SHALL contain only reduced markup with no user-specific text, usernames, emails, or tokens.
5. THE `fixtures/` folder SHALL NOT be included in `dist/` output.
6. THE repository SHALL NOT contain the reference screenshot or any photograph or text copied from it.

### Requirement 17: Verification and documentation

**User Story:** As a maintainer, I want clear evidence of what was checked, so that I know which claims about dev.to hold.

#### Acceptance Criteria

1. WHEN the Devto_Package is built, THE maintainer SHALL survey dev.to with the `inspect-page` skill in the Logged_Out_State and, when a session is available, in the Logged_In_State, before writing styles.
2. THE `NOTES.md` file SHALL record the surveyed URLs, the survey date, Design_Tokens found, stable hooks found, the Content-Security-Policy findings, navigation behaviour, Shadow DOM findings, and page states checked.
3. WHEN the Devto_Package is complete, THE maintainer SHALL run `npm run verify` and report the result.
4. WHEN the Devto_Package is complete, THE maintainer SHALL check the Devto_Package on the live site for each Covered_Page_Type that is reachable, with the Chrome DevTools MCP or an equivalent, and record the result in `NOTES.md`.
5. THE final report SHALL state which actual browsers and extension paths were exercised and which claims about the live site were checked or not checked.
6. IF a Covered_Page_Type or state could not be reached during the survey, THEN THE `NOTES.md` file SHALL list it as not checked and THE final report SHALL repeat that listing.
7. WHEN dev.to is in a state that cannot be reached, THE maintainer SHALL NOT describe the theming for that state as working.
8. WHERE the Devto_Package adds or changes an API, option, or support assumption, THE maintainer SHALL review the official documentation for that API, option, or assumption and record the result in `config/browser-apis.json` or `NOTES.md`.
9. THE `NOTES.md` file SHALL record that the Idle_Sequence was tested through the full path of the 5 second idle threshold, Darkness_Overlay creep, and the lurking, reaching, and jumpscare Jumpscare_Stages, with the browser and page state used.
10. THE `NOTES.md` file SHALL record that User_Activity reset was tested for each of scroll, click, pointer move, key press, and touch, at each of the idle wait, the creep, and each of the three Jumpscare_Stages.
11. THE `NOTES.md` file SHALL record that the Reduced_Motion_Preference behaviour of the Idle_Sequence, the Static_Filter, and the Cobwebs was tested.
12. THE `NOTES.md` file SHALL record that the Idle_Sequence, the Cobwebs, and the Static_Filter were tested in each of the Logged_Out_State and the Logged_In_State, and SHALL list any state not tested.
13. THE `NOTES.md` file SHALL record that tab-hidden pause, client-side navigation, and clearing during an Idle_Sequence were tested.
14. THE `NOTES.md` file SHALL record the check that the visible text of the page matched before and after application, as evidence for Requirement 9.
15. IF an Idle_Sequence, Cobweb, or Static_Filter test was not run in a browser, THEN THE `NOTES.md` file and the final report SHALL name it as unverified.
16. WHEN the Idle_Threshold changes from 10 seconds to 5 seconds, THE maintainer SHALL redo the earlier recorded timing verification of the Idle_Sequence at 5 seconds, covering the idle threshold, the Darkness_Overlay creep, each Jumpscare_Stage, and the restart of the idle timer after User_Activity, and SHALL replace the 10 second timing entries in `NOTES.md` with the new results and the browser and page state used.
17. THE `NOTES.md` file SHALL record the measured Overlay_Depth, the opacity at the viewport edge, the maximum opacity in the Readable_Centre, and the text contrast ratio in the Readable_Centre of the Darkness_Overlay at its final extent, with the browser and page state used.

### Requirement 18: Jumpscare images and their delivery

**User Story:** As a maintainer, I want the three jumpscare images to appear in order as the Ghost without breaking the build, the offline rule, or the permission list, so that the end screen is stronger and the package stays reviewable.

#### Acceptance Criteria

1. THE repository SHALL keep the three Jumpscare_Images as source art in `assets/devto/jumpscare/` and SHALL NOT place them inside `src/sites/devto/`.
2. THE Devto_Package SHALL NOT ship a binary file or declare `web_accessible_resources`, because the Build rejects undeclared files inside a package folder and does not support shipped binary assets.
3. THE Devto_Package SHALL deliver the Jumpscare_Images to the Stage through a Delivery_Mechanism that makes no network request, uses no remote URL, and uses no extension URL in CSS.
4. WHERE the Delivery_Mechanism uses `data:` URLs, THE maintainer SHALL verify on the live site that the dev.to Content-Security-Policy `img-src` permits `data:` URLs and SHALL record the result in `NOTES.md`.
5. IF the dev.to Content-Security-Policy blocks the Delivery_Mechanism, THEN THE Devto_Package SHALL show the inline SVG Ghost drawing in place of the Jumpscare_Images and raise no error.
6. THE Devto_Package SHALL keep the total encoded size of the three Jumpscare_Images in the Delivery_Mechanism at or below 700000 bytes, and THE `NOTES.md` file SHALL record the measured size.
7. THE Devto_Package SHALL keep the Jumpscare_Images out of the page DOM and out of the page's stylesheets, and SHALL create them only inside the Stage once the Idle_Sequence starts.
8. THE Delivery_Mechanism SHALL NOT add any extension permission, host permission, or `web_accessible_resources` entry, unless `config/permissions.json` explains the addition and `npm run verify` accepts it.
9. WHEN the Devto_Package is cleared or `context.signal` aborts, THE Spookify_Engine SHALL remove every Jumpscare_Image element and release every object URL or other resource that the Delivery_Mechanism created.
10. THE Devto_Package SHALL count each Jumpscare_Image element toward the cap of 40 Stage elements in Requirement 7, criterion 11.
11. THE Devto_Package SHALL place no text in the Stage for the Jumpscare_Images, and SHALL leave `src`, `alt`, and text content of every dev.to element unchanged.
