// Devpost hackathon bestiary. Task 6.2: the Bestiary_Button, its placement and the paginated book.
// Scripts are concatenated in the order listed in site.json: plain declarations only, no import/export,
// no extension APIs. This file defines NO startSite: start.js (task 8.3) calls
// startBestiary(context, { getVisit }) and keeps the returned handle.
//
// Reads only frozen data from bestiary-data.js (DEMON_LORE, SYMBOL_META), cycles.js (DEMON_CYCLES), symbols.js
// (symbolSvg, for the seals in the cycle drawing) and stage-images.js (BESTIARY_PHOTOS, the square photographs of the home page). Every text is written with textContent. The button and
// book live in context.stage only. Nothing is written onto page elements: the Help_Button is only measured.
// Every listener and observer is bound to context.signal.
//
// getVisit() returns null or { demonKind, outcome, bannerSeen }. The current Visit's demon is marked only when
// bannerSeen is true, so the book never reveals the demon before the player has met it.
const BESTIARY_HELP_SELECTOR = '.BeaconFabButtonFrame'; // fragile: third-party Help Scout class, see NOTES.md
const BESTIARY_HELP_HOST_SELECTOR = '#beacon-container'; // fragile: hosts the frame, created early
const BESTIARY_GAP = 8; // px, minimum gap above the Help_Button
const BESTIARY_FALLBACK_OFFSET = 24; // px from each edge when the Help_Button is absent
const BESTIARY_BUTTON_SIZE = 44; // px, minimum pointer target
const BESTIARY_LABEL = 'Open the demon bestiary';
const BESTIARY_STACK_WIDTH = 640; // px, pages stack below this width

const BESTIARY_BODY_FONT = "'IM Fell English', Georgia, 'Times New Roman', serif";
const BESTIARY_TITLE_FONT = "Metamorphous, Georgia, 'Times New Roman', serif";

// Materials come from the theme's own --mk-* tokens on <body>. The stage host sits on <html>, so it cannot
// inherit them: they are read once, and every use has a plain-colour fallback.
const BESTIARY_MATERIALS = Object.freeze([
  ['--bk-paper', '--mk-paper-ivory'],
  ['--bk-steel', '--mk-steel-aged'],
  ['--bk-grime', '--mk-grime-overlay'],
  ['--bk-bezel', '--mk-drawer-bezel'],
]);

const BESTIARY_CSS = `
  .bestiary-button {
    position: absolute; right: ${BESTIARY_FALLBACK_OFFSET}px; bottom: ${BESTIARY_FALLBACK_OFFSET}px;
    width: ${BESTIARY_BUTTON_SIZE}px; height: ${BESTIARY_BUTTON_SIZE}px; min-width: ${BESTIARY_BUTTON_SIZE}px; min-height: ${BESTIARY_BUTTON_SIZE}px;
    margin: 0; padding: 0; display: grid; place-items: center;
    pointer-events: auto; cursor: pointer;
    color: #e8e2c8; background: #1b2423; border: 2px solid #8fa39a; border-radius: 50%;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.6);
    font: inherit;
  }
  .bestiary-button:hover { background: #26332f; border-color: #c9d8cf; }
  .bestiary-button:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; box-shadow: 0 0 0 5px #000000; }
  .bestiary-button svg { width: 24px; height: 24px; display: block; pointer-events: none; }
`;

const BESTIARY_MODAL_CSS = `
  .bestiary-backdrop {
    position: absolute; inset: 0; display: grid; place-items: center; padding: clamp(8px, 2.2vmin, 24px);
    background: rgba(3, 6, 4, 0.84); pointer-events: auto; opacity: 0; overscroll-behavior: contain;
    transition: opacity 300ms ease;
  }
  .bestiary-backdrop.is-open { opacity: 1; }
  .bestiary-book {
    position: relative; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto;
    width: min(980px, 100%); height: min(640px, 100%); overflow: hidden;
    color: #1c1a16; border: 4px solid #2b2218; border-radius: 4px;
    background-color: #d9cfb2; background-image: var(--bk-paper, none); background-size: 320px 320px; background-repeat: repeat;
    box-shadow: 0 14px 52px rgba(0, 0, 0, 0.85), inset 0 0 70px rgba(70, 48, 18, 0.5);
    font: 16px/1.4 ${BESTIARY_BODY_FONT};
    transform: perspective(1400px) rotateY(-24deg) scale(0.86); transform-origin: left center; opacity: 0;
    transition: transform 560ms cubic-bezier(0.2, 0.7, 0.2, 1), opacity 420ms ease;
  }
  .bestiary-book.has-bezel {
    border: 16px solid transparent; border-image: var(--bk-bezel) 42 / 16px / 0 stretch;
    background-clip: padding-box; background-origin: padding-box;
  }
  .bestiary-backdrop.is-open .bestiary-book { transform: none; opacity: 1; }
  .bestiary-backdrop.is-reduced, .bestiary-backdrop.is-reduced .bestiary-book { transition: opacity 120ms linear; }
  .bestiary-backdrop.is-reduced .bestiary-book { transform: none; }
  .bestiary-book::after { content: ""; position: absolute; inset: 0; background: var(--bk-grime, none) 0 0 / 224px 224px repeat; opacity: 0.22; pointer-events: none; z-index: 1; }
  .bestiary-title {
    margin: 0; padding: 12px 64px 10px clamp(14px, 2.4vmin, 26px);
    font: 400 clamp(15px, 2.6vmin, 21px)/1.2 ${BESTIARY_TITLE_FONT}; letter-spacing: 0.16em; text-transform: uppercase;
    color: #1c1a16; border-bottom: 2px solid #2b2218; background: rgba(70, 50, 20, 0.16);
  }
  .bestiary-body { display: grid; grid-template-columns: 1fr 1fr; min-height: 0; min-width: 0; position: relative; z-index: 2; }
  .bestiary-page { min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: clamp(10px, 2.4vmin, 26px); }
  .bestiary-page + .bestiary-page { border-left: 1px solid rgba(43, 34, 24, 0.45); }
  .bestiary-page h3 { margin: 0; font: 400 1.5em/1.15 ${BESTIARY_TITLE_FONT}; color: #17140f; }
  .bestiary-page h4 { margin: 0.9em 0 0.3em; font: 400 0.85em/1.2 ${BESTIARY_TITLE_FONT}; letter-spacing: 0.15em; text-transform: uppercase; color: #6e2a26; }
  .bestiary-page p { margin: 0 0 0.6em; }
  .bestiary-epithet { font-style: italic; color: #4a3d28; padding-bottom: 0.45em; border-bottom: 1px solid rgba(43, 34, 24, 0.5); }
  .bestiary-mark { display: inline-block; margin: 0 0 0.6em; padding: 2px 10px; font-weight: 700; color: #f0ead6; background: #6e2a26; border-radius: 2px; }
  .bestiary-notes { margin: 0; }
  .bestiary-notes dt { margin-top: 0.55em; font: 400 0.8em/1.2 ${BESTIARY_TITLE_FONT}; letter-spacing: 0.15em; text-transform: uppercase; color: #6e2a26; }
  .bestiary-notes dd { margin: 0.1em 0 0; }
  .bestiary-polaroid {
    margin: 0 auto; width: min(100%, 340px); display: flex; flex-direction: column; background: #f2ede0;
    transform: rotate(-1.5deg); box-shadow: 0 5px 16px rgba(0, 0, 0, 0.6); padding: 14px 14px 10px;
  }
  .bestiary-photo { aspect-ratio: 1 / 1; overflow: hidden; background: #0d0d0d; display: grid; place-items: center; }
  .bestiary-photo img { display: block; width: 100%; height: 100%; object-fit: cover; filter: grayscale(1) contrast(1.12) brightness(0.96); }
  .bestiary-caption { margin: 8px 0 0; text-align: center; color: #1c1a16; font: italic 400 20px/1.1 ${BESTIARY_BODY_FONT}; }
  .bestiary-cycle { margin: 0; display: flex; flex-direction: column; align-items: center; }
  .bestiary-cycle svg { display: block; width: min(100%, 300px); height: auto; }
  .bestiary-cycle figcaption { margin-top: 6px; text-align: center; font-style: italic; }
  .bestiary-steps { margin: 0 0 0.6em; padding-left: 1.3em; }
  .bestiary-nav { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px clamp(14px, 2.4vmin, 26px) clamp(10px, 2vmin, 18px); position: relative; z-index: 2; }
  .bestiary-count { font-size: 15px; color: #1c1a16; }
  .bestiary-control {
    min-width: 44px; min-height: 44px; padding: 6px 18px; cursor: pointer; font: 400 16px/1.2 ${BESTIARY_BODY_FONT};
    color: #f0ead6; text-shadow: 0 1px 0 #000; border: 2px solid #11160f; border-radius: 3px;
    background-color: #3d453d; background-image: linear-gradient(rgba(8, 13, 10, 0.5), rgba(8, 13, 10, 0.5)), var(--bk-steel, none);
    background-size: auto, 320px 320px; box-shadow: inset 0 1px 0 rgba(230, 240, 225, 0.25), 0 2px 4px rgba(0, 0, 0, 0.5);
  }
  .bestiary-control:hover { color: #fff6d8; border-color: #3a4636; }
  .bestiary-control:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; box-shadow: 0 0 0 5px #000000; }
  .bestiary-close { position: absolute; top: 5px; right: 8px; z-index: 3; padding: 2px 14px; font-size: 24px; }
  .bestiary-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  @media (max-width: ${BESTIARY_STACK_WIDTH - 1}px) {
    .bestiary-book { height: min(740px, 100%); }
    .bestiary-body { display: block; overflow: auto; overscroll-behavior: contain; }
    .bestiary-page { overflow: visible; padding: 8px 14px; }
    .bestiary-page + .bestiary-page { border-left: 0; border-top: 1px solid rgba(43, 34, 24, 0.45); }
  }
`;

// Pure. helpRect: { top, right, width, height } or null. viewport: { width, height } is the layout viewport.
// Returns CSS pixel offsets for right and bottom.
function computeBestiaryPlacement(helpRect, viewport) {
  const fallback = { right: BESTIARY_FALLBACK_OFFSET, bottom: BESTIARY_FALLBACK_OFFSET, measured: false };
  if (!helpRect || !viewport) return fallback;
  const { top, right, width, height } = helpRect;
  if (![top, right, width, height, viewport.width, viewport.height].every(Number.isFinite)) return fallback;
  if (!(width > 0) || !(height > 0)) return fallback;
  const offsetRight = Math.max(0, viewport.width - right);
  const offsetBottom = Math.max(BESTIARY_FALLBACK_OFFSET, viewport.height - top + BESTIARY_GAP);
  return { right: offsetRight, bottom: offsetBottom, measured: true };
}

// Pure. The ordered list of spreads: per demon a portrait spread and a rite spread (the rite instructions on the left
// page, the cycle drawing on the right), then the
// Symbols. The rite spread holds the demon's cycle of seals.
function buildBestiaryPages(lore, symbols) {
  const pages = [];
  for (const demon of lore) {
    pages.push({ kind: 'demon', id: demon.id, title: demon.name });
    pages.push({ kind: 'rite', id: demon.id, title: demon.name + ': rite of banishing' });
  }
  pages.push({ kind: 'symbols', title: 'The three seals' });
  return pages;
}

// Pure. "Page 2 of 11: Pale Hollow".
function bestiaryPageLabel(index, pages) {
  return 'Page ' + (index + 1) + ' of ' + pages.length + ': ' + pages[index].title;
}

// Pure. Wraps around both ends.
function stepBestiaryIndex(index, delta, total) {
  if (!(total > 0)) return 0;
  return (((index + delta) % total) + total) % total;
}

// Pure. Text that marks a demon as this Visit's, or '' when it must stay hidden (no Visit, another demon,
// or the banner has not been seen yet).
function bestiaryVisitMark(visit, demonId) {
  if (!visit || visit.demonKind !== demonId || visit.bannerSeen !== true) return '';
  if (visit.outcome === 'exorcised') return 'Banished in this Visit';
  return 'The demon of this Visit';
}

function bestiaryEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setBestiaryVar(node, name, value) {
  if (node && node.style && typeof node.style.setProperty === 'function') node.style.setProperty(name, value);
}

// Copies the theme's texture tokens onto the book. Missing tokens leave the plain colours in place.
function applyBestiaryMaterials(book) {
  try {
    if (typeof getComputedStyle !== 'function' || typeof document === 'undefined' || !document.body) return;
    const style = getComputedStyle(document.body);
    for (const [target, source] of BESTIARY_MATERIALS) {
      const value = String(style.getPropertyValue(source) || '').trim();
      if (!value) continue;
      setBestiaryVar(book, target, value);
      if (target === '--bk-bezel') book.classList.add('has-bezel');
    }
  } catch {
    // Plain colours remain.
  }
}

function createBestiaryButton(context) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bestiary-button';
  button.setAttribute('aria-label', BESTIARY_LABEL);
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  // Decorative open-book mark; the accessible name comes from aria-label. Static markup, no data.
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13C17 4 14 4.5 12 6z"/><path d="M12 6v13.5"/><circle cx="8" cy="11" r="1.3"/><circle cx="16" cy="11" r="1.3"/></svg>';
  context.stage.append(button);
  return button;
}

// Keeps the button above the Help_Button. Returns { measure }.
function startBestiaryPlacement(context, button) {
  const { signal } = context;
  let frame = 0;
  let retried = false;
  let resizeObserver = null;
  let observedFrame = null;
  let mutationObserver = null;
  let observedHost = null;

  function findHelp() {
    return document.querySelector(BESTIARY_HELP_SELECTOR);
  }

  function observeFrame(help) {
    if (!resizeObserver || !help || help === observedFrame) return;
    if (observedFrame) resizeObserver.unobserve(observedFrame);
    resizeObserver.observe(help);
    observedFrame = help;
  }

  function measure() {
    if (signal.aborted) return;
    const help = findHelp();
    let rect = null;
    if (help) {
      const box = help.getBoundingClientRect();
      rect = { top: box.top, right: box.right, width: box.width, height: box.height };
      observeFrame(help);
    }
    const root = document.documentElement;
    const placement = computeBestiaryPlacement(rect, { width: root.clientWidth, height: root.clientHeight });
    button.style.right = placement.right + 'px';
    button.style.bottom = placement.bottom + 'px';
    // One animation-frame retry when the frame is missing or has no size yet.
    if (!placement.measured && !retried) {
      retried = true;
      frame = requestAnimationFrame(() => { frame = 0; measure(); });
    }
  }

  function watchHost() {
    if (!mutationObserver) return;
    const host = document.querySelector(BESTIARY_HELP_HOST_SELECTOR);
    if (host && host !== observedHost) {
      mutationObserver.disconnect();
      mutationObserver.observe(host, { childList: true, subtree: true });
      observedHost = host;
    } else if (!host && document.body && !observedHost) {
      mutationObserver.observe(document.body, { childList: true });
    }
  }

  window.addEventListener('resize', measure, { signal });
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(document.documentElement);
  }
  if (typeof MutationObserver === 'function') {
    mutationObserver = new MutationObserver(() => { watchHost(); measure(); });
    watchHost();
  }
  signal.addEventListener('abort', () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (resizeObserver) resizeObserver.disconnect();
    if (mutationObserver) mutationObserver.disconnect();
  }, { once: true });

  measure();
  return { measure };
}

// The square photograph of the home page Bestiary (BESTIARY_PHOTOS, copied from the home package).
function bestiaryPhoto(demonId) {
  return typeof BESTIARY_PHOTOS !== 'undefined' && BESTIARY_PHOTOS[demonId] ? BESTIARY_PHOTOS[demonId] : '';
}

function bestiaryImage(src, alt) {
  const img = document.createElement('img');
  img.decoding = 'async';
  if (src) img.setAttribute('src', src);
  img.alt = alt;
  return img;
}

// Page content builders. Each returns nothing and fills the given page element using textContent only.
function fillBestiaryDemon(left, right, page, visit) {
  const demon = DEMON_LORE.find((item) => item.id === page.id);
  if (!demon) return;
  const polaroid = bestiaryEl('figure', 'bestiary-polaroid');
  const photo = bestiaryEl('div', 'bestiary-photo');
  photo.append(bestiaryImage(bestiaryPhoto(demon.id), 'Photograph of the ' + demon.name));
  polaroid.append(photo, bestiaryEl('figcaption', 'bestiary-caption', demon.name));
  left.append(polaroid);
  right.append(bestiaryEl('h3', '', demon.name));
  const mark = bestiaryVisitMark(visit, demon.id);
  if (mark) right.append(bestiaryEl('p', 'bestiary-mark', mark));
  right.append(bestiaryEl('p', 'bestiary-epithet', demon.epithet), bestiaryEl('p', '', demon.description));
  const notes = bestiaryEl('dl', 'bestiary-notes');
  for (const note of demon.notes) notes.append(bestiaryEl('dt', '', note.label), bestiaryEl('dd', '', note.text));
  right.append(notes);
}

// Pure. The cycle of seals as SVG text: three seals on a ring, an arrow along the ring from each seal to the next
// and from the last back to the first, and the word START over the first seal. Static markup built from the three
// Symbol_Kind indices only, no page or user text. sequence: three Symbol_Kinds in click order. label: the text
// alternative.
const BESTIARY_CYCLE = Object.freeze({ cx: 120, cy: 132, radius: 74, seal: 50, gap: 0.38, head: 10 });
function bestiaryCycleMarkup(sequence, label) {
  const { cx, cy, radius, seal, gap, head } = BESTIARY_CYCLE;
  const count = sequence.length;
  const angle = (i) => -Math.PI / 2 + (2 * Math.PI * i) / count;
  const point = (theta, r) => [cx + r * Math.cos(theta), cy + r * Math.sin(theta)];
  const fixed = (n) => n.toFixed(1);
  let arrows = '';
  let seals = '';
  for (let i = 0; i < count; i += 1) {
    const from = angle(i) + gap;
    const to = angle(i + 1) - gap;
    const base = to - head / radius;
    const [x0, y0] = point(from, radius);
    const [x1, y1] = point(base, radius);
    const [tx, ty] = point(to, radius);
    const nx = Math.cos(base);
    const ny = Math.sin(base);
    arrows += '<path d="M' + fixed(x0) + ' ' + fixed(y0) + 'A' + radius + ' ' + radius + ' 0 0 1 ' + fixed(x1) + ' ' + fixed(y1) + '" fill="none" stroke="#2b2218" stroke-width="3" stroke-linecap="round"/>'
      + '<path d="M' + fixed(tx) + ' ' + fixed(ty) + 'L' + fixed(x1 + 6 * nx) + ' ' + fixed(y1 + 6 * ny) + 'L' + fixed(x1 - 6 * nx) + ' ' + fixed(y1 - 6 * ny) + 'Z" fill="#2b2218"/>';
    const [px, py] = point(angle(i), radius);
    const art = symbolSvg(sequence[i], false).replace(/^<svg [^>]*>/, '<svg x="' + fixed(px - seal / 2) + '" y="' + fixed(py - seal / 2) + '" width="' + seal + '" height="' + seal + '" viewBox="0 0 32 32">');
    seals += art;
  }
  const [sx, sy] = point(angle(0), radius);
  const start = '<circle cx="' + fixed(sx) + '" cy="' + fixed(sy) + '" r="' + (seal / 2 + 4) + '" fill="none" stroke="#6e2a26" stroke-width="2" stroke-dasharray="4 3"/>'
    + '<text x="' + fixed(sx) + '" y="' + fixed(sy - seal / 2 - 10) + '" text-anchor="middle" font-size="14" font-weight="700" letter-spacing="2" fill="#6e2a26" font-family="Georgia, serif">START</text>';
  return '<svg viewBox="0 0 240 240" role="img" aria-label="' + String(label).replace(/[&<>"]/g, '') + '" xmlns="http://www.w3.org/2000/svg">'
    + arrows + start + seals + '</svg>';
}
// Pure. "Fresh Seal, then Dried Seal, then Black Seal, then back to Fresh Seal."
function bestiaryCycleCaption(sequence, symbols) {
  const names = sequence.map((kind) => {
    const found = symbols.find((symbol) => symbol.index === kind);
    return found ? found.name : String(kind);
  });
  return names.join(', then ') + ', then back to ' + names[0] + '.';
}
function fillBestiaryRite(left, right, page, visit) {
  const demon = DEMON_LORE.find((item) => item.id === page.id);
  const cycle = demon ? cycleForDemon(demon.id) : null;
  if (!demon || !cycle) return;
  left.append(bestiaryEl('h3', '', 'Rite of banishing'));
  const mark = bestiaryVisitMark(visit, demon.id);
  if (mark) left.append(bestiaryEl('p', 'bestiary-mark', mark));
  left.append(bestiaryEl('p', '', 'Some paragraphs of the Overview tab carry a seal. To banish the ' + demon.name + ', click seals in the order of its cycle.'));
  const steps = bestiaryEl('ol', 'bestiary-steps');
  steps.append(
    bestiaryEl('li', '', 'Begin at the marked seal.'),
    bestiaryEl('li', '', 'Follow the arrows round the ring.'),
    bestiaryEl('li', '', 'A paragraph you have used is lit and does nothing if clicked again.'),
    bestiaryEl('li', '', 'A wrong seal puts out the lights and sends you back to the start.'),
  );
  left.append(steps);
  const figure = bestiaryEl('figure', 'bestiary-cycle');
  const caption = bestiaryCycleCaption(cycle, SYMBOL_META);
  const host = bestiaryEl('div');
  host.innerHTML = bestiaryCycleMarkup(cycle, caption); // static markup from three indices, no page or user text
  figure.append(host, bestiaryEl('figcaption', '', caption));
  right.append(figure);
}
function fillBestiarySymbols(left, right) {
  left.append(bestiaryEl('h3', '', 'The three seals'));
  left.append(bestiaryEl('p', '', 'Each ritual paragraph carries one seal. Seals differ in shape, in ring and in red.'));
  const list = bestiaryEl('dl', 'bestiary-notes');
  for (const symbol of SYMBOL_META.slice(0, 2)) {
    list.append(bestiaryEl('dt', '', symbol.name + ' (' + symbol.ring + ')'), bestiaryEl('dd', '', symbol.meaning));
  }
  left.append(list);
  const more = bestiaryEl('dl', 'bestiary-notes');
  for (const symbol of SYMBOL_META.slice(2)) {
    more.append(bestiaryEl('dt', '', symbol.name + ' (' + symbol.ring + ')'), bestiaryEl('dd', '', symbol.meaning));
  }
  right.append(more);
  right.append(bestiaryEl('p', '', 'A wrong seal is a Mistake. Three Mistakes and the demon wins.'));
}

function createBestiaryModal(context, button, hooks, onToggle) {
  const { signal, stage } = context;
  if (!stage || !DEMON_LORE.length) return null;
  context.addStyles(BESTIARY_MODAL_CSS);
  const pages = buildBestiaryPages(DEMON_LORE, SYMBOL_META);
  let backdrop = null; // single instance: non-null only while open
  let index = 0;
  let nodes = null;

  function currentVisit() {
    try {
      return hooks && typeof hooks.getVisit === 'function' ? hooks.getVisit() : null;
    } catch {
      return null;
    }
  }

  function render(announce) {
    if (!nodes) return;
    const page = pages[index];
    nodes.left.replaceChildren();
    nodes.right.replaceChildren();
    if (page.kind === 'demon') fillBestiaryDemon(nodes.left, nodes.right, page, currentVisit());
    else if (page.kind === 'rite') fillBestiaryRite(nodes.left, nodes.right, page, currentVisit());
    else fillBestiarySymbols(nodes.left, nodes.right);
    nodes.body.scrollTop = 0;
    nodes.left.scrollTop = 0;
    nodes.right.scrollTop = 0;
    const label = bestiaryPageLabel(index, pages);
    nodes.count.textContent = 'Page ' + (index + 1) + ' of ' + pages.length;
    nodes.prev.setAttribute('aria-label', 'Previous page. ' + label);
    nodes.next.setAttribute('aria-label', 'Next page. ' + label);
    if (announce) nodes.live.textContent = label;
  }

  function step(delta) {
    index = stepBestiaryIndex(index, delta, pages.length);
    render(true);
  }

  function focusables() {
    return Array.from(backdrop.querySelectorAll('button')).filter((el) => !el.disabled);
  }

  function activeInStage() {
    const root = stage.getRootNode();
    return root && root.activeElement ? root.activeElement : null;
  }

  function onKeydown(event) {
    if (!backdrop) return;
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); close();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault(); event.stopPropagation();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    } else if (event.key === 'Tab') {
      const items = focusables();
      if (!items.length) return;
      const active = activeInStage();
      const at = items.indexOf(active);
      const first = items[0];
      const last = items[items.length - 1];
      if (at === -1) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
      else if (event.shiftKey && active === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
    }
  }

  // The backdrop sits over the page, so wheel and touch scrolling must not move the page behind it.
  // Scrolling stays allowed inside the book body and its pages when they really overflow.
  function holdPageScroll(event) {
    const target = event.target;
    let canScroll = false;
    if (nodes && target && typeof nodes.body.contains === 'function' && nodes.body.contains(target)) {
      for (const el of [nodes.left, nodes.right, nodes.body]) {
        if (el.contains(target) && el.scrollHeight > el.clientHeight + 1) { canScroll = true; break; }
      }
    }
    if (!canScroll && event.cancelable) event.preventDefault();
  }

  function open() {
    if (backdrop || signal.aborted) return;
    index = 0;
    backdrop = bestiaryEl('div', 'bestiary-backdrop');
    if (context.reducedMotion) backdrop.classList.add('is-reduced');
    const book = bestiaryEl('div', 'bestiary-book');
    applyBestiaryMaterials(book);
    book.setAttribute('role', 'dialog');
    book.setAttribute('aria-modal', 'true');
    book.setAttribute('aria-labelledby', 'bestiary-heading');
    const title = bestiaryEl('h2', 'bestiary-title', 'Demon Bestiary');
    title.id = 'bestiary-heading';
    const closeButton = bestiaryEl('button', 'bestiary-control bestiary-close', '\u00d7');
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Close the bestiary');
    const body = bestiaryEl('div', 'bestiary-body');
    const left = bestiaryEl('div', 'bestiary-page');
    const right = bestiaryEl('div', 'bestiary-page');
    body.append(left, right);
    const nav = bestiaryEl('div', 'bestiary-nav');
    const prev = bestiaryEl('button', 'bestiary-control', 'Previous');
    const next = bestiaryEl('button', 'bestiary-control', 'Next');
    prev.type = 'button'; next.type = 'button';
    const count = bestiaryEl('span', 'bestiary-count');
    nav.append(prev, count, next);
    const live = bestiaryEl('div', 'bestiary-live');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('role', 'status');
    book.append(title, closeButton, body, nav, live);
    backdrop.append(book);
    nodes = { body, left, right, count, prev, next, live };
    render(false);
    closeButton.addEventListener('click', close, { signal });
    prev.addEventListener('click', () => step(-1), { signal });
    next.addEventListener('click', () => step(1), { signal });
    backdrop.addEventListener('click', (event) => { if (event.target === backdrop) close(); }, { signal });
    backdrop.addEventListener('wheel', holdPageScroll, { passive: false, signal });
    backdrop.addEventListener('touchmove', holdPageScroll, { passive: false, signal });
    stage.append(backdrop);
    void backdrop.offsetWidth; // commit the start state so the transition runs
    backdrop.classList.add('is-open');
    closeButton.focus();
    onToggle(true);
  }

  function close() {
    if (!backdrop) return;
    const node = backdrop;
    backdrop = null;
    nodes = null;
    const active = activeInStage();
    const hadFocus = active && node.contains(active);
    if (hadFocus) active.blur();
    node.remove();
    onToggle(false);
    if (hadFocus && !signal.aborted && button.isConnected) button.focus();
  }

  window.addEventListener('keydown', onKeydown, { capture: true, signal });
  signal.addEventListener('abort', close, { once: true });
  return { open, close, isOpen: () => backdrop !== null, refresh: () => render(false) };
}

function setBestiaryExpanded(button, expanded) {
  button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
}

// Mounts the button, its placement and the book in context.stage. Returns { open, close, isOpen, refresh } or
// null when there is no stage. Call refresh() after the Visit's banner is first shown or its outcome changes.
function startBestiary(context, hooks) {
  if (!context.stage) return null;
  context.addStyles(BESTIARY_CSS);
  const button = createBestiaryButton(context);
  context.signal.addEventListener('abort', () => button.remove(), { once: true });
  startBestiaryPlacement(context, button);
  const modal = createBestiaryModal(context, button, hooks, (expanded) => setBestiaryExpanded(button, expanded));
  button.addEventListener('click', () => {
    if (!modal) return;
    if (modal.isOpen()) modal.close(); else modal.open();
  }, { signal: context.signal });
  return modal;
}
