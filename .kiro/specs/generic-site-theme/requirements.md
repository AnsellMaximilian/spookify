# Requirements Document

## Introduction

This feature turns the placeholder generic package in `src/generic/` into a working fallback theme for any http or https page that has no site package. The theme must be safe on pages the project has never seen, so it is much simpler than the dev.to and Devpost packages. It has three parts:

1. A few non-structural CSS touches delivered with `scripting.insertCSS`.
2. Four animated cobwebs, one per viewport corner, drawn as inline SVG or CSS art in the Stage.
3. A scary Creature that often rises into view from one of the four viewport sides. If the user ignores the Creature, it gets darker and its eyes grow more intense. If the user lets the ignore time run out, the Darkness fills the screen, and the user must tap quickly and repeatedly to clear it.

The package ships no bitmap and no remote file. All art is inline SVG or CSS. The package calls no extension API, makes no network request, and adds nothing to the page outside the Spookify_Engine host element.

The Creature and the Darkness are interactive by design. This conflicts with the product principles "never cover controls" and "keep the page usable". The requirements below resolve the conflict this way:

- The Creature is a small, short-lived element at a viewport edge. It receives pointer input only on its drawn shape.
- The Darkness may block pointer input to the page while it is shown. In return, the Darkness is always escapable with the keyboard, and always removable from the Popup.
- Reduced-motion users get static, opacity-only versions of every effect and a more forgiving tap rule.
- The generic package has no `persist` option (architecture forbids it), so a full page load removes the theme, and the user reapplies it from the Popup.

## Glossary

- **Generic_Package**: The Spookify fallback package in `src/generic/`, made of `site.json`, CSS, and scripts. It has no `matches` and no `NOTES.md` requirement.
- **Spookify_Engine**: The page-side runtime in `src/core/runtime.js` that manages package lifecycle, the Stage, `state()`, and `stop()`.
- **Stage**: The Shadow DOM host and shadow root supplied by the Spookify_Engine, where scripted visuals are mounted.
- **Platform_Adapter**: `src/platform/extension.js`, the only code that calls WebExtension APIs.
- **Build**: The `scripts/build.mjs` process that discovers, validates, and emits packages into `dist/<browser>/`.
- **Popup**: The extension toolbar UI in `src/popup/`, used to apply and clear packages.
- **Resolver**: `src/core/resolve.js`, which maps a URL to a package.
- **Unknown_Page**: Any http or https page for which the Resolver finds no site package.
- **Page_Safe_CSS**: CSS limited to standard properties on `:root`, `::selection`, and similar non-structural targets, with no structural selectors and no generated class fragments.
- **Cobweb**: A decoration drawn as inline SVG or CSS art in the Stage, fixed to one corner of the viewport.
- **Creature**: The animated scary figure drawn as inline SVG or CSS art in the Stage. It shows the face, and optionally a short neck and upper chest.
- **Creature_Side**: One of the four viewport sides, bottom, left, top, or right, from which the Creature enters.
- **Appearance**: One cycle of the Creature, from the start of its entry to its removal.
- **Spawn_Interval**: The random wait between the end of one Appearance and the start of the next. It is between 8 and 20 seconds.
- **Ignore_Time**: The time elapsed since the Creature finished entering without the user tapping it.
- **Ignore_Limit**: The Ignore_Time at which the Darkness starts. It is 8 seconds.
- **Ignore_Progress**: Ignore_Time divided by Ignore_Limit, a value from 0 to 1.
- **Creature_Tap**: A pointer press (mouse, pen, or touch) that lands on the drawn shape of the Creature.
- **Darkness**: The full-viewport overlay in the Stage that is shown when Ignore_Time reaches Ignore_Limit.
- **Clear_Tap**: A pointer press that lands anywhere while the Darkness is shown and that counts toward clearing it.
- **Tap_Goal**: The number of consecutive Clear_Taps needed to clear the Darkness. It is 12.
- **Tap_Gap**: The maximum time allowed between two consecutive Clear_Taps. It is 600 ms. Under the Reduced_Motion_Preference it is 1500 ms.
- **Clear_Progress**: The count of consecutive Clear_Taps within the Tap_Gap, divided by the Tap_Goal, a value from 0 to 1.
- **Relapse**: The return of the Darkness to full extent after a Tap_Gap is exceeded.
- **Escape_Hatch**: The keyboard action, pressing the Escape key, that dismisses the Creature or the Darkness.
- **Reduced_Motion_Preference**: The `prefers-reduced-motion: reduce` media query result.
- **Invented_Content**: Any text, image, element, count, or label that the page did not render, or any rewrite of text that the page did render.
- **Flash**: A change of relative luminance of at least 10 percent over at least 25 percent of the viewport.

## Requirements

### Requirement 1: Package definition and discovery

**User Story:** As a Spookify user on a site without its own package, I want the generic theme to apply, so that every page can be spookified.

#### Acceptance Criteria

1. THE Generic_Package SHALL reside in `src/generic/` and declare in `site.json` a `name`, a `description` that no longer calls the package a placeholder, at least one stylesheet in `styles`, and at least one script in `scripts`.
2. THE Generic_Package SHALL NOT declare `matches`, `excludeMatches`, or `persist` in `site.json`.
3. WHEN the Resolver receives an http or https URL that matches no site package, THE Resolver SHALL select the Generic_Package.
4. WHEN the Resolver receives a URL that matches a site package, THE Resolver SHALL select the site package instead of the Generic_Package.
5. WHEN `npm run verify` runs, THE Build SHALL accept the Generic_Package without validation errors.
6. THE Generic_Package SHALL contain only `site.json`, declared `.css` and `.js` files, and optional `fixtures/`.
7. THE Generic_Package SHALL declare in `anchors` every selector used in its CSS and scripts, each with a tier, and SHALL declare a `note` for every `fragile` anchor.
8. THE Generic_Package SHALL NOT select elements by visible text.

### Requirement 2: Page-safe CSS touches

**User Story:** As a user on an arbitrary page, I want a light spooky tint that cannot break the page, so that the theme is safe on pages Spookify has never seen.

#### Acceptance Criteria

1. THE Generic_Package SHALL deliver its CSS through `scripting.insertCSS` as Page_Safe_CSS.
2. THE Generic_Package SHALL NOT use structural selectors, generated class fragments, `display: none`, `visibility: hidden`, `@import`, remote URLs, or extension URLs in its CSS.
3. THE Generic_Package SHALL NOT apply `filter`, `transform`, `opacity`, `mix-blend-mode`, or `backdrop-filter` to `:root`, `html`, or `body`, because those properties change stacking and containing blocks for fixed-position page content.
4. THE Generic_Package SHALL set at least `::selection` colours and `accent-color` through Page_Safe_CSS.
5. THE Generic_Package SHALL keep the `::selection` text and background colours at a contrast ratio of at least 4.5:1.
6. THE Generic_Package SHALL NOT change the text content, size, position, or layout of any page element.
7. WHEN the page adds content after the theme is applied, THE Generic_Package SHALL style the new content through its stylesheet without script intervention.
8. WHEN the Generic_Package is cleared, THE Platform_Adapter SHALL remove the stylesheet with `scripting.removeCSS` using the same files and origin as the insert.

### Requirement 3: Cobwebs

**User Story:** As a user who wants a spooky feel, I want animated cobwebs in the viewport corners, so that any page feels aged.

#### Acceptance Criteria

1. WHEN the Generic_Package starts, THE Generic_Package SHALL place one Cobweb in the Stage at each of the four viewport corners, fixed to the viewport.
2. THE Generic_Package SHALL draw each Cobweb as inline SVG or CSS art with no bitmap, remote asset, or `data:` image.
3. THE Generic_Package SHALL limit each Cobweb to at most 20 percent of the viewport width and at most 20 percent of the viewport height.
4. THE Generic_Package SHALL animate each Cobweb with a slow sway that stays within 3 degrees of rotation and 2 percent of the Cobweb size in translation.
5. THE Generic_Package SHALL set Cobwebs to `pointer-events: none`.
6. THE Generic_Package SHALL hide Cobwebs from assistive technology with `aria-hidden`.
7. THE Generic_Package SHALL layer Cobwebs beneath the Creature and the Darkness.
8. WHEN the viewport is resized, THE Generic_Package SHALL keep each Cobweb attached to its corner.
9. WHILE the Reduced_Motion_Preference is `reduce`, THE Generic_Package SHALL render Cobwebs without animation.
10. WHILE the viewport is narrower than 480 px, THE Generic_Package SHALL scale each Cobweb so that it covers at most 20 percent of the viewport width.

### Requirement 4: Creature appearance and entry

**User Story:** As a user browsing a page, I want a scary creature to rise into view often from a random side, so that the page feels haunted.

#### Acceptance Criteria

1. THE Generic_Package SHALL draw the Creature as inline SVG or CSS art, showing the face and at most a short neck and upper chest, with two or more eyes, with no bitmap, remote asset, or `data:` image.
2. WHEN the Generic_Package starts, THE Generic_Package SHALL wait a Spawn_Interval and then start an Appearance.
3. WHEN an Appearance ends, THE Generic_Package SHALL wait a new Spawn_Interval and then start the next Appearance.
4. WHEN an Appearance starts, THE Generic_Package SHALL choose one Creature_Side at random from bottom, left, top, and right, and SHALL slide the Creature in from that side so that only the face and at most a short neck and upper chest are visible inside the viewport.
5. THE Generic_Package SHALL orient the Creature so that its head points toward the viewport centre from the chosen Creature_Side.
6. THE Generic_Package SHALL size the Creature to at most 30 percent of the viewport width and at most 30 percent of the viewport height.
7. THE Generic_Package SHALL hold the Creature fully inside the viewport edge band, so that no part of the Creature enters the middle 40 percent of the viewport on the axis perpendicular to its Creature_Side.
8. WHILE a Creature is shown, THE Generic_Package SHALL NOT start a second Creature.
9. WHILE the tab is hidden, THE Generic_Package SHALL pause the Spawn_Interval, the Ignore_Time, and any running Darkness.
10. WHEN the tab becomes visible, THE Generic_Package SHALL end any running Appearance and Darkness, and SHALL start a new Spawn_Interval.
11. WHILE the Reduced_Motion_Preference is `reduce`, THE Generic_Package SHALL show the Creature in its final position through an opacity-only transition of at least 600 ms, with no translation, scaling, or shaking.
12. THE Generic_Package SHALL hide the Creature from assistive technology with `aria-hidden` and SHALL make the Creature not focusable.

### Requirement 5: Creature escalation while ignored

**User Story:** As a user who ignores the creature, I want it to get more menacing over time, so that I feel pressure to deal with it.

#### Acceptance Criteria

1. WHEN the Creature finishes entering, THE Generic_Package SHALL start measuring Ignore_Time.
2. WHILE the Creature is shown and untapped, THE Generic_Package SHALL animate the eyes with an intensity that increases monotonically with Ignore_Progress, where intensity is the eye glow brightness and the eye movement rate.
3. WHEN Ignore_Progress is 0, THE Generic_Package SHALL render the eyes at a base intensity that is calm, with eye movement at most 1 cycle per second.
4. WHEN Ignore_Progress is 1, THE Generic_Package SHALL render the eyes at their maximum intensity, with eye movement at most 3 cycles per second.
5. WHILE the Creature is shown and untapped, THE Generic_Package SHALL darken the Creature body colour so that its luminance decreases monotonically with Ignore_Progress, from a visible grey-violet at 0 to near-black at 1.
6. THE Generic_Package SHALL keep the eye colour at a contrast ratio of at least 3:1 against the Creature body colour at every Ignore_Progress.
7. THE Generic_Package SHALL limit the escalation to at most 3 Flashes per second.
8. WHILE the Reduced_Motion_Preference is `reduce`, THE Generic_Package SHALL express escalation only through static changes of eye brightness and body darkness in steps, with no eye movement, flicker, or shaking.

### Requirement 6: Tapping the Creature

**User Story:** As a user, I want to dismiss the creature by tapping it, so that I can avoid the darkness.

#### Acceptance Criteria

1. WHEN a Creature_Tap occurs before Ignore_Time reaches Ignore_Limit, THE Generic_Package SHALL retreat the Creature toward its Creature_Side, remove it from the Stage, and end the Appearance.
2. THE Generic_Package SHALL make the Creature receive pointer events only on its drawn shape, and SHALL make the rest of the Stage, including the empty area around the Creature, ignore pointer events.
3. WHEN a pointer press lands on the page outside the drawn shape of the Creature, THE Generic_Package SHALL deliver the event to the page unchanged.
4. THE Generic_Package SHALL NOT call `preventDefault`, `stopPropagation`, or `stopImmediatePropagation` on events that did not land on the Creature.
5. WHEN a Creature_Tap occurs, THE Generic_Package SHALL treat the event as handled by the Creature and SHALL NOT let it activate a page control beneath the Creature.
6. THE Generic_Package SHALL make the touch target of the Creature at least 44 CSS px by 44 CSS px.
7. IF the drawn shape of the Creature overlaps an interactive page control, THEN THE Generic_Package SHALL keep the overlapped area at most the Creature shape itself, so that the control stays reachable through the Escape_Hatch, through scrolling the control out from under the Creature, or by waiting for the Appearance to end.
8. WHILE the Creature is shown, THE Generic_Package SHALL keep page scrolling, keyboard input, and focus unchanged.

### Requirement 7: Darkness fills the screen

**User Story:** As a user who ignored the creature, I want the screen to go dark, so that ignoring it has a consequence.

#### Acceptance Criteria

1. WHEN Ignore_Time reaches Ignore_Limit with no Creature_Tap, THE Generic_Package SHALL start the Darkness.
2. THE Generic_Package SHALL fill the Darkness from the Creature and the viewport edges until it covers the full viewport, over at least 800 ms, with a near-black colour (each RGB channel at most 16) and a final opacity of at least 0.95.
3. THE Generic_Package SHALL draw the Darkness as CSS or inline SVG with no bitmap and no text.
4. WHILE the Darkness is shown, THE Generic_Package SHALL keep the Creature visible above the Darkness at its darkest and most intense state.
5. WHILE the Darkness is shown, THE Generic_Package SHALL capture pointer presses on the whole viewport as Clear_Taps and SHALL NOT deliver those presses to the page.
6. WHILE the Darkness is shown, THE Generic_Package SHALL leave keyboard input, focus, and scrolling to the page, except for the Escape_Hatch.
7. WHILE the Darkness is shown, THE Generic_Package SHALL hide the Darkness from assistive technology with `aria-hidden` and SHALL make the Darkness not focusable.
8. THE Generic_Package SHALL limit the Darkness fill to at most 3 Flashes per second.
9. WHILE the Reduced_Motion_Preference is `reduce`, THE Generic_Package SHALL show the Darkness through a single opacity transition of at least 600 ms, with no movement.
10. IF the Darkness is shown for 60 seconds without being cleared, THEN THE Generic_Package SHALL dismiss the Darkness and the Creature, and SHALL start a new Spawn_Interval.

### Requirement 8: Clearing the Darkness by rapid tapping

**User Story:** As a user in the darkness, I want to tap quickly to push it back, so that I can win the page back through effort.

#### Acceptance Criteria

1. WHILE the Darkness is shown, WHEN a Clear_Tap occurs, THE Generic_Package SHALL increase the count of consecutive Clear_Taps by 1.
2. WHEN a Clear_Tap occurs, THE Generic_Package SHALL lighten the Darkness outward from the viewport centre so that the cleared area grows from the centre, and the cleared radius SHALL increase monotonically with Clear_Progress.
3. WHEN a Clear_Tap occurs more than the Tap_Gap after the previous Clear_Tap, THE Generic_Package SHALL start the count again at 1.
4. WHEN the Tap_Gap passes after a Clear_Tap with no further Clear_Tap and the count is below the Tap_Goal, THE Generic_Package SHALL cause a Relapse, restoring the Darkness to full extent and the count to 0 through a transition of at least 400 ms.
5. WHEN the count reaches the Tap_Goal, THE Generic_Package SHALL fade the Darkness out, retreat the Creature, remove both from the Stage, and end the Appearance.
6. THE Generic_Package SHALL accept an unlimited number of Relapses and SHALL NOT penalise the user beyond the Relapse.
7. THE Generic_Package SHALL accept mouse, pen, and touch presses as Clear_Taps and SHALL count each press once.
8. THE Generic_Package SHALL show the lightening through a gradient that stays near-black at the viewport edge until the count reaches the Tap_Goal.
9. WHILE the Reduced_Motion_Preference is `reduce`, THE Generic_Package SHALL use a Tap_Gap of 1500 ms and SHALL show Clear_Progress through stepped opacity changes of the Darkness, with no movement.

### Requirement 9: Escape hatches and page usability

**User Story:** As a user who does not want or cannot perform the tap challenge, I want a way out, so that the page stays usable.

#### Acceptance Criteria

1. WHEN the Escape key is pressed while a Creature or the Darkness is shown, THE Generic_Package SHALL dismiss the Creature and the Darkness, end the Appearance, and start a new Spawn_Interval.
2. WHEN the Escape key is pressed, THE Generic_Package SHALL NOT call `preventDefault` or `stopPropagation` on the event, so that the page also receives it.
3. WHEN the user selects "Clear page" in the Popup while a Creature or the Darkness is shown, THE Spookify_Engine SHALL remove the Creature, the Darkness, and the Cobwebs with the rest of the Stage.
4. WHEN the user selects "Clear page" in the Popup, THE Platform_Adapter SHALL perform the clearing even though the Darkness captures pointer presses on the page.
5. THE Generic_Package SHALL NOT add focusable elements, tab stops, or new keyboard traps to the page or the Stage.
6. THE Generic_Package SHALL NOT trap or move keyboard focus while the Darkness is shown.
7. WHILE the Darkness is shown, THE Generic_Package SHALL NOT call `preventDefault` on key, wheel, or scroll events.
8. THE Generic_Package SHALL document in its `site.json` description or a code comment the Escape_Hatch and the Popup clear route, so that a maintainer can find them.
9. THE Generic_Package SHALL NOT start a Darkness while the page is in a state where the browser reports the page is printing.
10. WHEN the page is printed, THE Generic_Package SHALL show no Stage content.

### Requirement 10: Lifecycle, clearing, and exact restoration

**User Story:** As a user, I want the theme to clear completely and to be replaceable, so that the page returns to normal.

#### Acceptance Criteria

1. THE Generic_Package SHALL define `startSite(context)` in a declared script and SHALL use only `context.stage`, `context.signal`, `context.reducedMotion`, and `context.addStyles`.
2. THE Generic_Package SHALL bind every listener and observer to `context.signal`.
3. WHEN `context.signal` aborts, THE Generic_Package SHALL stop every timer and animation frame, and remove every Cobweb, the Creature, and the Darkness from the Stage.
4. WHEN the user selects "Clear page" in the Popup, THE Spookify_Engine SHALL call `stop()` so that the Shadow DOM host element, every listener, every observer, and every timer are removed.
5. WHEN the Generic_Package is cleared, THE page SHALL have the same DOM and the same computed styles on sampled elements as before application.
6. WHEN the user applies another package while the Generic_Package is applied, THE Platform_Adapter SHALL clear the Generic_Package before the other package starts.
7. WHEN the user applies the Generic_Package while another package is applied, THE Platform_Adapter SHALL clear the other package before the Generic_Package starts.
8. IF the Generic_Package fails to start, THEN THE Spookify_Engine SHALL remove the styles that the failed start inserted.
9. WHEN the page fires `pagehide`, THE Spookify_Engine SHALL stop the Generic_Package.
10. WHEN the Generic_Package is cleared during a Creature Appearance or during the Darkness, THE Spookify_Engine SHALL leave no darkening, overlay, or Creature residue on the page.
11. WHEN a full page load occurs, THE Generic_Package SHALL be removed, and THE Popup SHALL let the user reapply it, matching the architecture's lack of automatic application for the generic package.
12. WHEN the page navigates in the same document without a full page load, THE Generic_Package SHALL keep its Cobwebs and its Spawn_Interval running.

### Requirement 11: No invented content and decoration limits

**User Story:** As a maintainer, I want the generic theme to follow the product rules, so that it stays reviewable and safe.

#### Acceptance Criteria

1. THE Generic_Package SHALL NOT add Invented_Content to the page.
2. THE Generic_Package SHALL NOT add elements to the page DOM outside the Spookify_Engine host element.
3. THE Generic_Package SHALL NOT place text of any kind in the Stage.
4. THE Generic_Package SHALL NOT modify the source page DOM from its scripts except to read it.
5. THE Generic_Package SHALL cap the total number of Stage elements it creates at 40.
6. THE Generic_Package SHALL draw every decoration as inline SVG or CSS art, with no bitmap, no remote file, and no `data:` image.
7. THE Generic_Package SHALL set every Stage element to `pointer-events: none`, except the drawn shape of the Creature while it is shown and the Darkness capture layer while the Darkness is shown.
8. WHEN the Generic_Package is applied, THE visible text of the page SHALL match the visible text of the page before application.
9. THE Generic_Package SHALL NOT sample page DOM nodes.

### Requirement 12: Motion, readability, and safety

**User Story:** As a user with motion or light sensitivity, I want the effects to stay within safe limits, so that the theme does not hurt.

#### Acceptance Criteria

1. THE Generic_Package SHALL limit every animation to at most 3 Flashes per second.
2. WHILE the Reduced_Motion_Preference is `reduce`, THE Generic_Package SHALL run no animation that moves, scales, shakes, or flickers, and SHALL use only static states and opacity transitions of at least 600 ms.
3. WHEN the Reduced_Motion_Preference changes while the Generic_Package is applied, THE Generic_Package SHALL use the new preference for the next Appearance and the next Darkness.
4. WHILE no Creature or Darkness is shown, THE Generic_Package SHALL leave page text at its original contrast ratio.
5. WHILE a Creature is shown, THE Generic_Package SHALL cover at most 9 percent of the viewport area with the Creature.
6. THE Generic_Package SHALL keep the Creature and the Cobwebs out of the page's text contrast by limiting their combined viewport area to at most 20 percent while the Creature is shown.
7. WHILE the Darkness is shown, THE Generic_Package SHALL accept that page text is obscured, and SHALL clear the obscuring within 60 seconds through Requirement 7, criterion 10.

### Requirement 13: Cross-browser support and permissions

**User Story:** As a user of Chrome, Edge, or Firefox, I want the generic theme to work in my browser, so that I am not limited to one browser.

#### Acceptance Criteria

1. THE Generic_Package SHALL use only CSS and JavaScript features supported by the minimum versions of Chrome, Edge, and Firefox declared in the manifest targets.
2. WHEN the Build runs, THE Build SHALL emit the Generic_Package into `dist/chrome/`, `dist/edge/`, and `dist/firefox/`.
3. THE Generic_Package SHALL NOT require any new extension permission, host permission, or `web_accessible_resources` entry.
4. THE Generic_Package SHALL use pointer events that work for mouse, pen, and touch in all three browsers.
5. WHEN `npm run test:browsers` runs, THE fixture checks for the Generic_Package SHALL pass in Chromium, Edge, and Firefox where those browsers are available.
6. WHEN `npm run test:extension` runs, THE real extension load in Playwright Chromium SHALL apply and clear the Generic_Package without errors.
7. WHERE a browser path is not exercised during verification, THE final report SHALL name it as unverified.
8. THE Generic_Package SHALL make no network request and call no AI model at runtime.

### Requirement 14: Testability of timing and randomness

**User Story:** As a maintainer, I want the timing rules to be checkable, so that the Creature and Darkness behave the same way every time they are tested.

#### Acceptance Criteria

1. THE Generic_Package SHALL define Spawn_Interval bounds, Ignore_Limit, Tap_Goal, Tap_Gap, the reduced-motion Tap_Gap, and the Darkness time limit as named constants in its script.
2. THE Generic_Package SHALL keep the rules that decide the Creature_Side, Ignore_Progress, escalation values, tap counting, Relapse, and Darkness dismissal in pure functions that take time and random values as arguments.
3. FOR ALL sequences of Clear_Tap timestamps, THE tap-counting function SHALL return a cleared state if and only if the sequence contains at least Tap_Goal consecutive Clear_Taps with each gap at most the Tap_Gap.
4. FOR ALL Ignore_Progress values from 0 to 1, THE escalation function SHALL return eye intensity that does not decrease and body luminance that does not increase as Ignore_Progress increases.
5. FOR ALL random inputs, THE Creature_Side function SHALL return one of bottom, left, top, or right, and over a large sample SHALL return each side at least once.
6. FOR ALL random inputs, THE Spawn_Interval function SHALL return a value between 8 and 20 seconds.
7. THE Generic_Package SHALL accept an injected clock and random source in tests, and SHALL use `Math.random` and `performance.now` only as defaults.

### Requirement 15: Verification and documentation

**User Story:** As a maintainer, I want clear evidence of what was checked, so that I know which claims about the generic theme hold.

#### Acceptance Criteria

1. WHEN the Generic_Package is complete, THE maintainer SHALL run `npm run verify` and report the result.
2. THE maintainer SHALL test the Generic_Package on at least five real Unknown_Pages of different kinds, such as a text article, a web app with fixed headers, a page with an iframe, a page with a strict Content-Security-Policy, and a page with a dark colour mode, and SHALL record the page, browser, and result for each.
3. THE maintainer SHALL record that Creature entry from each of the four Creature_Sides was tested.
4. THE maintainer SHALL record that escalation, Creature_Tap before Ignore_Limit, Darkness start, Clear_Tap clearing, Relapse, the Escape_Hatch, the 60-second dismissal, and Popup clearing during the Darkness were tested.
5. THE maintainer SHALL record that Reduced_Motion_Preference behaviour was tested for the Cobwebs, the Creature, and the Darkness.
6. THE maintainer SHALL record that the visible text of tested pages matched before and after application.
7. THE maintainer SHALL record that tab-hidden pause, client-side navigation, and clearing during the Darkness were tested.
8. WHERE the Generic_Package adds or changes an API, option, or support assumption, THE maintainer SHALL review the official documentation for it and record the result in `config/browser-apis.json` or in the final report.
9. THE final report SHALL state which actual browsers and extension paths were exercised, and which claims about live pages were checked or not checked.
10. THE `docs/architecture.md` section "The generic package" SHALL be updated to describe the delivered behaviour, and SHALL NOT describe unbuilt behaviour as working.
