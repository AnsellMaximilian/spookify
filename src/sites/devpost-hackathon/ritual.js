// Ritual state machine. Scripts are concatenated into one scope: plain declarations only, no import/export,
// no DOM, no storage, no extension APIs. Depends on judgeClick from cycles.js, so list cycles.js before this
// file in site.json.
const RITUAL_STEPS = 3;
const RITUAL_MAX_MISTAKES = 3;
const RITUAL_MAX_STAGE = 3;
// Pure. state: VisitState (demonKind, sequence, step, marks, spent, mistakes, stage, outcome).
// click: { symbolKind, index } for a Symbol-bearing paragraph that is not already marked. index is the
// paragraph's position in the Overview's eligible paragraph list. Clicks elsewhere are never passed in, so a
// null click returns the state unchanged. Returns a new object and never mutates the input. Terminal outcomes
// are absorbing.
function judge(state, click) {
  if (!state || state.outcome !== 'active') return state;
  if (!click) return state;
  if (judgeClick(state.step, click, state.sequence)) {
    const step = Math.min(RITUAL_STEPS, state.step + 1);
    if (step >= RITUAL_STEPS) return { ...state, step, marks: [], spent: [], outcome: 'exorcised' };
    const marks = Number.isInteger(click.index) ? [...state.marks, click.index] : [...state.marks];
    return { ...state, step, marks };
  }
  // Mistake: progress resets to the first step, the marks clear, the paragraph that was clicked is spent (crossed out,
  // it counts for nothing from now on), the stage rises (never falls), mistakes cap at 3.
  const before = state.spent || [];
  const spent = Number.isInteger(click.index) && !before.includes(click.index) ? [...before, click.index] : [...before];
  const mistakes = Math.min(RITUAL_MAX_MISTAKES, state.mistakes + 1);
  const stage = Math.min(RITUAL_MAX_STAGE, Math.max(state.stage, mistakes + 1));
  const outcome = mistakes >= RITUAL_MAX_MISTAKES ? 'dead' : 'active';
  return { ...state, step: 0, marks: [], spent, mistakes, stage, outcome };
}
// Pure. Solvable when the Overview has at least one paragraph for each of the three seals, which needs three
// eligible paragraphs (a paragraph cannot be used twice).
function computeSolvable(eligibleCount) {
  return Number.isFinite(eligibleCount) && eligibleCount >= RITUAL_STEPS;
}
