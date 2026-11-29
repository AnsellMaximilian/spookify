# Requirements Document

## Introduction

This feature themes the Devpost page of a single hackathon (a Hackathon_Page) and turns it into an exorcism game. It continues the demon mortuary of the Devpost home page theme (`.kiro/specs/devpost-site-theme`, `src/sites/devpost/`): the coffin from the home page has been opened, and the demon lies in the page's top banner.

The body text of the page is scrambled with a bundled font, so it is visually illegible. A Demon_Kind is chosen at random for each Visit. The player banishes the demon by clicking Ritual_Paragraphs, which are real `<p>` elements marked by a Symbol, in a Ritual_Sequence. The Demon_Kind, the hackathon's first tag and the Symbols together decide which paragraphs to click and in which order. A Mistake wakes the demon one stage further. The third Mistake ends the Visit on a death screen. A correct Ritual restores the readable text.

The Bestiary from the home page is brought to this page and extended with the rules a player needs to work the puzzle out.

Nothing in this document describes working behaviour. Every statement is a requirement for work that has not been built. Facts about the live site (hosts, tab URLs, hooks, tag locations) are assumptions until the survey task records them in `NOTES.md`. See "Open Questions and Assumptions" at the end.

Project constraints that apply to every requirement: the page is read-only to the package (decoration is CSS on real elements or lives in the Shadow DOM stage), packages never call extension APIs, nothing touches the network, clearing restores the page exactly, `prefers-reduced-motion` is respected, text stays readable where readability is intended, and Chrome, Edge and Firefox are all in scope.

## Glossary

- **Spookify_Engine**: The page-side runtime in `src/core/runtime.js`. It supplies the Shadow DOM stage, the lifetime abort signal and `addStyles`.
- **Hackathon_Package**: The new site package for Hackathon_Pages, at `src/sites/devpost-hackathon/`.
- **Home_Package**: The existing Devpost home page package at `src/sites/devpost/`.
- **Hackathon_Page**: A page of one hackathon on its own Devpost host (for example a `<slug>.devpost.com` host), including all of its tab pages.
- **Content_Tab**: One of the Overview, Resources and Rules tab pages of a Hackathon_Page.
- **Tab_Navigation**: The page's own control for moving between the tabs of a Hackathon_Page.
- **Top_Banner**: The banner region at the top of a Hackathon_Page that shows the hackathon's hero image or title area.
- **Demon_Kind**: One of three demons: Horned_Widow, Pale_Hollow, Wrapped_Brute (as in the Home_Package Bestiary).
- **Demon_Stage**: The demon's wakefulness, numbered 1 to 3. Stage 1 shows the closed-eyes image, Stage 2 the half-open-eyes image and Stage 3 the next image in the sequence (fully open eyes).
- **Stage_Image_Set**: The three images (one per Demon_Stage) for one Demon_Kind, taken from `assets/devpost/`.
- **Visit**: The period during which one Hackathon_Page has a Spookify theme applied and the player has not cleared it, banished the demon, or been told to start again. A Visit spans all Content_Tab page loads of that hackathon.
- **Visit_State**: The data that describes a Visit: Demon_Kind, seed, Demon_Stage, Ritual progress, Mistake count and outcome.
- **Scramble_Font**: A bundled font, delivered as a `data:` URL in the package CSS, whose glyphs for Latin letters, digits and common punctuation are illegible shapes.
- **Scrambled_Region**: The part of a Hackathon_Page whose text is drawn with the Scramble_Font.
- **Symbol**: One of three circular SVG marks, each with a distinct central pattern and a distinct blood-red treatment: Symbol_Kind A, B and C.
- **Ritual_Paragraph**: A `<p>` element inside a Scrambled_Region on a Content_Tab that carries a Symbol at the start of its text.
- **First_Tag**: The first tag in document order of the tag list that the Hackathon_Page shows for the hackathon.
- **Tag_Table**: The package's fixed mapping from a normalised First_Tag to a Ritual_Sequence, covering the tags observed in the survey.
- **Ritual_Sequence**: An ordered list of exactly three Symbol_Kinds that the player must click, in order.
- **Method_Rule**: The rule specific to a Demon_Kind that decides which Ritual_Paragraph satisfies a step of the Ritual_Sequence, including which Content_Tab it may be in.
- **Mistake**: A click on a Ritual_Paragraph that does not satisfy the current step.
- **Exorcism**: The successful completion of the Ritual_Sequence.
- **Death_Screen**: The full-viewport overlay shown after the third Mistake.
- **Bestiary**: The Stage-mounted button and book-style dialog from the Home_Package, extended for this feature.
- **Stage**: The Shadow DOM stage that Spookify_Engine provides to the package.
- **Reduced_Motion**: The state in which the user's `prefers-reduced-motion` preference is `reduce`.
- **Help_Button**: The Help Scout Beacon launcher, if present on the page.
- **Survey**: The recorded inspection of live Hackathon_Pages, required by the `inspect-page` skill, written to `NOTES.md`.

## Requirements

### Requirement 1: Package scope and structure

**User Story:** As a maintainer, I want a separate, declared package for Hackathon_Pages, so that the home page theme and the detail page theme can change independently and the build can validate both.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL reside in `src/sites/devpost-hackathon/` with a `site.json`, CSS, scripts that define `startSite(context)`, `NOTES.md` and `fixtures/`.
2. THE Hackathon_Package SHALL declare in `site.json` a `matches` list that covers hackathon hosts on `devpost.com` subdomains.
3. THE Hackathon_Package SHALL declare in `excludeMatches` the apex host `devpost.com` and every non-hackathon subdomain recorded in the Survey.
4. WHEN a URL on the apex host `devpost.com` is resolved, THE resolver SHALL choose the Home_Package or the generic package and SHALL NOT choose the Hackathon_Package.
5. THE Hackathon_Package SHALL declare every selector it uses in `anchors` with a tier, a `min` value taken from the Survey, and a `note` for each `fragile` anchor.
6. THE Hackathon_Package SHALL use no visible text as a hook for any page element.
7. WHEN the page contains none of the anchors that identify a Hackathon_Page, THE Hackathon_Package SHALL add no decoration and start no ritual.
8. THE Hackathon_Package SHALL make no call to any WebExtension API and no network request.
9. THE Hackathon_Package SHALL pass the build's package, permission and API checks without adding any permission to `config/permissions.json`.

### Requirement 2: Survey before writing

**User Story:** As a maintainer, I want the real Hackathon_Page structure recorded first, so that hooks and assumptions come from the live page rather than guesses.

#### Acceptance Criteria

1. THE Survey SHALL record, for at least one live Hackathon_Page logged out, the hosts and URL paths of the Overview, Resources and Rules tabs and whether moving between them is a full page load or an in-page change.
2. THE Survey SHALL record the Top_Banner hook with its tier, how its background is set (stylesheet or inline `style`), and its size at 1280 px and 375 px widths.
3. THE Survey SHALL record the hook for the First_Tag, the number of tags on at least three hackathons, and one hackathon that has no tags.
4. THE Survey SHALL record the paragraph structure of each Content_Tab, including the count of `<p>` elements in the content region and any tab with none.
5. THE Survey SHALL record the `Content-Security-Policy` of the Hackathon_Page, specifically `font-src` and `img-src`.
6. THE Survey SHALL record the Tab_Navigation, menus and dropdowns, their hooks and their measured contrast.
7. THE Survey SHALL record whether the Help_Button, shadow roots, iframes and client-side navigation are present.
8. THE Survey SHALL record the list of tags shown on the Home_Package's home page and any tags observed on Hackathon_Pages.
9. THE Survey SHALL store no authenticated HTML and no `data-*` values copied from live pages.
10. IF the Survey shows that an assumption in this document is false, THEN the maintainer SHALL update this document before the dependent task starts.

### Requirement 3: Visual continuity with the home page

**User Story:** As a visitor, I want the hackathon page to look like part of the same demon mortuary as the home page, so that opening the coffin feels like a continuation.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL restyle the existing page surfaces (page background, panels, cards, buttons, form fields, tabs, footer) with the enamel, steel, paper and ribbed-metal materials that the Home_Package uses.
2. THE Hackathon_Package SHALL keep the original layout, element order, navigation, form input and accessibility roles of the page.
3. THE Hackathon_Package SHALL deliver its styling through `scripting.insertCSS` stylesheets, and SHALL use scripts only for behaviour that CSS cannot provide.
4. THE Hackathon_Package SHALL use no `@import`, no remote URL and no extension URL in CSS.
5. WHERE the Survey shows that a page rule with `!important` or an inline style would override a theme rule, THE Hackathon_Package SHALL use `styleOrigin: "user"` for the affected rules and SHALL explain the reason in `NOTES.md`.
6. THE Hackathon_Package SHALL hide ornaments in `@media print`.
7. IF a shared material file is copied from the Home_Package, THEN the build SHALL check the copy for freshness against its source.

### Requirement 4: Contrast of menus, dropdowns and controls

**User Story:** As a visitor, I want menus, dropdowns and controls to stay readable on the dark theme, so that I can navigate the page.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL render the text of the top bar, Tab_Navigation, menus, dropdown panels, dropdown items, tooltips, form fields, placeholders, buttons and footer links at a contrast ratio of at least 4.5:1 against the surface behind the text.
2. THE Hackathon_Package SHALL render control borders, focus indicators, selected-state indicators and icons that convey meaning at a contrast ratio of at least 3:1 against adjacent colours.
3. WHEN a menu or dropdown is open, THE Hackathon_Package SHALL give its panel an opaque background that separates the panel from the page behind it.
4. WHEN a control receives keyboard focus, THE Hackathon_Package SHALL show a visible focus indicator.
5. THE Hackathon_Package SHALL keep the text of the Tab_Navigation outside the Scrambled_Region so that the player can read the tab labels.
6. THE Hackathon_Package SHALL record the measured contrast ratios of the menu, dropdown and Tab_Navigation states in `NOTES.md`.
7. IF a state of a menu or dropdown cannot be reached during verification, THEN `NOTES.md` SHALL list that state as not verified.

### Requirement 5: Scrambled text with a bundled font

**User Story:** As a visitor, I want the page text to look scrambled and illegible without the page content being changed, so that the puzzle is atmospheric and the page is restored exactly when the theme is cleared.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL scramble text by applying the Scramble_Font to the Scrambled_Region through CSS, and SHALL leave every text node of the page unchanged.
2. THE Scramble_Font SHALL be embedded in the package as a `data:` URL, be licensed under the SIL Open Font License or a compatible licence, and have its licence file and source recorded under `assets/devpost/fonts/`.
3. THE Scramble_Font SHALL render each of A to Z, a to z, 0 to 9 and the common punctuation of English text as a glyph that is not recognisable as the corresponding Latin character.
4. THE Scramble_Font SHALL give space characters the same advance width as the page's normal font, within a tolerance recorded in `NOTES.md`, so that line breaks stay close to the original.
5. IF the Survey shows that the page's CSP blocks the `data:` font, THEN the Hackathon_Package SHALL use an alternative delivery that the CSP permits and SHALL record the reason in `NOTES.md`.
6. THE Scrambled_Region SHALL include the body content of each Hackathon_Page tab and SHALL exclude the top bar, Tab_Navigation, menus and dropdowns, form fields, the Help_Button, the Bestiary and the Death_Screen.
7. WHILE a Visit has not ended in Exorcism, THE Hackathon_Package SHALL keep the Scrambled_Region scrambled.
8. WHEN the Exorcism succeeds, THE Hackathon_Package SHALL restore the page's original fonts in the Scrambled_Region.
9. WHEN the theme is cleared, THE Hackathon_Package SHALL leave no Scramble_Font rule in the page.
10. THE Hackathon_Package SHALL keep the original text available to assistive technology and to text selection, because the font changes only how the text is drawn.
11. IF the page text contains characters that the Scramble_Font does not cover, THEN THE Hackathon_Package SHALL leave those characters in the page's normal font.
12. THE Hackathon_Package SHALL leave the content of the Scrambled_Region readable to assistive technology through the original text nodes and SHALL list the visual-only scramble as a known gap in `NOTES.md`.

### Requirement 6: Symbols

**User Story:** As a player, I want each ritual paragraph marked with a recognisable symbol, so that I can tell which paragraphs matter.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL define exactly three Symbol_Kinds as inline SVG, each drawn as a circle with a central pattern that differs in shape from the other two.
2. THE Hackathon_Package SHALL give each Symbol_Kind a distinct blood-red treatment (for example fresh, dried and black-red) and a distinct ring style, so that the three kinds differ in shape and not in colour alone.
3. THE Hackathon_Package SHALL render each Symbol at least 24 px wide and tall, and at a contrast ratio of at least 3:1 against the paragraph's surface.
4. THE Hackathon_Package SHALL draw each Symbol as generated content at the start of a real `<p>` element (`::before`), and SHALL add no element, attribute or class to the page.
5. THE Hackathon_Package SHALL give each Symbol an empty text alternative so that assistive technology does not announce it.
6. THE Hackathon_Package SHALL render the same Symbol_Kind identically across page loads, tabs and browsers.
7. THE Hackathon_Package SHALL cap the number of Symbols on one page at 60 and sample the DOM at most 200 elements per scan.
8. WHEN a Symbol is clicked correctly, THE Hackathon_Package SHALL change that Symbol's appearance to a confirmed state that remains distinguishable without colour.
9. WHEN the Exorcism succeeds or the theme is cleared, THE Hackathon_Package SHALL remove every Symbol.

### Requirement 7: Demon assignment per Visit

**User Story:** As a player, I want a different demon each time I start, so that the puzzle can be replayed.

#### Acceptance Criteria

1. WHEN a Visit starts, THE Hackathon_Package SHALL choose one Demon_Kind at random from the three kinds with equal probability and SHALL record it in the Visit_State.
2. WHILE a Visit is in progress, THE Hackathon_Package SHALL use the same Demon_Kind on every Content_Tab page load of that hackathon.
3. WHEN a Visit starts, THE Hackathon_Package SHALL draw a seed from a browser random source and SHALL record it in the Visit_State.
4. FOR ALL Visit_State values, the same seed and the same page content SHALL produce the same Symbol placement on every page load.
5. WHEN the player starts a new Visit after clearing, after Exorcism or after the Death_Screen, THE Hackathon_Package SHALL choose the Demon_Kind and the seed again.

### Requirement 8: Top banner demon

**User Story:** As a player, I want the top banner replaced by the demon's body, so that the opened coffin from the home page continues here.

#### Acceptance Criteria

1. WHEN a Visit starts, THE Hackathon_Package SHALL show the Stage 1 image of the chosen Demon_Kind in the Top_Banner region.
2. THE Hackathon_Package SHALL attach the demon image to the real Top_Banner element (for example as a background or a pseudo-element) or to the Stage positioned from that element's geometry.
3. THE Hackathon_Package SHALL keep the hackathon title, dates and calls to action that sit in the Top_Banner reachable, interactive and at a contrast ratio of at least 4.5:1.
4. THE Hackathon_Package SHALL cover the original banner image visually without removing it from the page.
5. WHEN the Demon_Stage changes, THE Hackathon_Package SHALL show the image of the new Demon_Stage in the Top_Banner region.
6. WHILE Reduced_Motion is active, THE Hackathon_Package SHALL change the banner image instantly or with a cross-fade of at most 150 ms.
7. WHILE Reduced_Motion is not active, THE Hackathon_Package SHALL animate a banner image change within 300 ms to 800 ms using `transform` and `opacity` only.
8. THE Hackathon_Package SHALL hide the demon image from assistive technology and SHALL give the page a text alternative for the demon's state through the Bestiary or a polite live region.
9. THE Hackathon_Package SHALL fit the Top_Banner at 375 px width with no horizontal scrolling.
10. IF the Top_Banner anchor is missing, THEN THE Hackathon_Package SHALL show the demon image in the Stage at the top of the viewport and SHALL record that fallback in `NOTES.md`.
11. IF a demon image fails to load, THEN THE Hackathon_Package SHALL keep the Visit running and keep the banner readable.

### Requirement 9: Demon images and stages

**User Story:** As a maintainer, I want the stage images built from the existing assets by a checked pipeline, so that the package stays offline and reproducible.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL assign to each Demon_Kind a Stage_Image_Set of three images from `assets/devpost/`, and SHALL record the mapping from file to Demon_Kind and Demon_Stage in `NOTES.md`.
2. THE Hackathon_Package SHALL use the closed-eyes image for Stage 1, the half-open-eyes image for Stage 2 and the next image in the sequence (eyes fully open) for Stage 3.
3. THE Hackathon_Package SHALL reuse the Home_Package's closed-eyes image for each Demon_Kind as that kind's Stage 1 image.
4. THE image pipeline SHALL use only `node:` built-ins, SHALL emit `data:` URLs, and SHALL produce byte-identical output on repeated runs.
5. THE image pipeline SHALL keep each emitted image at or below 150 KB and SHALL support a `--check` option that fails when the output is stale or oversized.
6. THE `npm run verify` command SHALL run the `--check` option.
7. THE Hackathon_Package SHALL keep its total shipped size within the build's package size limit.
8. IF the nine images do not fit the limit, THEN the maintainer SHALL reduce image dimensions or share data with the Home_Package, and SHALL not drop a Demon_Stage.

### Requirement 10: Ritual sequence from the first tag

**User Story:** As a player, I want the first tag of the hackathon to decide the symbols I must click, so that each hackathon poses a different puzzle I can work out.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL read the First_Tag from the anchored tag list of the Hackathon_Page and SHALL normalise it by trimming whitespace and lowercasing it.
2. THE Tag_Table SHALL map each normalised First_Tag it lists to exactly one Ritual_Sequence of three Symbol_Kinds.
3. IF the normalised First_Tag is not in the Tag_Table, THEN THE Hackathon_Package SHALL compute the Ritual_Sequence with a fixed, documented hash of the normalised tag, so that the same tag always gives the same sequence.
4. IF the Hackathon_Page has no tag, THEN THE Hackathon_Package SHALL use a fixed default Ritual_Sequence that the Bestiary documents.
5. FOR ALL normalised tags, THE Hackathon_Package SHALL return a Ritual_Sequence of exactly three Symbol_Kinds, and the result SHALL be identical across browsers and page loads.
6. THE Hackathon_Package SHALL not depend on the position, number or text of any tag after the First_Tag.
7. WHEN the First_Tag cannot be read on a Content_Tab page load because the tag list is not present on that tab, THE Hackathon_Package SHALL use the First_Tag recorded in the Visit_State.
8. THE Hackathon_Package SHALL record the First_Tag-derived Ritual_Sequence in the Visit_State once read.
9. THE Tag_Table SHALL cover every tag from the Survey's list of tags on the home page and Hackathon_Pages.

### Requirement 11: Demon-specific method

**User Story:** As a player, I want each demon to be banished in its own way, so that I must identify the demon before I can solve the puzzle.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL define one Method_Rule for each Demon_Kind, and the three Method_Rules SHALL differ from one another in which Ritual_Paragraph satisfies each step.
2. THE Method_Rule of a Demon_Kind SHALL decide, for each step of the Ritual_Sequence, the Content_Tab that holds the satisfying Ritual_Paragraph.
3. THE Hackathon_Package SHALL define the Method_Rule as data in a frozen structure that the Bestiary also reads, so that the game and the Bestiary cannot disagree.
4. WHEN the player clicks a Ritual_Paragraph that bears the Symbol_Kind of the current step and is on the Content_Tab that the Method_Rule requires for that step, THE Hackathon_Package SHALL count the step as complete.
5. WHEN the player clicks a Ritual_Paragraph whose Symbol_Kind differs from the current step, or that is on a Content_Tab the Method_Rule does not allow for the current step, THE Hackathon_Package SHALL count a Mistake.
6. THE Hackathon_Package SHALL ensure that, for each of the three steps, at least one Ritual_Paragraph that satisfies the Method_Rule exists on the required Content_Tab whenever that tab has at least one eligible paragraph.
7. FOR ALL combinations of Demon_Kind and Ritual_Sequence, the Hackathon_Package SHALL generate a puzzle in which exactly one ordered set of Content_Tabs satisfies the Method_Rule.

### Requirement 12: Ritual interaction

**User Story:** As a player, I want to click paragraphs to perform the ritual without breaking the page, so that the game does not get in the way of normal use.

#### Acceptance Criteria

1. WHEN the player clicks inside a Ritual_Paragraph, THE Hackathon_Package SHALL evaluate the click against the current step.
2. WHEN the player clicks a link, button, form control or other interactive descendant of a Ritual_Paragraph, THE Hackathon_Package SHALL let the page handle that click and SHALL not count it as a ritual click.
3. WHEN the player clicks a paragraph that carries no Symbol, THE Hackathon_Package SHALL ignore the click.
4. WHEN the player presses Enter or Space while a Ritual_Paragraph holds keyboard focus, THE Hackathon_Package SHALL treat that as a click on that paragraph.
5. THE Hackathon_Package SHALL offer a keyboard path to every Ritual_Paragraph through the Stage without adding tab stops or attributes to the page's elements.
6. WHEN a step is completed, THE Hackathon_Package SHALL show a confirmation that includes a text alternative in a polite live region.
7. WHEN the final step of the Ritual_Sequence is completed, THE Hackathon_Package SHALL declare the Exorcism successful.
8. WHEN a Mistake occurs, THE Hackathon_Package SHALL reset the Ritual progress to the first step of the Ritual_Sequence and SHALL return confirmed Symbols to their unconfirmed state.
9. THE Hackathon_Package SHALL bind its listeners to the lifetime abort signal and SHALL remove them on abort.
10. THE Hackathon_Package SHALL write no attribute, class or inline style onto any page element, and SHALL change appearance through generated CSS and the Stage only.
11. WHILE Reduced_Motion is active, THE Hackathon_Package SHALL show click feedback without movement.

### Requirement 13: Mistakes and failure stages

**User Story:** As a player, I want mistakes to wake the demon gradually, so that a wrong click is costly but not immediately fatal.

#### Acceptance Criteria

1. WHEN the first Mistake occurs in a Visit, THE Hackathon_Package SHALL set the Demon_Stage to 2.
2. WHEN the second Mistake occurs in a Visit, THE Hackathon_Package SHALL set the Demon_Stage to 3.
3. WHEN the third Mistake occurs in a Visit, THE Hackathon_Package SHALL show the Death_Screen.
4. THE Hackathon_Package SHALL count a Mistake exactly once per qualifying click.
5. WHEN the Demon_Stage changes, THE Hackathon_Package SHALL announce the change to assistive technology in a polite live region.
6. THE Hackathon_Package SHALL record the Mistake count and the Demon_Stage in the Visit_State before the change is shown.
7. FOR ALL sequences of ritual clicks, the Demon_Stage SHALL never decrease, and the Mistake count SHALL never exceed 3.
8. WHILE the Death_Screen is shown, THE Hackathon_Package SHALL not count further clicks as Mistakes or as progress.

### Requirement 14: Death screen and recovery

**User Story:** As a player, I want a clear death screen and a way to try again, so that failure ends the round without trapping me on the page.

#### Acceptance Criteria

1. WHEN the third Mistake occurs, THE Hackathon_Package SHALL darken the whole viewport with an overlay in the Stage and SHALL show a message that the player failed to exorcise the demon from this hackathon and that it has possessed the player.
2. THE Death_Screen SHALL have `role="alertdialog"` with a visible heading that names it, and SHALL move keyboard focus into itself.
3. WHILE the Death_Screen is shown, THE Hackathon_Package SHALL keep Tab and Shift+Tab focus inside the Death_Screen.
4. THE Death_Screen SHALL offer a control that starts a new Visit with a new Demon_Kind and seed, and a control that clears the theme and restores the page.
5. WHEN the player chooses to start again, THE Hackathon_Package SHALL erase the Visit_State, rescramble the page, show the Stage 1 image of the new Demon_Kind and return focus to the page.
6. WHEN the player chooses to clear the theme, THE Hackathon_Package SHALL leave the page exactly as before the theme was applied.
7. THE Death_Screen text SHALL have a contrast ratio of at least 4.5:1.
8. WHILE Reduced_Motion is active, THE Hackathon_Package SHALL show the Death_Screen instantly or with a cross-fade of at most 150 ms.
9. WHILE Reduced_Motion is not active, THE Hackathon_Package SHALL animate the darkening within 300 ms to 1200 ms using `opacity` only.
10. WHEN the page reloads while the Visit_State records a failed Visit, THE Hackathon_Package SHALL show the Death_Screen again until the player chooses to start again or clear.

### Requirement 15: Exorcism success

**User Story:** As a player, I want a satisfying result when I get the ritual right, so that the page becomes readable again.

#### Acceptance Criteria

1. WHEN the Exorcism succeeds, THE Hackathon_Package SHALL restore readable text in the Scrambled_Region on the current tab and on every later tab page load of the Visit.
2. WHEN the Exorcism succeeds, THE Hackathon_Package SHALL remove every Symbol from the page.
3. WHEN the Exorcism succeeds, THE Hackathon_Package SHALL change the Top_Banner to a banished state that shows the demon's closed-eyes image dimmed or crossed with a seal, without hiding the banner's text.
4. WHEN the Exorcism succeeds, THE Hackathon_Package SHALL announce the result in a polite live region.
5. WHILE the Visit_State records a successful Exorcism, THE Hackathon_Package SHALL keep the page readable and accept no further Mistakes.
6. WHERE the Bestiary lists the demon, THE Bestiary SHALL show that Demon_Kind as banished in this Visit.
7. THE Hackathon_Package SHALL keep the rest of the theme (materials, menus, Bestiary) after Exorcism.

### Requirement 16: Visit state and persistence

**User Story:** As a player, I want my progress to follow me when I switch tabs and to disappear when I clear the theme, so that the game works across the page loads of a hackathon without leaving residue.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL keep the Visit_State in `sessionStorage` under one namespaced key, scoped by the hackathon's origin.
2. WHEN the theme is applied and a valid Visit_State exists for the hackathon, THE Hackathon_Package SHALL resume that Visit with the same Demon_Kind, seed, Demon_Stage, progress and outcome.
3. WHEN the theme is applied and no valid Visit_State exists, THE Hackathon_Package SHALL start a new Visit.
4. IF the stored Visit_State is malformed or has an unknown version, THEN THE Hackathon_Package SHALL discard it and start a new Visit.
5. FOR ALL valid Visit_State values, serialising and then parsing the Visit_State SHALL produce an equivalent value (round trip).
6. THE Hackathon_Package SHALL provide a serialiser and a parser for the Visit_State, and the parser SHALL reject values whose Demon_Kind, Demon_Stage or Mistake count is outside its allowed range.
7. WHEN the player clears the theme, THE Hackathon_Package SHALL remove the Visit_State key and every other storage entry it wrote.
8. WHEN the page is left through navigation to another tab or page of the same hackathon, THE Hackathon_Package SHALL keep the Visit_State.
9. IF `sessionStorage` is not available, THEN THE Hackathon_Package SHALL keep the Visit_State in memory for the current page load and SHALL record in the Bestiary or live region that progress will not carry across tabs.
10. THE Hackathon_Package SHALL write no other page storage, cookie or `window.name` value.
11. THE `NOTES.md` file SHALL state that the Visit_State key is the only exception to the read-only page rule and that page scripts can read it.

### Requirement 17: Navigation across tab pages

**User Story:** As a player, I want to move between Overview, Resources and Rules while I work on the ritual, so that I can find the right paragraphs.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL work on each of the three Content_Tab pages and SHALL identify the current tab from the URL path or a documented attribute, and not from visible text.
2. WHEN the Tab_Navigation changes the page by a full page load and the Spookify_Engine clears the package, THE Hackathon_Package SHALL keep the Visit_State.
3. WHEN the Tab_Navigation changes the content in-page, THE Hackathon_Package SHALL detect the new content with a bounded observer and SHALL place Symbols on the new paragraphs within 1 second.
4. WHEN the package is applied on a Content_Tab page that the Visit has not visited, THE Hackathon_Package SHALL resume the Visit without losing progress.
5. THE Hackathon_Package SHALL not intercept, delay or alter navigation clicks.
6. IF the engine does not re-apply the package after a full page load, THEN THE Hackathon_Package SHALL show nothing and SHALL leave the page in its original state until the player applies the theme again.
7. THE `NOTES.md` file SHALL state which of the two navigation behaviours the Survey found and how the player re-applies the theme on each tab.

### Requirement 18: Bestiary on the hackathon page

**User Story:** As a player, I want the Bestiary available on this page with the rules for each demon, so that I can work out how to exorcise the one in front of me.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL provide the Bestiary button and dialog in the Stage with the behaviour and accessibility of the Home_Package Bestiary.
2. THE Bestiary SHALL show, for each Demon_Kind, its Polaroid, lore, and the three Stage images with a note on what each stage means.
3. THE Bestiary SHALL show, for each Demon_Kind, the Method_Rule in the form of a riddle or ritual note that lets the player deduce the rule without stating the Ritual_Sequence for any hackathon.
4. THE Bestiary SHALL show the three Symbols with their names and meanings.
5. THE Bestiary SHALL show the Tag_Table, split across as many pages as needed, and SHALL document how an unlisted tag is handled and what the default sequence is for a hackathon with no tag.
6. THE Bestiary SHALL provide previous and next controls with arrow-key support and SHALL keep the page count and the current page in an accessible name or live region.
7. WHILE a Visit is in progress, THE Bestiary SHALL mark the current Visit's Demon_Kind only after the player has seen that demon's banner (so the Bestiary does not reveal the demon before the player does).
8. THE Bestiary SHALL read its Method_Rule and Tag_Table data from the same frozen structures that the game uses.
9. WHEN the Bestiary is opened, THE Bestiary SHALL move focus into the dialog, trap focus, close on Escape and return focus to the button.
10. THE Bestiary SHALL stack its pages below 640 px, scroll internally, keep text at 4.5:1 and avoid modifying page elements.
11. THE Bestiary button SHALL sit at the bottom right above the Help_Button's measured geometry, with a fallback offset when the Help_Button is absent.
12. THE Bestiary SHALL write its text with `textContent` and no markup from data.

### Requirement 19: Bestiary on the home page

**User Story:** As a maintainer, I want the home page Bestiary updated with the same content, so that the player can learn the rules before opening a hackathon page.

#### Acceptance Criteria

1. THE Home_Package SHALL show the extended Bestiary content from Requirement 18 (stage images, Method_Rules, Symbols and Tag_Table).
2. THE Bestiary source shared by the two packages SHALL live in one generated or copied file whose copies the build checks for freshness.
3. WHEN the Home_Package Bestiary changes, THE existing tests of the Home_Package Bestiary SHALL still pass.
4. THE Home_Package SHALL show, on its Bestiary, no Visit-specific information.

### Requirement 20: Accessibility, motion and safety

**User Story:** As a visitor with accessibility needs, I want the experience to respect my settings, so that the theme does not harm my use of the page.

#### Acceptance Criteria

1. THE Hackathon_Package SHALL keep every control on the page keyboard-operable and every landmark in place.
2. WHILE Reduced_Motion is active, THE Hackathon_Package SHALL run no continuous animation and no animation longer than 150 ms.
3. THE Hackathon_Package SHALL give no motion that flashes more than three times in one second.
4. THE Hackathon_Package SHALL keep decoration non-interactive, hidden from assistive technology and away from controls.
5. THE Hackathon_Package SHALL keep the original text available to assistive technology during the Visit.
6. WHEN the Death_Screen or the Bestiary dialog is open, THE Hackathon_Package SHALL set `aria-modal="true"` and SHALL hold focus inside it.
7. THE Hackathon_Package SHALL cap the number of Stage elements it creates and SHALL stop all timers and animation frames on abort.

### Requirement 21: Clearing and replacement

**User Story:** As a visitor, I want to clear the theme from the popup and see the original page, so that I stay in control.

#### Acceptance Criteria

1. WHEN the theme is cleared from the popup, THE Hackathon_Package SHALL remove every stylesheet, Symbol, Stage element, listener, observer, timer and storage entry it created.
2. WHEN the theme is cleared, THE page SHALL be visually and structurally identical to the page before application.
3. WHEN another package replaces the Hackathon_Package, THE Hackathon_Package SHALL leave no trace.
4. WHEN the page is left (`pagehide`), THE Hackathon_Package SHALL stop its work and SHALL keep the Visit_State as Requirement 16 states.
5. IF a Visit is cleared by the player, THEN THE next application SHALL start a new Visit.

### Requirement 22: Verification and honest status

**User Story:** As a maintainer, I want the result verified and reported honestly, so that nothing is described as working before it is checked.

#### Acceptance Criteria

1. THE maintainer SHALL run `npm run verify`, `npm run test:browsers` and `npm run test:extension` after the package is written, and SHALL apply the `browser-compatibility` skill.
2. THE tests SHALL cover the Tag_Table and hash determinism, the Visit_State round trip, the Mistake and stage transitions, the Method_Rule solvability and the Symbol placement on fixtures.
3. THE `fixtures/` folder SHALL hold reduced skeletons of the Overview, Resources and Rules tabs, a hackathon with no tags and a tab with no paragraphs.
4. THE `NOTES.md` file SHALL list which browsers and extension paths ran, which claims about live Hackathon_Pages were checked and which were not.
5. THE `NOTES.md` file SHALL not mark a feature as working until a recorded check covers it.
6. THE maintainer SHALL review official documentation for any new web API the package uses (`sessionStorage`, `FontFace` or `@font-face` data URLs, `ResizeObserver`, `:focus-within`) before marking cross-browser support.
7. IF a browser or path cannot be run, THEN `NOTES.md` SHALL list it as unverified.

## Open Questions and Assumptions

These items are ambiguous in the request or depend on the live site. Each has a working assumption so that design can proceed. The Survey (Requirement 2) confirms or overturns them.

1. **Hosts and tab pages.** Assumption: a hackathon lives on its own subdomain, and the Overview, Resources and Rules tabs are separate full page loads, not in-page views. The `*.devpost.com` pattern also matches the apex host, so the apex must be excluded (Requirement 1.3, 1.4). Hackathons on custom domains are not covered.
2. **Progress across full page loads.** The engine clears the package on `pagehide` and applies packages only from the toolbar. If tabs are full page loads, the theme is gone on each tab and the player must re-apply it from the popup. Assumption: the Visit_State survives in `sessionStorage` (Requirements 16 and 17). Open: whether to add automatic re-application on matched pages, which is an engine change that needs a browser-compatibility review.
0. **Survey result (task 1, 2026-11-29, see `src/sites/devpost-hackathon/NOTES.md`).** Assumptions 1, 2, 6 and 17 hold: hackathons are `<name>.devpost.com`, tabs are full page loads (Overview `/`, Resources `/resources`, Rules `/rules`), the tags are in the Overview sidebar only, a hackathon can have no tags (no tag block at all) and a Resources tab can hold zero `<p>`. The banner element `#challenge-header` also contains the tab bar, which affects Requirements 4.5, 8.2 and 8.4. The page sends no `Content-Security-Policy`, so Requirement 5.5 does not apply. Assumption 3 is confirmed as a gap: the engine aborts without a reason and passes no `cleared` flag.
3. **Clearing versus leaving.** The package receives only an abort signal. Deleting the Visit_State on clear but keeping it on `pagehide` needs the engine to say why it aborted. Assumption: the engine gains an abort reason. Alternative: keep the key until the tab session ends.
4. **What "visit" means.** Assumption: a Visit lasts until clear, Exorcism or restart, and spans the tabs of one hackathon. A page reload does not start a new Visit.
5. **Division of labour between demon and tag.** The request ties the demon to its way of exorcism and the first tag to the symbol sequence. Assumption: the First_Tag picks three Symbol_Kinds, and the Method_Rule picks which Content_Tab holds each step's paragraph. The exact Method_Rules are a design decision. The Bestiary hints them, and does not state them.
6. **Solvability.** A Content_Tab may have few or no `<p>` elements. Assumption: the design guarantees completion when the three tabs together hold enough eligible paragraphs, and the Survey measures typical counts. Open: what to do when a tab holds none (Requirement 11.6).
7. **Reset on Mistake.** The request does not say what happens to progress after a Mistake. Assumption: progress resets to step 1 and the sequence stays the same.
8. **What counts as a Mistake.** Assumption: only clicks on Symbol-bearing paragraphs that do not satisfy the current step. Clicks elsewhere are free, so reading and navigating are never punished.
9. **First tag mapping.** Assumption: a fixed Tag_Table for the tags in the Survey, a documented hash for other tags, and a default sequence for no tag. Open: whether the Tag_Table is shown in full in the Bestiary (assumed yes, over several pages) or only as hints.
10. **Success.** The request does not define it. Assumption: the text is restored, Symbols go away, and the banner shows a banished demon (Requirement 15). Open: whether to unlock anything further.
11. **Failure recovery.** Assumption: the Death_Screen offers "start again" (new demon) and "clear theme". A reload keeps the Death_Screen until the player chooses (Requirement 14.10).
12. **Accessibility of scrambled text.** A font swap leaves the real text in the DOM, so screen readers read it and users can copy it. Assumption: accepted, and listed as a known gap. Open: whether to add an explicit "skip the ritual" control for users who cannot play. This is not in scope unless the user asks.
13. **Scope of scrambling.** Assumption: the body of every tab page is scrambled, and only the Overview, Resources and Rules tabs carry Symbols. The top bar, tabs, menus, forms and the Bestiary stay readable. Characters outside the font's coverage stay readable.
14. **Scramble font.** The request suggests a Google font. No Google font maps Latin letters to illegible glyphs, so the font is likely a bundled OFL symbol font with a remapped character table, or a custom subset. Design decides. The CSP of Hackathon_Pages is unknown until the Survey.
15. **Image mapping and size.** Which of the 16 numbered images belong to which Demon_Kind and Demon_Stage is not stated in the file names. Design must record the mapping. Nine images at 150 KB may exceed the package size limit, so reduction or sharing may be needed (Requirement 9.8).
16. **Shared Bestiary.** The Bestiary must exist in two packages and packages cannot import from each other. Assumption: one source is copied or generated into both, with a freshness check (Requirement 19.2). Updating the home page Bestiary widens the scope of the earlier spec.
17. **Tag location.** The place where the hackathon page shows tags, and whether a Content_Tab shows them at all, is not known (Requirement 10.7). Assumption: the sidebar or header of the Overview shows them and the Visit_State carries the First_Tag to other tabs.
