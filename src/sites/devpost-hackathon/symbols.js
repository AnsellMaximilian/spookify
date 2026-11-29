// Ritual Symbols and placement (task 7.1). Scripts are concatenated into one scope: plain
// declarations only, no import/export, no extension APIs. Needs requiredTabForStep (method-rules.js)
// and detectContentTab (visit-state.js), so list those files before this one in site.json.
//
// Mechanism (same as the home page coffins): Symbols are `::before` generated content on real <p>
// elements, selected by a structural path from #container and delivered in a page-level constructed
// stylesheet. Nothing is written onto the page: no element, attribute, class or inline style.
// Everything above the "Page side" line is pure and loadable under node:vm without a DOM.

const SYMBOL_KIND_COUNT = 3;
const SYMBOL_MAX_SYMBOLS = 60; // Requirement 6.7
const SYMBOL_MAX_SAMPLED = 200; // Requirement 6.7, DOM elements examined per scan
const SYMBOL_NOISE_PER_TAB = 6; // decoys per tab, taken from what is left of the 60
const SYMBOL_SIZE_PX = 28; // Requirement 6.3, at least 24
const SYMBOL_TABS = Object.freeze(['overview', 'resources', 'rules']);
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

// Pure. Returns the SVG text of one Symbol. kind 0..2, confirmed boolean.
function symbolSvg(kind, confirmed) {
  const k = Number.isInteger(kind) && kind >= 0 && kind < SYMBOL_KIND_COUNT ? kind : 0;
  const red = SYMBOL_PALETTE[k].red;
  const ringWidth = confirmed ? 4 : 2.5;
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
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' + ring + center + check + '</svg>';
}

// Pure. A data: URL for CSS url("..."). encodeURIComponent leaves no double quote or backslash.
function symbolDataUrl(kind, confirmed) {
  return 'data:image/svg+xml,' + encodeURIComponent(symbolSvg(kind, confirmed));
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

// Pure. How many candidates to sample per tab: at most SYMBOL_MAX_SAMPLED in total, with one
// reserved for every tab that has any, so a long tab cannot starve a required tab (Requirement 11.6).
function symbolSampleCounts(counts) {
  const sampled = {};
  let remaining = SYMBOL_MAX_SAMPLED;
  for (const tab of SYMBOL_TABS) {
    const reserve = counts[tab] > 0 ? 1 : 0;
    sampled[tab] = reserve;
    remaining -= reserve;
  }
  for (const tab of SYMBOL_TABS) {
    const extra = Math.max(0, Math.min(counts[tab] - sampled[tab], remaining));
    sampled[tab] += extra;
    remaining -= extra;
  }
  return sampled;
}

// Pure. paragraphsByTab: { overview, resources, rules }, each an array of candidate refs (or a count).
// sequence: three Symbol_Kinds. demonKind: a Demon_Kind. rng: a seed number (each tab gets its own
// stream, so a tab's placement does not depend on other tabs' content) or a function returning [0, 1).
// Returns { placements, sampled } where placements is a list of
// { tab, index, symbolKind, step } sorted by tab then index. index is a position in that tab's candidate
// list; step is 0..2 for the paragraph that satisfies that step, null for a decoy.
// Guarantees: at most 200 sampled, at most 60 placements, no paragraph used twice, and one correct
// paragraph per step on the step's required tab when that tab has a candidate (Requirement 11.6).
function selectRitualParagraphs(paragraphsByTab, sequence, demonKind, rng) {
  const empty = { placements: [], sampled: 0 };
  if (!paragraphsByTab || !Array.isArray(sequence) || sequence.length !== 3) return empty;
  for (let step = 0; step < 3; step += 1) {
    if (!Number.isInteger(sequence[step]) || sequence[step] < 0 || sequence[step] >= SYMBOL_KIND_COUNT) return empty;
    if (requiredTabForStep(demonKind, step) === null) return empty;
  }
  const counts = {};
  for (const tab of SYMBOL_TABS) counts[tab] = symbolCount(paragraphsByTab[tab]);
  const sampledByTab = symbolSampleCounts(counts);
  const streams = {};
  const sharedRng = typeof rng === 'function' ? rng : null;
  for (const tab of SYMBOL_TABS) {
    streams[tab] = sharedRng || makeSymbolRng(((Number(rng) >>> 0) ^ symbolLabelHash(tab)) >>> 0);
  }
  const pool = {};
  for (const tab of SYMBOL_TABS) {
    pool[tab] = [];
    for (let i = 0; i < sampledByTab[tab]; i += 1) pool[tab].push(i);
  }
  const take = (tab) => {
    const list = pool[tab];
    if (!list.length) return -1;
    const at = Math.min(list.length - 1, Math.max(0, Math.floor(streams[tab]() * list.length)));
    return list.splice(at, 1)[0];
  };
  const placements = [];
  for (let step = 0; step < 3; step += 1) {
    const tab = requiredTabForStep(demonKind, step);
    const index = take(tab);
    if (index >= 0 && placements.length < SYMBOL_MAX_SYMBOLS) {
      placements.push({ tab, index, symbolKind: sequence[step], step });
    }
  }
  for (const tab of SYMBOL_TABS) {
    for (let n = 0; n < SYMBOL_NOISE_PER_TAB && placements.length < SYMBOL_MAX_SYMBOLS; n += 1) {
      const index = take(tab);
      if (index < 0) break;
      const kind = Math.min(SYMBOL_KIND_COUNT - 1, Math.floor(streams[tab]() * SYMBOL_KIND_COUNT));
      placements.push({ tab, index, symbolKind: kind, step: null });
    }
  }
  placements.sort((a, b) => (SYMBOL_TABS.indexOf(a.tab) - SYMBOL_TABS.indexOf(b.tab)) || (a.index - b.index));
  return { placements, sampled: SYMBOL_TABS.reduce((sum, tab) => sum + sampledByTab[tab], 0) };
}

// Pure. items: [{ path, symbolKind, confirmed }] where path is a selector for a <p>. Returns CSS text.
// Grouped by kind and state so each data: URL appears once.
function buildSymbolCss(items) {
  if (!Array.isArray(items) || !items.length) return '';
  const groups = new Map();
  const all = [];
  for (const item of items) {
    if (!item || typeof item.path !== 'string' || !item.path) continue;
    const key = (item.symbolKind | 0) + (item.confirmed ? 'c' : 'u');
    if (!groups.has(key)) groups.set(key, { kind: item.symbolKind | 0, confirmed: Boolean(item.confirmed), paths: [] });
    groups.get(key).paths.push(item.path);
    all.push(item.path);
  }
  if (!all.length) return '';
  const before = (paths) => paths.map((path) => path + '::before').join(',\n');
  let css = all.join(',\n') + ' { cursor: pointer; }\n';
  css += before(all) + ' { content: ""; content: "" / ""; display: inline-block; box-sizing: border-box; '
    + 'width: ' + SYMBOL_SIZE_PX + 'px; height: ' + SYMBOL_SIZE_PX + 'px; min-width: ' + SYMBOL_SIZE_PX + 'px; '
    + 'margin: 0 0.5em 0.1em 0; vertical-align: middle; background-repeat: no-repeat; '
    + 'background-position: center; background-size: contain; }\n';
  for (const group of groups.values()) {
    css += before(group.paths) + ' { background-image: url("' + symbolDataUrl(group.kind, group.confirmed) + '"); }\n';
  }
  css += '@media print {\n' + before(all) + ' { display: none; }\n}\n';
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

// Starts placement for the current Content_Tab. getVisit() returns the current VisitState (or null).
// Returns { refresh, placements, stop }. Symbols exist only while the outcome is 'active'. Steps below
// visit.step show their confirmed state. Writes nothing to the page.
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
    if (!visit || visit.outcome !== 'active' || !tab || !container) {
      current = [];
      removeSheet();
      return;
    }
    const paragraphs = scanEligibleParagraphs(container);
    const byTab = { overview: [], resources: [], rules: [] };
    byTab[tab] = paragraphs;
    const selection = selectRitualParagraphs(byTab, visit.sequence, visit.demonKind, visit.seed);
    const items = [];
    current = [];
    for (const placement of selection.placements) {
      if (placement.tab !== tab) continue;
      const element = paragraphs[placement.index];
      const path = element ? symbolPath(element, container) : '';
      if (!path) continue;
      const confirmed = placement.step !== null && placement.step < visit.step;
      items.push({ path, symbolKind: placement.symbolKind, confirmed });
      current.push({ element, path, tab, symbolKind: placement.symbolKind, step: placement.step });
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
