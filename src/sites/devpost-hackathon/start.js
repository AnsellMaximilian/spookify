// Devpost hackathon wiring (task 8.3). Scripts are concatenated into one scope: plain top-level
// declarations only, no import/export, no extension APIs. List this file last in site.json: it needs
// everything above it (scramble-font, cycles, ritual, visit-state, symbols, dispatch,
// banner, bestiary, death-screen, victory-screen).
//
// Rules this file keeps (Requirements 12.10, 16.10, 20.7, 21): nothing is written onto the page (no
// attribute, class, inline style, element, cookie or other storage). The only storage is the Visit key
// (visit-state.js). clearVisit is never wired to an abort signal: pagehide and popup clear both abort,
// and a Visit must survive tab changes. Only the Death_Screen's own buttons erase it.
// Everything above the "Page side" line is pure and loadable under node:vm without a DOM.

const HACKATHON_REQUIRED_ANCHORS = Object.freeze(['#challenge-header', '#container']);
// The wiring creates a fixed handful of Stage elements; the one list that grows is the keyboard list in
// dispatch.js, capped at DISPATCH_MAX_ENTRIES (60). Keep that cap in sight here.
const HACKATHON_MAX_KEYBOARD_ENTRIES = DISPATCH_MAX_ENTRIES;

const HACKATHON_NO_PERSIST_TEXT = 'Progress will not carry across tabs because session storage is not available.';
const HACKATHON_EXORCISED_TEXT = 'Exorcism complete. The demon is gone and the page is readable again.';
// The Exorcism: the burning demon shows in the banner for this long (the page scrolls up to it meanwhile; smooth
// scrolling takes up to about a second of it), then the skeleton replaces it, then the Victory_Screen waits this
// long so the skeleton is seen first.
const HACKATHON_BURN_MS = Object.freeze({ normal: 3000, reduced: 2200 });
const HACKATHON_VICTORY_DELAY_MS = Object.freeze({ normal: 1600, reduced: 300 });

// Scrolls the page to the top (the banner is there). Smooth unless reduced motion is on. Never throws.
function exorcismScrollTop(reducedMotion) {
  try {
    if (typeof window === 'undefined' || typeof window.scrollTo !== 'function') return;
    window.scrollTo({ top: 0, left: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  } catch {
    // The page stays where it is.
  }
}
const HACKATHON_RESTART_TEXT = 'A new ritual begins. The demon sleeps again.';

// Pure. The exact stylesheet text from NOTES.md "Scramble hook". The rule and the font travel in one
// sheet that the script owns, so removing the sheet is the off switch (Requirements 5.7 to 5.9).
function buildScrambleCss(fontUrl) {
  return '@font-face { font-family: "Spookify Scramble"; src: url("' + fontUrl + '") format("woff2"); font-display: block; }\n'
    + 'body:has(#challenge-header) #container *:not(:is(#challenge-header, #challenge-header *, #global-nav *, '
    + '#devpost-footer *, #beacon-container *, input, select, textarea, button, option, i, [class*="fa-"])) {\n'
    + '  font-family: "Spookify Scramble", sans-serif;\n'
    + '}\n';
}

// Pure. True when every anchor the package cannot work without is present (Requirement 1.7).
// doc needs querySelector. No anchors, no work.
function hackathonAnchorsPresent(doc) {
  if (!doc || typeof doc.querySelector !== 'function') return false;
  return HACKATHON_REQUIRED_ANCHORS.every((selector) => doc.querySelector(selector) !== null);
}

// Pure. A brand new Visit for "Start again": new Demon_Kind and seed, hence a new cycle.
function freshVisitAfter(getRandomValues) {
  return createVisit(getRandomValues);
}
// Pure. What changed between two Visit states, for the polite live region. Returns
// { kind, text } with kind 'none' | 'step' | 'mistake' | 'exorcised' | 'dead'. Stage changes are announced
// by the banner's own live region (banner.js), so the text here does not repeat the stage.
function describeTransition(prev, next) {
  if (!prev || !next || prev === next) return { kind: 'none', text: '' };
  if (next.outcome === 'exorcised' && prev.outcome !== 'exorcised') {
    return { kind: 'exorcised', text: HACKATHON_EXORCISED_TEXT };
  }
  if (next.outcome === 'dead' && prev.outcome !== 'dead') {
    return { kind: 'dead', text: 'Third mistake. The demon has possessed you.' };
  }
  if (next.mistakes > prev.mistakes) {
    return {
      kind: 'mistake',
      text: 'Mistake ' + next.mistakes + ' of 3. The ritual starts again from the first seal.',
    };
  }
  if (next.step > prev.step) {
    return { kind: 'step', text: 'Seal confirmed. Step ' + next.step + ' of 3 complete.' };
  }
  return { kind: 'none', text: '' };
}

// Pure. Placements from startSymbols().placements() to the entries startDispatch().refresh() takes,
// capped at the keyboard list limit.
function buildKeyboardEntries(placements) {
  if (!Array.isArray(placements)) return [];
  return placements
    .filter((item) => item && item.element)
    .slice(0, HACKATHON_MAX_KEYBOARD_ENTRIES)
    .filter((item) => !item.confirmed && !item.wrong) // a paragraph that was already clicked is not offered again
    .map((item) => ({ paragraph: item.element, symbolKind: item.symbolKind, index: item.index }));
}

// Pure. True when two entry lists point at the same paragraphs with the same symbols, so a rescan that
// changed nothing does not rebuild the keyboard list (which would drop focus inside it).
function sameKeyboardEntries(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].paragraph !== b[i].paragraph || a[i].symbolKind !== b[i].symbolKind || a[i].index !== b[i].index) return false;
  }
  return true;
}

// Pure. The Visit view the Bestiary reads (Requirement 15.6): bannerSeen keeps the demon hidden until met.
function bestiaryVisitView(visit, bannerSeen) {
  if (!visit) return null;
  return { demonKind: visit.demonKind, outcome: visit.outcome, bannerSeen: bannerSeen === true };
}

// ---- Page side (needs document) ----

function startSite(context) {
  if (!context || !hackathonAnchorsPresent(document)) return null; // no anchors, do nothing

  // A local lifetime so "Clear theme" can stop everything this package owns. The engine's signal feeds it.
  const local = new AbortController();
  if (context.signal.aborted) local.abort();
  else context.signal.addEventListener('abort', () => local.abort(), { once: true });
  const ctx = {
    stage: context.stage,
    signal: local.signal,
    reducedMotion: context.reducedMotion,
    addStyles: context.addStyles,
  };
  const signal = local.signal;

  startCobwebs(ctx);
  startChains(ctx);

  // Resume the stored Visit or start a new one.
  const loaded = loadOrCreateVisit(undefined, undefined);
  let visit = loaded.state;
  const persistent = loaded.persistent;

  let scramble = null;
  let symbols = null;
  let banner = null;
  let bestiary = null;
  let deathScreen = null;
  let victory = null;
  let entries = [];
  const timers = new Set();

  function setScramble(on) {
    if (on && !scramble) {
      scramble = adoptSymbolSheet(buildScrambleCss(SCRAMBLE_FONT));
    } else if (!on && scramble) {
      try { scramble.remove(); } catch { /* nothing more to restore */ }
      scramble = null;
    }
  }

  // Dispatch: resolve reads the live placements, so a click is judged against what is on the page now.
  const dispatch = startDispatch({
    document,
    stage: ctx.stage,
    signal,
    resolve(paragraph) {
      if (!symbols) return null;
      const found = symbols.placements().find((item) => item.element === paragraph);
      // A paragraph that was already clicked, right or wrong, counts for nothing: clicking it again is not a mistake.
      return found && !found.confirmed && !found.wrong ? { symbolKind: found.symbolKind, index: found.index } : null;
    },
    onEvaluate(ritual) {
      onRitualClick(ritual);
    },
  });

  function syncEntries() {
    if (!symbols) return;
    const next = buildKeyboardEntries(symbols.placements());
    if (sameKeyboardEntries(entries, next)) return;
    entries = next;
    dispatch.refresh(entries);
  }

  function announce(text) {
    if (text) dispatch.announce(text);
  }

  // A timer that does not outlive the package: all pending ones are cleared on stop.
  function later(ms, fn) {
    const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, ms);
    timers.add(id);
  }

  // The Exorcism sequence: the page is already readable again (present() did that). The page scrolls up to the
  // banner, where the burning demon shows in its coffin; then the corpse becomes the skeleton, and a moment later
  // the Victory_Screen appears. Nothing here changes the stored Visit.
  function playExorcism(next) {
    const reduced = !!context.reducedMotion;
    const finish = () => {
      if (banner) banner.update(next);
      later(reduced ? HACKATHON_VICTORY_DELAY_MS.reduced : HACKATHON_VICTORY_DELAY_MS.normal, () => {
        if (victory && visit && visit.outcome === 'exorcised') victory.show();
      });
    };
    exorcismScrollTop(reduced);
    if (banner && banner.burn(next)) later(reduced ? HACKATHON_BURN_MS.reduced : HACKATHON_BURN_MS.normal, finish);
    else finish();
  }

  // Everything that follows a change of Visit, after it has been saved.
  function present(prev, next) {
    const exorcisedNow = next.outcome === 'exorcised' && !!prev && prev.outcome !== 'exorcised';
    if (next.outcome === 'exorcised') {
      setScramble(false); // fonts return (5.8, 15.1)
      if (symbols) symbols.stop(); // Symbols go (15.2)
    } else if (next.outcome === 'active' || next.outcome === 'dead') {
      setScramble(true); // stays scrambled until Exorcism (5.7)
    }
    if (symbols && next.outcome !== 'exorcised') symbols.refresh();
    if (exorcisedNow) playExorcism(next);
    else if (banner) banner.update(next);
    if (bestiary) bestiary.refresh();
    announce(describeTransition(prev, next).text);
    if (next.outcome === 'dead' && deathScreen) deathScreen.show();
  }

  function onRitualClick(ritual) {
    if (!visit || visit.outcome !== 'active') return; // 13.8: no counting after the end
    const prev = visit;
    const next = judge(prev, ritual);
    if (next === prev) return;
    saveVisit(undefined, next); // recorded before the change is shown (13.6)
    visit = next;
    present(prev, next);
  }

  function startAgain() {
    const prev = visit;
    const next = freshVisitAfter(undefined);
    saveVisit(undefined, next);
    visit = next;
    if (!symbols && next.outcome === 'active') {
      symbols = startSymbols(ctx, () => visit, syncEntries);
    }
    present(prev, next);
    announce(HACKATHON_RESTART_TEXT);
  }

  // Order: scramble and Symbols first, then the banner, then the Bestiary, then the Death_Screen (which
  // reads the Visit and may show itself at once on a failed Visit, 14.10), then the
  // Victory_Screen (shown only when an Exorcism happens, never on load).
  if (visit.outcome !== 'exorcised') setScramble(true);
  if (visit.outcome !== 'exorcised') symbols = startSymbols(ctx, () => visit, syncEntries);
  syncEntries();

  banner = startBanner(ctx, {
    onSeen() {
      if (bestiary) bestiary.refresh();
    },
  });
  if (banner) banner.update(visit);

  bestiary = startBestiary(ctx, {
    getVisit: () => bestiaryVisitView(visit, banner ? banner.bannerSeen() : false),
  });

  deathScreen = startDeathScreen(ctx, {
    getVisit: () => visit,
    closeBestiary() {
      if (bestiary && bestiary.isOpen()) bestiary.close();
    },
    onStartAgain: startAgain,
    returnFocus() {
      // The overlay held focus; once it is gone, focus belongs to the page. Nothing is added to the page.
      const active = document.activeElement;
      if (active && active !== document.body && typeof active.blur === 'function') active.blur();
    },
    onClear() {
      // clearVisit has already run (death-screen.js). Stop everything this package owns: the scramble
      // sheet, Symbols, banner, Bestiary, dispatch and listeners. The theme CSS that the platform injected
      // stays until the popup clears it; a script cannot remove it (NOTES.md).
      local.abort();
    },
  });

  victory = startVictoryScreen(ctx, {
    closeBestiary() {
      if (bestiary && bestiary.isOpen()) bestiary.close();
    },
    returnFocus() {
      const active = document.activeElement;
      if (active && active !== document.body && typeof active.blur === 'function') active.blur();
    },
  });

  // Remove the scramble sheet on every stop: engine abort, pagehide, replacement, popup clear, "Clear theme".
  // The Visit key is deliberately left alone here (16.8, 21.4).
  signal.addEventListener('abort', () => {
    setScramble(false);
    for (const id of timers) clearTimeout(id);
    timers.clear();
    victory = null;
    symbols = null;
    banner = null;
    bestiary = null;
    deathScreen = null;
  }, { once: true });

  if (!persistent) announce(HACKATHON_NO_PERSIST_TEXT);

  return { visit: () => visit };
}
