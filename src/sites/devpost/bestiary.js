// Devpost bestiary. Task 7.1: the Bestiary_Button and its placement. Task 7.2: the modal book.
// Scripts are concatenated in the order listed in site.json: plain declarations only, no
// import/export, no extension APIs. This is the LAST script, so it owns the single top-level
// startSite(context), which calls startCoffinAssignment(context) from coffin-assignment.js.
//
// The button lives in the Stage (context.stage) only. Nothing is written onto page elements: the
// Help_Button is only measured. Every listener and observer is bound to context.signal.
const BESTIARY_HELP_SELECTOR = '.BeaconFabButtonFrame'; // fragile: third-party Help Scout class, see NOTES.md
const BESTIARY_HELP_HOST_SELECTOR = '#beacon-container'; // fragile: hosts the frame, created early
const BESTIARY_GAP = 8; // px, minimum gap above the Help_Button
const BESTIARY_FALLBACK_OFFSET = 24; // px from each edge when the Help_Button is absent
const BESTIARY_BUTTON_SIZE = 44; // px, minimum pointer target
const BESTIARY_LABEL = 'Open the demon bestiary';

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
  /* Light ring plus dark outer ring: at least 3:1 against both light and dark page backgrounds. */
  .bestiary-button:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; box-shadow: 0 0 0 5px #000000; }
  .bestiary-button svg { width: 24px; height: 24px; display: block; pointer-events: none; }
`;

// Pure. helpRect: { top, right, width, height } or null. viewport: { width, height } is the
// layout viewport (clientWidth/clientHeight). Returns CSS pixel offsets for right and bottom.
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

function createBestiaryButton(context) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bestiary-button';
  button.setAttribute('aria-label', BESTIARY_LABEL);
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  // Decorative open-book mark; the accessible name comes from aria-label.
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
      // Late creation happens inside the host once it exists.
      mutationObserver.disconnect();
      mutationObserver.observe(host, { childList: true, subtree: true });
      observedHost = host;
    } else if (!host && document.body && !observedHost) {
      // Host not created yet: watch direct children of body only, until it appears.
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

// Fonts: the whole book is handwritten (Caveat, Google Fonts, SIL OFL), loaded from embedded bytes
// (bestiary-fonts.js) into document.fonts as 'Spookify Hand', because @font-face inside a shadow tree does not
// register. If the FontFace API or the load fails, the cursive stack below keeps the book readable.
const BESTIARY_BODY_FONT = "'Spookify Hand', Caveat, 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive";
const BESTIARY_TITLE_FONT = BESTIARY_BODY_FONT;
const BESTIARY_FIT_MAX = 30; // px, upper limit of the text size tried (the real limit scales with the book width)
const BESTIARY_FIT_MIN = 12; // px, below this the text page may scroll as a last resort
const BESTIARY_FLIP_MS = 720; // a page turn; a timer slightly longer than this is the safety net
const BESTIARY_STACK_WIDTH = 721; // px, the single-column layout starts below this width: no page turn there
// Materials come from the theme's own --mk-* tokens on <body> (material-assets.css). The stage host sits on
// <html>, so it cannot inherit them: they are read once here, and every use has a plain-colour fallback.
const BESTIARY_MATERIALS = Object.freeze([
  ['--bk-paper', '--mk-paper-ivory'],
  ['--bk-steel', '--mk-steel-aged'],
  ['--bk-grime', '--mk-grime-overlay'],
  ['--bk-bezel', '--mk-drawer-bezel'],
]);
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
  .bestiary-art { container-type: size; display: grid; place-items: center; overflow: hidden; }
  .bestiary-polaroid {
    margin: 0; width: min(100cqw, calc(100cqh / 1.2)); aspect-ratio: 1 / 1.2; container-type: inline-size;
    display: flex; flex-direction: column; background: #f2ede0; transform: rotate(-1.5deg);
    box-shadow: 0 5px 16px rgba(0, 0, 0, 0.6);
  }
  .bestiary-photo { position: relative; flex: none; margin: 4.5cqw 4.5cqw 0; aspect-ratio: 1 / 1; overflow: hidden; background: #0d0d0d; }
  .bestiary-photo img { display: block; width: 100%; height: 100%; object-fit: cover; filter: grayscale(1) contrast(1.12) brightness(0.96); }
  .bestiary-photo::before, .bestiary-photo::after { content: ""; position: absolute; inset: 0; pointer-events: none; }
  .bestiary-photo::before { background: repeating-conic-gradient(rgba(255, 255, 255, 0.07) 0% 25%, rgba(0, 0, 0, 0.1) 0% 50%) 0 0 / 3px 3px; mix-blend-mode: overlay; }
  .bestiary-photo::after { background: radial-gradient(ellipse at center, transparent 50%, rgba(0, 0, 0, 0.75) 100%); }
  .bestiary-caption { flex: 1; display: grid; place-items: center; margin: 0; padding: 0 4cqw; text-align: center; color: #1c1a16; font: 400 clamp(14px, 8cqw, 30px)/1.1 ${BESTIARY_BODY_FONT}; }
  /* The text page. Its size comes from --bk-fs, set by the fit routine so every demon fits without scrolling. */
  .bestiary-lore { font-size: var(--bk-fs, 1em); line-height: 1.25; }
  .bestiary-lore h3 { margin: 0; font: 700 1.7em/1.05 ${BESTIARY_TITLE_FONT}; color: #17140f; }
  .bestiary-epithet { margin: 0.2em 0 0.6em; padding-bottom: 0.45em; font-size: 1.06em; color: #4a3d28; border-bottom: 1px solid rgba(43, 34, 24, 0.5); }
  .bestiary-lore p { margin: 0 0 0.6em; }
  .bestiary-lore > p:not(.bestiary-epithet)::first-letter { float: left; margin: 0.02em 0.1em 0 0; font: 700 2.4em/0.85 ${BESTIARY_TITLE_FONT}; color: #6e2a26; }
  .bestiary-notes { margin: 0; }
  .bestiary-notes dt { margin-top: 0.55em; font: 700 1em/1.2 ${BESTIARY_TITLE_FONT}; letter-spacing: 0.05em; color: #6e2a26; }
  .bestiary-notes dd { margin: 0.1em 0 0; }
  .bestiary-section { margin: 0.5em 0 0; }
  .bestiary-section > summary { cursor: pointer; font: 700 1em/1.4 ${BESTIARY_TITLE_FONT}; letter-spacing: 0.05em; color: #6e2a26; }
  .bestiary-section > summary:focus-visible { outline: 3px solid #000000; outline-offset: 2px; }
  .bestiary-section p { margin: 0.4em 0; }
  .bestiary-tags { margin: 0.3em 0; padding-left: 1.2em; columns: 2; }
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
    .bestiary-book { width: min(100%, 100cqw); height: min(760px, 100cqh); aspect-ratio: auto; grid-template-rows: auto minmax(0, 0.8fr) minmax(0, 1.5fr) auto; }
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
// Pure. Largest size in [min, max] (0.25 px steps) for which fitsAt(size) is true, or min when none fits.
function chooseBestiaryFit(fitsAt, min, max) {
  if (fitsAt(max)) return max;
  let low = min;
  let high = max;
  while (high - low > 0.25) {
    const mid = (low + high) / 2;
    if (fitsAt(mid)) low = mid; else high = mid;
  }
  return low;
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
// Registers the embedded fonts with the document and removes them on abort. onReady runs after each loads.
function startBestiaryFonts(context, onReady) {
  const added = [];
  try {
    if (typeof FontFace !== 'function' || typeof atob !== 'function' || typeof BESTIARY_FONTS === 'undefined') return added;
    if (typeof document === 'undefined' || !document.fonts || typeof document.fonts.add !== 'function') return added;
    for (const font of BESTIARY_FONTS) {
      try {
        const binary = atob(font.data);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const face = new FontFace(font.family, bytes.buffer, { style: font.style, weight: font.weight || '400' });
        document.fonts.add(face);
        added.push(face);
        face.load().then(() => { if (!context.signal.aborted) onReady(); }, () => {});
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
// Collapsible sections under the lore: stage notes, the rite riddle, the Symbols and the Tag_Table. They are
// general reference only: nothing here depends on a Visit, a hackathon or the page. Every text uses textContent.
function bestiarySection(title) {
  const section = bestiaryEl('details', 'bestiary-section');
  section.append(bestiaryEl('summary', '', title));
  return section;
}
function buildBestiaryExtras(kindId) {
  const sections = [];
  const stages = bestiarySection('The three stages');
  const stageList = bestiaryEl('dl', 'bestiary-notes');
  for (const note of STAGE_NOTES) {
    stageList.append(bestiaryEl('dt', '', 'Stage ' + note.stage + ': ' + note.label), bestiaryEl('dd', '', note.text));
  }
  stages.append(stageList);
  sections.push(stages);

  const riddle = METHOD_RULE_RIDDLES.find((item) => item.id === kindId);
  if (riddle) {
    const rite = bestiarySection('How it is banished');
    rite.append(bestiaryEl('p', '', riddle.text));
    sections.push(rite);
  }

  const symbols = bestiarySection('The seals');
  const symbolList = bestiaryEl('dl', 'bestiary-notes');
  for (const meta of SYMBOL_META) {
    symbolList.append(bestiaryEl('dt', '', meta.name + ' (' + meta.ring + ')'), bestiaryEl('dd', '', meta.meaning));
  }
  symbols.append(symbolList);
  sections.push(symbols);

  const table = bestiarySection('Tag table');
  table.append(bestiaryEl('p', '', TAG_TABLE_DISPLAY.intro));
  const list = bestiaryEl('ul', 'bestiary-tags');
  const sealName = (index) => (SYMBOL_META[index] ? SYMBOL_META[index].name : String(index));
  for (const row of TAG_TABLE_DISPLAY.rows) {
    list.append(bestiaryEl('li', '', row.tag + ': ' + row.sequence.map(sealName).join(', ')));
  }
  table.append(list);
  table.append(bestiaryEl('p', '', TAG_TABLE_DISPLAY.unlisted));
  table.append(bestiaryEl('p', '', TAG_TABLE_DISPLAY.none + ' Default: ' + TAG_TABLE_DISPLAY.defaultSequence.map(sealName).join(', ') + '.'));
  sections.push(table);
  return sections;
}

function createBestiaryModal(context, button, onToggle) {
  const { signal, stage } = context;
  if (!stage || !DEMON_LORE.length) return null;
  context.addStyles(BESTIARY_MODAL_CSS);
  let backdrop = null; // single instance: non-null only while open
  let index = 0;
  let nodes = null;
  let fitFrame = 0;
  function photoFor(kind) {
    const found = BESTIARY_PHOTOS.find((item) => item.kind === kind);
    return found ? found.src : '';
  }
  function renderImage() {
    const lore = DEMON_LORE[index];
    const src = photoFor(lore.id);
    if (src) nodes.img.setAttribute('src', src); else nodes.img.removeAttribute('src');
    nodes.img.alt = 'Photograph of the ' + lore.name;
    nodes.caption.textContent = lore.name;
  }
  function renderText() {
    const lore = DEMON_LORE[index];
    nodes.name.textContent = lore.name;
    nodes.epithet.textContent = lore.epithet;
    nodes.description.textContent = lore.description;
    nodes.notes.replaceChildren();
    for (const note of lore.notes) {
      nodes.notes.append(bestiaryEl('dt', '', note.label), bestiaryEl('dd', '', note.text));
    }
    nodes.extras.replaceChildren(...buildBestiaryExtras(lore.id));
  }
  function render(announce) {
    renderImage();
    renderText();
    nodes.count.textContent = 'Demon ' + (index + 1) + ' of ' + DEMON_LORE.length;
    if (announce) nodes.live.textContent = DEMON_LORE[index].name + ', ' + DEMON_LORE[index].epithet;
  }
  // One text size for every demon: the largest that fits the text page for the longest entry, so turning the
  // page never changes the type size. Needs real layout; with no measurable page it does nothing.
  function fitText() {
    if (!backdrop || !nodes) return;
    const page = nodes.page;
    if (!(page.clientHeight > 0)) return;
    const shown = index;
    const fitsAt = (size) => {
      setBestiaryVar(page, '--bk-fs', size + 'px');
      return !(page.scrollHeight > page.clientHeight + 1);
    };
    // The ceiling follows the book's width, so a small window starts from a smaller size and a large one from a larger.
    const width = nodes.book.clientWidth;
    let best = width > 0 ? Math.min(BESTIARY_FIT_MAX, Math.max(BESTIARY_FIT_MIN + 4, width * 0.027)) : BESTIARY_FIT_MAX;
    for (let i = 0; i < DEMON_LORE.length; i += 1) {
      index = i;
      renderText();
      best = Math.min(best, chooseBestiaryFit(fitsAt, BESTIARY_FIT_MIN, best));
    }
    index = shown;
    renderText();
    setBestiaryVar(page, '--bk-fs', best + 'px');
  }
  function scheduleFit() {
    if (!backdrop || fitFrame) return;
    fitFrame = requestAnimationFrame(() => { fitFrame = 0; fitText(); });
  }
  // Page turn. The real pages are rendered with the new demon at once. For the animation, copies of the old pages go
  // on top: the page that stays put is covered by an underlay, and a leaf carries the old page on its front and the
  // new facing page on its back. Forward turns lift the right page, backward turns the left. A new turn, closing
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
    if (context.reducedMotion || !nodes || DEMON_LORE.length < 2) return false;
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
    index = (index + delta + DEMON_LORE.length) % DEMON_LORE.length;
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
    // Turning the page rebuilds the sections; focus that was inside one must not fall out of the dialog.
    const lost = backdrop && !backdrop.contains(activeInStage());
    if (lost) { const close = backdrop.querySelector('.bestiary-close'); if (close) close.focus(); }
  }
  // Buttons and the section summaries (native Tab reaches both, so the trap must know both).
  function focusables() {
    return Array.from(backdrop.querySelectorAll('button, summary')).filter((el) => !el.disabled);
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
  // Scrolling stays allowed inside the text page, and only when that page really overflows.
  function holdPageScroll(event) {
    const page = nodes && nodes.page;
    const canScroll = page && event.target && typeof page.contains === 'function' && page.contains(event.target) && page.scrollHeight > page.clientHeight + 1;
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
    const left = bestiaryEl('div', 'bestiary-page bestiary-art');
    const polaroid = bestiaryEl('figure', 'bestiary-polaroid');
    const photo = bestiaryEl('div', 'bestiary-photo');
    const img = document.createElement('img');
    img.decoding = 'async';
    photo.append(img);
    const caption = bestiaryEl('figcaption', 'bestiary-caption');
    polaroid.append(photo, caption);
    left.append(polaroid);
    const right = bestiaryEl('div', 'bestiary-page bestiary-lore');
    const name = bestiaryEl('h3');
    const epithet = bestiaryEl('p', 'bestiary-epithet');
    const description = bestiaryEl('p');
    const notes = bestiaryEl('dl', 'bestiary-notes');
    const extras = bestiaryEl('div', 'bestiary-extras');
    right.append(name, epithet, description, notes, extras);
    const prev = bestiaryEl('button', 'bestiary-control', 'Previous');
    const next = bestiaryEl('button', 'bestiary-control', 'Next');
    prev.type = 'button'; next.type = 'button';
    prev.setAttribute('aria-label', 'Previous demon');
    next.setAttribute('aria-label', 'Next demon');
    // Two sheets, each a whole page with its own head and foot, so a page turn lifts every part of the page.
    const leftSheet = bestiaryEl('div', 'bestiary-sheet is-left');
    leftSheet.append(bestiaryEl('div', 'bestiary-head'), left, bestiaryEl('div', 'bestiary-foot'));
    leftSheet.children[0].append(title);
    leftSheet.children[2].append(prev);
    const rightSheet = bestiaryEl('div', 'bestiary-sheet is-right');
    rightSheet.append(bestiaryEl('div', 'bestiary-head'), right, bestiaryEl('div', 'bestiary-foot'));
    rightSheet.children[0].append(count, closeButton);
    rightSheet.children[2].append(next);
    const live = bestiaryEl('div', 'bestiary-live');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('role', 'status');
    book.append(leftSheet, rightSheet, live);
    backdrop.append(book);
    nodes = { img, caption, name, epithet, description, notes, extras, live, book, left, page: right, count, leftSheet, rightSheet };
    render(false);
    closeButton.addEventListener('click', close, { signal });
    prev.addEventListener('click', () => step(-1), { signal });
    next.addEventListener('click', () => step(1), { signal });
    backdrop.addEventListener('click', (event) => { if (event.target === backdrop) close(); }, { signal });
    backdrop.addEventListener('wheel', holdPageScroll, { passive: false, signal });
    backdrop.addEventListener('touchmove', holdPageScroll, { passive: false, signal });
    stage.append(backdrop);
    fitText();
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
    if (fitFrame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(fitFrame);
    fitFrame = 0;
    const active = activeInStage();
    const hadFocus = active && node.contains(active);
    if (hadFocus) active.blur();
    node.remove();
    onToggle(false);
    if (hadFocus && !signal.aborted && button.isConnected) button.focus();
  }
  window.addEventListener('keydown', onKeydown, { capture: true, signal });
  window.addEventListener('resize', scheduleFit, { signal });
  signal.addEventListener('abort', close, { once: true });
  return { open, close, isOpen: () => backdrop !== null, refit: scheduleFit };
}
function setBestiaryExpanded(button, expanded) {
  button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
}

// Click toggles the modal. A second open request while open is a no-op.
function openBestiary(modal) {
  if (!modal || modal.isOpen()) return;
  modal.open();
}

function startSite(context) {
  startCoffinAssignment(context);
  startCobwebs(context);
  startChains(context);
  if (!context.stage) return;
  context.addStyles(BESTIARY_CSS);
  const button = createBestiaryButton(context);
  context.signal.addEventListener('abort', () => button.remove(), { once: true });
  startBestiaryPlacement(context, button);
  const modal = createBestiaryModal(context, button, (expanded) => setBestiaryExpanded(button, expanded));
  startBestiaryFonts(context, () => { if (modal) modal.refit(); });
  button.addEventListener('click', () => {
    if (modal && modal.isOpen()) modal.close();
    else openBestiary(modal);
  }, { signal: context.signal });
}
