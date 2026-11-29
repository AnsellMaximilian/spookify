// Devpost hackathon ritual sequence from the First_Tag (task 3.1). Scripts are concatenated into one
// scope: plain declarations only, no import/export, no DOM, no extension APIs. Pure and deterministic.
//
// A Ritual_Sequence is a permutation of the three Symbol_Kind indices 0, 1, 2 (the order the
// player must click them in). Documented for the Bestiary:
//   - Tag lookup: the First_Tag is trimmed and lowercased (normaliseTag), then looked up in TAG_TABLE.
//   - Unlisted tag: FNV-1a 32-bit (offset basis 0x811c9dc5, prime 0x01000193) over the UTF-16 code
//     units of the normalised tag gives h. first = h mod 3; second = (first + 1 + (floor(h / 3) mod 2))
//     mod 3; third is the remaining index. The same tag always gives the same sequence.
//   - No tag (null, undefined, empty or whitespace-only): DEFAULT_SEQUENCE, [0, 1, 2].
// Only the First_Tag is ever read; tags after it have no effect (Requirement 10.6).

const DEFAULT_SEQUENCE = Object.freeze([0, 1, 2]);

// Keys are normalised (lowercase). Covers the 29 distinct tags surveyed on the home page and
// hackathon pages (NOTES.md, "First_Tag and tag counts"). Each of the six permutations is used
// in turn, in alphabetical tag order.
const TAG_TABLE = Object.freeze({
  'ar/vr': Object.freeze([0, 1, 2]),
  'beginner friendly': Object.freeze([0, 2, 1]),
  'blockchain': Object.freeze([1, 0, 2]),
  'covid-19': Object.freeze([1, 2, 0]),
  'communication': Object.freeze([2, 0, 1]),
  'cybersecurity': Object.freeze([2, 1, 0]),
  'databases': Object.freeze([0, 1, 2]),
  'design': Object.freeze([0, 2, 1]),
  'devops': Object.freeze([1, 0, 2]),
  'e-commerce/retail': Object.freeze([1, 2, 0]),
  'education': Object.freeze([2, 0, 1]),
  'enterprise': Object.freeze([2, 1, 0]),
  'fintech': Object.freeze([0, 1, 2]),
  'gaming': Object.freeze([0, 2, 1]),
  'health': Object.freeze([1, 0, 2]),
  'iot': Object.freeze([1, 2, 0]),
  'lifehacks': Object.freeze([2, 0, 1]),
  'low/no code': Object.freeze([2, 1, 0]),
  'machine learning/ai': Object.freeze([0, 1, 2]),
  'mobile': Object.freeze([0, 2, 1]),
  'music/art': Object.freeze([1, 0, 2]),
  'open ended': Object.freeze([1, 2, 0]),
  'productivity': Object.freeze([2, 0, 1]),
  'quantum': Object.freeze([2, 1, 0]),
  'robotic process automation': Object.freeze([0, 1, 2]),
  'serverless': Object.freeze([0, 2, 1]),
  'social good': Object.freeze([1, 0, 2]),
  'voice skills': Object.freeze([1, 2, 0]),
  'web': Object.freeze([2, 0, 1]),
});

function normaliseTag(raw) {
  return String(raw === null || raw === undefined ? '' : raw).trim().toLowerCase();
}

// FNV-1a 32-bit over UTF-16 code units, then three distinct indices from the one value.
function hashSequence(tag) {
  const text = String(tag === null || tag === undefined ? '' : tag);
  let h = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    h ^= text.charCodeAt(index);
    h = Math.imul(h, 0x01000193);
  }
  const base = h >>> 0;
  const first = base % 3;
  const second = (first + 1 + (Math.floor(base / 3) % 2)) % 3;
  const third = 3 - first - second;
  return Object.freeze([first, second, third]);
}

// Pure. Returns a frozen array of exactly three Symbol_Kind indices.
function resolveRitualSequence(firstTag) {
  const tag = normaliseTag(firstTag);
  if (!tag) return DEFAULT_SEQUENCE;
  if (Object.prototype.hasOwnProperty.call(TAG_TABLE, tag)) return TAG_TABLE[tag];
  return hashSequence(tag);
}
