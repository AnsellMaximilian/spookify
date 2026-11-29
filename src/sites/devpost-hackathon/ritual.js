// Ritual state machine (task 3.3). Scripts are concatenated into one scope: plain declarations
// only, no import/export, no DOM, no storage, no extension APIs. Depends on judgeClick and
// requiredTabForStep from method-rules.js, so list method-rules.js before this file in site.json.
const RITUAL_STEPS = 3;
const RITUAL_MAX_MISTAKES = 3;
const RITUAL_MAX_STAGE = 3;

// Pure. state: VisitState (demonKind, sequence, step, mistakes, stage, outcome).
// click: { symbolKind, tab } for a Symbol-bearing Ritual_Paragraph. Clicks elsewhere are never
// passed in (Requirement 12.3), so a null click returns the state unchanged.
// Returns a new object and never mutates the input. Terminal outcomes are absorbing (13.8).
function judge(state, click) {
  if (!state || state.outcome !== 'active') return state;
  if (!click) return state;
  if (judgeClick(state.demonKind, state.step, click, state.sequence)) {
    const step = Math.min(RITUAL_STEPS, state.step + 1);
    if (step >= RITUAL_STEPS) return { ...state, step, outcome: 'exorcised' };
    return { ...state, step };
  }
  // Mistake: progress resets to the first step, the stage rises (never falls), mistakes cap at 3.
  const mistakes = Math.min(RITUAL_MAX_MISTAKES, state.mistakes + 1);
  const stage = Math.min(RITUAL_MAX_STAGE, Math.max(state.stage, mistakes + 1));
  const outcome = mistakes >= RITUAL_MAX_MISTAKES ? 'dead' : 'active';
  return { ...state, step: 0, mistakes, stage, outcome };
}

// Pure. counts: { overview, resources, rules } eligible paragraph counts per Content_Tab
// (missing or invalid entries count as 0). Solvable when every tab the Method_Rule requires
// for steps 0..2 has at least one eligible paragraph (Requirement 11.6).
function computeSolvable(demonKind, counts) {
  if (!counts) return false;
  for (let step = 0; step < RITUAL_STEPS; step += 1) {
    const tab = requiredTabForStep(demonKind, step);
    const count = tab === null ? 0 : counts[tab];
    if (!(Number.isFinite(count) && count >= 1)) return false;
  }
  return true;
}
