// Devpost hackathon Visit_State (task 3.4). Scripts are concatenated into one scope: plain
// declarations only, no import/export, no extension APIs.
//
// Storage: one sessionStorage key (sessionStorage is already scoped to the hackathon's origin).
// This key is the only storage the package writes and page scripts can read it (NOTES.md).
// clearVisit must NEVER be wired to the abort signal: pagehide and popup clear both abort, and a
// Visit must survive tab changes. Only explicit player actions (Death_Screen) call it. The engine
// passes no abort reason, so a popup clear leaves the key behind (known gap, NOTES.md, task 11.3).
const VISIT_VERSION = 1;
const VISIT_STORAGE_KEY = 'spookify:devpost-hackathon:visit:v1';
const VISIT_DEMON_KINDS = Object.freeze(['horned-widow', 'pale-hollow', 'wrapped-brute']);
const VISIT_OUTCOMES = Object.freeze(['active', 'exorcised', 'dead']);
const VISIT_CONTENT_TABS = Object.freeze(['overview', 'resources', 'rules']);
const VISIT_DEFAULT_SEQUENCE = Object.freeze([0, 1, 2]);

// In-memory fallback for the current page load when sessionStorage is unavailable (Requirement 16.9).
let visitMemory = null;

function isVisitInt(value, min, max) {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

// Pure. Returns a JSON string with a fixed key order.
function serializeVisit(state) {
  return JSON.stringify({
    version: VISIT_VERSION,
    demonKind: state.demonKind,
    seed: state.seed,
    firstTag: state.firstTag === undefined ? null : state.firstTag,
    sequence: [state.sequence[0], state.sequence[1], state.sequence[2]],
    step: state.step,
    mistakes: state.mistakes,
    stage: state.stage,
    outcome: state.outcome,
  });
}

// Pure. Returns a fresh VisitState, or null for malformed JSON, an unknown version, or any value
// outside its allowed range. Never throws.
function parseVisit(raw) {
  if (typeof raw !== 'string') return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.version !== VISIT_VERSION) return null;
  if (typeof data.demonKind !== 'string' || !VISIT_DEMON_KINDS.includes(data.demonKind)) return null;
  if (!isVisitInt(data.seed, 0, 0xffffffff)) return null;
  if (data.firstTag !== null && typeof data.firstTag !== 'string') return null;
  if (!Array.isArray(data.sequence) || data.sequence.length !== 3) return null;
  if (!data.sequence.every((kind) => isVisitInt(kind, 0, 2))) return null;
  if (!isVisitInt(data.step, 0, 3)) return null;
  if (!isVisitInt(data.mistakes, 0, 3)) return null;
  if (!isVisitInt(data.stage, 1, 3)) return null;
  if (typeof data.outcome !== 'string' || !VISIT_OUTCOMES.includes(data.outcome)) return null;
  return {
    version: VISIT_VERSION,
    demonKind: data.demonKind,
    seed: data.seed,
    firstTag: data.firstTag,
    sequence: [data.sequence[0], data.sequence[1], data.sequence[2]],
    step: data.step,
    mistakes: data.mistakes,
    stage: data.stage,
    outcome: data.outcome,
  };
}

// Pure. Path only, never visible text. Overview is `/` only; `/details/*` and other paths are not
// Content_Tabs (survey, NOTES.md).
function detectContentTab(pathname) {
  if (typeof pathname !== 'string') return null;
  if (pathname === '/') return 'overview';
  if (/^\/resources\/?$/.test(pathname)) return 'resources';
  if (/^\/rules\/?$/.test(pathname)) return 'rules';
  return null;
}

// Fills a Uint32Array from the browser random source. Injectable for tests.
function visitRandomWords(count, getRandomValues) {
  const source = getRandomValues || (typeof crypto !== 'undefined' && crypto.getRandomValues
    ? (array) => crypto.getRandomValues(array)
    : null);
  if (!source) throw new Error('No browser random source');
  const words = new Uint32Array(count);
  source(words);
  return words;
}

// Uniform pick of one Demon_Kind. 2^32 is not a multiple of 3, so reject the top values.
function pickDemonKind(getRandomValues) {
  const kinds = VISIT_DEMON_KINDS.length;
  const limit = Math.floor(0x100000000 / kinds) * kinds;
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const word = visitRandomWords(1, getRandomValues)[0];
    if (word < limit) return VISIT_DEMON_KINDS[word % kinds];
  }
  // Only reachable with a broken random source; stay in range.
  return VISIT_DEMON_KINDS[0];
}

// Starts a new Visit: kind chosen uniformly, seed drawn from crypto.getRandomValues.
// firstTag and sequence are recorded by the caller once read (Requirement 10.8).
function createVisit(getRandomValues, firstTag, sequence) {
  const demonKind = pickDemonKind(getRandomValues);
  const seed = visitRandomWords(1, getRandomValues)[0];
  const seq = Array.isArray(sequence) && sequence.length === 3 && sequence.every((kind) => isVisitInt(kind, 0, 2))
    ? sequence
    : VISIT_DEFAULT_SEQUENCE;
  return {
    version: VISIT_VERSION,
    demonKind,
    seed,
    firstTag: typeof firstTag === 'string' ? firstTag : null,
    sequence: [seq[0], seq[1], seq[2]],
    step: 0,
    mistakes: 0,
    stage: 1,
    outcome: 'active',
  };
}

// Returns the page's sessionStorage, or null when absent or blocked (access can throw).
function visitStorage() {
  try {
    if (typeof sessionStorage === 'undefined' || !sessionStorage) return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

// Resumes a valid stored Visit or starts a new one and stores it. storage defaults to sessionStorage.
// Returns { state, resumed, persistent }. persistent is false when progress cannot carry across tabs;
// the caller then tells the player through the Bestiary or live region (Requirement 16.9).
function loadOrCreateVisit(storage, getRandomValues, firstTag, sequence) {
  const store = storage === undefined ? visitStorage() : storage;
  if (store) {
    let raw = null;
    try {
      raw = store.getItem(VISIT_STORAGE_KEY);
    } catch {
      raw = null;
    }
    const stored = raw === null ? null : parseVisit(raw);
    if (stored) return { state: stored, resumed: true, persistent: true };
    const state = createVisit(getRandomValues, firstTag, sequence);
    const persistent = saveVisit(store, state);
    return { state, resumed: false, persistent };
  }
  const memory = visitMemory === null ? null : parseVisit(visitMemory);
  if (memory) return { state: memory, resumed: true, persistent: false };
  const state = createVisit(getRandomValues, firstTag, sequence);
  visitMemory = serializeVisit(state);
  return { state, resumed: false, persistent: false };
}

// Writes the Visit. Returns true when it reached sessionStorage, false when only memory holds it.
function saveVisit(storage, state) {
  const store = storage === undefined ? visitStorage() : storage;
  const text = serializeVisit(state);
  if (store) {
    try {
      store.setItem(VISIT_STORAGE_KEY, text);
      return true;
    } catch {
      // Quota or blocked: fall through to memory.
    }
  }
  visitMemory = text;
  return false;
}

// Removes exactly the key this package wrote, and the memory copy. Player actions only.
function clearVisit(storage) {
  const store = storage === undefined ? visitStorage() : storage;
  visitMemory = null;
  if (!store) return;
  try {
    store.removeItem(VISIT_STORAGE_KEY);
  } catch {
    // Nothing more to remove.
  }
}
