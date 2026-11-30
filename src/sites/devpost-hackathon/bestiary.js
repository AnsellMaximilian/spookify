// Devpost hackathon bestiary. Task 6.2: the Bestiary_Button, its placement and the paginated book.
// Scripts are concatenated in the order listed in site.json: plain declarations only, no import/export,
// no extension APIs. This file defines NO startSite: start.js (task 8.3) calls
// startBestiary(context, { getVisit }) and keeps the returned handle.
//
// Reads only frozen data from bestiary-data.js (DEMON_LORE, SYMBOL_META), cycles.js (DEMON_CYCLES), symbols.js
// (symbolSvg, for the seals in the cycle drawing), stage-images.js (BESTIARY_PHOTOS, the square photographs of the home page),
// bestiary-fonts.js (BESTIARY_FONTS, the handwritten face) and scramble-font.js (SCRAMBLE_FONT, the filler runes). Every text is written with textContent. The button and
// book live in context.stage only. Nothing is written onto page elements: the Help_Button is only measured.
// Every listener and observer is bound to context.signal.
//
// getVisit() is accepted for the caller (start.js) but the book does not read it: it never says which demon is this
// Visit's or whether it was banished. Players work that out themselves.
const BESTIARY_HELP_SELECTOR = '.BeaconFabButtonFrame'; // fragile: third-party Help Scout class, see NOTES.md
const BESTIARY_HELP_HOST_SELECTOR = '#beacon-container'; // fragile: hosts the frame, created early
const BESTIARY_GAP = 8; // px, minimum gap above the Help_Button
const BESTIARY_FALLBACK_OFFSET = 24; // px from each edge when the Help_Button is absent
const BESTIARY_BUTTON_SIZE = 44; // px, minimum pointer target
const BESTIARY_LABEL = 'Open the demon bestiary';
const BESTIARY_STACK_WIDTH = 640; // px, pages stack below this width

const BESTIARY_FLIP_MS = 720; // a page turn; the timer below is a safety net, the CSS animation is what the eye sees

// Fonts: the book is handwritten (Caveat, embedded in bestiary-fonts.js as 'Spookify Hand') and the filler page of
// each rite spread is set in the scramble font, registered here under its own family so it keeps working after the
// page's scramble sheet is removed on Exorcism. Both are loaded from embedded bytes into document.fonts, because
// @font-face inside a shadow tree does not register. If a load fails the cursive fallbacks keep the book readable.
const BESTIARY_BODY_FONT = "'Spookify Hand', Caveat, 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive";
const BESTIARY_TITLE_FONT = BESTIARY_BODY_FONT;
const BESTIARY_RUNE_FAMILY = 'Spookify Book Runes';
const BESTIARY_RUNE_FONT = "'" + BESTIARY_RUNE_FAMILY + "', 'Spookify Scramble', sans-serif";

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
    container-type: size;
    background: rgba(3, 6, 4, 0.84); pointer-events: auto; opacity: 0; overscroll-behavior: contain;
    transition: opacity 300ms ease;
  }
  .bestiary-backdrop.is-open { opacity: 1; }
  /* The book fills the window up to a limit and keeps its proportions, so every size inside it follows. The first
     width/height pair is the fallback for engines without container query units. */
  .bestiary-book {
    position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr);
    box-sizing: border-box; width: min(1100px, 100%); height: min(700px, 100%); overflow: hidden;
    width: min(1100px, 100cqw, 155cqh); height: auto; aspect-ratio: 1.55; container-type: size;
    color: #1c1a16; border: 4px solid #2b2218; border-radius: 4px;
    background-color: #d9cfb2; background-image: var(--bk-paper, none); background-size: 320px 320px; background-repeat: repeat;
    box-shadow: 0 14px 52px rgba(0, 0, 0, 0.85), inset 0 0 70px rgba(70, 48, 18, 0.5);
    font-family: ${BESTIARY_BODY_FONT};
    transform: perspective(1400px) rotateY(-24deg) scale(0.86); transform-origin: left center; opacity: 0;
    transition: transform 560ms cubic-bezier(0.2, 0.7, 0.2, 1), opacity 420ms ease;
  }
  .bestiary-book *, .bestiary-book *::before, .bestiary-book *::after { box-sizing: border-box; }
  .bestiary-book.has-bezel {
    border: 16px solid transparent; border-image: var(--bk-bezel) 42 / 16px / 0 stretch;
    background-clip: padding-box; background-origin: padding-box;
  }
  .bestiary-backdrop.is-open .bestiary-book { transform: none; opacity: 1; }
  .bestiary-backdrop.is-reduced, .bestiary-backdrop.is-reduced .bestiary-book { transition: opacity 120ms linear; }
  .bestiary-backdrop.is-reduced .bestiary-book { transform: none; }
  /* A sheet is one whole page of the book: running head, content and foot. The page turn lifts the whole sheet. */
  .bestiary-sheet {
    position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden;
    font-size: clamp(15px, 2cqw, 25px); line-height: 1.3;
    background-color: #d9cfb2; background-image: var(--bk-paper, none); background-size: 320px 320px; background-repeat: repeat;
  }
  /* Gutter shade and grime belong to the sheet, so the turning copy carries them too. */
  .bestiary-sheet::before { content: ""; position: absolute; top: 0; bottom: 0; width: 9%; pointer-events: none; z-index: 0; }
  .bestiary-sheet.is-left::before { right: 0; background: linear-gradient(90deg, transparent, rgba(40, 26, 8, 0.34)); }
  .bestiary-sheet.is-right::before { left: 0; background: linear-gradient(270deg, transparent, rgba(40, 26, 8, 0.34)); }
  .bestiary-sheet::after { content: ""; position: absolute; inset: 0; background: var(--bk-grime, none) 0 0 / 224px 224px repeat; opacity: 0.22; pointer-events: none; z-index: 2; }
  .bestiary-head, .bestiary-foot, .bestiary-page { position: relative; z-index: 1; }
  .bestiary-head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 0.6em; min-height: max(2.5em, 52px); padding: 0.2em clamp(10px, 2.4cqw, 28px); border-bottom: 2px solid #2b2218; background: rgba(70, 50, 20, 0.16); }
  .bestiary-title { margin: 0; font: 700 1.3em/1.2 ${BESTIARY_TITLE_FONT}; letter-spacing: 0.06em; color: #1c1a16; }
  .bestiary-count { font-size: 0.9em; color: #3a3022; }
  .bestiary-foot { flex: none; display: flex; align-items: center; padding: 0.1em clamp(10px, 2.4cqw, 28px) 0.35em; }
  .is-left > .bestiary-foot { justify-content: flex-start; }
  .is-right > .bestiary-foot { justify-content: flex-end; }
  .is-right > .bestiary-head { justify-content: flex-end; }
  .bestiary-page { flex: 1; min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: clamp(10px, 2.4cqw, 28px); }
  .bestiary-page h3 { margin: 0; font: 700 1.5em/1.1 ${BESTIARY_TITLE_FONT}; color: #17140f; }
  .bestiary-page h4 { margin: 0.9em 0 0.3em; font: 700 1em/1.2 ${BESTIARY_TITLE_FONT}; letter-spacing: 0.05em; color: #6e2a26; }
  .bestiary-page p { margin: 0 0 0.6em; }
  .bestiary-epithet { color: #4a3d28; padding-bottom: 0.45em; border-bottom: 1px solid rgba(43, 34, 24, 0.5); }
  .bestiary-notes { margin: 0; }
  .bestiary-notes dt { margin-top: 0.55em; font: 700 1em/1.2 ${BESTIARY_TITLE_FONT}; letter-spacing: 0.05em; color: #6e2a26; }
  .bestiary-notes dd { margin: 0.1em 0 0; }
  /* Photo page: the polaroid is the largest 1 : 1.2 card that fits the page, so it never scrolls and never moves. */
  .bestiary-page.is-photo { container-type: size; display: grid; place-items: center; overflow: hidden; }
  .bestiary-polaroid {
    margin: 0; width: min(100cqw, calc(100cqh / 1.2)); aspect-ratio: 1 / 1.2; container-type: inline-size;
    display: flex; flex-direction: column; background: #f2ede0; transform: rotate(-1.5deg); box-shadow: 0 5px 16px rgba(0, 0, 0, 0.6);
  }
  .bestiary-photo { position: relative; flex: none; margin: 4.5cqw 4.5cqw 0; aspect-ratio: 1 / 1; overflow: hidden; background: #0d0d0d; }
  .bestiary-photo img { display: block; width: 100%; height: 100%; object-fit: cover; filter: grayscale(1) contrast(1.12) brightness(0.96); }
  .bestiary-caption { flex: 1; display: grid; place-items: center; margin: 0; padding: 0 4cqw; text-align: center; color: #1c1a16; font: 400 clamp(14px, 8cqw, 30px)/1.1 ${BESTIARY_BODY_FONT}; }
  /* Rite spread: the left page is filled with scrambled runes, the right page holds the diagram, centred. */
  .bestiary-page.is-runes { overflow: hidden; }
  .bestiary-runes {
    height: 100%; overflow: hidden; color: #2b2218; opacity: 0.82; font: 400 0.92em/1.55 ${BESTIARY_RUNE_FONT};
    -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 30px), transparent); mask-image: linear-gradient(to bottom, #000 calc(100% - 30px), transparent);
  }
  .bestiary-runes p { margin: 0 0 0.8em; overflow-wrap: anywhere; }
  .bestiary-page.is-diagram { display: grid; place-items: center; overflow: hidden; }
  .bestiary-cycle { margin: 0; display: grid; place-items: center; width: 100%; height: 100%; min-height: 0; }
  .bestiary-cycle > div { display: grid; place-items: center; width: 100%; height: 100%; min-height: 0; }
  .bestiary-cycle svg { display: block; width: min(100%, 18em); max-height: 100%; height: auto; }
  .bestiary-cycle text { font-family: ${BESTIARY_BODY_FONT}; }
  /* Previous, Next and close are plain handwritten text: no plate, no border. The 44 px target stays. */
  .bestiary-control {
    min-width: 44px; min-height: 44px; padding: 6px 14px; margin: 0; cursor: pointer; font: 700 1.1em/1.2 ${BESTIARY_BODY_FONT};
    color: #2b2218; background: none; border: 0; border-radius: 2px; text-decoration: underline transparent; text-underline-offset: 5px; text-decoration-thickness: 2px;
  }
  .bestiary-control:hover { color: #6e2a26; text-decoration-color: currentColor; }
  .bestiary-control:focus-visible { outline: 3px solid #2b2218; outline-offset: 1px; }
  .bestiary-close { padding: 0 12px; font-size: 1.6em; line-height: 1; }
  .bestiary-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  /* Page turn. The real sheets already show the new spread. Copies of the old sheets go on top: a slot over the sheet
     that stays put hides its change until the leaf lands, and the leaf (old sheet on its front, the new facing sheet on
     its back) swings over the spine. Each copy fills the same grid cell as the sheet it copies, so nothing moves. */
  .bestiary-slot { position: absolute; inset: 0; grid-row: 1 / 2; pointer-events: none; }
  .bestiary-slot.is-left { grid-column: 1 / 2; }
  .bestiary-slot.is-right { grid-column: 2 / 3; }
  .bestiary-slot.is-underlay { z-index: 4; }
  .bestiary-slot.is-leaf { z-index: 5; transform-style: preserve-3d; will-change: transform; }
  .bestiary-slot.is-forward { transform-origin: left center; animation: bestiary-turn-forward ${BESTIARY_FLIP_MS}ms cubic-bezier(0.5, 0.05, 0.3, 1) both; }
  .bestiary-slot.is-backward { transform-origin: right center; animation: bestiary-turn-backward ${BESTIARY_FLIP_MS}ms cubic-bezier(0.5, 0.05, 0.3, 1) both; }
  .bestiary-face { position: absolute; inset: 0; overflow: hidden; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
  .bestiary-face.is-back { transform: rotateY(180deg); }
  .bestiary-face > .bestiary-sheet { position: absolute; inset: 0; }
  .bestiary-shade { position: absolute; inset: 0; z-index: 3; background: rgba(30, 18, 4, 0.5); opacity: 0; animation: bestiary-shade ${BESTIARY_FLIP_MS}ms ease-in-out both; }
  @keyframes bestiary-turn-forward { from { transform: perspective(2200px) rotateY(0deg); } to { transform: perspective(2200px) rotateY(-180deg); } }
  @keyframes bestiary-turn-backward { from { transform: perspective(2200px) rotateY(0deg); } to { transform: perspective(2200px) rotateY(180deg); } }
  @keyframes bestiary-shade { 0%, 100% { opacity: 0; } 50% { opacity: 1; } }
  /* Narrow windows: one column, the two sheets stacked, no page turn. The sheets stop being boxes so their parts become
     the book's own rows: title, photo, text, then Previous and Next side by side. */
  @media (max-width: ${BESTIARY_STACK_WIDTH - 1}px) {
    .bestiary-slot { display: none; }
    .bestiary-book { width: min(100%, 100cqw); height: min(760px, 100cqh); aspect-ratio: auto; grid-template-rows: auto minmax(0, 1fr) minmax(0, 1fr) auto; }
    .bestiary-sheet { display: contents; }
    .bestiary-sheet::before, .bestiary-sheet::after { display: none; }
    .bestiary-book::after { content: ""; position: absolute; inset: 0; background: var(--bk-grime, none) 0 0 / 224px 224px repeat; opacity: 0.22; pointer-events: none; z-index: 2; }
    .bestiary-sheet.is-left > .bestiary-head { grid-column: 1 / -1; grid-row: 1; }
    .bestiary-sheet.is-left > .bestiary-page { grid-column: 1 / -1; grid-row: 2; }
    .bestiary-sheet.is-right > .bestiary-page { grid-column: 1 / -1; grid-row: 3; }
    .bestiary-sheet.is-left > .bestiary-foot { grid-column: 1; grid-row: 4; }
    .bestiary-sheet.is-right > .bestiary-foot { grid-column: 2; grid-row: 4; }
    .bestiary-sheet.is-right > .bestiary-head { position: absolute; top: 0; right: 0; z-index: 3; border: 0; background: none; }
    .bestiary-page { padding: 8px 14px; }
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
function buildBestiaryPages(lore) {
  const pages = [];
  for (const demon of lore) {
    pages.push({ kind: 'demon', id: demon.id, title: demon.name });
    pages.push({ kind: 'rite', id: demon.id, title: demon.name + ': rite of banishing' });
  }
  return pages;
}

// Pure. "Page 2 of 6: Pale Hollow".
function bestiaryPageLabel(index, pages) {
  return 'Page ' + (index + 1) + ' of ' + pages.length + ': ' + pages[index].title;
}

// Pure. Wraps around both ends.
function stepBestiaryIndex(index, delta, total) {
  if (!(total > 0)) return 0;
  return (((index + delta) % total) + total) % total;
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
function fillBestiaryDemon(left, right, page) {
  const demon = DEMON_LORE.find((item) => item.id === page.id);
  if (!demon) return;
  left.className = 'bestiary-page is-photo';
  const polaroid = bestiaryEl('figure', 'bestiary-polaroid');
  const photo = bestiaryEl('div', 'bestiary-photo');
  photo.append(bestiaryImage(bestiaryPhoto(demon.id), 'Photograph of the ' + demon.name));
  polaroid.append(photo, bestiaryEl('figcaption', 'bestiary-caption', demon.name));
  left.append(polaroid);
  right.append(bestiaryEl('h3', '', demon.name));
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
    + '<text x="' + fixed(sx) + '" y="' + fixed(sy - seal / 2 - 10) + '" text-anchor="middle" font-size="20" font-weight="700" letter-spacing="1" fill="#6e2a26">START</text>';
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
// Pure. Deterministic filler for the scrambled page: paragraphs of lower-case "words" made from a seeded generator
// (FNV-1a hash of the seed into mulberry32), so a demon always shows the same page. The scramble font draws each
// letter as a rune. The text is decoration only and carries no meaning.
function bestiaryRuneParagraphs(seed, paragraphs, size) {
  let hash = 2166136261;
  for (const ch of String(seed)) { hash ^= ch.charCodeAt(0); hash = Math.imul(hash, 16777619) >>> 0; }
  let state = hash >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const out = [];
  for (let p = 0; p < paragraphs; p += 1) {
    let text = '';
    while (text.length < size) {
      const length = 2 + Math.floor(next() * 7);
      let word = '';
      for (let i = 0; i < length; i += 1) word += letters[Math.floor(next() * letters.length)];
      text += (text ? ' ' : '') + word;
    }
    out.push(text);
  }
  return out;
}
// The rite spread: runes on the left, the demon's cycle of seals centred on the right. No instructions, no caption.
function fillBestiaryRite(left, right, page) {
  const demon = DEMON_LORE.find((item) => item.id === page.id);
  const cycle = demon ? cycleForDemon(demon.id) : null;
  if (!demon || !cycle) return;
  left.className = 'bestiary-page is-runes';
  const runes = bestiaryEl('div', 'bestiary-runes');
  runes.setAttribute('aria-hidden', 'true'); // decoration: nothing to read
  for (const text of bestiaryRuneParagraphs(demon.id, 7, 260)) runes.append(bestiaryEl('p', '', text));
  left.append(runes);
  right.className = 'bestiary-page is-diagram';
  const figure = bestiaryEl('figure', 'bestiary-cycle');
  const host = bestiaryEl('div');
  host.innerHTML = bestiaryCycleMarkup(cycle, bestiaryCycleCaption(cycle, SYMBOL_META)); // static markup from three indices, no page or user text
  figure.append(host);
  right.append(figure);
}
// Registers the embedded fonts with the document and removes them on abort. Returns the faces that were added.
function startBestiaryFonts(context) {
  const added = [];
  try {
    if (typeof FontFace !== 'function' || typeof atob !== 'function') return added;
    if (typeof document === 'undefined' || !document.fonts || typeof document.fonts.add !== 'function') return added;
    const sources = [];
    if (typeof BESTIARY_FONTS !== 'undefined') {
      for (const font of BESTIARY_FONTS) sources.push({ family: font.family, data: font.data, style: font.style, weight: font.weight });
    }
    if (typeof SCRAMBLE_FONT === 'string' && SCRAMBLE_FONT.includes(',')) {
      sources.push({ family: BESTIARY_RUNE_FAMILY, data: SCRAMBLE_FONT.slice(SCRAMBLE_FONT.indexOf(',') + 1), style: 'normal', weight: '400' });
    }
    for (const source of sources) {
      try {
        const binary = atob(source.data);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const face = new FontFace(source.family, bytes.buffer, { style: source.style, weight: source.weight });
        document.fonts.add(face);
        added.push(face);
        face.load().catch(() => {});
      } catch {
        // This face stays missing; the fallback stack is used.
      }
    }
    context.signal.addEventListener('abort', () => {
      for (const face of added) {
        try { document.fonts.delete(face); } catch { /* nothing more to remove */ }
      }
    }, { once: true });
  } catch {
    // No custom fonts.
  }
  return added;
}

function createBestiaryModal(context, button, hooks, onToggle) {
  const { signal, stage } = context;
  if (!stage || !DEMON_LORE.length) return null;
  context.addStyles(BESTIARY_MODAL_CSS);
  const pages = buildBestiaryPages(DEMON_LORE);
  let backdrop = null; // single instance: non-null only while open
  let index = 0;
  let nodes = null;

  function render(announce) {
    if (!nodes) return;
    const page = pages[index];
    nodes.left.replaceChildren();
    nodes.right.replaceChildren();
    nodes.left.className = 'bestiary-page';
    nodes.right.className = 'bestiary-page';
    if (page.kind === 'demon') fillBestiaryDemon(nodes.left, nodes.right, page);
    else fillBestiaryRite(nodes.left, nodes.right, page);
    nodes.left.scrollTop = 0;
    nodes.right.scrollTop = 0;
    const label = bestiaryPageLabel(index, pages);
    nodes.count.textContent = 'Page ' + (index + 1) + ' of ' + pages.length;
    nodes.prev.setAttribute('aria-label', 'Previous page. ' + label);
    nodes.next.setAttribute('aria-label', 'Next page. ' + label);
    if (announce) nodes.live.textContent = label;
  }

  // Page turn. The real pages are rendered with the new spread at once. For the animation, copies of the old pages
  // go on top: the page that stays put is covered by an underlay, and a leaf carries the old page on its front and
  // the new facing page on its back. Forward turns lift the right page, backward turns the left. A new turn, closing
  // the book or the safety timer removes the copies, which leaves exactly the rendered pages.
  let flip = null; // { leaf, underlay, timer } while a turn is running

  function finishFlip() {
    if (!flip) return;
    const done = flip;
    flip = null;
    if (done.timer && typeof clearTimeout === 'function') clearTimeout(done.timer);
    done.leaf.remove();
    done.underlay.remove();
  }

  function canFlip() {
    if (context.reducedMotion || !nodes || pages.length < 2) return false;
    if (typeof setTimeout !== 'function' || typeof nodes.left.cloneNode !== 'function') return false;
    try {
      if (typeof window.matchMedia === 'function' && window.matchMedia('(max-width: ' + (BESTIARY_STACK_WIDTH - 1) + 'px)').matches) return false;
    } catch {
      // No media query support: the pages sit side by side.
    }
    return true;
  }

  // A copy of a whole sheet (head, page and foot) for the eye only. It has no ids, no focus and no clicks.
  function bestiaryCopy(sheet) {
    const copy = sheet.cloneNode(true);
    copy.removeAttribute('id');
    if (typeof copy.querySelectorAll === 'function') for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
    return copy;
  }
  function bestiaryFace(sheet, extra, shade) {
    const face = bestiaryEl('div', 'bestiary-face' + (extra ? ' ' + extra : ''));
    face.append(bestiaryCopy(sheet));
    if (shade) face.append(bestiaryEl('div', 'bestiary-shade'));
    return face;
  }
  function bestiarySlot(side, kind, ...faces) {
    const slot = bestiaryEl('div', 'bestiary-slot is-' + side + ' ' + kind);
    slot.setAttribute('aria-hidden', 'true');
    slot.inert = true; // copies are for the eye only: no focus, no clicks
    slot.append(...faces);
    return slot;
  }
  function step(delta) {
    finishFlip();
    const animate = canFlip();
    const forward = delta > 0;
    // Old sheets are copied before the real ones change.
    const oldLeft = animate ? nodes.leftSheet : null;
    const oldRight = animate ? nodes.rightSheet : null;
    const stay = animate ? bestiarySlot(forward ? 'left' : 'right', 'is-underlay', bestiaryFace(forward ? oldLeft : oldRight)) : null;
    const front = animate ? bestiaryFace(forward ? oldRight : oldLeft, '', true) : null;
    index = stepBestiaryIndex(index, delta, pages.length);
    render(true);
    if (animate) {
      // The back of the leaf is the new facing sheet, so the turn lands on exactly what is rendered underneath.
      const back = bestiaryFace(forward ? nodes.leftSheet : nodes.rightSheet, 'is-back', true);
      const leaf = bestiarySlot(forward ? 'right' : 'left', 'is-leaf ' + (forward ? 'is-forward' : 'is-backward'), front, back);
      nodes.book.append(stay, leaf);
      const turn = { leaf, underlay: stay, timer: 0 };
      flip = turn;
      turn.timer = setTimeout(() => { if (flip === turn) finishFlip(); }, BESTIARY_FLIP_MS + 150);
      leaf.addEventListener('animationend', (event) => { if (event.target === leaf && flip === turn) finishFlip(); }, { signal });
    }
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
    if (nodes && target && typeof nodes.book.contains === 'function' && nodes.book.contains(target)) {
      for (const el of [nodes.left, nodes.right]) {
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
    const count = bestiaryEl('span', 'bestiary-count');
    const left = bestiaryEl('div', 'bestiary-page');
    const right = bestiaryEl('div', 'bestiary-page');
    const prev = bestiaryEl('button', 'bestiary-control', 'Previous');
    const next = bestiaryEl('button', 'bestiary-control', 'Next');
    prev.type = 'button'; next.type = 'button';
    // Two sheets, each a whole page with its own head and foot, so a page turn lifts every part of the page.
    const leftSheet = bestiaryEl('div', 'bestiary-sheet is-left');
    const leftHead = bestiaryEl('div', 'bestiary-head');
    leftHead.append(title);
    const leftFoot = bestiaryEl('div', 'bestiary-foot');
    leftFoot.append(prev);
    leftSheet.append(leftHead, left, leftFoot);
    const rightSheet = bestiaryEl('div', 'bestiary-sheet is-right');
    const rightHead = bestiaryEl('div', 'bestiary-head');
    rightHead.append(count, closeButton);
    const rightFoot = bestiaryEl('div', 'bestiary-foot');
    rightFoot.append(next);
    rightSheet.append(rightHead, right, rightFoot);
    const live = bestiaryEl('div', 'bestiary-live');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('role', 'status');
    book.append(leftSheet, rightSheet, live);
    backdrop.append(book);
    nodes = { book, left, right, leftSheet, rightSheet, count, prev, next, live };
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
    finishFlip();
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
  startBestiaryFonts(context);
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
