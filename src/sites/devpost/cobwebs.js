// Cobwebs in the bottom-left and bottom-right corners of the viewport, in the Shadow DOM stage.
// The same file ships in devpost, devpost-hackathon and devpost-pages (tests/devpost-chains.test.mjs
// keeps the copies identical). Plain top-level declarations only: no import/export, no extension APIs.
// Static decoration: no timers, observers or motion. Nothing is written onto the page.
const COBWEB_SIZE = 'min(13vmin, 120px)';
const COBWEB_OPACITY = 0.5;
const COBWEB_STROKE = '#b9b3a6';
const COBWEB_SVG_NS = 'http://www.w3.org/2000/svg';
const COBWEB_CORNERS = Object.freeze([
  Object.freeze({ name: 'bottom-left', side: 'left', transform: 'scaleY(-1)' }),
  Object.freeze({ name: 'bottom-right', side: 'right', transform: 'scale(-1, -1)' }),
]);

// Pure. The path of one web drawn from the top-left corner (0,0) of a 100x100 box: radial strands plus sagging arcs.
function cobwebPath() {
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
      // The control point is pulled toward the corner so each span sags like a real web.
      const cx = ((previous[0] + x) / 2) * 0.8;
      const cy = ((previous[1] + y) / 2) * 0.8;
      d += 'M' + previous[0].toFixed(1) + ' ' + previous[1].toFixed(1) + 'Q' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1);
      previous = [x, y];
    }
  }
  return d;
}

// Page side. Mounts the webs in the Stage and removes them on abort. Does nothing without a stage.
function startCobwebs(context) {
  if (!context || !context.stage || context.signal.aborted) return;
  const { stage, signal } = context;
  const mounted = COBWEB_CORNERS.map((corner) => {
    const web = document.createElement('div');
    web.setAttribute('aria-hidden', 'true');
    web.style.cssText = 'position:absolute;bottom:0;' + corner.side + ':0;width:' + COBWEB_SIZE + ';height:' + COBWEB_SIZE
      + ';transform:' + corner.transform + ';opacity:' + COBWEB_OPACITY + ';pointer-events:none;';
    const svg = document.createElementNS(COBWEB_SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(COBWEB_SVG_NS, 'path');
    path.setAttribute('d', cobwebPath());
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', COBWEB_STROKE);
    path.setAttribute('stroke-width', '0.8');
    path.setAttribute('stroke-linecap', 'round');
    svg.append(path);
    web.append(svg);
    stage.append(web);
    return web;
  });
  signal.addEventListener('abort', () => mounted.forEach((web) => web.remove()), { once: true });
}
