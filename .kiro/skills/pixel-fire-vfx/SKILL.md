---
name: pixel-fire-vfx
description: Design, tune, and preview procedural pixel-art flames, embers, smoke, shatter debris, and impact feedback for a descending fire hazard or destructible platform in Pagefall.
---

# Build readable pixel effects

1. Start with `src/modes/pagefall/effects.js`. Keep the simulation's fire front and hit timing in `src/modes/pagefall/game.js`. The art can extend past the hazard boundary while the core edge remains readable.
2. Layer a hot core, warmer moving tongues, square embers, and optional smoke. For a shatter, separate the initial flash, gravity-driven fragments, and settling dust. Keep each stage legible at the demo's pixel scale.
3. For references, browse the [Sprite Fusion fire, explosion and impact library](https://www.spritefusion.com/pixel-art-vfx) or call `list_vfx` and `get_vfx` if the Sprite Fusion MCP is enabled. Preserve the license notice for reused code.
4. Build two variations in the local fixture and capture short clips or compare snapshots at ignition, peak, and decay. Keep the effect under the particle budget and reduce flicker when motion reduction is enabled.

