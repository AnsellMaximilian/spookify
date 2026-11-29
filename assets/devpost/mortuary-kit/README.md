# Devpost mortuary kit

21 assets for the supplied mortuary / filing-cabinet reference. All new work is contained in this folder; the existing live Devpost theme is not modified.

- Open **[preview.html](preview.html)** for the complete offline catalogue, material scale controls, alpha backing switch, assembled component study and repeat inspection.
- Give Kiro **[KIRO-HANDOFF.md](KIRO-HANDOFF.md)**. It maps each asset to the reference and the existing theme, explains the already-occupied pseudo-elements, and provides material and nine-slice recipes.
- **[extension-assets.css](extension-assets.css)** contains ready-made embedded image custom properties. Copy selected declarations or declare the file before `theme.css`; no image hosting or extra extension permissions are needed. Avoid asking an agent to read the full Base64 file into context; use the manifest and token names.
- **[manifest.json](manifest.json)** lists all dimensions, intended sizes, byte counts and SHA-256 hashes. **[validation.json](validation.json)** records repeat edges and actual alpha checks.

The five material tiles repeat in both axes: enamel, aged steel, ivory paper, vertical ribbed metal, and a sparse transparent dirt overlay. Delivered opposite-edge RGBA pixels match exactly, including after lossless WebP export. The pattern is visually inspected in a repeated grid; it is not just a prompt claim.

Eight alpha cutouts supply a drawer handle, retaining clip, wax seal, blank eyelet tag, twine loop, open label holder and two weathered metal bezels. Eight SVG details supply scalable frame alternatives, fasteners and etched line ornaments. Dynamic text and original hackathon logos stay in HTML.

The 21 individual production assets total approximately **545 KiB**; embedding the complete collection as CSS is approximately **729 KiB**. Kiro can embed a subset. Full-resolution generated PNG masters and QA screenshots are development sources, separate from those byte totals. Use the existing demon cutouts already in the project.

Raster artwork was made using the built-in image generation tool. Prompts, including the corrected grime prompt, are preserved in **[prompts.json](prompts.json)**. Deterministic development export scripts resize, crop alpha, correct tile boundaries and encode the delivery files. They do not add a runtime image library to the extension.

```powershell
node assets/devpost/mortuary-kit/build-kit.mjs
node assets/devpost/mortuary-kit/make-preview.mjs
node assets/devpost/mortuary-kit/check-preview.mjs
```

The first command needs a development install of `sharp` or the Codex bundled runtime. The last uses the project's existing Playwright tooling and installed browsers. See [preview/qa.json](preview/qa.json) for actual browser results; this is catalogue QA, not a live extension integration test.

Delivery checks: all five tile boundary checks pass in both axes, alpha cutouts contain actual transparent pixels, and all three frame/holder center apertures are fully transparent. Chrome and Edge catalogue checks pass at 1280px and 375px, including all image decodes and preview controls, with no page errors or horizontal overflow. Firefox's installed test browser crashed while creating a blank page, including a software-rendering retry; its preview result remains unverified. `npm run verify` passes all 130 existing repository tests. No live Devpost or extension injection test was performed for this asset-only delivery.
