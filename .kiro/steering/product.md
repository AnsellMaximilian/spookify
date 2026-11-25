---
inclusion: always
---
# Spookify

Spookify is a browser extension that makes websites Halloween-themed: eerie, atmospheric, and still fully usable.

It works at two levels:

- **Generic**: a fallback package that themes any website the project has never seen. It sticks to changes that cannot break an unknown page.
- **Known sites**: hand-tuned packages for specific sites (for example GitHub), built against the real page, with their own colours, decoration and care for that site's quirks.

## AI belongs in development, not in the extension

Kiro writes and repairs packages in conversation, for example "look at github.com's home page and spookify it, add ritual symbols here and there". The shipped extension contains only reviewed CSS, JSON and small scripts. It makes no network calls, calls no model, and behaves identically every time.

Reliability comes from the process: survey the live page, declare what the theme depends on, write, verify on the live page and in the extension, and record what was learned. Follow the `add-site-theme` and `inspect-page` skills. Read `docs/research/website-modification.md` before choosing a technique.

## Core principle: theme what's already there

Packages restyle and decorate real page content. They never inject fake content to cover for a sparse page, never add elements to the page, and never change what the page says. Decoration is attached to real elements or lives in the Shadow DOM stage.

## Constraints

- Keep the original layout, navigation, input and accessibility working. Visual changes are fine; breaking function is not.
- A theme is always clearable from the popup, and clearing restores the page exactly.
- Applying a package replaces the previous one cleanly.
- Respect `prefers-reduced-motion`, and keep text readable (contrast) unless unreadability is the stated intent.
- Packages receive a shared context and never call extension APIs.
- Decoration is non-interactive, hidden from assistive technology, and never covers controls.

## Current state

Base state. The generic package is a placeholder and there are no site packages yet. Do not describe unbuilt theming as working. The earlier prototype (Haunt, Pagefall, Halloweefy modes) is preserved at the git tag `archive/modes-prototype` and is not part of this direction.

## Cross-browser

Chrome, Edge and Firefox support is part of implementing any feature. Do not make the user request ports separately. Report unverified browser behavior honestly.
