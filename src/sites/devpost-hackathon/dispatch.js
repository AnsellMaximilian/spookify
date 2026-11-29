// Click and keyboard dispatch (task 7.2). Scripts are concatenated into one scope: plain
// declarations only, no import/export, no extension APIs.
//
// The page is read-only here. The dispatcher only listens (document click and keydown, bound to
// the lifetime signal) and never calls preventDefault or stopPropagation, so navigation and page
// handlers always run. The keyboard path lives in the Stage: one hidden-until-focused list of
// buttons, one per Ritual_Paragraph, so no tab stop or attribute is added to a page element.
const DISPATCH_INTERACTIVE_SELECTOR = 'a,button,input,select,textarea,option,label,summary,details,audio[controls],video[controls],iframe,[contenteditable],[role="button"],[role="link"],[role="checkbox"],[role="switch"],[role="tab"],[role="menuitem"],[role="option"],[tabindex]';
const DISPATCH_MAX_ENTRIES = 60;
const DISPATCH_TAB_NAMES = Object.freeze({ overview: 'Overview', resources: 'Resources', rules: 'Rules' });
const DISPATCH_SYMBOL_NAMES = Object.freeze(['A', 'B', 'C']);

// Pure. shape: { paragraph, symbol, interactive } booleans describing the event target.
// Returns 'symbol-paragraph' | 'plain-paragraph' | 'interactive' | 'unrelated'.
// An interactive target that sits in or around a paragraph wins, so links and controls are never
// counted as ritual clicks (12.2) and navigation is never intercepted (17.5).
function classifyDispatchTarget(shape) {
  if (!shape || !shape.paragraph) return 'unrelated';
  if (shape.interactive) return 'interactive';
  return shape.symbol ? 'symbol-paragraph' : 'plain-paragraph';
}

// Pure. kind: a classifyDispatchTarget result. trigger: 'click' | 'key'. The action depends on the
// kind only; the trigger never changes it (12.4). Returns 'evaluate' | 'pass' | 'ignore'.
function dispatchActionFor(kind, trigger) {
  if (trigger !== 'click' && trigger !== 'key') return 'ignore';
  if (kind === 'symbol-paragraph') return 'evaluate';
  if (kind === 'interactive') return 'pass';
  return 'ignore';
}

// Pure. Enter or Space with no modifier.
function isDispatchActivationKey(event) {
  if (!event || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return false;
  return event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar';
}

// Reads the page, never writes. resolve(paragraph) returns { symbolKind, tab } for a Ritual_Paragraph
// that carries a Symbol, else null. Returns { kind, paragraph, ritual }.
function describeDispatchTarget(target, resolve) {
  const element = target && target.nodeType === 3 ? target.parentElement : target;
  if (!element || typeof element.closest !== 'function') {
    return { kind: 'unrelated', paragraph: null, ritual: null };
  }
  const paragraph = element.closest('p');
  const ritual = paragraph ? resolve(paragraph) : null;
  const interactive = Boolean(paragraph) && element.closest(DISPATCH_INTERACTIVE_SELECTOR) !== null;
  const kind = classifyDispatchTarget({ paragraph: Boolean(paragraph), symbol: Boolean(ritual), interactive });
  return { kind, paragraph, ritual };
}

function dispatchLabel(entry, index) {
  const symbol = DISPATCH_SYMBOL_NAMES[entry.symbolKind] || '?';
  const tab = DISPATCH_TAB_NAMES[entry.tab] || 'page';
  return 'Paragraph ' + (index + 1) + ', symbol ' + symbol + ', ' + tab + ' tab';
}

const DISPATCH_HIDDEN_STYLE = 'position:fixed;left:0;top:0;width:1px;height:1px;margin:0;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;';
const DISPATCH_SHOWN_STYLE = 'position:fixed;left:8px;top:8px;max-width:calc(100vw - 16px);max-height:50vh;overflow:auto;margin:0;padding:8px;z-index:2147483000;background:#1a1416;color:#f2e8e2;border:2px solid #d8c9b8;font:14px/1.4 sans-serif;list-style:none;';

// Binds the page listeners and mounts the Stage keyboard path and live region.
// options: { document, stage, signal, resolve(paragraph) -> {symbolKind, tab}|null,
//            onEvaluate(ritual, paragraph) }
// Returns { refresh(entries), announce(text) }. entries: [{ paragraph, symbolKind, tab }].
function startDispatch(options) {
  const { document: doc, stage, signal, resolve, onEvaluate } = options;
  let entries = [];

  const live = doc.createElement('div');
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('aria-atomic', 'true');
  live.style.cssText = DISPATCH_HIDDEN_STYLE;
  const list = doc.createElement('ul');
  list.setAttribute('aria-label', 'Ritual paragraphs');
  list.style.cssText = DISPATCH_HIDDEN_STYLE;
  stage.append(live, list);

  function announce(text) {
    live.textContent = '';
    live.textContent = String(text);
  }

  function evaluate(ritual, paragraph) {
    if (ritual) onEvaluate(ritual, paragraph);
  }

  function onPageClick(event) {
    if (event.isTrusted === false || event.button > 0) return;
    const hit = describeDispatchTarget(event.target, resolve);
    if (dispatchActionFor(hit.kind, 'click') === 'evaluate') evaluate(hit.ritual, hit.paragraph);
  }

  function onPageKey(event) {
    if (event.isTrusted === false || event.repeat || !isDispatchActivationKey(event)) return;
    const hit = describeDispatchTarget(event.target, resolve);
    if (dispatchActionFor(hit.kind, 'key') === 'evaluate') evaluate(hit.ritual, hit.paragraph);
  }

  function onListClick(event) {
    const button = event.target && typeof event.target.closest === 'function' ? event.target.closest('button') : null;
    if (!button || !list.contains(button)) return;
    const entry = entries[Number(button.value)];
    if (entry) evaluate({ symbolKind: entry.symbolKind, tab: entry.tab }, entry.paragraph);
  }

  function showList() { list.style.cssText = DISPATCH_SHOWN_STYLE; }
  function hideList() { list.style.cssText = DISPATCH_HIDDEN_STYLE; }
  function onFocusOut(event) {
    if (!event.relatedTarget || !list.contains(event.relatedTarget)) hideList();
  }

  function refresh(next) {
    entries = Array.isArray(next) ? next.slice(0, DISPATCH_MAX_ENTRIES) : [];
    list.replaceChildren();
    entries.forEach((entry, index) => {
      const item = doc.createElement('li');
      const button = doc.createElement('button');
      button.type = 'button';
      button.value = String(index);
      button.textContent = dispatchLabel(entry, index);
      item.append(button);
      list.append(item);
    });
  }

  doc.addEventListener('click', onPageClick, { signal });
  doc.addEventListener('keydown', onPageKey, { signal });
  list.addEventListener('click', onListClick, { signal });
  list.addEventListener('focusin', showList, { signal });
  list.addEventListener('focusout', onFocusOut, { signal });
  signal.addEventListener('abort', () => {
    live.remove();
    list.remove();
    entries = [];
  }, { once: true });

  return { refresh, announce };
}
