// Demon cycles (replaces the per-demon tab rules and the First_Tag table). Scripts are concatenated into one
// scope: plain declarations only, no import/export, no DOM, no extension APIs.
//
// Each Demon_Kind has one fixed cycle: the three Symbol_Kinds (0, 1, 2) in the order they must be clicked on the
// Overview tab. The Bestiary draws the cycle as a ring of seals joined by arrows, with the first seal marked.
// The Bestiary and the game read this one frozen structure, so they cannot drift apart. The three cycles differ
// pairwise in every position.
const DEMON_CYCLES = Object.freeze({
  'horned-widow': Object.freeze([0, 1, 2]),
  'pale-hollow': Object.freeze([1, 2, 0]),
  'wrapped-brute': Object.freeze([2, 0, 1]),
});
// Pure. The cycle of a Demon_Kind as a new array, or null for an unknown kind.
function cycleForDemon(demonKind) {
  if (!Object.prototype.hasOwnProperty.call(DEMON_CYCLES, demonKind)) return null;
  return [...DEMON_CYCLES[demonKind]];
}
// Pure. True when the clicked paragraph's seal is the one the cycle asks for at this step.
// paragraph: { symbolKind: 0|1|2 }. sequence: the Visit's cycle, three Symbol_Kinds.
function judgeClick(step, paragraph, sequence) {
  if (!paragraph || !Array.isArray(sequence)) return false;
  if (!Number.isInteger(step) || step < 0 || step >= sequence.length) return false;
  return paragraph.symbolKind === sequence[step];
}
