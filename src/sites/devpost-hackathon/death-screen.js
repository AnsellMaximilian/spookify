// Devpost hackathon Death_Screen. Task 8.2. Scripts are concatenated in the order listed in site.json: plain
// declarations only, no import/export, no extension APIs. This file defines NO startSite: start.js (task 8.3)
// calls startDeathScreen(context, hooks) and keeps the returned handle.
//
// hooks (all optional, all provided by the wiring):
//   getVisit()        -> null or { outcome }. When the outcome is 'dead' at start, the screen is shown at once
//                        (Requirement 14.10: a reload keeps it until the player chooses).
//   onStartAgain()    -> new Demon_Kind and seed, rescramble, Stage 1 image (Requirement 14.5).
//   onClear()         -> restores the page exactly (Requirement 14.6).
//   closeBestiary()   -> closes the Bestiary dialog so only one modal holds focus.
//   returnFocus()     -> moves focus back to the page after "Start again".
// "Clear theme" and "Start again" both call clearVisit() (visit-state.js) before their callback: only explicit
// player actions erase the Visit key, never the abort signal.
//
// Every text is written with textContent. The overlay lives in context.stage only. Listeners are bound to
// context.signal; the single timer-free fade is a CSS opacity transition.
const DEATH_FADE_MS = 800; // 300 to 1200 ms (Requirement 14.9)
const DEATH_FADE_MIN_MS = 300;
const DEATH_FADE_MAX_MS = 1200;
const DEATH_REDUCED_FADE_MS = 120; // at most 150 ms (Requirement 14.8)
const DEATH_REDUCED_MAX_MS = 150;
const DEATH_BUTTON_SIZE = 44; // px, minimum pointer target
const DEATH_MIN_CONTRAST = 4.5;
const DEATH_HEADING_ID = 'death-screen-heading';
const DEATH_MESSAGE_ID = 'death-screen-message';
const DEATH_TITLE_TEXT = 'You have been possessed';
const DEATH_MESSAGE_TEXT = 'You failed to exorcise the demon from this hackathon, and it has possessed you.';
const DEATH_START_AGAIN_LABEL = 'Start again';
const DEATH_CLEAR_LABEL = 'Clear theme';

// Colours used by the overlay. The text and the surface it sits on are listed so the ratio is testable.
const DEATH_COLORS = Object.freeze({
  surface: '#0a0405',
  heading: '#f6d9d4',
  text: '#f0e6d8',
  buttonText: '#fff6e8',
  buttonSurface: '#5a1511',
});

const DEATH_CSS = `
  .death-screen {
    position: fixed; inset: 0; z-index: 2; display: grid; place-items: center; padding: 16px;
    background: rgba(10, 4, 5, 0.94); pointer-events: auto; opacity: 0; overscroll-behavior: contain;
    transition: opacity ${DEATH_FADE_MS}ms linear;
  }
  .death-screen.is-open { opacity: 1; }
  .death-screen.is-reduced { transition-duration: ${DEATH_REDUCED_FADE_MS}ms; }
  .death-panel {
    box-sizing: border-box; width: min(520px, 100%); max-height: 100%; overflow: auto; padding: 28px 24px; text-align: center;
    color: ${DEATH_COLORS.text}; background: ${DEATH_COLORS.surface}; border: 2px solid #8a2b24; border-radius: 4px;
    box-shadow: 0 0 60px rgba(120, 10, 10, 0.55);
    font: 18px/1.45 'IM Fell English', Georgia, 'Times New Roman', serif;
  }
  .death-heading {
    margin: 0 0 14px; color: ${DEATH_COLORS.heading}; font: 400 clamp(22px, 5vmin, 34px)/1.15 Metamorphous, Georgia, 'Times New Roman', serif;
    letter-spacing: 0.08em; text-transform: uppercase;
  }
  .death-message { margin: 0 0 24px; }
  .death-actions { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
  .death-control {
    min-width: ${DEATH_BUTTON_SIZE}px; min-height: ${DEATH_BUTTON_SIZE}px; padding: 8px 20px; margin: 0; cursor: pointer;
    font: 400 17px/1.2 'IM Fell English', Georgia, 'Times New Roman', serif;
    color: ${DEATH_COLORS.buttonText}; background: ${DEATH_COLORS.buttonSurface}; border: 2px solid #c9776e; border-radius: 3px;
  }
  .death-control:hover { background: #7a1c16; }
  .death-control:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; box-shadow: 0 0 0 5px #000000; }
  .death-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
`;

// Pure. Fade length in ms. Normal motion stays inside 300 to 1200 ms, reduced motion at 150 ms or less.
function deathFadeDuration(reducedMotion) {
  return reducedMotion ? DEATH_REDUCED_FADE_MS : DEATH_FADE_MS;
}

// Pure. Whether a fade length meets Requirements 14.8 and 14.9 for the given motion preference.
function isDeathFadeValid(ms, reducedMotion) {
  if (!Number.isFinite(ms)) return false;
  if (reducedMotion) return ms >= 0 && ms <= DEATH_REDUCED_MAX_MS;
  return ms >= DEATH_FADE_MIN_MS && ms <= DEATH_FADE_MAX_MS;
}

// Pure. True when a stored Visit says the player died.
function shouldShowDeathScreen(visit) {
  return !!visit && visit.outcome === 'dead';
}

// Pure. WCAG relative luminance of '#rrggbb'.
function deathLuminance(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(hex));
  if (!match) return NaN;
  const channels = [0, 2, 4].map((at) => {
    const value = parseInt(match[1].slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

// Pure. WCAG contrast ratio between two '#rrggbb' colours.
function deathContrast(foreground, background) {
  const a = deathLuminance(foreground);
  const b = deathLuminance(background);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  const light = Math.max(a, b);
  const dark = Math.min(a, b);
  return (light + 0.05) / (dark + 0.05);
}

// Pure. Index of the next focus target when Tab is pressed inside a trap of `total` items.
// at is the index of the focused item or -1 when focus is outside. Returns an index.
function deathTrapTarget(at, total, shift) {
  if (!(total > 0)) return -1;
  if (at < 0) return shift ? total - 1 : 0;
  return (((at + (shift ? -1 : 1)) % total) + total) % total;
}

function deathEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Mounts nothing until shown. Returns { show, hide, isOpen }, or null when there is no stage.
function startDeathScreen(context, hooks) {
  const { signal, stage } = context;
  if (!stage) return null;
  const options = hooks || {};
  context.addStyles(DEATH_CSS);
  let overlay = null; // single instance: non-null only while shown
  let startButton = null;
  let clearButton = null;

  function call(name) {
    if (typeof options[name] !== 'function') return;
    try {
      options[name]();
    } catch {
      // A failing callback must not trap the player behind the overlay.
    }
  }

  function focusables() {
    return overlay ? [startButton, clearButton].filter((el) => el && !el.disabled) : [];
  }

  function activeInStage() {
    const root = stage.getRootNode();
    return root && root.activeElement ? root.activeElement : null;
  }

  function onKeydown(event) {
    if (!overlay || event.key !== 'Tab') return;
    const items = focusables();
    if (!items.length) return;
    event.preventDefault();
    event.stopPropagation();
    const target = deathTrapTarget(items.indexOf(activeInStage()), items.length, event.shiftKey);
    if (target >= 0) items[target].focus();
  }

  // The overlay covers the page, so wheel and touch scrolling must not move the page behind it.
  function holdPageScroll(event) {
    if (event.cancelable) event.preventDefault();
  }

  function remove() {
    if (!overlay) return false;
    const node = overlay;
    overlay = null;
    startButton = null;
    clearButton = null;
    const active = activeInStage();
    if (active && node.contains(active)) active.blur();
    node.remove();
    return true;
  }

  function startAgain() {
    if (!overlay) return;
    clearVisit();
    remove();
    call('onStartAgain');
    if (!signal.aborted) call('returnFocus');
  }

  function clearTheme() {
    if (!overlay) return;
    clearVisit();
    remove();
    call('onClear');
  }

  function show() {
    if (overlay || signal.aborted) return;
    call('closeBestiary');
    overlay = deathEl('div', 'death-screen');
    if (context.reducedMotion) overlay.classList.add('is-reduced');
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', DEATH_HEADING_ID);
    overlay.setAttribute('aria-describedby', DEATH_MESSAGE_ID);
    const panel = deathEl('div', 'death-panel');
    const heading = deathEl('h2', 'death-heading', DEATH_TITLE_TEXT);
    heading.id = DEATH_HEADING_ID;
    const message = deathEl('p', 'death-message', DEATH_MESSAGE_TEXT);
    message.id = DEATH_MESSAGE_ID;
    const actions = deathEl('div', 'death-actions');
    startButton = deathEl('button', 'death-control', DEATH_START_AGAIN_LABEL);
    clearButton = deathEl('button', 'death-control', DEATH_CLEAR_LABEL);
    startButton.type = 'button';
    clearButton.type = 'button';
    actions.append(startButton, clearButton);
    panel.append(heading, message, actions);
    overlay.append(panel);
    startButton.addEventListener('click', startAgain, { signal });
    clearButton.addEventListener('click', clearTheme, { signal });
    overlay.addEventListener('wheel', holdPageScroll, { passive: false, signal });
    overlay.addEventListener('touchmove', holdPageScroll, { passive: false, signal });
    stage.append(overlay);
    void overlay.offsetWidth; // commit the start state so the opacity transition runs
    overlay.classList.add('is-open');
    startButton.focus();
  }

  window.addEventListener('keydown', onKeydown, { capture: true, signal });
  signal.addEventListener('abort', remove, { once: true });

  let visit = null;
  try {
    visit = typeof options.getVisit === 'function' ? options.getVisit() : null;
  } catch {
    visit = null;
  }
  if (shouldShowDeathScreen(visit)) show();

  return { show, hide: remove, isOpen: () => overlay !== null };
}
