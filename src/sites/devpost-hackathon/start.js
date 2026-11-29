// Devpost hackathon wiring (task 8.3). Scripts are concatenated into one scope: plain top-level
// declarations only, no import/export, no extension APIs. List this file last in site.json: it needs
// everything above it (scramble-font, tag-table, method-rules, ritual, visit-state, symbols, dispatch,
// banner, bestiary, death-screen).
//
// Rules this file keeps (Requirements 12.10, 16.10, 20.7, 21): nothing is written onto the page (no
// attribute, class, inline style, element, cookie or other storage). The only storage is the Visit key
// (visit-state.js). clearVisit is never wired to an abort signal: pagehide and popup clear both abort,
// and a Visit must survive tab changes. Only the Death_Screen's own buttons erase it.
// Everything above the "Page side" line is pure and loadable under node:vm without a DOM.

const HACKATHON_REQUIRED_ANCHORS = Object.freeze(['#challenge-header', '#container']);
const HACKATHON_TAG_SELECTOR = '#challenge-information .theme-label';
// The wiring creates a fixed handful of Stage elements; the one list that grows is the keyboard list in
// dispatch.js, capped at DISPATCH_MAX_ENTRIES (60). Keep that cap in sight here.
const HACKATHON_MAX_KEYBOARD_ENTRIES = DISPATCH_MAX_ENTRIES;

const HACKATHON_NO_PERSIST_TEXT = 'Progress will not carry across tabs because session storage is not available.';
const HACKATHON_EXORCISED_TEXT = 'Exorcism complete. The demon is banished and the page is readable again.';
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

// Reads the First_Tag text from the anchored tag list: the first match in document order, scoped to
// #challenge-information. Returns the trimmed text, or null when the tab has no tag block.
function readFirstTag(doc) {
  if (!doc || typeof doc.querySelector !== 'function') return null;
  const element = doc.querySelector(HACKATHON_TAG_SELECTOR);
  const text = element && typeof element.textContent === 'string' ? element.textContent.trim() : '';
  return text ? text : null;
}

// Pure. Records the First_Tag in a Visit that has none yet (Requirement 10.7, 10.8): a Visit begun on
// Resources or Rules has no tag until the Overview is seen. Progress under the placeholder sequence
// does not carry over, so the step returns to 0. A Visit that already has a tag is returned unchanged,
// as is one that is over. Returns the same object when nothing changes.
function reconcileFirstTag(visit, tagText) {
  if (!visit || visit.firstTag !== null || visit.outcome !== 'active') return visit;
  const tag = normaliseTag(tagText);
  if (!tag) return visit;
  return { ...visit, firstTag: tag, sequence: [...resolveRitualSequence(tag)], step: 0 };
}

// Pure. A brand new Visit for "Start again": new Demon_Kind and seed, the same First_Tag.
function freshVisitAfter(previous, pageTag, getRandomValues) {
  const tag = pageTag || (previous && previous.firstTag) || null;
  return createVisit(getRandomValues, tag ? normaliseTag(tag) : null, resolveRitualSequence(tag));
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
    .map((item) => ({ paragraph: item.element, symbolKind: item.symbolKind, tab: item.tab }));
}

// Pure. True when two entry lists point at the same paragraphs with the same symbols, so a rescan that
// changed nothing does not rebuild the keyboard list (which would drop focus inside it).
function sameKeyboardEntries(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].paragraph !== b[i].paragraph || a[i].symbolKind !== b[i].symbolKind || a[i].tab !== b[i].tab) return false;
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

  // Resume or create the Visit. A recorded First_Tag wins; otherwise the page's tag is read.
  const pageTag = readFirstTag(document);
  const loaded = loadOrCreateVisit(undefined, undefined, pageTag ? normaliseTag(pageTag) : null, resolveRitualSequence(pageTag));
  let visit = loaded.state;
  const reconciled = reconcileFirstTag(visit, pageTag);
  if (reconciled !== visit) {
    saveVisit(undefined, reconciled);
    visit = reconciled;
  }
  const persistent = loaded.persistent;

  let scramble = null;
  let symbols = null;
  let banner = null;
  let bestiary = null;
  let deathScreen = null;
  let entries = [];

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
      return found ? { symbolKind: found.symbolKind, tab: found.tab } : null;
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

  // Everything that follows a change of Visit, after it has been saved.
  function present(prev, next) {
    if (next.outcome === 'exorcised') {
      setScramble(false); // fonts return (5.8, 15.1)
      if (symbols) symbols.stop(); // Symbols go (15.2)
    } else if (next.outcome === 'active' || next.outcome === 'dead') {
      setScramble(true); // stays scrambled until Exorcism (5.7)
    }
    if (symbols && next.outcome !== 'exorcised') symbols.refresh();
    if (banner) banner.update(next);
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
    const next = freshVisitAfter(prev, readFirstTag(document), undefined);
    saveVisit(undefined, next);
    visit = next;
    if (!symbols && next.outcome === 'active') {
      symbols = startSymbols(ctx, () => visit, syncEntries);
    }
    present(prev, next);
    announce(HACKATHON_RESTART_TEXT);
  }

  // Order: scramble and Symbols first, then the banner, then the Bestiary, then the Death_Screen (which
  // reads the Visit and may show itself at once on a failed Visit, 14.10).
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

  // Remove the scramble sheet on every stop: engine abort, pagehide, replacement, popup clear, "Clear theme".
  // The Visit key is deliberately left alone here (16.8, 21.4).
  signal.addEventListener('abort', () => {
    setScramble(false);
    symbols = null;
    banner = null;
    bestiary = null;
    deathScreen = null;
  }, { once: true });

  if (!persistent) announce(HACKATHON_NO_PERSIST_TEXT);

  return { visit: () => visit };
}
