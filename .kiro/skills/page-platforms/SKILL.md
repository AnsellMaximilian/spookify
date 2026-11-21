---
name: page-platforms
description: Map real website elements to one-way platformer ledges on the current viewport. Use for DOM geometry, candidate selection, overlapping collision surfaces, viewport behavior, and extension overlay cleanup.
---

# Turn page elements into a playable layout

1. Open `src/modes/pagefall/level.js` and `src/modes/pagefall/game.js`. Keep platform rectangles in viewport CSS pixels. Use rendered geometry and visible hits to prioritize headings, images, and other recognizable elements.
2. Check a text-heavy page and an empty page. Cull hidden or occluded elements, near-duplicate surfaces, and forms or navigation. Mark fallback ledges distinctly so the player can read the route.
3. Resolve platform collisions only when the player's feet cross the top while descending. Check spawn, ledge edges, drop-through, and side-to-side input. Preserve a route to the bottom exit even when page geometry is sparse.
4. Keep the original page intact. Verify quit, replay, scrolling, focus restoration, and resizing on the local fixture. Build all three targets and smoke-test the extension on a public article.

