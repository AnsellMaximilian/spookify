// dev.to ornaments: corner cobwebs drawn in the Spookify Shadow DOM stage.
// Loaded the way scripts/lib/project.mjs loads every package script: the file is
// concatenated into a function scope, so it uses plain declarations, no import/export,
// and no extension APIs. Tests can run it with node:vm and read the function
// declarations from the context. startSite(context) at the end is the entry point.

// Timing for the inactivity sequence (task 4.2). Declared here so they stay named constants.
const IDLE_THRESHOLD_MS = 10000;
const CREEP_DURATION_MS = 6000;

// Budgets shared by every scripted decoration in the stage.
const MAX_STAGE_ELEMENTS = 40;
const MAX_SAMPLED_NODES = 200;

// Cobwebs. 18vmin is the smaller of 18vw and 18vh, so a web never exceeds 20% of either side.
const COBWEB_SIZE = '18vmin';
const COBWEB_MAX_SIZE = '20vmin';
const COBWEB_OPACITY = '0.55';
const COBWEB_STROKE = '#b9b3a6';
const SVG_NS = 'http://www.w3.org/2000/svg';
// Each corner: where it sits and how the top-left drawing is mirrored into it.
const COBWEB_CORNERS = [
  { name: 'top-left', top: '0', left: '0', transform: 'none' },
  { name: 'top-right', top: '0', right: '0', transform: 'scaleX(-1)' },
  { name: 'bottom-left', bottom: '0', left: '0', transform: 'scaleY(-1)' },
  { name: 'bottom-right', bottom: '0', right: '0', transform: 'scale(-1, -1)' },
];

// Number of items the stage may hold, counting direct children only.
function stageHasRoom(stage, wanted) {
  return stage.children.length + wanted <= MAX_STAGE_ELEMENTS;
}

// Reads at most MAX_SAMPLED_NODES entries from a NodeList or array. Reading only.
function boundedSample(nodes) {
  const sample = [];
  const length = Math.min(nodes ? nodes.length : 0, MAX_SAMPLED_NODES);
  for (let index = 0; index < length; index += 1) sample.push(nodes[index]);
  return sample;
}

// One web drawn from the top-left corner (0,0) of a 100x100 box: radial strands plus sagging arcs.
function createCobwebSvg(doc) {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const strands = [[100, 0], [96, 30], [82, 58], [58, 82], [30, 96], [0, 100]];
  const rings = [22, 42, 64, 88];
  let d = '';
  for (const [x, y] of strands) d += 'M0 0L' + x + ' ' + y;
  for (const radius of rings) {
    let previous = [radius, 0];
    for (let index = 1; index < strands.length; index += 1) {
      const angle = (index / (strands.length - 1)) * (Math.PI / 2);
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      // Pull the control point toward the corner so each span sags like a real web.
      const cx = ((previous[0] + x) / 2) * 0.8;
      const cy = ((previous[1] + y) / 2) * 0.8;
      d += 'M' + previous[0].toFixed(1) + ' ' + previous[1].toFixed(1) + 'Q' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1);
      previous = [x, y];
    }
  }
  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', COBWEB_STROKE);
  path.setAttribute('stroke-width', '0.8');
  path.setAttribute('stroke-linecap', 'round');
  svg.append(path);
  return svg;
}

// Puts one cobweb in each viewport corner of the stage. Fixed positioning keeps them in
// place through scrolling and resizing, so no observer is needed. Returns the mounted wrappers.
function mountCobwebs(stage, signal) {
  const doc = stage.ownerDocument;
  const mounted = [];
  if (signal && signal.aborted) return mounted;
  if (!stageHasRoom(stage, COBWEB_CORNERS.length)) return mounted;
  for (const corner of COBWEB_CORNERS) {
    const web = doc.createElement('div');
    web.setAttribute('aria-hidden', 'true');
    web.dataset.spookifyOrnament = 'cobweb-' + corner.name;
    const style = web.style;
    style.position = 'fixed';
    for (const side of ['top', 'right', 'bottom', 'left']) if (corner[side] !== undefined) style[side] = corner[side];
    style.width = COBWEB_SIZE;
    style.height = COBWEB_SIZE;
    style.maxWidth = COBWEB_MAX_SIZE;
    style.maxHeight = COBWEB_MAX_SIZE;
    style.transform = corner.transform;
    style.opacity = COBWEB_OPACITY;
    style.pointerEvents = 'none';
    // Lowest layer in the stage; later ornaments (the ghost, the darkness) sit above.
    style.zIndex = '0';
    web.append(createCobwebSvg(doc));
    stage.append(web);
    mounted.push(web);
  }
  if (signal) signal.addEventListener('abort', () => { for (const web of mounted) web.remove(); }, { once: true });
  return mounted;
}

// ---- Idle_Sequence (task 4.2) ----
// Darkness grows inward from the four viewport edges and a Ghost rises after IDLE_THRESHOLD_MS
// without User_Activity. Any activity cancels it. Nothing here flashes: every change is a
// one-way fade or slide, so the 3 flashes per second cap holds by construction. Because a new
// sequence needs a full IDLE_THRESHOLD_MS of quiet, the visuals also cannot restart faster than that.

const IDLE_ACTIVITY_EVENTS = ['scroll', 'click', 'pointermove', 'keydown', 'touchstart'];
// The overlay only ever paints the outer 25% of each axis, so the centre 50% stays at 0%
// darkness (limit 50%) and page text inside the outer 25% band is never darkened.
const DARKNESS_MAX_DEPTH_PERCENT = 25;
const DARKNESS_MAX_ALPHA = 0.85;
const GHOST_RISE_MS = 2500;
const REDUCED_FADE_MS = 600;
const FADE_OUT_MS = 400;
const GHOST_SIZE = '24vmin';
const GHOST_MAX_SIZE = '240px';
const GHOST_FILL = '#e9e6dc';
const GHOST_EYE_FILL = '#14101a';

// Marks an element as decoration only: hidden from assistive tech, inert, not focusable.
function markInertDecoration(element, name) {
  element.setAttribute('aria-hidden', 'true');
  element.dataset.spookifyOrnament = name;
  element.style.position = 'fixed';
  element.style.pointerEvents = 'none';
  return element;
}

// Sheet ghost: rounded head, wavy hem, two eye holes. Shapes only, no text.
function createGhostSvg(doc) {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 120');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const body = doc.createElementNS(SVG_NS, 'path');
  body.setAttribute('d', 'M10 120V50C10 22 28 4 50 4S90 22 90 50V120L77 108L63 120L50 108L37 120L23 108Z');
  body.setAttribute('fill', GHOST_FILL);
  body.setAttribute('fill-opacity', '0.9');
  svg.append(body);
  for (const cx of [37, 63]) {
    const eye = doc.createElementNS(SVG_NS, 'ellipse');
    eye.setAttribute('cx', String(cx));
    eye.setAttribute('cy', '48');
    eye.setAttribute('rx', '6');
    eye.setAttribute('ry', '9');
    eye.setAttribute('fill', GHOST_EYE_FILL);
    svg.append(eye);
  }
  return svg;
}

// Paints the overlay for extent 0..1: four edge gradients that each reach inward at most
// DARKNESS_MAX_DEPTH_PERCENT of their own axis.
function darknessBackground(extent) {
  const depth = (extent * DARKNESS_MAX_DEPTH_PERCENT).toFixed(2);
  const alpha = (extent * DARKNESS_MAX_ALPHA).toFixed(3);
  const solid = 'rgba(6, 0, 12, ' + alpha + ')';
  const clear = 'rgba(6, 0, 12, 0)';
  return ['to bottom', 'to top', 'to right', 'to left']
    .map((direction) => 'linear-gradient(' + direction + ', ' + solid + ' 0%, ' + clear + ' ' + depth + '%)')
    .join(', ');
}

// Options (all but stage and signal are optional and default to the page globals):
//   stage, signal, reducedMotion (boolean at start), target (activity event target, window),
//   matchMedia, setTimer, clearTimer, raf, cancelRaf, now.
// Returns { arm, start, getState, getReducedMotion }. getState is 'idle', 'creeping' or 'risen'.
function createIdleSequence(options) {
  const { stage, signal } = options;
  const doc = stage.ownerDocument;
  const target = options.target || globalThis;
  const setTimer = options.setTimer || ((fn, ms) => globalThis.setTimeout(fn, ms));
  const clearTimer = options.clearTimer || ((handle) => globalThis.clearTimeout(handle));
  const raf = options.raf || ((fn) => globalThis.requestAnimationFrame(fn));
  const cancelRaf = options.cancelRaf || ((handle) => globalThis.cancelAnimationFrame(handle));
  const now = options.now || (() => globalThis.performance.now());
  const matchMediaFn = options.matchMedia || (typeof globalThis.matchMedia === 'function' ? (query) => globalThis.matchMedia(query) : null);

  let state = 'idle';
  let reduced = Boolean(options.reducedMotion);
  let armed = false;
  let timerHandle = null;
  let rafHandle = null;
  let overlay = null;
  let ghost = null;
  let sequenceReduced = false;
  const retiring = []; // elements fading out, each with its removal timer
  const api = {
    arm, start: arm,
    getState: () => state,
    getReducedMotion: () => reduced,
  };
  if (signal.aborted) return api;

  function isDead() { return signal.aborted; }
  function isHidden() { return Boolean(doc.hidden) || doc.visibilityState === 'hidden'; }

  function clearHandles() {
    if (timerHandle !== null) { clearTimer(timerHandle); timerHandle = null; }
    if (rafHandle !== null) { cancelRaf(rafHandle); rafHandle = null; }
  }

  function removeNow(element) { if (element) element.remove(); }

  function flushRetiring() {
    while (retiring.length) {
      const entry = retiring.pop();
      clearTimer(entry.handle);
      removeNow(entry.element);
    }
  }

  // Fades or slides an element out, then removes it. `animate` is false when hidden or aborted.
  function retire(element, hide) {
    if (!element) return;
    hide(element);
    const entry = { element, handle: null };
    entry.handle = setTimer(() => {
      if (isDead()) return;
      const index = retiring.indexOf(entry);
      if (index >= 0) retiring.splice(index, 1);
      removeNow(element);
    }, FADE_OUT_MS);
    retiring.push(entry);
  }

  function teardownVisuals(animated) {
    const oldOverlay = overlay;
    const oldGhost = ghost;
    overlay = null;
    ghost = null;
    if (!animated) { removeNow(oldOverlay); removeNow(oldGhost); return; }
    retire(oldOverlay, (el) => { el.style.transition = 'opacity ' + FADE_OUT_MS + 'ms linear'; el.style.opacity = '0'; });
    retire(oldGhost, (el) => {
      if (sequenceReduced) {
        el.style.transition = 'opacity ' + FADE_OUT_MS + 'ms linear';
        el.style.opacity = '0';
      } else {
        el.style.transition = 'transform ' + FADE_OUT_MS + 'ms ease-in';
        el.style.transform = 'translate(-50%, 110%)';
      }
    });
  }

  function startTimer() {
    if (timerHandle !== null) clearTimer(timerHandle);
    timerHandle = setTimer(onThreshold, IDLE_THRESHOLD_MS);
  }

  // Cancels any running sequence, then restarts the idle timer (Requirement 10.6, 10.7).
  function resetSequence(animated) {
    clearHandles();
    const wasActive = state !== 'idle';
    state = 'idle';
    if (wasActive) teardownVisuals(animated);
    if (isHidden()) return;
    startTimer();
  }

  function createOverlay() {
    const element = markInertDecoration(doc.createElement('div'), 'darkness');
    const style = element.style;
    style.top = '0';
    style.right = '0';
    style.bottom = '0';
    style.left = '0';
    style.zIndex = '1';
    style.opacity = '1';
    return element;
  }

  function createGhost() {
    const element = markInertDecoration(doc.createElement('div'), 'ghost');
    const style = element.style;
    style.bottom = '0';
    style.left = '50%';
    style.width = GHOST_SIZE;
    style.height = GHOST_SIZE;
    style.maxWidth = GHOST_MAX_SIZE;
    style.maxHeight = GHOST_MAX_SIZE;
    style.zIndex = '2';
    style.transform = 'translate(-50%, 110%)';
    element.append(createGhostSvg(doc));
    return element;
  }

  // Runs onFrame(progress 0..1) once per animation frame for `duration` ms, then onDone.
  function animate(duration, onFrame, onDone) {
    const began = now();
    const step = () => {
      rafHandle = null;
      if (isDead()) return;
      const progress = Math.min(1, Math.max(0, (now() - began) / duration));
      onFrame(progress);
      if (progress >= 1) onDone();
      else rafHandle = raf(step);
    };
    rafHandle = raf(step);
  }

  function onThreshold() {
    timerHandle = null;
    if (isDead() || state !== 'idle' || isHidden()) return;
    flushRetiring();
    state = 'creeping';
    sequenceReduced = reduced; // the preference is read once per sequence (Requirement 10.18)
    if (!stageHasRoom(stage, 2)) {
      // No room for decoration: still walk the states so activity handling stays uniform.
      timerHandle = setTimer(() => { timerHandle = null; if (!isDead() && state === 'creeping') state = 'risen'; }, sequenceReduced ? REDUCED_FADE_MS : CREEP_DURATION_MS);
      return;
    }
    overlay = createOverlay();
    ghost = createGhost();
    stage.append(overlay);
    if (sequenceReduced) {
      // Final extent at once, shown by a simple opacity transition. Ghost already in place.
      overlay.style.background = darknessBackground(1);
      overlay.style.opacity = '0';
      ghost.style.transform = 'translate(-50%, 0)';
      ghost.style.opacity = '0';
      stage.append(ghost);
      const shownOverlay = overlay;
      const shownGhost = ghost;
      rafHandle = raf(() => {
        rafHandle = null;
        if (isDead() || overlay !== shownOverlay) return;
        const transition = 'opacity ' + REDUCED_FADE_MS + 'ms linear';
        shownOverlay.style.transition = transition;
        shownGhost.style.transition = transition;
        shownOverlay.style.opacity = '1';
        shownGhost.style.opacity = '1';
      });
      timerHandle = setTimer(() => { timerHandle = null; if (!isDead() && state === 'creeping') state = 'risen'; }, REDUCED_FADE_MS);
      return;
    }
    overlay.style.background = darknessBackground(0);
    animate(CREEP_DURATION_MS, (progress) => {
      if (overlay) overlay.style.background = darknessBackground(progress);
    }, riseGhost);
  }

  // Darkness reached its final extent: the Ghost rises from the bottom (Requirement 10.4).
  function riseGhost() {
    if (isDead() || state !== 'creeping' || !ghost) return;
    state = 'risen';
    stage.append(ghost);
    animate(GHOST_RISE_MS, (progress) => {
      if (ghost) ghost.style.transform = 'translate(-50%, ' + ((1 - progress) * 110).toFixed(2) + '%)';
    }, () => {});
  }

  function onActivity() {
    if (isDead() || !armed || isHidden()) return;
    resetSequence(true);
  }

  function onVisibility() {
    if (isDead() || !armed) return;
    if (isHidden()) {
      // Pause: drop timers and any running sequence without animating.
      clearHandles();
      state = 'idle';
      teardownVisuals(false);
      flushRetiring();
    } else {
      resetSequence(false);
    }
  }

  function arm() {
    if (isDead() || armed) return api;
    armed = true;
    const listenerOptions = { passive: true, capture: true, signal };
    for (const name of IDLE_ACTIVITY_EVENTS) target.addEventListener(name, onActivity, listenerOptions);
    doc.addEventListener('visibilitychange', onVisibility, { passive: true, signal });
    const query = matchMediaFn ? matchMediaFn('(prefers-reduced-motion: reduce)') : null;
    if (query && typeof query.addEventListener === 'function') {
      query.addEventListener('change', (event) => { reduced = Boolean(event.matches); }, { signal });
    }
    signal.addEventListener('abort', () => {
      clearHandles();
      flushRetiring();
      removeNow(overlay);
      removeNow(ghost);
      overlay = null;
      ghost = null;
      state = 'idle';
    }, { once: true });
    if (!isHidden()) startTimer();
    return api;
  }

  return api;
}

// ---- Entry point (task 4.3) ----
// The runtime passes addStyles(css), which adopts a constructable stylesheet into the
// stage's shadow root, so these rules apply only to the stage and never reach the page.
// Positioning and sizing stay inline where each element is created; the sheet adds what
// inline styles cannot express: the print rule and the reduced-motion rule.
const STAGE_CSS = `
.stage [data-spookify-ornament] { pointer-events: none; user-select: none; }
.stage [data-spookify-ornament^="cobweb-"] { z-index: 0; }
.stage [data-spookify-ornament="darkness"] { z-index: 1; }
.stage [data-spookify-ornament="ghost"] { z-index: 2; }
.stage svg { display: block; }
@media (prefers-reduced-motion: reduce) {
  .stage [data-spookify-ornament] {
    animation: none !important;
    transition-property: opacity !important;
  }
}
@media print {
  :host, .stage, .stage * { display: none !important; }
}
`;

function startSite({ stage, signal, reducedMotion, addStyles }) {
  addStyles(STAGE_CSS);
  mountCobwebs(stage, signal);
  createIdleSequence({ stage, signal, reducedMotion }).arm();
}
