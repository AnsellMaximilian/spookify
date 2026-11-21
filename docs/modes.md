# Adding a mode

Describe the feature normally in Kiro, for example: “Add a cobweb mode that draws webs in the page corners and clears on Esc.” The always-included steering and completion hook make browser compatibility part of the work. `/add-mode` is available when you want to invoke the workflow explicitly.

## Two files to start

Create `src/modes/cobwebs/mode.json`:

```json
{
  "name": "Cobwebs",
  "description": "A few corners the cleaners missed.",
  "category": "Atmosphere",
  "sigil": "✦",
  "controls": "Keep browsing · Esc clears the webs",
  "modal": false,
  "order": 30,
  "scripts": ["index.js"]
}
```

Create `index.js` in that directory:

```js
function startMode({ stage, signal, reducedMotion, addStyles }) {
  addStyles('.web { position:absolute; top:0; right:0; color:#d8e6cc; }');
  const web = document.createElement('div');
  web.className = 'web';
  web.textContent = '✦'; // Replace with the requested drawing or effect.
  stage.append(web);
  // Bind listeners with { signal }; cancel frames/timers on abort.
}
```

The directory name is the ID. The build discovers all mode directories and generates `modes.json`, the popup/demo choices, and one shared `spookify.js` for every browser. No manual registry, new browser entry point, or build-script edit is needed. Script filenames may include nested directories; list every JavaScript file in execution order. The default is `["index.js"]`. Optional `order` defaults to 100.

Scripts are ordinary bundled JavaScript, not ES modules. Each mode has a separate function scope, so helper names do not collide with other modes. Define a synchronous `startMode(context)` entry point and keep top-level code free of DOM access or side effects. The build evaluates definitions in an empty sandbox to verify the entry point.

## Runtime context

| Field | Use |
| --- | --- |
| `stage` | Mount all mode-owned DOM or Canvas here. The runtime removes the whole overlay on stop. |
| `shell` | The surrounding dialog or ambient container. Bind modal game keyboard events here. |
| `signal` | Mode lifetime. Use it with event listeners, and cancel animation frames, timers, observers, or other work on abort. |
| `reducedMotion` | Motion preference sampled at launch. Prefer static artwork and fewer particles when true. |
| `addStyles(css)` | Add mode CSS inside the Shadow DOM with a constructable stylesheet, including on pages that block inline style elements. |
| `close()` | Stop the mode and remove its overlay. |
| `finish(message)` | Show a result and replay button. A game must stop scheduling its simulation frames when it finishes. |

Use `modal: false` for ambient effects: the original page remains interactive, and the shared toolbar plus Esc can clear the effect. Use `modal: true` for keyboard-controlled games: a dialog captures focus, provides Quit/replay, and restores focus on stop.

Only one mode runs at a time. Launching the same mode again is idempotent. Switching modes aborts the old lifetime before starting the next. Resize and pagehide stop the active mode. Modes should preserve original page nodes, styles, inputs, and scroll position.

The shipped runtime runs offline in the top frame of the current viewport. No runtime package downloads, server, or MCP connection is needed. If a future mode needs files, persistent state, background activity, or a new browser API, implement the shared infrastructure as part of that feature rather than embedding browser-specific calls in a mode.

## Examples and checks

- `src/modes/haunt/`: nonblocking Canvas fog and ghosts, with a static reduced-motion rendering.
- `src/modes/pagefall/`: page geometry, player physics, procedural stickman/fire art, and result/replay.
- `npm run verify`: mode contract, permissions, API declarations, syntax, generated outputs, and Node behavior tests.
- `npm run test:browsers`: shared fixture in Chrome, Edge, and Playwright Firefox. New modes automatically join the launch/clear test.

Keep browser APIs in `src/platform/extension.js`. Normal visual modes can share the existing `activeTab` and `scripting` access. The [compatibility workflow](compatibility.md) handles documentation and target decisions.
