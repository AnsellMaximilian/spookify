// Ritual Symbols and placement. Scripts are concatenated into one scope: plain declarations only, no
// import/export, no extension APIs. Needs detectContentTab (visit-state.js), so list that file before this one
// in site.json. Symbols live on the Overview tab only.
//
// Mechanism (same as the home page coffins): Symbols are `::before` generated content on real <p>
// elements, selected by a structural path from #container and delivered in a page-level constructed
// stylesheet. Nothing is written onto the page: no element, attribute, class or inline style.
// Everything above the "Page side" line is pure and loadable under node:vm without a DOM.

const SYMBOL_KIND_COUNT = 3;
const SYMBOL_MAX_SYMBOLS = 60; // Requirement 6.7
const SYMBOL_MAX_SAMPLED = 200; // Requirement 6.7, DOM elements examined per scan
const SYMBOL_PLACED = 9; // paragraphs that carry a Symbol: three of each seal when the page has that many
const SYMBOL_SIZE_PX = 28; // Requirement 6.3, at least 24
const SYMBOL_CONTAINER = '#container';
const SYMBOL_RESCAN_MS = 250; // Requirement 17.3, re-placement within 1 s
const SYMBOL_MAX_PATH_DEPTH = 32;
// A paragraph inside any of these is page chrome, not a Ritual_Paragraph. #date-info-tag is the
// deadline label (NOTES.md); the others are chrome that can contain a <p> inside #container's reach.
const SYMBOL_EXCLUDED = '#date-info-tag, #global-nav, footer, #devpost-footer, #register-bar, '
  + '#challenge-header, #challenge-navigation, #beacon-container, #lightbox';

// Three marks: shape, ring style and red treatment all differ (Requirement 6.1, 6.2). Each sits on a
// parchment disc inside a dark outer ring, so the 3:1 contrast against the paragraph surface does not
// depend on the page's colours. Confirmed variants add a check mark and a heavier ring (shape change,
// so the state does not rest on colour, Requirement 6.8).
const SYMBOL_PALETTE = Object.freeze([
  Object.freeze({ red: '#c8101a', ring: 'solid' }), // A: fresh blood, triangle, solid ring
  Object.freeze({ red: '#8f1a1a', ring: 'dashed' }), // B: dried blood, diamond with dot, dashed ring
  Object.freeze({ red: '#4a0709', ring: 'double' }), // C: black-red, crescent, double ring
]);

// Pure. Returns the SVG text of one Symbol. kind 0..2. state: false or 'plain' (as placed), true or 'confirmed'
// (a check mark), 'wrong' (a red cross). The state is a shape, so it does not rest on colour alone.
function symbolSvg(kind, state) {
  const wrong = state === 'wrong';
  const confirmed = state === true || state === 'confirmed';
  const k = Number.isInteger(kind) && kind >= 0 && kind < SYMBOL_KIND_COUNT ? kind : 0;
  const red = SYMBOL_PALETTE[k].red;
  const ringWidth = confirmed || wrong ? 4 : 2.5;
  let ring = '<circle cx="16" cy="16" r="14" fill="#efe4d0" stroke="#1a0507" stroke-width="' + ringWidth + '"/>';
  if (k === 1) {
    ring = '<circle cx="16" cy="16" r="14" fill="#efe4d0" stroke="#1a0507" stroke-width="' + ringWidth
      + '" stroke-dasharray="4 2.5"/>';
  } else if (k === 2) {
    ring += '<circle cx="16" cy="16" r="10.5" fill="none" stroke="#1a0507" stroke-width="1.2"/>';
  }
  let center;
  if (k === 0) {
    center = '<path d="M16 7 25 23H7Z" fill="' + red + '"/>';
  } else if (k === 1) {
    center = '<path d="M16 6 26 16 16 26 6 16Z" fill="none" stroke="' + red + '" stroke-width="2.4"/>'
      + '<circle cx="16" cy="16" r="3" fill="' + red + '"/>';
  } else {
    center = '<path d="M20 7A9.5 9.5 0 1 0 20 25 7.5 7.5 0 1 1 20 7Z" fill="' + red + '"/>';
  }
  const check = confirmed
    ? '<path d="M9 17.5 14 22.5 24 10.5" fill="none" stroke="#1a0507" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'
      + '<path d="M9 17.5 14 22.5 24 10.5" fill="none" stroke="#efe4d0" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
    : '';
  const cross = wrong
    ? '<path d="M7 7 25 25M25 7 7 25" fill="none" stroke="#1a0507" stroke-width="6" stroke-linecap="round"/>'
      + '<path d="M7 7 25 25M25 7 7 25" fill="none" stroke="#e0242c" stroke-width="3.2" stroke-linecap="round"/>'
    : '';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' + ring + center + check + cross + '</svg>';
}

// Pure. A data: URL for CSS url("..."). encodeURIComponent leaves no double quote or backslash.
function symbolDataUrl(kind, state) {
  return 'data:image/svg+xml,' + encodeURIComponent(symbolSvg(kind, state));
}

// Pure. Small seeded generator (mulberry32). Returns a function giving values in [0, 1).
function makeSymbolRng(seed) {
  let a = (Number(seed) >>> 0) || 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pure. FNV-1a over a short label, used to give each tab its own stream from one seed.
function symbolLabelHash(label) {
  let h = 0x811c9dc5;
  for (let i = 0; i < label.length; i += 1) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function symbolCount(value) {
  if (Array.isArray(value)) return value.length;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}
// Pure. paragraphs: the number of eligible paragraphs (or the list). rng: a seed number or a function returning
// [0, 1). Returns { placements, sampled } where placements is a list of { index, symbolKind } sorted by index.
// index is a position in the eligible paragraph list. At most SYMBOL_MAX_SAMPLED paragraphs are examined and
// SYMBOL_PLACED carry a Symbol, chosen without repeats, and the seals are dealt out 0, 1, 2, 0, 1, 2 ... over
// them in a shuffled order, so every seal appears whenever there are three paragraphs (the cycle can always be
// clicked) and no paragraph is used twice. Fewer than three paragraphs place nothing: the page is unsolvable.
// The same seed and count always give the same placement, so a reload shows the same paragraphs.
function selectRitualParagraphs(paragraphs, rng) {
  const sampled = Math.min(symbolCount(paragraphs), SYMBOL_MAX_SAMPLED);
  if (sampled < SYMBOL_KIND_COUNT) return { placements: [], sampled };
  const next = typeof rng === 'function' ? rng : makeSymbolRng(rng);
  const pick = (limit) => Math.min(limit - 1, Math.max(0, Math.floor(next() * limit)));
  const placed = Math.min(sampled, SYMBOL_PLACED, SYMBOL_MAX_SYMBOLS);
  const pool = [];
  for (let i = 0; i < sampled; i += 1) pool.push(i);
  const chosen = [];
  for (let n = 0; n < placed; n += 1) chosen.push(pool.splice(pick(pool.length), 1)[0]);
  chosen.sort((x, y) => x - y);
  const kinds = [];
  for (let n = 0; n < placed; n += 1) kinds.push(n % SYMBOL_KIND_COUNT);
  for (let n = kinds.length - 1; n > 0; n -= 1) {
    const at = pick(n + 1);
    [kinds[n], kinds[at]] = [kinds[at], kinds[n]];
  }
  return { placements: chosen.map((index, n) => ({ index, symbolKind: kinds[n] })), sampled };
}
// Pure. items: [{ path, symbolKind, confirmed }] where path is a selector for a <p>. Returns CSS text.
// Grouped by kind and state so each data: URL appears once. A confirmed paragraph (clicked correctly, still in the
// current run) also gets a gold wash and edge, so the player can see it is used. Box shadow and background only:
// no box changes size.
function buildSymbolCss(items) {
  if (!Array.isArray(items) || !items.length) return '';
  const groups = new Map();
  const all = [];
  for (const item of items) {
    if (!item || typeof item.path !== 'string' || !item.path) continue;
    const state = item.wrong ? 'wrong' : item.confirmed ? 'confirmed' : 'plain';
    const key = (item.symbolKind | 0) + state;
    if (!groups.has(key)) groups.set(key, { kind: item.symbolKind | 0, state, paths: [] });
    groups.get(key).paths.push(item.path);
    all.push(item.path);
  }
  if (!all.length) return '';
  const before = (paths) => paths.map((path) => path + '::before').join(',\n');
  const marked = items.filter((item) => item && typeof item.path === 'string' && item.path && item.confirmed).map((item) => item.path);
  const spent = items.filter((item) => item && typeof item.path === 'string' && item.path && item.wrong && !item.confirmed).map((item) => item.path);
  let css = all.join(',\n') + ' { cursor: pointer; }\n';
  if (spent.length) {
    css += spent.join(',\n') + ' { cursor: default; background-color: rgba(200, 16, 26, 0.2); border-radius: 3px; '
      + 'text-decoration: line-through; text-decoration-color: #e0242c; text-decoration-thickness: 2px; '
      + 'box-shadow: inset 6px 0 0 #c8101a, 0 0 0 2px rgba(224, 36, 44, 0.6), 0 0 18px rgba(200, 16, 26, 0.4); }\n';
    const freshWrong = items.filter((item) => item && typeof item.path === 'string' && item.path && item.wrong && item.fresh).map((item) => item.path);
    if (freshWrong.length) {
      css += '@media (prefers-reduced-motion: no-preference) {\n' + freshWrong.join(',\n')
        + ' { animation: spookify-seal-wrong 700ms ease-out; }\n}\n';
    }
    css += '@keyframes spookify-seal-wrong { from { background-color: rgba(224, 36, 44, 0.6); '
      + 'box-shadow: inset 6px 0 0 #ff6b70, 0 0 0 2px #ff6b70, 0 0 28px rgba(255, 90, 96, 0.7); } }\n';
  }
  if (marked.length) {
    css += marked.join(',\n') + ' { cursor: default; background-color: rgba(220, 198, 130, 0.24); border-radius: 3px; '
      + 'box-shadow: inset 6px 0 0 #dcc682, 0 0 0 2px rgba(220, 198, 130, 0.6), 0 0 18px rgba(220, 198, 130, 0.4); }\n';
    const fresh = items.filter((item) => item && typeof item.path === 'string' && item.path && item.confirmed && item.fresh).map((item) => item.path);
    if (fresh.length) {
      css += '@media (prefers-reduced-motion: no-preference) {\n' + fresh.join(',\n')
        + ' { animation: spookify-seal-confirmed 700ms ease-out; }\n}\n';
    }
    css += '@keyframes spookify-seal-confirmed { from { background-color: rgba(220, 198, 130, 0.55); '
      + 'box-shadow: inset 4px 0 0 #fff2c4, 0 0 0 1px #fff2c4, 0 0 28px rgba(255, 236, 170, 0.7); } }\n';
  }
  css += before(all) + ' { content: ""; content: "" / ""; display: inline-block; box-sizing: border-box; '
    + 'width: ' + SYMBOL_SIZE_PX + 'px; height: ' + SYMBOL_SIZE_PX + 'px; min-width: ' + SYMBOL_SIZE_PX + 'px; '
    + 'margin: 0 0.5em 0.1em 0; vertical-align: middle; background-repeat: no-repeat; '
    + 'background-position: center; background-size: contain; }\n';
  for (const group of groups.values()) {
    css += before(group.paths) + ' { background-image: url("' + symbolDataUrl(group.kind, group.state) + '"); }\n';
  }
  css += '@media print {\n' + before(all) + ' { display: none; }\n'
    + (marked.length || spent.length ? marked.concat(spent).join(',\n') + ' { background: none; box-shadow: none; }\n' : '') + '}\n';
  return css;
}

// ---- Page side. Not exercised by the node:vm tests. ----

// Standard path: a sheet from this realm. Works in Chrome, Edge and Firefox 153+.
function adoptStandard(css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return {
    sheet,
    remove() { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((item) => item !== sheet); },
  };
}

// Firefox before 153 refuses that assignment from a content script (Mozilla bugs 1928865 and 1751346).
// Build the sheet in the page realm through the waived wrapper and push it onto the page's own array.
// Only a CSS string crosses into the page realm. Returns { sheet, remove } or null when not in Firefox.
function adoptInPageRealm(css) {
  const pageWindow = typeof window !== 'undefined' ? window.wrappedJSObject : undefined;
  const pageDocument = document.wrappedJSObject;
  if (!pageWindow || !pageDocument || typeof pageWindow.CSSStyleSheet !== 'function') return null;
  const sheet = new pageWindow.CSSStyleSheet();
  sheet.replaceSync(css);
  pageDocument.adoptedStyleSheets.push(sheet);
  return {
    sheet,
    remove() {
      const list = pageDocument.adoptedStyleSheets;
      for (let index = list.length - 1; index >= 0; index -= 1) {
        if (list[index] === sheet) list.splice(index, 1);
      }
    },
  };
}

function adoptSymbolSheet(css) {
  let adopted = null;
  try {
    adopted = adoptStandard(css);
  } catch {
    adopted = null;
  }
  if (!adopted) {
    try {
      adopted = adoptInPageRealm(css);
    } catch {
      adopted = null;
    }
  }
  return adopted;
}

// Structural selector from the container down to a paragraph, or '' when it is too deep or detached.
function symbolPath(element, container) {
  const parts = [];
  let node = element;
  while (node && node !== container) {
    if (parts.length >= SYMBOL_MAX_PATH_DEPTH) return '';
    const parent = node.parentElement;
    if (!parent) return '';
    let position = 1;
    for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) position += 1;
    parts.unshift(node.localName + ':nth-child(' + position + ')');
    node = parent;
  }
  if (node !== container) return '';
  return SYMBOL_CONTAINER + ' > ' + parts.join(' > ');
}

// Examines at most SYMBOL_MAX_SAMPLED <p> elements in document order. Returns the eligible ones:
// not page chrome, not the deadline label, and with some text.
function scanEligibleParagraphs(container) {
  const found = [];
  if (!container) return found;
  const list = container.querySelectorAll('p');
  const limit = Math.min(list.length, SYMBOL_MAX_SAMPLED);
  for (let i = 0; i < limit; i += 1) {
    const p = list[i];
    if (p.closest(SYMBOL_EXCLUDED)) continue;
    if (!p.textContent || !p.textContent.trim()) continue;
    found.push(p);
  }
  return found;
}

// Starts placement for the Overview. getVisit() returns the current VisitState (or null).
// Returns { refresh, placements, stop }. Symbols exist only while the outcome is 'active' and the page is the
// Overview. Paragraphs in visit.marks show their confirmed state. Writes nothing to the page.
// onPlaced (optional) runs after every scan, so a keyboard list can follow the current placements.
function startSymbols(context, getVisit, onPlaced) {
  let adopted = null;
  let lastCss = '';
  let current = [];
  let timer = 0;
  let observer = null;
  let observed = null;

  function removeSheet() {
    if (adopted) {
      try { adopted.remove(); } catch { /* nothing more to restore */ }
    }
    adopted = null;
    lastCss = '';
  }

  function refresh() {
    place();
    if (typeof onPlaced === 'function' && !(context.signal && context.signal.aborted)) {
      try { onPlaced(); } catch { /* a failing listener must not stop placement */ }
    }
  }

  function place() {
    if (timer) clearTimeout(timer); // a direct refresh supersedes a pending rescan; keep stop() able to cancel
    timer = 0;
    if (context.signal && context.signal.aborted) return;
    const visit = getVisit();
    const tab = detectContentTab(location.pathname);
    const container = document.querySelector(SYMBOL_CONTAINER);
    bindObserver(container);
    if (!visit || visit.outcome !== 'active' || tab !== 'overview' || !container) {
      current = [];
      removeSheet();
      return;
    }
    const paragraphs = scanEligibleParagraphs(container);
    const selection = selectRitualParagraphs(paragraphs.length, visit.seed);
    const items = [];
    current = [];
    for (const placement of selection.placements) {
      const element = paragraphs[placement.index];
      const path = element ? symbolPath(element, container) : '';
      if (!path) continue;
      const confirmed = visit.marks.includes(placement.index);
      const wrong = !confirmed && (visit.spent || []).includes(placement.index);
      const newest = confirmed ? visit.marks[visit.marks.length - 1] : (visit.spent || [])[(visit.spent || []).length - 1];
      items.push({ path, symbolKind: placement.symbolKind, confirmed, wrong, fresh: (confirmed || (wrong && visit.step === 0)) && newest === placement.index });
      current.push({ element, path, index: placement.index, symbolKind: placement.symbolKind, confirmed, wrong });
    }
    const css = buildSymbolCss(items);
    if (css === lastCss) return;
    removeSheet();
    if (!css) return;
    adopted = adoptSymbolSheet(css);
    if (adopted) lastCss = css;
  }

  function schedule() {
    if (timer || (context.signal && context.signal.aborted)) return;
    timer = setTimeout(refresh, SYMBOL_RESCAN_MS);
  }

  // One observer on the content container (the body's direct children until it exists), never on the
  // whole document subtree. The callback only schedules, so work is at most one scan per interval.
  function bindObserver(container) {
    if (typeof MutationObserver !== 'function') return;
    const target = container || document.body;
    if (!target || target === observed) return;
    if (observer) observer.disconnect();
    observer = observer || new MutationObserver(schedule);
    observer.observe(target, { childList: true, subtree: Boolean(container) });
    observed = target;
  }

  function stop() {
    if (timer) clearTimeout(timer);
    timer = 0;
    if (observer) observer.disconnect();
    observer = null;
    observed = null;
    current = [];
    removeSheet();
  }

  if (context.signal) context.signal.addEventListener('abort', stop, { once: true });
  refresh();
  return { refresh, placements: () => current.slice(), stop };
}
