// Devpost hackathon Method_Rules (task 3.2). Scripts are concatenated into one scope: plain
// declarations only, no import/export, no extension APIs.
//
// Each Demon_Kind maps each Ritual_Sequence step (0, 1, 2) to the Content_Tab that must hold the
// satisfying Ritual_Paragraph. One total, single-valued tuple per kind. The three tuples are
// permutations of the same tabs and differ pairwise in every position. The Bestiary reads this
// same frozen structure (Requirement 11.3).
const METHOD_RULES = Object.freeze({
  'horned-widow': Object.freeze(['overview', 'rules', 'resources']),
  'pale-hollow': Object.freeze(['resources', 'overview', 'rules']),
  'wrapped-brute': Object.freeze(['rules', 'resources', 'overview']),
});

// Pure. The required Content_Tab for a step, or null for an unknown kind or a step outside 0..2.
function requiredTabForStep(demonKind, step) {
  if (!Object.prototype.hasOwnProperty.call(METHOD_RULES, demonKind)) return null;
  if (!Number.isInteger(step) || step < 0 || step > 2) return null;
  return METHOD_RULES[demonKind][step];
}

// Pure. paragraph: { symbolKind: 0|1|2, tab: 'overview'|'resources'|'rules' }.
// sequence: the Visit's Ritual_Sequence, three Symbol_Kinds. True when the click completes the step.
function judgeClick(demonKind, step, paragraph, sequence) {
  if (!paragraph || !Array.isArray(sequence)) return false;
  const tab = requiredTabForStep(demonKind, step);
  if (tab === null) return false;
  return paragraph.symbolKind === sequence[step] && paragraph.tab === tab;
}
