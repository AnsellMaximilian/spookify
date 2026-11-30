// Top_Banner demon (task 8.1, Requirements 8.1-8.11 and 15.3). Scripts are concatenated into one
// scope: plain top-level declarations only, no import/export, no extension APIs. Needs STAGE_IMAGES
// (stage-images.js), so list stage-images.js before this file in site.json.
//
// Mechanism: the demon image lives in context.stage, in a frame positioned from the geometry of the
// real logo row (#challenge-header #logo-container, or the h1 inside it). #challenge-navigation is a
// child of #challenge-header, so the whole banner is never covered, only the logo row. The frame has an
// opaque plate that hides the original logo image visually; that image is never removed or changed.
// A riveted steel rim with chamfered corners (bn-rim) is drawn over the lip of the image, inside the same
// frame, so it is always exactly the size of the plate. The stage cannot inherit the page's custom
// properties (the host sits under <html>), so the two textures the rim needs are copied from <body>.
// The stage has pointer-events none, so links under the frame still work. Nothing is written onto the
// page. Everything above the "Page side" line is pure and loadable under node:vm without a DOM.

const BANNER_ANCHORS = Object.freeze(['#challenge-header #logo-container', '#challenge-header h1.header-image']);
const BANNER_CLIP_ANCHOR = '#global-nav'; // when fixed or sticky, the frame must not draw over it
const BANNER_DURATION_MS = Object.freeze({ normal: 600, reduced: 120 }); // Requirement 8.6, 8.7
const BANNER_MENU_SELECTOR = '#global-nav .dropdown'; // open menus must stay above the frame (the stage is above the page)
const BANNER_RIM = Object.freeze({ t: 16, c: 24 }); // rim thickness and outer corner chamfer, px
const BANNER_LID_MIN = 24; // narrower than this (px of visible lid) and the lid is not drawn
const BANNER_RIM_VARS = Object.freeze(['--mk-steel-aged', '--mk-rivet']);
const BANNER_FALLBACK_MAX_WIDTH = 560;
const BANNER_IMAGE_ASPECT = 299 / 896; // height / width of the stage images
const BANNER_STAGE_COUNT = 3;

const BANNER_STATE_TEXT = Object.freeze([
  'The demon sleeps in the banner. Stage 1 of 3: eyes closed.',
  'The demon stirs in the banner. Stage 2 of 3: eyes half open.',
  'The demon is awake in the banner. Stage 3 of 3: eyes fully open.',
]);
const BANNER_BANISHED_TEXT = 'The demon is banished. Only its skeleton lies in the banner.';

const BANNER_CSS = `
.bn-frame { position:absolute; left:0; top:0; overflow:hidden; pointer-events:none; contain:layout paint;
  will-change:transform; }
.bn-frame[hidden] { display:none; }
.bn-well { position:absolute; inset:0; overflow:hidden; box-shadow:inset 0 0 16px 2px rgba(0,0,0,0.85);
  clip-path:polygon(var(--t) var(--ci), var(--t) calc(100% - var(--ci)), var(--ci) calc(100% - var(--t)),
    calc(100% - var(--ci)) calc(100% - var(--t)), calc(100% - var(--t)) calc(100% - var(--ci)),
    calc(100% - var(--t)) var(--ci), calc(100% - var(--ci)) var(--t), var(--ci) var(--t)); }
.bn-plate { position:absolute; inset:0; background:linear-gradient(#17100f, #0c0807); }
.bn-img { position:absolute; inset:var(--t); width:calc(100% - 2 * var(--t)); height:calc(100% - 2 * var(--t));
  object-fit:contain; object-position:left center; }
.bn-lid { position:absolute; top:0; bottom:0; right:0; left:var(--bn-lid-left, 100%);
  background:
    var(--mk-rivet) left 9px top calc(var(--t) + 9px) / 9px 9px no-repeat,
    var(--mk-rivet) left 9px bottom calc(var(--t) + 9px) / 9px 9px no-repeat,
    radial-gradient(ellipse 70% 80% at 50% 45%, rgba(223,222,188,0.12), transparent 70%),
    linear-gradient(90deg, rgba(0,0,0,0.5), transparent 5%, transparent 92%, rgba(0,0,0,0.25)),
    linear-gradient(rgba(8,13,10,0.25), rgba(8,13,10,0.25)),
    var(--mk-steel-aged) 0 0 / 320px 320px repeat,
    #4a524a;
  box-shadow:inset 3px 0 0 #000, inset 5px 0 0 rgba(200,215,200,0.2), -8px 0 14px rgba(0,0,0,0.6); }
.bn-lid[hidden] { display:none; }
.bn-sigil { position:absolute; left:6px; top:calc(var(--t) + 6px); width:calc(100% - var(--t) - 12px); height:calc(100% - 2 * var(--t) - 12px); }
.bn-rim { position:absolute; inset:0;
  background:
    var(--mk-rivet) left 12px top 12px / 10px 10px no-repeat,
    var(--mk-rivet) right 12px top 12px / 10px 10px no-repeat,
    var(--mk-rivet) left 12px bottom 12px / 10px 10px no-repeat,
    var(--mk-rivet) right 12px bottom 12px / 10px 10px no-repeat,
    var(--mk-rivet) left 50% top 4px / 8px 8px no-repeat,
    var(--mk-rivet) left 50% bottom 4px / 8px 8px no-repeat,
    linear-gradient(135deg, rgba(223,222,188,0.16), transparent 35%, rgba(0,0,0,0.3)),
    linear-gradient(rgba(8,13,10,0.3), rgba(8,13,10,0.3)),
    var(--mk-steel-aged) 0 0 / 320px 320px repeat,
    #454d44;
  box-shadow:inset 0 0 0 1px #000, inset 0 0 0 3px rgba(200,215,200,0.22), inset 0 0 0 4px #000;
  clip-path:polygon(evenodd,
    0 var(--c), var(--c) 0, calc(100% - var(--c)) 0, 100% var(--c), 100% calc(100% - var(--c)),
    calc(100% - var(--c)) 100%, var(--c) 100%, 0 calc(100% - var(--c)), 0 var(--c),
    var(--t) var(--ci), var(--t) calc(100% - var(--ci)), var(--ci) calc(100% - var(--t)),
    calc(100% - var(--ci)) calc(100% - var(--t)), calc(100% - var(--t)) calc(100% - var(--ci)),
    calc(100% - var(--t)) var(--ci), calc(100% - var(--ci)) var(--t), var(--ci) var(--t), var(--t) var(--ci), 0 var(--c)); }
.bn-img.is-burning { filter:drop-shadow(0 0 14px rgba(255,120,20,0.75)); animation:bn-flicker 1100ms ease-in-out infinite alternate; }
.bn-img.is-burning-still { filter:drop-shadow(0 0 14px rgba(255,120,20,0.75)); }
@keyframes bn-flicker {
  from { filter:drop-shadow(0 0 8px rgba(255,110,20,0.5)) brightness(0.92); }
  to { filter:drop-shadow(0 0 20px rgba(255,150,40,0.9)) brightness(1.08); }
}
.bn-live { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
@media print { .bn-frame { display:none; } }
`;

// Pure. Animation length in ms (Requirement 8.6: at most 150 when reduced; 8.7: 300 to 800 otherwise).
function bannerDurationMs(reduced) {
  return reduced ? BANNER_DURATION_MS.reduced : BANNER_DURATION_MS.normal;
}

// Pure. What the banner should show for a visit. A banished demon's corpse is replaced by the skeleton (the
// same for every kind). Anything malformed falls back to the first demon kind's Stage 1 so the banner never breaks.
function bannerView(visit) {
  const exorcised = !!visit && visit.outcome === 'exorcised';
  const kind = visit && typeof visit.demonKind === 'string' ? visit.demonKind : null;
  const stage = visit && Number.isInteger(visit.stage) && visit.stage >= 1 && visit.stage <= BANNER_STAGE_COUNT
    ? visit.stage : 1;
  const index = stage - 1;
  return {
    kind,
    index,
    banished: exorcised,
    opacity: 1,
    key: exorcised ? 'skeleton' : kind + '|' + index,
  };
}

// Pure. Text alternative for the demon's state (Requirement 8.8, 15.4).
function bannerStateText(visit) {
  const view = bannerView(visit);
  return view.banished ? BANNER_BANISHED_TEXT : BANNER_STATE_TEXT[view.index];
}

// Pure. The view for the moment of the Exorcism: the demon of this Visit on fire, in the banner's coffin. It is
// replaced by the skeleton when update() is next called with the exorcised Visit.
function bannerBurningView(visit) {
  const view = bannerView(visit);
  return { ...view, banished: false, burning: true, key: 'burning|' + view.kind };
}

// Pure. The data: URL for a view, or '' when the kind or index has no image. A burning view shows the demon on
// fire (burningImages[kind]); a banished view shows skeleton (a data: URL, the same for every kind).
function bannerImageSrc(images, view, skeleton, burningImages) {
  if (view && view.burning) {
    const burning = burningImages && view.kind ? burningImages[view.kind] : null;
    return typeof burning === 'string' ? burning : '';
  }
  if (view && view.banished) return typeof skeleton === 'string' ? skeleton : '';
  if (!images || !view || !view.kind) return '';
  const set = images[view.kind];
  const src = set && set[view.index];
  return typeof src === 'string' ? src : '';
}

// Pure. Frame geometry from the anchor's viewport rect (null for the fallback), the viewport size
// and the bottom edge of a fixed top bar (0 for none). Returns x, y, width, height in viewport px,
// clipTop (px of the frame's top edge hidden under a fixed bar) and visible.
function bannerPlacement(rect, viewport, clipTop) {
  const vw = viewport && viewport.width > 0 ? viewport.width : 0;
  const vh = viewport && viewport.height > 0 ? viewport.height : 0;
  const bar = clipTop > 0 ? clipTop : 0;
  let x;
  let y;
  let width;
  let height;
  if (rect) {
    x = rect.left;
    y = rect.top;
    width = Math.min(rect.width, vw);
    height = rect.height;
  } else {
    width = Math.min(vw, BANNER_FALLBACK_MAX_WIDTH);
    height = Math.round(width * BANNER_IMAGE_ASPECT);
    x = Math.round((vw - width) / 2);
    y = bar;
  }
  if (!(width > 0) || !(height > 0)) return { x: 0, y: 0, width: 0, height: 0, clipTop: 0, visible: false };
  const clip = bar > y ? Math.min(height, bar - y) : 0;
  const visible = y + height > bar && y < vh && x + width > 0 && x < vw;
  return { x, y, width, height, clipTop: clip, visible };
}

// Pure. clip-path for the frame: the frame's own box minus a top strip hidden under a fixed bar (clipTop)
// and minus holes (open menu rects in frame coordinates, {x, y, width, height}), so menus show through.
// Returns 'none' when nothing is cut, an inset() for a strip alone, else a polygon with the even-odd rule.
function bannerClipPath(width, height, clipTop, holes) {
  const top = clipTop > 0 ? clipTop : 0;
  const cut = [];
  for (const h of holes || []) {
    const x0 = Math.max(0, h.x);
    const y0 = Math.max(top, h.y);
    const x1 = Math.min(width, h.x + h.width);
    const y1 = Math.min(height, h.y + h.height);
    if (x1 > x0 && y1 > y0) cut.push([x0, y0, x1, y1]);
  }
  if (!cut.length) return top > 0 ? 'inset(' + top + 'px 0 0 0)' : 'none';
  const loops = [[0, top, width, height]].concat(cut).map(([a, b, c, d]) =>
    a + 'px ' + b + 'px, ' + c + 'px ' + b + 'px, ' + c + 'px ' + d + 'px, ' + a + 'px ' + d + 'px, ' + a + 'px ' + b + 'px');
  return 'polygon(evenodd, ' + loops.join(', 0 0, ') + ')';
}
// Pure. Where the demon image ends and the lid begins, inside a frame of this size with a rim of rim px.
// The image is drawn left-aligned in the opening at its own aspect; the lid covers the rest of the opening
// (and runs under the rim on the right). lidLeft is measured from the frame's left edge.
function bannerParts(width, height, rim) {
  const openW = Math.max(0, width - 2 * rim);
  const openH = Math.max(0, height - 2 * rim);
  const imageWidth = Math.min(openW, Math.round(openH / BANNER_IMAGE_ASPECT));
  const lidLeft = rim + imageWidth;
  return { imageWidth, lidLeft, lidVisible: width - rim - lidLeft >= BANNER_LID_MIN };
}
// Ritual sigil for the lid: two rings with tick marks, a five-point star and a small inner ring. Static inline SVG.
function bannerSigilMarkup() {
  const star = [0, 1, 2, 3, 4, 0].map((k) => {
    const a = (-90 + k * 144) * Math.PI / 180;
    return (50 + 30 * Math.cos(a)).toFixed(1) + ' ' + (50 + 30 * Math.sin(a)).toFixed(1);
  }).join(' L');
  let ticks = '';
  for (let i = 0; i < 24; i++) {
    const a = i * 15 * Math.PI / 180;
    ticks += 'M' + (50 + 40 * Math.cos(a)).toFixed(1) + ' ' + (50 + 40 * Math.sin(a)).toFixed(1)
      + 'L' + (50 + 44 * Math.cos(a)).toFixed(1) + ' ' + (50 + 44 * Math.sin(a)).toFixed(1);
  }
  return '<svg class="bn-sigil" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">'
    + '<g fill="none" stroke="#a3191f" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 2px rgba(0,0,0,0.9))">'
    + '<circle cx="50" cy="50" r="46"/><circle cx="50" cy="50" r="38"/><path d="' + ticks + '" stroke-width="1.2"/>'
    + '<path d="M' + star + 'Z"/><circle cx="50" cy="50" r="8"/><path d="M50 42v16M42 50h16" stroke-width="1"/></g></svg>';
}
// ---- Page side (needs document) ----

// Starts the banner. hooks.getVisit() is not used at start: call handle.update(visit) once the Visit is
// known and again whenever its stage or outcome changes. hooks.onSeen() runs once, after the first
// demon image has been drawn, so the Bestiary can refresh. Returns
// { update, bannerSeen, anchored, stop } or null when there is no stage.
function startBanner(context, hooks) {
  if (!context || !context.stage) return null;
  const signal = context.signal;
  const reduced = !!context.reducedMotion;
  const stage = context.stage;
  context.addStyles(BANNER_CSS);

  const frame = document.createElement('div');
  const setVar = (name, value) => {
    if (frame.style && typeof frame.style.setProperty === 'function') frame.style.setProperty(name, value);
  };
  frame.className = 'bn-frame';
  frame.hidden = true;
  frame.setAttribute('aria-hidden', 'true');
  const well = document.createElement('div');
  well.className = 'bn-well';
  const plate = document.createElement('div');
  plate.className = 'bn-plate';
  well.append(plate);
  frame.append(well);
  const rim = document.createElement('div');
  rim.className = 'bn-rim';
  frame.append(rim);
  const lid = document.createElement('div');
  lid.className = 'bn-lid';
  lid.hidden = true;
  const sigilHost = document.createElement('div');
  sigilHost.innerHTML = bannerSigilMarkup(); // static markup, no data
  lid.append(sigilHost.firstChild);
  well.append(lid);
  setVar('--t', BANNER_RIM.t + 'px');
  setVar('--c', BANNER_RIM.c + 'px');
  setVar('--ci', (BANNER_RIM.c + 0.414 * BANNER_RIM.t).toFixed(1) + 'px');

  const live = document.createElement('div');
  live.className = 'bn-live';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  stage.append(frame, live);
  copyRimTextures();

  let anchor = null;
  let usingFallback = false;
  let currentKey = '';
  let current = null; // the <img> that is shown
  let seen = false;
  let stopped = false;
  let raf = 0;
  let firstText = true;
  let latestVisit = null;
  let loadToken = 0;

  // The page's textures are custom properties on <body>; the stage cannot see them, so copy the values.
  function copyRimTextures() {
    if (!document.body) return;
    const style = getComputedStyle(document.body);
    for (const name of BANNER_RIM_VARS) {
      const value = style.getPropertyValue(name).trim();
      if (value) setVar(name, value);
    }
  }
  function findAnchor() {
    for (const selector of BANNER_ANCHORS) {
      const el = document.querySelector(selector);
      if (el) return el;
    }
    return null;
  }

  function topBarEdge() {
    const bar = document.querySelector(BANNER_CLIP_ANCHOR);
    if (!bar) return 0;
    const position = getComputedStyle(bar).position;
    if (position !== 'fixed' && position !== 'sticky') return 0;
    const r = bar.getBoundingClientRect();
    return r.bottom > 0 ? r.bottom : 0;
  }

  // Rects of visible dropdown menus that overlap the frame, relative to the frame.
  function menuHoles(placement) {
    const holes = [];
    const menus = typeof document.querySelectorAll === 'function' ? document.querySelectorAll(BANNER_MENU_SELECTOR) : null;
    for (const menu of menus || []) {
      const style = getComputedStyle(menu);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const r = menu.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) holes.push({ x: r.left - placement.x, y: r.top - placement.y, width: r.width, height: r.height });
    }
    return holes;
  }
  function layout() {
    raf = 0;
    if (stopped) return;
    if (!anchor || !anchor.isConnected) anchor = findAnchor();
    usingFallback = !anchor;
    const rect = anchor ? anchor.getBoundingClientRect() : null;
    const placement = bannerPlacement(
      rect,
      { width: document.documentElement.clientWidth, height: window.innerHeight },
      topBarEdge(),
    );
    frame.hidden = !placement.visible;
    if (!placement.visible) return;
    frame.style.width = placement.width + 'px';
    frame.style.height = placement.height + 'px';
    const parts = bannerParts(placement.width, placement.height, BANNER_RIM.t);
    setVar('--bn-img-w', parts.imageWidth + 'px');
    setVar('--bn-lid-left', parts.lidLeft + 'px');
    lid.hidden = !parts.lidVisible;
    frame.style.transform = 'translate(' + placement.x + 'px, ' + placement.y + 'px)';
    frame.style.clipPath = bannerClipPath(placement.width, placement.height, placement.clipTop, menuHoles(placement));
  }

  function schedule() {
    if (stopped || raf) return;
    raf = requestAnimationFrame(layout);
  }

  window.addEventListener('scroll', schedule, { passive: true, signal });
  window.addEventListener('resize', schedule, { passive: true, signal });
  // Menus open on click, hover or focus, by class or style changes: look again on each of those.
  const nav = document.querySelector('#global-nav');
  if (nav) {
    for (const type of ['click', 'mouseover', 'mouseout', 'focusin', 'focusout', 'keyup', 'transitionend']) {
      nav.addEventListener(type, () => setTimeout(schedule, 0), { passive: true, signal });
    }
    if (typeof MutationObserver === 'function') {
      const mutations = new MutationObserver(schedule);
      mutations.observe(nav, { attributes: true, subtree: true, attributeFilter: ['class', 'style', 'aria-expanded', 'hidden'] });
      if (signal) signal.addEventListener('abort', () => mutations.disconnect(), { once: true });
    }
  }
  let resizeObserver = null;
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(schedule);
    anchor = findAnchor();
    if (anchor) resizeObserver.observe(anchor);
    if (document.body) resizeObserver.observe(document.body);
  }

  function setSeen() {
    if (seen) return;
    seen = true;
    try {
      if (hooks && typeof hooks.onSeen === 'function') hooks.onSeen();
    } catch {
      // A failing listener must not stop the Visit.
    }
  }

  function announce(text) {
    if (live.textContent === text) return;
    live.textContent = text;
  }

  // Draws a new image layer and cross-fades it over the old one. On a load error the old layer stays
  // (Requirement 8.11): the plate keeps the banner readable and the Visit goes on.
  function show(view) {
    const src = bannerImageSrc(typeof STAGE_IMAGES === 'object' ? STAGE_IMAGES : null, view, typeof SKELETON_IMAGE === 'string' ? SKELETON_IMAGE : null, typeof BURNING_IMAGES === 'object' ? BURNING_IMAGES : null);
    if (!src) return;
    const token = ++loadToken;
    const img = document.createElement('img');
    img.className = 'bn-img' + (view.burning ? (reduced ? ' is-burning-still' : ' is-burning') : '');
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.decoding = 'async';
    img.style.opacity = '0';
    img.addEventListener('error', () => {
      if (img.parentNode) img.remove();
    }, { once: true, signal });
    img.addEventListener('load', () => {
      if (stopped || token !== loadToken) {
        img.remove();
        return;
      }
      const previous = current;
      current = img;
      const finish = () => {
        img.style.opacity = String(view.opacity);
        if (previous && previous !== img) previous.remove();
      };
      const duration = bannerDurationMs(reduced);
      if (typeof img.animate === 'function') {
        const from = reduced ? [{ opacity: 0 }, { opacity: view.opacity }]
          : [{ opacity: 0, transform: 'scale(1.04)' }, { opacity: view.opacity, transform: 'scale(1)' }];
        const animation = img.animate(from, { duration, easing: 'ease-out', fill: 'forwards' });
        animation.addEventListener('finish', () => {
          finish();
          animation.cancel();
        }, { once: true });
        animation.addEventListener('cancel', finish, { once: true });
      } else {
        finish();
      }
      setSeen();
      schedule();
    }, { once: true, signal });
    well.insertBefore(img, lid);
    img.src = src;
  }

  // Shows the burning demon in the coffin, for the Exorcism. Returns false when there is no burning image, so
  // the caller can go straight to update(). The next update() with the exorcised Visit replaces it.
  function burn(visit) {
    if (stopped) return false;
    const view = bannerBurningView(visit);
    if (!bannerImageSrc(null, view, null, typeof BURNING_IMAGES === 'object' ? BURNING_IMAGES : null)) return false;
    latestVisit = visit;
    currentKey = view.key;
    show(view);
    schedule();
    return true;
  }

  function update(visit) {
    if (stopped) return;
    try {
      latestVisit = visit;
      const view = bannerView(visit);
      const text = bannerStateText(visit);
      if (firstText) {
        live.textContent = text; // present before it is observed, so loading a tab is not announced
        firstText = false;
      } else {
        announce(text);
      }
      if (view.key !== currentKey) {
        currentKey = view.key;
        show(view);
      }
      schedule();
    } catch {
      // Keep the Visit running if the banner cannot be drawn.
    }
  }

  if (signal) {
    signal.addEventListener('abort', () => {
      stopped = true;
      if (raf) cancelAnimationFrame(raf);
      if (resizeObserver) resizeObserver.disconnect();
      frame.remove();
      live.remove();
    }, { once: true });
  }

  schedule();

  return {
    update,
    burn,
    bannerSeen: () => seen,
    // True when the real banner anchor is missing and the image sits at the top of the viewport.
    anchored: () => !usingFallback,
    visit: () => latestVisit,
    stop() {
      stopped = true;
      if (raf) cancelAnimationFrame(raf);
      if (resizeObserver) resizeObserver.disconnect();
      frame.remove();
      live.remove();
    },
  };
}
