# Devpost mortuary asset handoff

The requested deliverable is an asset pack for the reference design. The live theme has not been restyled by this pack. Start with `preview.html` to see the actual exported assets assembled into a component study, then read `manifest.json` for dimensions, sizes, intended uses and hashes. `validation.json` records exact opposite-edge pixel comparisons and transparency counts.

## Files to use

- `textures/`: five small, lossless WebP tiles; every tile repeats in **both axes**. Dark enamel, aged steel, ivory paper, ribbed metal, and sparse transparent grime.
- `hardware/`: eight tightly cropped WebP alpha cutouts: drawer pull, retaining clip, wax seal, blank eyelet paper tag, twine loop, open label holder, weathered coffin bezel and weathered drawer/sign bezel. Never repeat these as whole-page backgrounds. Use nine-slicing for the two bezels.
- `vectors/`: eight lightweight, self-contained SVG details: chamfered coffin frame, straight plate frame, rivet, slotted screw, compass/crescent ornament, hero sigil, blank inventory stamp border and blank metal label plaque.
- `extension-assets.css`: **ready-to-use `data:` URL custom properties**, with no `@import`, network or extension URLs. Variable names are `--mk-<asset-id>`. Declare this file before `theme.css` or copy only the variables you use into the existing `body.controller-home` rule. The `.mk-preview` scope is for the catalogue and may be removed from the production copy.
- `masters/`: full-resolution generated PNGs. Development sources only; never embed or ship this folder.
- `prompts.json`: the built-in image generation prompts. Frames and simple ornament linework are code-native SVGs, consistent with the existing theme's vector approach.

## Match the reference by material and placement

| Reference area | Assets and suggested treatment |
| --- | --- |
| Page canvas, navigation, dark cabinet carcass | `enamel-dark`, repeat at `256px 256px`; preserve a dark green fallback. |
| Ribbed wall behind the hero sign | `ribbed-metal`, repeat at `384px 384px`. Put the sign over the wall rather than repeating a complete sign. |
| Hero sign, search surround, submission panels | Dark enamel, `drawer-bezel`, restrained inset shadows. The bezel includes corner screws. `plate-frame` is a simpler vector alternative. |
| Submission panel handle | `drawer-pull`, about 112–132 CSS px wide. Preserve aspect ratio and leave real content above it. |
| Small pinned submission case slip | Use a rectangle of `paper-ivory`, a retaining `binder-clip` about 14–20px wide, and existing case text. The large eyelet tag belongs on coffin faces. |
| Coffin lid | `steel-aged` at `320px 320px`, `coffin-bezel` around it, `compass-ornament` at 180–280px wide above its paper face. The bezel includes rivets; `coffin-frame` is a simpler vector alternative. |
| Coffin paper face | `case-tag` as a no-repeat image, kept close to its original aspect ratio; live card title/status/metrics over the blank region. Use paper texture plus CSS chamfered corners for substantially different proportions. |
| Left tag attachment | The tag has its own eyelet; `twine-loop` goes through it. Do not add a second eyelet. |
| Bottom-right red seal | `wax-seal`, usually 42–56px square. It is decoration; it must not cover the real card link or metadata. |
| Specimen-index cabinet | Dark enamel outer shell, steel row backgrounds, individual 44–56px drawer pulls, small ivory number plates and a `label-holder` or `label-plate` for the heading. |
| Search input and paper labels | `paper-ivory` behind live dark text; separate the dark metal outer casing from the light input. |
| Grimy recesses | Sparse `grime-overlay`, repeat at `224px 224px`, preferably on local decoration layers at 0.12–0.25 opacity. Do not dim the entire page and its text with it. |
| Featured vertical strip | Dark enamel, thin CSS bevel, existing live FEATURED text with `writing-mode: vertical-rl`. No extra baked label art needed. |
| Demon interior | Reuse the existing `DEMON_IMAGES` cutouts and assignment mechanism in this repo. Give the cavity a near-black CSS gradient; do not duplicate existing demon art into this kit. |

## Integrate with this repository

The build in `scripts/lib/project.mjs` deliberately ships declared CSS and JS only. It does not copy arbitrary asset files out of `src/sites/devpost/`. Relative URLs in injected CSS resolve against the visited page, so **do not** paste `url(assets/...)` into the extension theme. Do not add `web_accessible_resources`, host permissions, external image hosts or runtime image processing for this pack.

1. Copy the generated token CSS to `src/sites/devpost/material-assets.css` (or merge selected declarations into `theme.css`). Add `material-assets.css` before `theme.css` in `site.json.styles` if using a separate file. All URLs are already embedded. Keep `assets/` and this catalogue as development files.
2. Update material declarations within the existing rules rather than blindly appending competing `background` shorthands. Retain any necessary bevel, rivet, state and demon layers. Every `background-image` layer needs a corresponding `background-size`, `background-position` and `background-repeat` value.
3. Keep selectors scoped to `body.controller-home`; reuse surveyed anchors in `site.json`. When adding a new dependency on page structure, survey and declare its anchor. Do not treat the catalogue's `.coffin`/`.drawer` classes as live Devpost selectors.
4. Preserve the page's real text, logos, link targets, form semantics, ad regions and layout. No screenshots, brand logo replacements, dummy rows or fake hackathons are needed. All catalogue text is preview content only.
5. Keep the existing bestiary, demon assignment, clear/restore and reduced-motion behavior. Decorative layers must use empty content, `pointer-events: none`, and avoid introducing accessibility labels. Preserve visible focus rings. Reduce detail at narrow card widths before hiding live information.
6. Check data-image rendering under the live site's CSP. This pack follows the repository's existing inline-image contract; it does not prove CSP behavior on a future Devpost page. Run the existing package verification and actual browser checks after integration.

The existing theme already uses all four main card pseudo-elements: `.hackathon-tile::before` is the demon cavity; `::after` is the moving lid; `> a.tile-anchor::before` is the case number; `> a.tile-anchor::after` is the seal. **Do not allocate a handle by overwriting one of these roles.** Add the handle to a free background-image layer of the relevant existing element, or use the existing Shadow DOM stage if a new independent visual is truly necessary. Do not insert decorative wrappers into page DOM.

## Layer recipes

These are material recipes to merge into existing rules, not an automatically applied restyle. Preserve the appropriate current layout and state declarations.

```css
/* Dark enamel panel with a local sheen; no repeating bevels or rivets. */
background-color: #14221d;
background-image:
  linear-gradient(180deg, rgb(223 222 188 / 7%), transparent 28%, rgb(0 0 0 / 20%)),
  var(--mk-enamel-dark);
background-size: 100% 100%, 256px 256px;
background-position: center, 0 0;
background-repeat: no-repeat, repeat;

/* A drawer front with one handle; it must have bottom padding for the handle. */
background-color: #657065;
background-image: var(--mk-drawer-pull), var(--mk-steel-aged);
background-size: 128px auto, 320px 320px;
background-position: center bottom 7px, 0 0;
background-repeat: no-repeat, repeat;

/* Paper behind real, selectable text. Recheck contrast over actual pixels. */
background-color: #e0d6bc;
background-image: var(--mk-paper-ivory);
background-size: 320px 320px;
background-repeat: repeat;
color: #1d251c;

/* Nine-slice weathered frame: corners stay fixed; center stays transparent. */
border: 32px solid transparent;
border-image-source: var(--mk-coffin-bezel);
border-image-slice: 76;
border-image-repeat: stretch;
/* drawer-bezel: slice 42, border 12–18px. Do not set fill. */
/* Simpler SVG alternatives: coffin-frame 26/26px; plate-frame 12/12px. */
```

For a chamfered shape, clip the backing surface to a matching chamfered polygon so rectangular material does not show outside the bezel's transparent outer corners. Keep a clipping wrapper off live links if it would cut off the focus outline; the moving lid pseudo-element can be clipped independently. The catalogue demonstrates the frame treatment on its own sample elements.

Match the reference's typography with the existing serif stack; no font download is required. Add small letter-spaced uppercase labels and monospace case numbers as actual text where the current implementation permits it. Assets alone will not change the live page's layout into the screenshot; the coffin proportions, dark/light material separation, bevels, spacing and reserved hardware areas must be implemented in CSS.

## Export and repeat verification

`node assets/devpost/mortuary-kit/build-kit.mjs` exports the generated masters. It uses development-only `sharp`, found in an existing install or the Codex runtime bundle. Set `SPOOKIFY_IMAGE_TOOL_ROOT` to another installed package directory if needed. Nothing is added to shipped runtime dependencies or the project's main build.

The export resizes textures, feathers narrow bands at opposing boundaries and locks their outermost pixels to the same RGBA values. Palette quantisation uses no dithering and WebP is lossless, so opposite edges remain **pixel-identical in the delivered files**. The centers are preserved; the tiles are not mirrored into obvious four-way symmetry. This removes hard boundary discontinuities; it does not make a small pattern mathematically non-repeating. The offline preview includes 2×2 repeats and a scale slider to inspect perceptual repetition.

Hardware is cropped from real alpha, resized with that alpha, and encoded as WebP with full-quality alpha. The original PNGs remain available. Never color-key the black/white viewer backing from these images. CSS background layers cannot have individual opacity: use a dedicated existing pseudo-element or stage layer if you need independent grime opacity.

Run `node assets/devpost/mortuary-kit/make-preview.mjs` after exporting to rebuild the catalogue. Browser and visual QA results for this pack are recorded in `preview/qa.json`. This asset delivery does not claim the integrated extension matches the reference or has been tested live.
