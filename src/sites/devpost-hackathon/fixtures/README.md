# Fixtures

Reduced, logged-out DOM skeletons of Devpost hackathon pages, built from the survey in `../NOTES.md`. They hold structure, ids, classes and placeholder text only. No page text, user data, `data-*` values, `data-v-*` hashes or Beacon frame ids. Not shipped: the build skips `fixtures/`. The browser fixture server (`scripts/demo.mjs`) serves every `*.html` here at `/fixtures/devpost-hackathon/<file>`.

All pages have the global bar with three hidden dropdowns, `#challenge-header` (logo row plus `#challenge-navigation`, background from a per-hackathon `<style>` block with no `!important`), `#container`, `#devpost-footer` and a fake Help Scout frame (`.BeaconFabButtonFrame`, fixed, 60 x 60, `right: 20px; bottom: 10px`). Tag names are taken from the closed vocabulary in the Tag_Table, not from a page.

| File | State |
| --- | --- |
| `overview-tab.html` | Overview (`controller-challenges action-show`): `#introduction` as a child of `body` (hero text, sidebar `#challenge-information` with `p#date-info-tag` and three `.theme-label` tags, as on the live pages), then `#container > #main > #challenge-description` with the paragraphs. |
| `overview-achievements.html` | The Overview fixture plus the logged-in `article#possible-achievements` block (section heading, two `.possible-achievement` badges with `span.level`). The page's white pill is reproduced in a `<style>` block. Badge images are left out. |
| `participants.html` | The Participants list: two `[data-participant-id]` items with role label, team-status tag, skill and interest tags, the page's white pills reproduced in a `<style>` block. Placeholder text, no avatars or user data. |
| `resources-tab.html` | Resources (`controller-pages action-resources`): paragraphs in `#main`, no `#introduction`, no tags. |
| `rules-tab.html` | Rules (`controller-pages action-rules`): twelve paragraphs in `#main`, no tags. |
| `no-tags.html` | Overview of a hackathon with no tags: `#challenge-information` exists but has no `.theme-label` and no tag row. |
| `no-paragraphs-tab.html` | Resources tab with an empty `#main` (0 `<p>`), so a Method_Rule needing it is unsolvable. |
