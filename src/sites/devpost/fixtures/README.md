# Fixtures

Reduced, logged-out-only DOM skeletons of the Devpost home page, built from the survey in `../NOTES.md`. They hold structure, ids, classes and placeholder text only. No user data, ad markup, `data-*` values from the live site, `data-v-*` hashes or Beacon frame ids. Not shipped: the build skips `fixtures/`.

All three use `body#body-home.controller-home` and the home page's hero, search form and fake Help Scout frame (`.BeaconFabButtonFrame`, fixed, 60 x 60, `right: 20px; bottom: 10px`, for placement tests).

| File | State |
| --- | --- |
| `home-feed-with-hackathons.html` | Four cards in `#hackathon-recommendations` and four `.featured` cards (with `a.featured-tab`) in `#featured-hackathons`. Each card sits alone in a `.hackathon-grid-tile` inside a `.hackathon-grid-layout`. `#theme-leaderboard` holds a `table.table` with no `thead`/`tbody`: a header row, an empty spacer row, then data rows. `#nearby-hackathons` shows only its empty message. |
| `home-feed-empty.html` | The placeholders exist but hold nothing: no cards, no themes table. `#beacon-container` exists without a frame, so the Help_Button is absent (late-created case). |
| `home-feed-narrow-card.html` | Cards inside 200 px wrappers with `.is-mobile`. One is complete, one lacks `.main-content` and the thumbnail, one has only `.status-tab` and no link or title. Used for graceful degradation and the narrow-card case tag. |
