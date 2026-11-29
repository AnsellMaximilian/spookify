# Requirements Document

## Introduction

This feature adds a site package for Devpost (`src/sites/devpost/`) that turns the Devpost home page into a "demon mortuary". The first milestone is the look of the home page only. Interaction with hackathon detail pages, and the open-eyed demon variants, are deferred.

The look follows the dev.to package for overall mood (drawers, grimy textures, dark surfaces) and the user's reference mockup as a design target (not pixel-exact): riveted metal plates, parchment case tags with a CASE NO., wax seals with a trident-like sigil, a "Specimen Index" drawer-style table for the top hackathon themes, a "Case Registry" search bar, the banner "Some cases should stay closed.", and dark green-grey grime.

Three behaviours go beyond static styling:

- Each hackathon card becomes a coffin. On hover, the lid slides aside and a sleeping demon is revealed inside.
- Each hackathon on the home page is randomly assigned one of three demon kinds. Only the closed-eyes artwork is used on the home page.
- A second floating button, placed above Devpost's own (?) help button, opens an animated "demon bestiary" modal styled as a demonology book. The left page shows a polaroid photograph of a demon. The right page shows the demon kind's name and lore.

Project rules shape the design. Packages theme real page content and never inject fake content or add elements to the page. Decoration attaches to real elements or lives in the Shadow DOM stage. The bestiary button and modal are new interface, so they live in the Shadow DOM stage and are treated as stage-mounted UI, not page DOM. Everything ships offline.

Status: nothing in this document is built. No requirement below describes working behaviour until it is implemented and verified.

## Glossary

- **Devpost_Package**: The Spookify site package at `src/sites/devpost/`, comprising `site.json`, stylesheets, scripts, `NOTES.md` and `fixtures/`.
- **Engine**: The page-side runtime in `src/core/runtime.js` that runs `startSite(context)` and provides the Stage, the lifetime signal and the reduced-motion flag.
- **Stage**: The Shadow DOM stage supplied by the Engine inside the `spookify-layer` host. It is the only place scripted visuals and the Bestiary_Button may be mounted.
- **Home_Page**: The Devpost page at `https://devpost.com/` and its trailing-slash and query-string variants, surveyed logged out.
- **Hackathon_Card**: A real element on the Home_Page that represents one hackathon in a listing.
- **Coffin**: The visual treatment of a Hackathon_Card as an open mortuary coffin or drawer, made of CSS on the real card and its real child elements.
- **Coffin_Lid**: The coffin cover layer drawn on a Hackathon_Card with CSS (pseudo-elements or backgrounds) that covers the Demon_Corpse while closed.
- **Demon_Corpse**: The closed-eyes demon artwork shown lying inside a Coffin when the Coffin_Lid is open.
- **Demon_Kind**: One of three invented demon kinds, each tied to one closed-eyes artwork file: Horned_Widow (`Sleeping Horned Demon Sprite-1`), Pale_Hollow (`Hornless Three-Eyed Demon at Rest-2`), and Wrapped_Brute (`Single-Horned Creature in Charcoal Burial Wrap-3`).
- **Closed_Eyes_Artwork**: The three PNG files in `assets/devpost/` named with the suffixes `-1`, `-2` and `-3`. Inspection confirms their eyes are closed. The other files in that folder are open-eyed or half-open variants reserved for later work.
- **Demon_Assignment**: The random choice of one Demon_Kind per Hackathon_Card.
- **Case_Tag**: A parchment label on a Hackathon_Card showing a CASE NO. The number comes from existing page data or from the card's position in the listing.
- **Wax_Seal**: A circular seal ornament with a trident-like sigil.
- **Sigil**: A ritual symbol drawn as inline SVG or CSS, such as the trident mark, compass rings on lids, and small header marks.
- **Specimen_Index**: The drawer-style visual treatment of the existing "Top hackathon themes" table or list.
- **Case_Registry**: The visual treatment of the existing hackathon search bar, labelled by styling and not by changed text.
- **Closed_Banner**: The visual treatment of the existing home page banner, with the phrase "Some cases should stay closed." supplied through the page's own banner content or as decoration that does not alter page text (see Requirement 11).
- **Bestiary_Button**: The floating action button in the Stage that opens the Bestiary_Modal. It sits above Devpost's existing (?) help button at the bottom right.
- **Help_Button**: Devpost's own floating (?) button at the bottom right of the page.
- **Bestiary_Modal**: The animated dialog in the Stage that presents the Demon_Kinds as a two-page demonology book.
- **Polaroid**: The left page image of the Bestiary_Modal: a square black-and-white photograph with a white border that is thicker at the bottom.
- **Lore_Entry**: The name, short description and notes for one Demon_Kind shown on the right page.
- **Anchor**: A selector the package depends on, declared in `site.json` with a tier (`contract`, `semantic`, `structural` or `fragile`), a `min` count, and a `note` when `fragile`.
- **Reduced_Motion**: The user's `prefers-reduced-motion: reduce` setting, also exposed as `context.reducedMotion`.
- **Popup**: The extension toolbar popup that applies and clears packages.
- **Asset_Pipeline**: The build step that turns the Closed_Eyes_Artwork into declared package scripts or stylesheets that contain `data:` URLs, with a freshness check run by `npm run verify`.

## Requirements

### Requirement 1: Package registration and scope

**User Story:** As a Devpost visitor, I want the extension to apply the mortuary theme on Devpost, so that the site looks haunted when I choose to apply it.

#### Acceptance Criteria

1. THE Devpost_Package SHALL reside in `src/sites/devpost/` and contain `site.json`, at least one stylesheet, `NOTES.md` and a `fixtures/` folder.
2. THE Devpost_Package SHALL declare `matches` for `https://devpost.com/*` in `site.json`.
3. THE Devpost_Package SHALL declare in `site.json` a `survey` with the surveyed URL, the survey date and the page state.
4. WHEN the build runs, THE Build SHALL discover the Devpost_Package without a hand-maintained registry entry and without a hand-edited Popup entry.
5. IF the Devpost_Package declares a `matches` pattern that another package also claims, THEN THE Build SHALL fail with an error that names both packages.
6. THE Devpost_Package SHALL declare in `excludeMatches` any Devpost page that the survey shows cannot be themed safely, and SHALL record the reason in `NOTES.md`.
7. WHEN the Home_Page is the current page, THE Devpost_Package SHALL apply the home-page look defined in Requirements 3 through 12.

### Requirement 2: Survey, anchors and hooks

**User Story:** As a maintainer, I want every selector the theme depends on to be declared and checked against the live page, so that I can repair the theme when Devpost changes.

#### Acceptance Criteria

1. THE Devpost_Package SHALL be designed from a survey of the live Home_Page made with the `inspect-page` skill, covering design tokens, stable hooks, Content-Security-Policy, navigation behaviour, shadow roots and page states.
2. THE Devpost_Package SHALL declare every selector used in its stylesheets and scripts as an Anchor in `site.json`.
3. THE Devpost_Package SHALL choose hooks in this order: design tokens, documented attributes, semantic elements and roles, structure, generated class fragments.
4. WHERE an Anchor has the tier `fragile`, THE Devpost_Package SHALL include a `note` explaining why no sturdier hook exists.
5. THE Devpost_Package SHALL use no visible text as a selector hook.
6. WHERE the live page offers a hook that is sturdier than a generated class name, THE Devpost_Package SHALL use the sturdier hook.
7. IF an Anchor with `min` greater than zero matches no element on the live Home_Page, THEN THE `NOTES.md` verification log SHALL record the Anchor as failing.
8. WHERE the page's own `!important` rules or inline styles would otherwise win, THE Devpost_Package SHALL set `styleOrigin` to `user` and SHALL record the reason in `NOTES.md`.
9. IF no such case exists, THEN THE Devpost_Package SHALL set `styleOrigin` to `author` and SHALL use no `!important` declaration.
10. THE `NOTES.md` file SHALL record the survey findings, the hook choices with their tiers, the Content-Security-Policy observed for `img-src`, and which claims about the live site were checked and which were not.

### Requirement 3: Mortuary visual language

**User Story:** As a visitor, I want the home page to look like a grimy demon mortuary, so that the site feels eerie while staying usable.

#### Acceptance Criteria

1. THE Devpost_Package SHALL restyle the Home_Page background, header, sections, footer and form controls with dark green-grey grime surfaces, drawn from design tokens where the page provides them.
2. THE Devpost_Package SHALL apply riveted metal plate treatments to the page's major panels using CSS gradients or inline SVG.
3. THE Devpost_Package SHALL apply grain, stain and vignette textures that do not intercept pointer events.
4. THE Devpost_Package SHALL deliver the textures with inline SVG, CSS gradients or `data:` URLs only.
5. THE Devpost_Package SHALL draw on the dev.to package's overall look (drawers, grimy textures) while using its own palette and ornaments for Devpost.
6. WHILE the Home_Page is displayed, THE Devpost_Package SHALL keep body text at a contrast ratio of at least 4.5:1 against its immediate background, and large text and control borders at 3:1.
7. THE Devpost_Package SHALL keep the original page layout, navigation order and reading order unchanged.
8. THE Devpost_Package SHALL not change any visible text of the page.
9. THE Devpost_Package SHALL set `color-scheme` so that native controls and scrollbars match the dark surfaces.

### Requirement 4: Hackathon cards as coffins

**User Story:** As a visitor, I want each hackathon listing to appear as an open coffin or mortuary drawer, so that browsing hackathons feels like walking through a mortuary.

#### Acceptance Criteria

1. THE Devpost_Package SHALL style each Hackathon_Card on the Home_Page as a Coffin using CSS on the real card and its real child elements.
2. THE Devpost_Package SHALL draw the Coffin_Lid, the Coffin frame, the rivets and the interior with CSS pseudo-elements, backgrounds or inline SVG.
3. THE Devpost_Package SHALL keep the hackathon title, link, dates, prize, location and other real card content readable and in its original reading order.
4. THE Devpost_Package SHALL keep every link and button on a Hackathon_Card operable by pointer and keyboard.
5. THE Devpost_Package SHALL not add elements to the page DOM to build a Coffin.
6. THE Devpost_Package SHALL keep the Coffin's decoration non-interactive (`pointer-events: none`) and never positioned over any link or control in a way that blocks the control.
7. IF a Hackathon_Card lacks a child element that the Coffin styling expects, THEN THE Devpost_Package SHALL render the card with its base mortuary styling and no broken ornaments.
8. WHEN the viewport width is 375 px, THE Devpost_Package SHALL display each Coffin without horizontal page scrolling.
9. WHERE a Hackathon_Card is rendered in a layout variant other than the standard listing (for example featured or compact), THE Devpost_Package SHALL apply at least the base mortuary styling.

### Requirement 5: Coffin lid and demon reveal

**User Story:** As a visitor, I want the coffin lid to slide aside when I hover over a hackathon, so that I see the demon sleeping inside.

#### Acceptance Criteria

1. WHILE a Coffin is not hovered and has no keyboard focus within, THE Coffin_Lid SHALL cover the Demon_Corpse.
2. WHEN the pointer hovers over a Hackathon_Card, THE Coffin_Lid SHALL slide aside over a duration between 300 ms and 700 ms to reveal the Demon_Corpse.
3. WHEN keyboard focus moves to any focusable element inside a Hackathon_Card, THE Coffin_Lid SHALL slide aside as it does on hover.
4. WHEN the pointer leaves the Hackathon_Card and no focusable element inside the card has focus, THE Coffin_Lid SHALL slide back to cover the Demon_Corpse.
5. WHILE Reduced_Motion is set, THE Devpost_Package SHALL reveal and cover the Demon_Corpse without sliding animation, using an instant change or a cross-fade of no more than 150 ms.
6. THE Devpost_Package SHALL implement the lid and reveal in CSS, using `:hover` and `:focus-within`, without script.
7. WHILE the lid is open, THE Devpost_Package SHALL keep the card's text and controls readable and not covered by the Demon_Corpse.
8. WHERE the device has no hover capability (`hover: none`), THE Devpost_Package SHALL show the Coffin with the lid partly open so that the Demon_Corpse is visible without hover.
9. THE Demon_Corpse SHALL be hidden from assistive technology.
10. THE Devpost_Package SHALL animate only `transform` and `opacity` for the lid and reveal.

### Requirement 6: Demon kinds, assets and random assignment

**User Story:** As a visitor, I want each hackathon coffin to hold one of three different demons chosen at random, so that the mortuary feels varied.

#### Acceptance Criteria

1. THE Devpost_Package SHALL define exactly three Demon_Kinds: Horned_Widow, Pale_Hollow and Wrapped_Brute, each mapped to one Closed_Eyes_Artwork file.
2. THE Devpost_Package SHALL use only the Closed_Eyes_Artwork on the Home_Page and SHALL leave the open-eyed and half-open files unused.
3. THE Asset_Pipeline SHALL read the Closed_Eyes_Artwork from `assets/devpost/` (or from a location the implementation moves them to, recorded in `NOTES.md`) and SHALL emit them as package-local `data:` URLs.
4. THE Asset_Pipeline SHALL reduce each source image (2172 x 724 px, between 1.6 and 2.1 MB) to a size that keeps each emitted `data:` URL at or below 150 KB, so that the package stays within reasonable size.
5. THE Asset_Pipeline SHALL be dependency-free beyond Node.js 22 and SHALL produce byte-identical output across repeated runs.
6. WHEN `npm run verify` runs, THE Asset_Pipeline SHALL fail if any emitted asset file is stale relative to its source image.
7. THE Devpost_Package SHALL load no image from a network or extension URL.
8. WHERE the Closed_Eyes_Artwork has an opaque white background, THE Asset_Pipeline SHALL remove or blend the background so that the Demon_Corpse sits on the dark coffin interior without a white box.
9. WHEN the Devpost_Package is applied, THE Devpost_Package SHALL assign each Hackathon_Card on the page one Demon_Kind chosen uniformly at random.
10. WHEN a Hackathon_Card is added to the page after application, THE Devpost_Package SHALL assign that card a Demon_Kind within 1 second without changing the assignment of existing cards.
11. WHILE the Devpost_Package remains applied on a page, THE Devpost_Package SHALL keep each card's Demon_Kind stable.
12. WHEN the Devpost_Package is cleared, THE Devpost_Package SHALL remove all assignment state so that no trace remains on the page.
13. THE Devpost_Package SHALL realize the Demon_Assignment without writing attributes, classes or styles onto page elements (see Requirement 13), or, IF that is not achievable in CSS alone, SHALL realize it with the mechanism recorded in `NOTES.md` that restores the page exactly on clear.
14. THE Devpost_Package SHALL cap the number of Demon_Corpse images it creates or renders at 60.
15. IF the Closed_Eyes_Artwork fails to load, THEN THE Devpost_Package SHALL show the Coffin interior without a Demon_Corpse and SHALL leave the card usable.

### Requirement 7: Case tags and wax seals

**User Story:** As a visitor, I want parchment case tags and wax seals on each hackathon, so that every listing reads like a mortuary case file.

#### Acceptance Criteria

1. THE Devpost_Package SHALL draw a Case_Tag with parchment texture on each Hackathon_Card.
2. THE Case_Tag SHALL show a CASE NO. label produced by CSS counters or from existing page data, and SHALL not change any text node of the page.
3. WHEN the page contains N Hackathon_Cards, THE Case_Tag numbering SHALL be unique and sequential across those cards from 1 to N in document order.
4. THE Devpost_Package SHALL draw a Wax_Seal with a trident-like Sigil on each Hackathon_Card, attached to the card or one of its real child elements.
5. THE Case_Tag and Wax_Seal SHALL be non-interactive and SHALL not overlap any link or button of the card.
6. THE Case_Tag text SHALL meet a contrast ratio of at least 4.5:1 against the parchment.
7. IF a Hackathon_Card is too narrow to fit the Case_Tag without covering content, THEN THE Devpost_Package SHALL omit the Case_Tag on that card.

### Requirement 8: Sigils and ritual ornaments

**User Story:** As a visitor, I want ritual symbols on coffins and headings, so that the mortuary feels occult.

#### Acceptance Criteria

1. THE Devpost_Package SHALL draw Sigils as inline SVG or CSS on Coffin_Lids (compass or ornament circles), on Wax_Seals (trident-like mark), and as small marks beside section headings and in the header.
2. THE Devpost_Package SHALL attach each Sigil to a real element through `::before` or `::after`, or place it in the Stage positioned from Anchor geometry.
3. THE Devpost_Package SHALL mark every scripted Sigil in the Stage `aria-hidden="true"`, not focusable and with `pointer-events: none`.
4. THE Devpost_Package SHALL limit the total number of scripted Sigils in the Stage to 40.
5. IF the Anchor for a Sigil is missing on the page, THEN THE Devpost_Package SHALL draw nothing for that Sigil and SHALL raise no error.
6. THE Devpost_Package SHALL not place any Sigil over a link, button, input or other control.
7. WHILE Reduced_Motion is set, THE Devpost_Package SHALL show every animated Sigil as static.
8. THE Devpost_Package SHALL use `content: ""` for every generated-content declaration, except for CSS counters used by the Case_Tag.

### Requirement 9: Specimen Index

**User Story:** As a visitor, I want the "Top hackathon themes" list to look like a mortuary drawer index, so that the page keeps its theme from top to bottom.

#### Acceptance Criteria

1. THE Devpost_Package SHALL style the existing "Top hackathon themes" table or list as the Specimen_Index, with drawer-front rows, handle ornaments, small labels and plate borders.
2. THE Devpost_Package SHALL keep every theme link operable by pointer and keyboard and in its original order.
3. THE Devpost_Package SHALL not rename the section, and SHALL not alter its text.
4. WHILE a Specimen_Index row has keyboard focus or hover, THE Devpost_Package SHALL show a visible highlight with at least 3:1 contrast against its neighbours.
5. IF the theme list is absent from the Home_Page, THEN THE Devpost_Package SHALL apply no Specimen_Index styling and SHALL leave other sections unaffected.
6. WHEN the viewport width is 375 px, THE Specimen_Index SHALL fit within the viewport width without horizontal page scrolling.

### Requirement 10: Case Registry search

**User Story:** As a visitor, I want the hackathon search bar to look like a case registry lookup, so that searching feels part of the mortuary.

#### Acceptance Criteria

1. THE Devpost_Package SHALL style the existing hackathon search form and input as the Case_Registry with a metal plate, an engraved look and a Sigil.
2. THE Devpost_Package SHALL keep the search input, its label or accessible name, its submit control and its keyboard behaviour unchanged.
3. WHILE the search input has focus, THE Devpost_Package SHALL show a focus indicator with at least 3:1 contrast against the surrounding surface.
4. THE Devpost_Package SHALL keep placeholder text at a contrast ratio of at least 4.5:1.
5. IF the page's search form is absent, THEN THE Devpost_Package SHALL apply no Case_Registry styling.

### Requirement 11: "Some cases should stay closed." banner

**User Story:** As a visitor, I want the home page banner to carry the mortuary message, so that the theme sets its tone at the top.

#### Acceptance Criteria

1. THE Devpost_Package SHALL style the existing home page banner or hero region as the Closed_Banner with grime, plate borders and a Sigil.
2. THE Devpost_Package SHALL present the phrase "Some cases should stay closed." in the Closed_Banner only through a means that adds no text node and no element to the page DOM, and that is hidden from assistive technology.
3. IF the phrase can only be shown by changing or adding visible page text, THEN THE Devpost_Package SHALL omit the phrase and record the decision in `NOTES.md`.
4. THE Devpost_Package SHALL keep the original banner text, links and calls to action readable and operable.
5. WHILE the phrase is drawn as decoration, THE Devpost_Package SHALL not place the phrase over the banner's own text or controls.

### Requirement 12: Bestiary button in the Stage

**User Story:** As a visitor, I want a second floating button above Devpost's help button, so that I can open the demon bestiary.

#### Acceptance Criteria

1. WHEN the Devpost_Package starts, THE Devpost_Package SHALL create the Bestiary_Button inside the Stage and not in the page DOM.
2. THE Devpost_Package SHALL position the Bestiary_Button at the bottom right of the viewport, above the Help_Button, with a gap of at least 8 px and without overlapping it.
3. THE Devpost_Package SHALL compute the Bestiary_Button position from the Help_Button's measured geometry and SHALL update it with a `ResizeObserver` and on window resize.
4. IF the Help_Button is absent from the page, THEN THE Devpost_Package SHALL place the Bestiary_Button at a default bottom-right offset of 24 px from each edge.
5. THE Bestiary_Button SHALL be a `button` element with an accessible name, `aria-haspopup="dialog"` and an `aria-expanded` state that reflects the Bestiary_Modal.
6. THE Bestiary_Button SHALL be reachable by keyboard and show a visible focus indicator with at least 3:1 contrast.
7. THE Bestiary_Button SHALL have a pointer target of at least 44 by 44 CSS pixels.
8. THE Bestiary_Button SHALL be the only interactive element the Devpost_Package adds, with the Bestiary_Modal controls opened from it.
9. WHILE the Bestiary_Modal is open, THE Bestiary_Button SHALL not cover the Bestiary_Modal's controls.
10. WHEN the Devpost_Package is cleared or the Engine aborts the lifetime signal, THE Devpost_Package SHALL remove the Bestiary_Button, disconnect its observers and remove its listeners.

### Requirement 13: Bestiary modal book

**User Story:** As a visitor, I want a demonology book that opens with an animation, so that I can read about each demon kind.

#### Acceptance Criteria

1. WHEN the visitor activates the Bestiary_Button, THE Bestiary_Modal SHALL open with an animation of a book opening, lasting between 300 ms and 800 ms.
2. THE Bestiary_Modal SHALL render in the Stage with `role="dialog"`, `aria-modal="true"` and an accessible name from a visible heading.
3. THE Bestiary_Modal SHALL present two pages: a left page with the Polaroid and a right page with the Lore_Entry.
4. WHEN the Bestiary_Modal opens, THE Devpost_Package SHALL move keyboard focus into the dialog.
5. WHILE the Bestiary_Modal is open, THE Devpost_Package SHALL keep keyboard focus within the dialog when the visitor presses Tab and Shift+Tab.
6. WHEN the visitor presses Escape while the Bestiary_Modal is open, THE Devpost_Package SHALL close the dialog.
7. WHEN the visitor activates the close control or the backdrop, THE Devpost_Package SHALL close the dialog.
8. WHEN the Bestiary_Modal closes, THE Devpost_Package SHALL return keyboard focus to the Bestiary_Button.
9. WHILE the Bestiary_Modal is open, THE Devpost_Package SHALL mark the page content `inert` or `aria-hidden` only if the mechanism restores the exact original attribute state on close; otherwise THE Devpost_Package SHALL rely on `aria-modal` and its own focus handling and SHALL not modify page elements.
10. THE Bestiary_Modal SHALL offer controls to move between the three Demon_Kinds, operable by pointer and keyboard (arrow keys or labelled previous and next buttons).
11. WHEN the visitor changes the selected Demon_Kind, THE Bestiary_Modal SHALL update the Polaroid and Lore_Entry and SHALL announce the new kind's name to assistive technology through a polite live region.
12. WHILE Reduced_Motion is set, THE Bestiary_Modal SHALL open and close without the book-opening animation, using an instant change or a cross-fade of no more than 150 ms.
13. THE Bestiary_Modal SHALL fit within the viewport at widths from 320 px to 1920 px, stacking the two pages vertically when the viewport is narrower than 640 px, and SHALL scroll internally when its content is taller than the viewport.
14. THE Bestiary_Modal text SHALL meet a contrast ratio of at least 4.5:1 against the page surface it sits on.
15. WHEN the Bestiary_Modal is open and the Devpost_Package is cleared, THE Devpost_Package SHALL close and remove the dialog and SHALL not leave focus on a removed element.
16. IF a second open request arrives while the Bestiary_Modal is already open, THEN THE Devpost_Package SHALL keep a single dialog instance.

### Requirement 14: Polaroid

**User Story:** As a visitor, I want a haunted black-and-white polaroid of each demon, so that the bestiary feels like an old case file.

#### Acceptance Criteria

1. THE Polaroid SHALL show the selected Demon_Kind's Closed_Eyes_Artwork as a square photograph inside a white border that is thicker at the bottom than at the top and sides.
2. THE Polaroid SHALL render the photograph in black and white with grain, vignette and slight wear, using CSS filters and gradients, as in the user's polaroid reference.
3. THE Polaroid SHALL have a text alternative that names the Demon_Kind and describes the pose, or SHALL be `aria-hidden` when the same information appears in the Lore_Entry.
4. THE Polaroid SHALL crop or fit the wide source image (2172 x 724 px) so that the demon's head and upper body remain visible in the square frame, using a per-kind focal point defined in the package.
5. THE Polaroid SHALL be sourced only from the package-local `data:` URLs of the Asset_Pipeline.
6. WHERE a handwritten-style caption is shown on the thick bottom border, THE caption SHALL be drawn from the Demon_Kind's name and no other text.

### Requirement 15: Demon lore

**User Story:** As a visitor, I want invented names and lore for each demon kind, so that the bestiary reads like a real demonology book.

#### Acceptance Criteria

1. THE Devpost_Package SHALL define one Lore_Entry for each of the three Demon_Kinds, containing a kind name, an epithet, a description, and at least three labelled notes (for example habitat, temperament and warning).
2. THE Lore_Entry for Horned_Widow SHALL describe the long-haired, two-horned demon in a ragged gown.
3. THE Lore_Entry for Pale_Hollow SHALL describe the hairless, grey, three-eyed demon in a sackcloth shift.
4. THE Lore_Entry for Wrapped_Brute SHALL describe the single-horned, broad-shouldered demon in charcoal burial wraps.
5. THE Lore_Entry text SHALL be original, invented for this project, and SHALL be stored in the package source and not fetched.
6. THE Lore_Entry text SHALL be written in the mortuary and demonology voice and in plain English that a reader with no context can follow.
7. THE Lore_Entry text SHALL be limited to 600 characters per Demon_Kind.
8. THE Lore_Entry names and text SHALL contain no real person, brand or hackathon sponsor.
9. THE Lore_Entry names used in the Bestiary_Modal SHALL match the names used in the Demon_Kind definitions of Requirement 6.
10. THE Devpost_Package SHALL write Lore_Entry text into the Stage using text nodes and not `innerHTML`.

### Requirement 16: Package-level behaviour: clearing, replacement and lifetime

**User Story:** As a visitor, I want to clear the theme and get the original page back exactly, so that I stay in control.

#### Acceptance Criteria

1. WHEN the visitor clears the page from the Popup, THE Devpost_Package SHALL leave the page with the same visible text, the same DOM attributes and the same computed layout as before application.
2. WHEN another package is applied, THE Engine SHALL remove the Devpost_Package's styles and Stage content before the new package starts.
3. WHEN the Engine aborts the lifetime signal, THE Devpost_Package SHALL remove every listener, observer, timer and animation frame it created.
4. THE Devpost_Package SHALL not write attributes, classes or inline styles onto page elements, and SHALL not move, remove or add page DOM nodes.
5. THE Devpost_Package SHALL call no WebExtension API.
6. IF `startSite(context)` throws, THEN THE Engine SHALL remove the inserted styles and the Stage content, and the page SHALL remain usable.
7. THE Devpost_Package SHALL run with no network request.
8. IF Devpost changes the page by client-side navigation, THEN THE Devpost_Package SHALL keep the Stage and Bestiary_Button in place and SHALL re-evaluate Coffin styling by CSS without error.
9. WHEN the page undergoes a full load, THE Devpost_Package SHALL be removed, and the visitor reapplies it from the Popup, as other packages behave.

### Requirement 17: Motion, accessibility and performance

**User Story:** As a visitor with motion sensitivity or assistive technology, I want the theme to stay safe and readable, so that I can still use Devpost.

#### Acceptance Criteria

1. WHILE Reduced_Motion is set, THE Devpost_Package SHALL disable every animation and transition it defines, except opacity changes of at most 150 ms.
2. THE Devpost_Package SHALL leave the page's heading structure, landmarks, link text and form labels unchanged.
3. THE Devpost_Package SHALL show visible keyboard focus indicators of at least 3:1 contrast on every focusable page element it restyles.
4. THE Devpost_Package SHALL restyle printed output to a plain form by hiding textures and ornaments in `@media print`.
5. THE Devpost_Package SHALL not use `@import`, remote URLs or extension URLs in its CSS or scripts.
6. THE Devpost_Package SHALL cap DOM sampling to at most 200 elements per scan and SHALL cap scans to one per animation frame.
7. WHILE the Home_Page is idle with the lid closed, THE Devpost_Package SHALL run no continuous animation, timer or animation frame.
8. THE Devpost_Package SHALL keep the total size of the package's shipped files at or below 1 MB.

### Requirement 18: Build, permissions and cross-browser verification

**User Story:** As a maintainer, I want the package validated by the build and tested in the three target browsers, so that I know what really works.

#### Acceptance Criteria

1. WHEN `npm run verify` runs, THE Build SHALL validate `site.json`, the declared files, the Anchors and the Asset_Pipeline freshness check for the Devpost_Package.
2. THE Devpost_Package SHALL add no permission or host permission beyond those already documented in `config/permissions.json`, except as explained in that file.
3. THE Devpost_Package SHALL add no adapter call beyond those already recorded in `config/browser-apis.json`.
4. THE Devpost_Package SHALL include in `fixtures/` reduced DOM skeletons of the Home_Page states needed to test the Coffin, Specimen_Index, Case_Registry and banner, with no authenticated page HTML and no `data-*` values copied from live pages.
5. WHEN the browser tests run, THE test suite SHALL exercise the fixture in Chromium, Edge and Firefox, including lid hover, focus-within reveal, Demon_Assignment distribution, Bestiary_Button placement, modal open, Escape close, focus return and reduced motion.
6. THE `NOTES.md` verification log SHALL state which browsers and extension paths were actually exercised, which claims about the live Devpost site were checked and which were not.
7. IF a browser is not available for a test, THEN THE `NOTES.md` verification log SHALL record the browser as unverified, and SHALL not claim cross-browser success from matching build output.
8. THE `NOTES.md` file SHALL not describe any theming as working until it has been verified, and SHALL list the deferred work: detail-page interaction, connection to hackathon pages, and the open-eyed Demon_Kind variants.
9. WHEN the Devpost_Package is applied from the built extension, THE verification SHALL include a check on the live Devpost Home_Page using the `add-site-theme` skill's verification steps, covering desktop and 375 px widths, before the work is called complete.

## Deferred (out of scope for this spec)

- Interaction with, and theming of, hackathon detail pages and other Devpost routes.
- Connecting the Bestiary to individual hackathons.
- Use of the open-eyed and half-open demon artwork.
- Logged-in page states and dark-mode variants of Devpost.
- Automatic application on page load (the package applies from the Popup, as for all packages).
