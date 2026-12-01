// Generic cobwebs: four inline-SVG corner webs drawn in the Spookify Shadow DOM stage.
// Loaded the way scripts/lib/project.mjs loads every package script: concatenated into one
// function scope with creature.js, so this file uses plain declarations, no import/export,
// no extension APIs, no startSite, no listeners and no timers. creature.js calls
// mountCobwebs and passes COBWEB_CSS to addStyles.

// 18vmin is the smaller of 18vw and 18vh, so a web never exceeds 20% of either side, and a
// viewport narrower than 480 px is covered by the same rule.
const COBWEB_SIZE = '18vmin';
const COBWEB_MAX_SIZE = '20vmin';
const COBWEB_OPACITY = '0.55';
const COBWEB_STROKE = '#b9b3a6';
const COBWEB_SVG_NS = 'http://www.w3.org/2000/svg';
// Each corner: where it sits and how the top-left drawing is mirrored into it.
const COBWEB_CORNERS = [
  { name: 'top-left', top: '0', left: '0', transform: 'none' },
  { name: 'top-right', top: '0', right: '0', transform: 'scaleX(-1)' },
  { name: 'bottom-left', bottom: '0', left: '0', transform: 'scaleY(-1)' },
  { name: 'bottom-right', bottom: '0', right: '0', transform: 'scale(-1, -1)' },
];

// Stage stylesheet for the cobwebs. The sway moves the SVG inside its wrapper, so it never
// fights the wrapper's mirroring transform. Limits: 2deg rotation (max 3) and 1.5%
// translation (max 2%) of the web's own size, pivoting on the corner. The sway is only
// switched on for webs marked data-sway, which mountCobwebs omits under reduced motion;
// the media query is a second guard in case the preference changes later.
const COBWEB_CSS = `
.stage [data-spookify-ornament^="cobweb-"] { z-index: 0; pointer-events: none; }
.stage [data-spookify-ornament^="cobweb-"] svg { display: block; transform-origin: 0 0; }
.stage [data-spookify-ornament^="cobweb-"][data-sway] svg { animation: spookify-cobweb-sway 9s ease-in-out infinite alternate; }
@keyframes spookify-cobweb-sway {
  from { transform: rotate(-2deg) translate(-1.5%, 0); }
  to { transform: rotate(2deg) translate(1.5%, 1.5%); }
}
@media (prefers-reduced-motion: reduce) {
  .stage [data-spookify-ornament^="cobweb-"] svg { animation: none !important; }
}
`;

// One web drawn from the top-left corner (0,0) of a 100x100 box: radial strands plus sagging arcs.
function createCobwebSvg(doc) {
  const svg = doc.createElementNS(COBWEB_SVG_NS, 'svg');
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
  const path = doc.createElementNS(COBWEB_SVG_NS, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', COBWEB_STROKE);
  path.setAttribute('stroke-width', '0.8');
  path.setAttribute('stroke-linecap', 'round');
  svg.append(path);
  return svg;
}

// Puts one cobweb in each viewport corner of the stage. Fixed positioning keeps them in
// their corners through scrolling and resizing, so no observer is needed. Returns the
// wrappers. Removal is left to the engine, which removes the whole stage on stop.
function mountCobwebs(stage, signal, reducedMotion) {
  const doc = stage.ownerDocument;
  const mounted = [];
  if (signal && signal.aborted) return mounted;
  for (const corner of COBWEB_CORNERS) {
    const web = doc.createElement('div');
    web.setAttribute('aria-hidden', 'true');
    web.dataset.spookifyOrnament = 'cobweb-' + corner.name;
    if (!reducedMotion) web.dataset.sway = '';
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
    // Lowest layer in the stage; the Creature and the Darkness sit above.
    style.zIndex = '0';
    web.append(createCobwebSvg(doc));
    stage.append(web);
    mounted.push(web);
  }
  return mounted;
}
