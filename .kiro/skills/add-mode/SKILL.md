---
name: add-mode
description: Add or change a Spookify effect or game mode through the shared runtime, automatic catalog, and three-browser build. Use for new hauntings, mode behavior, or mode lifecycle changes.
---

# Add a Spookify mode

Implement the user's mode in `src/modes/<lowercase-id>/`. Read `docs/modes.md` for the small `mode.json` and `startMode(context)` contract; the existing Haunt and Pagefall modes are working examples.

The build discovers mode folders and generates the popup/demo catalog and the same runtime for Chrome, Edge, and Firefox. Do not add a browser-specific implementation of a visual mode or edit generated `dist/` files. Put ordered local JavaScript filenames in the descriptor; nested scripts are supported. Keep top-level code free of DOM side effects so the build can validate the entry point.

Use the supplied `stage`, `signal`, `close`, `finish`, and motion preference. Bind events with the signal and cancel animation frames on abort. Ambient modes leave the page interactive; modal modes are games. Preserve the source page and respect reduced motion.

Browser portability is part of completing the implementation. Apply `../browser-compatibility/SKILL.md` for completion checks and new WebExtension or web-platform APIs. A normal mode needs no new permission or target patch. If the feature truly needs a new extension API, put it in `src/platform/` and document its permissions and support rather than scattering browser checks through the mode.
