// dev.to ornaments: corner cobwebs drawn in the Spookify Shadow DOM stage.
// Loaded the way scripts/lib/project.mjs loads every package script: the file is
// concatenated into a function scope, so it uses plain declarations, no import/export,
// and no extension APIs. Tests can run it with node:vm and read the function
// declarations from the context. startSite(context) at the end is the entry point.

// Timing for the inactivity sequence (task 4.2). Declared here so they stay named constants.
const IDLE_THRESHOLD_MS = 5000;
const CREEP_DURATION_MS = 6000;
const STAGE_HOLD_MS = 1000;
const STAGE_FADE_MS = 400; // must stay at least 300
const REDUCED_FADE_MS = 600; // must stay at least 600
const FADE_OUT_MS = 400;
// Darkness_Overlay profile at full extent (Requirement 10.12).
const OVERLAY_DEPTH_PERCENT = 40;
const OVERLAY_EDGE_ALPHA = 0.97;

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
// Darkness grows inward from the four viewport edges and the Ghost appears in three stages after IDLE_THRESHOLD_MS
// without User_Activity. Any activity cancels it. Nothing here flashes: every change is a
// one-way fade, so the 3 flashes per second cap holds by construction. Because a new
// sequence needs a full IDLE_THRESHOLD_MS of quiet, the visuals also cannot restart faster than that.

const IDLE_ACTIVITY_EVENTS = ['scroll', 'click', 'pointermove', 'keydown', 'touchstart'];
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

// Profile of one edge gradient at full extent: [distance from the edge in % of that axis, alpha].
// The Readable_Centre starts at 35%, where one gradient is at most 0.07; two overlapping
// give 1 - 0.93^2 = 0.135, under 0.15. Scaling depth and alpha by extent only lowers both.
const OVERLAY_PROFILE = [
  [0, OVERLAY_EDGE_ALPHA],
  [20, 0.55],
  [30, 0.15],
  [35, 0.07],
  [OVERLAY_DEPTH_PERCENT, 0],
];

function clampExtent(extent) {
  return Math.min(1, Math.max(0, Number(extent) || 0));
}

// Alpha of one edge gradient at `distance` percent from its edge, for extent 0..1.
function edgeAlphaAt(distance, extent) {
  const e = clampExtent(extent);
  if (e === 0 || distance >= OVERLAY_DEPTH_PERCENT * e) return 0;
  const scaled = distance / e; // position on the full-extent profile
  for (let index = 1; index < OVERLAY_PROFILE.length; index += 1) {
    const [x1, a1] = OVERLAY_PROFILE[index];
    if (scaled <= x1) {
      const [x0, a0] = OVERLAY_PROFILE[index - 1];
      return e * (a0 + ((a1 - a0) * (Math.max(0, scaled) - x0)) / (x1 - x0));
    }
  }
  return 0;
}

// Combined overlay alpha at a viewport point (percent of width and height) for extent 0..1.
function overlayAlphaAt(xPercent, yPercent, extent) {
  let clear = 1;
  for (const distance of [xPercent, 100 - xPercent, yPercent, 100 - yPercent]) {
    clear *= 1 - edgeAlphaAt(distance, extent);
  }
  return 1 - clear;
}

// Paints the overlay for extent 0..1: four near-black edge gradients, one per side, whose
// stop positions and alphas are scaled by the extent.
function darknessBackground(extent) {
  const e = clampExtent(extent);
  const stops = OVERLAY_PROFILE
    .map(([position, alpha]) => 'rgba(6, 0, 12, ' + (alpha * e).toFixed(3) + ') ' + (position * e).toFixed(2) + '%')
    .join(', ');
  return ['to bottom', 'to top', 'to right', 'to left']
    .map((direction) => 'linear-gradient(' + direction + ', ' + stops + ')')
    .join(', ');
}

// Number of elements already in the stage, counting nested ones (cobwebs, overlay, ghost, images).
function stageElementCount(stage) {
  let count = 0;
  const walk = (node) => {
    for (const child of node.children || []) { count += 1; walk(child); }
  };
  walk(stage);
  return count;
}

// The three Jumpscare_Images come from the generated jumpscare-images.js, which the build loads
// before this file in the same scope. typeof guards the case where that file is missing.
const JUMPSCARE_STAGES = ['lurking', 'reaching', 'jumpscare'];
// Worst case for one sequence: overlay (1) + ghost container (1) + the larger of three images
// or the SVG ghost (svg, body path and two eyes = 4).
const SEQUENCE_ELEMENT_BUDGET = 6;

function readJumpscareSources() {
  if (typeof JUMPSCARE_IMAGES === 'undefined' || !JUMPSCARE_IMAGES || JUMPSCARE_IMAGES.length < JUMPSCARE_STAGES.length) return null;
  const sources = [];
  for (let index = 0; index < JUMPSCARE_STAGES.length; index += 1) {
    const entry = JUMPSCARE_IMAGES[index];
    if (!entry || typeof entry.src !== 'string' || !entry.src) return null;
    sources.push(entry.src);
  }
  return sources;
}

// Options (all but stage and signal are optional and default to the page globals):
//   stage, signal, reducedMotion (boolean at start), target (activity event target, window),
//   matchMedia, setTimer, clearTimer, raf, cancelRaf, now.
// Returns { arm, start, getState, getReducedMotion }.
// getState is 'idle', 'creeping', 'lurking', 'reaching' or 'jumpscare'. 'jumpscare' is terminal
// until User_Activity. A new sequence is built from scratch, so it always starts at 'lurking'.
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
  let ghost = null; // container holding the three images, or the SVG fallback
  let ghostImages = []; // the three <img> elements, in stage order; empty in SVG mode
  let ghostSvg = null; // the SVG fallback, once shown
  let imageListeners = []; // { image, handler } so error handlers can be removed first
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
  function fadeMs() { return sequenceReduced ? REDUCED_FADE_MS : STAGE_FADE_MS; }

  function clearHandles() {
    if (timerHandle !== null) { clearTimer(timerHandle); timerHandle = null; }
    if (rafHandle !== null) { cancelRaf(rafHandle); rafHandle = null; }
  }

  // One-shot timer. The callback is a no-op once the signal aborted or the state moved on
  // from `expected`, so a late callback after a reset cannot change anything.
  function schedule(expected, delay, fn) {
    if (timerHandle !== null) clearTimer(timerHandle);
    timerHandle = setTimer(() => {
      timerHandle = null;
      if (isDead() || state !== expected) return;
      fn();
    }, delay);
  }

  function removeNow(element) { if (element) element.remove(); }

  function flushRetiring() {
    while (retiring.length) {
      const entry = retiring.pop();
      clearTimer(entry.handle);
      removeNow(entry.element);
    }
  }

  // Fades an element out, then removes it.
  function retire(element) {
    if (!element) return;
    element.style.transition = 'opacity ' + FADE_OUT_MS + 'ms linear';
    element.style.opacity = '0';
    const entry = { element, handle: null };
    entry.handle = setTimer(() => {
      if (isDead()) return;
      const index = retiring.indexOf(entry);
      if (index >= 0) retiring.splice(index, 1);
      removeNow(element);
    }, FADE_OUT_MS);
    retiring.push(entry);
  }

  function detachImageListeners() {
    for (const { image, handler } of imageListeners) {
      if (typeof image.removeEventListener === 'function') image.removeEventListener('error', handler);
      if (image.onerror === handler) image.onerror = null;
    }
    imageListeners = [];
  }

  function teardownVisuals(animated) {
    detachImageListeners(); // first, so a late error cannot rebuild a fallback
    const oldOverlay = overlay;
    const oldGhost = ghost;
    overlay = null;
    ghost = null;
    ghostImages = [];
    ghostSvg = null;
    if (!animated) { removeNow(oldOverlay); removeNow(oldGhost); return; }
    retire(oldOverlay);
    retire(oldGhost);
  }

  function startTimer() {
    if (timerHandle !== null) clearTimer(timerHandle);
    timerHandle = setTimer(onThreshold, IDLE_THRESHOLD_MS);
  }

  // The single cleanup path (reset, hidden-tab pause, abort). Clears the timer and animation
  // frame, removes `error` handlers first, then removes the overlay and the ghost container
  // with all images and nulls the references. `animated` fades the visuals out first; otherwise
  // they and any fading leftovers are removed at once.
  function dispose(animated) {
    clearHandles();
    teardownVisuals(animated);
    if (!animated) flushRetiring();
    state = 'idle';
  }

  // Cancels any running sequence, then restarts the idle timer (Requirement 10.6, 10.7, 10.25).
  function resetSequence(animated) {
    if (state !== 'idle') dispose(animated);
    else clearHandles();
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

  // The ghost container covers the viewport but ignores pointer events. Images fill it and are
  // shown by opacity only; the SVG fallback sits at the bottom centre.
  function createGhostContainer() {
    const element = markInertDecoration(doc.createElement('div'), 'ghost');
    const style = element.style;
    style.top = '0';
    style.right = '0';
    style.bottom = '0';
    style.left = '0';
    style.display = 'flex';
    style.alignItems = 'flex-end';
    style.justifyContent = 'center';
    style.zIndex = '2';
    style.opacity = '1';
    return element;
  }

  function createJumpscareImage(src) {
    const image = doc.createElement('img');
    image.setAttribute('aria-hidden', 'true');
    image.setAttribute('draggable', 'false');
    image.setAttribute('decoding', 'async');
    image.draggable = false;
    image.decoding = 'async';
    const style = image.style;
    style.position = 'absolute';
    style.top = '0';
    style.left = '0';
    style.width = '100%';
    style.height = '100%';
    style.objectFit = 'contain';
    style.objectPosition = 'center bottom';
    style.pointerEvents = 'none';
    style.opacity = '0';
    image.src = src;
    return image;
  }

  function addSvgGhost() {
    if (!ghost || ghostSvg) return;
    ghostSvg = createGhostSvg(doc);
    const style = ghostSvg.style;
    style.width = GHOST_SIZE;
    style.height = GHOST_SIZE;
    style.maxWidth = GHOST_MAX_SIZE;
    style.maxHeight = GHOST_MAX_SIZE;
    style.pointerEvents = 'none';
    style.opacity = '0';
    ghost.append(ghostSvg);
  }

  // First image error (for example a CSP img-src block): drop every image and show the SVG
  // ghost instead, keeping the state timing. Raises nothing.
  function onImageError() {
    if (isDead() || !ghost || ghostSvg) return;
    detachImageListeners();
    for (const image of ghostImages) removeNow(image);
    ghostImages = [];
    addSvgGhost();
    if (state === 'lurking' || state === 'reaching' || state === 'jumpscare') {
      ghostSvg.style.transition = 'opacity ' + fadeMs() + 'ms linear';
      ghostSvg.style.opacity = '1';
    }
  }

  function buildGhost() {
    ghost = createGhostContainer();
    const sources = readJumpscareSources();
    if (!sources) { addSvgGhost(); return; }
    ghostImages = sources.map(createJumpscareImage);
    for (const image of ghostImages) {
      const handler = () => onImageError();
      imageListeners.push({ image, handler });
      if (typeof image.addEventListener === 'function') image.addEventListener('error', handler, { once: true, signal });
      else image.onerror = handler;
      ghost.append(image);
    }
  }

  // Shows the Jumpscare_Stage `name`: the new image fades in as the previous one fades out.
  // In SVG mode the one ghost fades in at the first stage and stays.
  function showStage(name) {
    if (!ghost) return;
    const transition = 'opacity ' + fadeMs() + 'ms linear';
    if (ghostSvg) {
      ghostSvg.style.transition = transition;
      ghostSvg.style.opacity = '1';
      return;
    }
    const index = JUMPSCARE_STAGES.indexOf(name);
    ghostImages.forEach((image, position) => {
      if (position !== index && position !== index - 1) return; // never touch a later stage
      image.style.transition = transition;
      image.style.opacity = position === index ? '1' : '0';
    });
  }

  // Moves from `from` to `to` and, unless `to` is the last stage, schedules the next move after
  // the fade plus the hold, so each stage is fully shown for STAGE_HOLD_MS before the next one starts.
  function advanceStage(from, to) {
    if (isDead() || state !== from) return;
    state = to;
    showStage(to);
    const next = JUMPSCARE_STAGES[JUMPSCARE_STAGES.indexOf(to) + 1];
    if (next) schedule(to, fadeMs() + STAGE_HOLD_MS, () => advanceStage(to, next));
  }

  // Runs onFrame(progress 0..1) once per animation frame for `duration` ms, then onDone.
  function animate(duration, onFrame, onDone) {
    const began = now();
    const step = () => {
      rafHandle = null;
      if (isDead() || state !== 'creeping') return;
      const progress = Math.min(1, Math.max(0, (now() - began) / duration));
      onFrame(progress);
      if (progress >= 1) onDone();
      else rafHandle = raf(step);
    };
    rafHandle = raf(step);
  }

  function endCreep() { advanceStage('creeping', 'lurking'); }

  function onThreshold() {
    timerHandle = null;
    if (isDead() || state !== 'idle' || isHidden()) return;
    flushRetiring();
    state = 'creeping';
    sequenceReduced = reduced; // the preference is read once per sequence (Requirement 10.18)
    if (stageElementCount(stage) + SEQUENCE_ELEMENT_BUDGET > MAX_STAGE_ELEMENTS) {
      // No room for decoration: still walk the states so activity handling stays uniform.
      schedule('creeping', sequenceReduced ? REDUCED_FADE_MS : CREEP_DURATION_MS, endCreep);
      return;
    }
    overlay = createOverlay();
    buildGhost(); // images are created now, hidden, so a CSP block shows up during the creep
    stage.append(overlay);
    stage.append(ghost);
    if (sequenceReduced) {
      // Final extent at once, shown by a simple opacity transition.
      overlay.style.background = darknessBackground(1);
      overlay.style.opacity = '0';
      const shownOverlay = overlay;
      rafHandle = raf(() => {
        rafHandle = null;
        if (isDead() || state !== 'creeping' || overlay !== shownOverlay) return;
        shownOverlay.style.transition = 'opacity ' + REDUCED_FADE_MS + 'ms linear';
        shownOverlay.style.opacity = '1';
      });
      schedule('creeping', REDUCED_FADE_MS, endCreep);
      return;
    }
    overlay.style.background = darknessBackground(0);
    animate(CREEP_DURATION_MS, (progress) => {
      if (overlay) overlay.style.background = darknessBackground(progress);
    }, endCreep);
  }

  function onActivity() {
    if (isDead() || !armed || isHidden()) return;
    resetSequence(true);
  }

  function onVisibility() {
    if (isDead() || !armed) return;
    if (isHidden()) {
      // Pause: drop timers and any running sequence without animating.
      dispose(false);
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
    signal.addEventListener('abort', () => dispose(false), { once: true });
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
