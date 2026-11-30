// Devpost hackathon Victory_Screen: the counterpart of the Death_Screen, much quieter. Scripts are concatenated in
// the order listed in site.json: plain declarations only, no import/export, no extension APIs. This file defines
// NO startSite: start.js calls startVictoryScreen(context, hooks) and keeps the returned handle. It reuses deathEl
// and the fade lengths from death-screen.js, so list that file first.
//
// It says the demon is gone and the page can be read, with one "Okay" button. Unlike the Death_Screen it is not
// shown again on reload: after an Exorcism the page is for reading, and a reload shows the banner as it was left.
// Escape does the same as "Okay". It never touches the stored Visit.
//
// hooks (all optional, provided by the wiring):
//   closeBestiary() -> closes the Bestiary dialog so only one modal holds focus.
//   returnFocus()   -> moves focus back to the page once the screen is gone.
// Every text is written with textContent. The overlay lives in context.stage only.
const VICTORY_HEADING_ID = 'victory-screen-heading';
const VICTORY_MESSAGE_ID = 'victory-screen-message';
const VICTORY_TITLE_TEXT = 'The demon is gone';
const VICTORY_MESSAGE_TEXT = 'You have exorcised the demon. You can now read the page.';
const VICTORY_OK_LABEL = 'Okay';
const VICTORY_COLORS = Object.freeze({
  surface: '#07100b',
  heading: '#f3e3a6',
  text: '#efeadb',
  buttonText: '#f4f1e3',
  buttonSurface: '#1f3a2a',
});

const VICTORY_CSS = `
  .victory-screen {
    position: fixed; inset: 0; z-index: 2; display: grid; place-items: center; padding: 16px;
    background: rgba(5, 10, 7, 0.94); pointer-events: auto; opacity: 0; overscroll-behavior: contain;
    transition: opacity ${DEATH_FADE_MS}ms linear;
  }
  .victory-screen.is-open { opacity: 1; }
  .victory-screen.is-reduced { transition-duration: ${DEATH_REDUCED_FADE_MS}ms; }
  .victory-panel {
    box-sizing: border-box; width: min(520px, 100%); max-height: 100%; overflow: auto; padding: 28px 24px; text-align: center;
    color: ${VICTORY_COLORS.text}; background: ${VICTORY_COLORS.surface}; border: 2px solid #8a7a3a; border-radius: 4px;
    box-shadow: 0 0 60px rgba(200, 150, 40, 0.35);
    font: 18px/1.45 'IM Fell English', Georgia, 'Times New Roman', serif;
  }
  .victory-heading {
    margin: 0 0 14px; color: ${VICTORY_COLORS.heading}; font: 400 clamp(22px, 5vmin, 34px)/1.15 Metamorphous, Georgia, 'Times New Roman', serif;
    letter-spacing: 0.08em; text-transform: uppercase;
  }
  .victory-message { margin: 0 0 24px; }
  .victory-actions { display: flex; justify-content: center; }
  .victory-control {
    min-width: ${DEATH_BUTTON_SIZE}px; min-height: ${DEATH_BUTTON_SIZE}px; padding: 8px 28px; margin: 0; cursor: pointer;
    font: 400 17px/1.2 'IM Fell English', Georgia, 'Times New Roman', serif;
    color: ${VICTORY_COLORS.buttonText}; background: ${VICTORY_COLORS.buttonSurface}; border: 2px solid #9cb89a; border-radius: 3px;
  }
  .victory-control:hover { background: #2c5139; }
  .victory-control:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; box-shadow: 0 0 0 5px #000000; }
`;

// Mounts nothing until shown. Returns { show, hide, isOpen }, or null when there is no stage.
function startVictoryScreen(context, hooks) {
  const { signal, stage } = context;
  if (!stage) return null;
  const options = hooks || {};
  context.addStyles(VICTORY_CSS);
  let overlay = null; // single instance: non-null only while shown
  let okButton = null;

  function call(name) {
    if (typeof options[name] !== 'function') return;
    try {
      options[name]();
    } catch {
      // A failing callback must not trap the player behind the overlay.
    }
  }
  function activeInStage() {
    const root = stage.getRootNode();
    return root && root.activeElement ? root.activeElement : null;
  }
  function remove() {
    if (!overlay) return false;
    const node = overlay;
    overlay = null;
    okButton = null;
    const active = activeInStage();
    if (active && node.contains(active)) active.blur();
    node.remove();
    return true;
  }
  function close() {
    if (!remove()) return;
    if (!signal.aborted) call('returnFocus');
  }
  function onKeydown(event) {
    if (!overlay) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      // One control: focus stays on it.
      event.preventDefault();
      event.stopPropagation();
      if (okButton) okButton.focus();
    }
  }
  // The overlay covers the page, so wheel and touch scrolling must not move the page behind it.
  function holdPageScroll(event) {
    if (event.cancelable) event.preventDefault();
  }
  function show() {
    if (overlay || signal.aborted) return;
    call('closeBestiary');
    overlay = deathEl('div', 'victory-screen');
    if (context.reducedMotion) overlay.classList.add('is-reduced');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', VICTORY_HEADING_ID);
    overlay.setAttribute('aria-describedby', VICTORY_MESSAGE_ID);
    const panel = deathEl('div', 'victory-panel');
    const heading = deathEl('h2', 'victory-heading', VICTORY_TITLE_TEXT);
    heading.id = VICTORY_HEADING_ID;
    const message = deathEl('p', 'victory-message', VICTORY_MESSAGE_TEXT);
    message.id = VICTORY_MESSAGE_ID;
    const actions = deathEl('div', 'victory-actions');
    okButton = deathEl('button', 'victory-control', VICTORY_OK_LABEL);
    okButton.type = 'button';
    actions.append(okButton);
    panel.append(heading, message, actions);
    overlay.append(panel);
    okButton.addEventListener('click', close, { signal });
    overlay.addEventListener('wheel', holdPageScroll, { passive: false, signal });
    overlay.addEventListener('touchmove', holdPageScroll, { passive: false, signal });
    stage.append(overlay);
    void overlay.offsetWidth; // commit the start state so the opacity transition runs
    overlay.classList.add('is-open');
    okButton.focus();
  }

  window.addEventListener('keydown', onKeydown, { capture: true, signal });
  signal.addEventListener('abort', remove, { once: true });
  return { show, hide: remove, isOpen: () => overlay !== null };
}
