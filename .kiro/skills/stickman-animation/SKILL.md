---
name: stickman-animation
description: Design and implement small side-view stickman poses and pixel-art sprite-sheet animation for idle, running, jumping, falling, landing, and defeat in Pagefall.
---

# Animate the stickman

1. Read the pose code in `src/modes/pagefall/effects.js` and player state in `src/modes/pagefall/game.js`. Keep animation independent of collision. Anchor every pose to the player's feet. Use facing to mirror the pose.
2. Block idle, run, rise, fall, and land. Exaggerate the silhouette at game scale. Give run a readable contact, passing, and airborne pose. Add a short landing compression with a recovery. A small scarf can convey follow-through.
3. Start with code-drawn poses. When a sprite sheet is requested, use a single consistent source character. Use the configured Sprite Fusion MCP if available or draw and tag frames in Aseprite. Ask for a contact sheet before committing to an entire set.
4. For assets, keep a fixed frame cell and origin, transparent background, restrained palette, and local bundle paths. Render with nearest-neighbor scaling. Inspect idle through landing at 1× and 2× and check reduced motion.

