---
inclusion: always
---

# Technology and completion rules

Use plain JavaScript, Canvas 2D or scoped DOM, Manifest V3, and a dependency-free Node.js 22+ build. Browser-test tooling is development-only. Keep shipped runtime code local and offline. Modes receive a shared context; they do not call extension APIs directly. Injection uses the browser's default isolated world after a toolbar action.

Treat the source page as read-only. Mount visuals in the supplied Shadow DOM stage. Use the lifetime AbortSignal for listeners and stop frames/timers on abort. Keep physics separate from artwork, cap particles and DOM sampling, and support reduced motion. The shared runtime owns switching, replay, dialogs, resize/pagehide cleanup, and focus restoration.

After a runtime, mode, popup, API, manifest, or build change, complete the browser-compatibility skill without waiting for the user to ask. Review docs only for new or changed APIs/options or support assumptions. Prefer the MDN and Microsoft Learn MCPs for their official docs, Google Developer Knowledge when configured for Chrome docs, and direct official-page lookup as fallback. Context7 is for libraries; Chrome DevTools is for runtime debugging. Never infer three-browser success from matching build files alone.

Keep permission additions explained in config/permissions.json and adapter calls in config/browser-apis.json. Run npm run verify and available browser smoke tests. State which actual browsers and extension paths were exercised. Ignore dist/ and reports as edit targets; do not loop a completed completion review.

