---
inclusion: always
---

# Spookify

Spookify is a Halloween-themed browser extension that transforms arbitrary websites into spooky versions of themselves. The core idea is consistent theming: apply eerie, atmospheric changes to any website the user visits, keeping the original layout and functionality intact while making the whole thing feel like it belongs in a haunted house.

## Core principle: theme what's already there

Modes operate on real page content. They restyle, overlay, or interact with existing elements — they never inject fake content to work around sparse pages. A mode that needs platforms uses elements that exist on the page as platforms. A mode that changes colours recolours the actual page. No synthetic DOM nodes to substitute for real content.

## Mode categories

**Ambient effects** run non-modally alongside normal browsing. They add atmosphere — fog, shadows, flickering — without blocking interaction or demanding attention. The page stays readable and usable (or intentionally less readable, within the Halloween theme).

**Games and interactions** can take focus and go modal. They must be grounded in the actual page: a platformer uses real visible elements as terrain, a haunting uses real text and images as targets. The page itself is the level.

## Constraints

- Keep original page structure and all interactive elements working. Visual changes are fine; breaking navigation or input is not.
- Every mode must be trivially clearable (Esc, popup button, or overlay quit action).
- Switching modes stops the previous one cleanly.
- Reduced motion must be respected.
- Modes receive a shared context and do not call extension APIs directly.

## Existing modes

**Haunt** is a non-blocking ambient effect: drifting fog and ghosts overlay the page while it stays fully usable.

**Pagefall** is a modal game: a stickman drops across ledges derived from real visible page elements while descending fire gives chase. It demonstrates that games grounded in real page geometry are in scope.

New modes belong in the same extension, not separate ones.

## Cross-browser

Chrome, Edge, and Firefox support is part of implementing any feature. Do not make the user request ports separately. Report unverified browser behavior honestly.
