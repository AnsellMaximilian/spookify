// Devpost demon assignment (task 6.1). Scripts are concatenated into one scope: plain
// declarations only, no import/export, no extension APIs. DEMON_IMAGES comes from
// demon-images.js. This file must not define startSite: bestiary.js defines it (task 8)
// and calls startCoffinAssignment(context).
//
// Mechanism (NOTES.md, Decisions 3): context.addStyles adopts into the shadow root and cannot
// reach page cards, so the rules go into a page-level constructed stylesheet. Nothing is written
// onto page elements. The sheet is removed on abort. Firefox before 153 needs the page-realm
// fallback below (adoptInPageRealm).
const ASSIGNMENT_BODY = 'body.controller-home';
const ASSIGNMENT_REGIONS = Object.freeze(['#hackathon-recommendations']); // only Hackathons for you has coffins
const ASSIGNMENT_POSITIONS_PER_REGION = 20;
const ASSIGNMENT_MAX_CARDS = ASSIGNMENT_REGIONS.length * ASSIGNMENT_POSITIONS_PER_REGION;
const ASSIGNMENT_CARD = '.hackathon-grid-layout > .hackathon-grid-tile';

// Pure. One kind index (0..kindCount-1) per position, from rng() in [0, 1).
function pickKinds(rng, kindCount, positions) {
  const kinds = [];
  if (!(kindCount > 0)) return kinds;
  const length = Math.max(0, Math.min(Math.floor(positions) || 0, ASSIGNMENT_POSITIONS_PER_REGION));
  for (let index = 0; index < length; index += 1) {
    const value = Math.floor(rng() * kindCount);
    kinds.push(Math.min(kindCount - 1, Math.max(0, value)));
  }
  return kinds;
}

// Pure. One independent list per region, trimmed so the total never exceeds the cap.
function pickRegionKinds(rng, kindCount, regionCount) {
  const lists = [];
  let remaining = ASSIGNMENT_MAX_CARDS;
  for (let region = 0; region < regionCount; region += 1) {
    const list = pickKinds(rng, kindCount, Math.min(ASSIGNMENT_POSITIONS_PER_REGION, remaining));
    remaining -= list.length;
    lists.push(list);
  }
  return lists;
}

// Pure, no DOM. images: [{ kind, src }]. regionKinds: array (per region) of kind-index arrays,
// aligned with ASSIGNMENT_REGIONS. Returns the stylesheet text.
function buildAssignmentCss(images, regionKinds) {
  if (!images || !images.length || !regionKinds) return '';
  const vars = images.map((image, index) => '--devpost-demon-src-' + index + ': url("' + image.src + '");').join(' ');
  let css = ASSIGNMENT_BODY + ' { ' + vars + ' }\n';
  let total = 0;
  for (let region = 0; region < ASSIGNMENT_REGIONS.length && region < regionKinds.length; region += 1) {
    const list = regionKinds[region] || [];
    for (let position = 0; position < list.length && position < ASSIGNMENT_POSITIONS_PER_REGION; position += 1) {
      if (total >= ASSIGNMENT_MAX_CARDS) return css;
      const kindIndex = list[position];
      const image = images[kindIndex];
      if (!image) continue;
      css += ASSIGNMENT_BODY + ' ' + ASSIGNMENT_REGIONS[region] + ' ' + ASSIGNMENT_CARD
        + ':nth-of-type(' + (position + 1) + ') > .hackathon-tile { '
        + '--devpost-demon-kind: "' + image.kind + '"; '
        + '--devpost-demon-image: var(--devpost-demon-src-' + kindIndex + '); }\n';
      total += 1;
    }
  }
  return css;
}

// Standard path: a sheet from this realm, appended by assignment. Works in Chrome, Edge and Firefox 153+
// (task 11 checked Firefox 161). Returns { sheet, remove } or throws.
function adoptStandard(css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return {
    sheet,
    remove() { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((item) => item !== sheet); },
  };
}

// Firefox before 153 refuses that assignment from a content script ("Accessing from Xray wrapper is not
// supported", Mozilla bugs 1928865 and 1751346). There, build the sheet in the page realm through the waived
// wrapper (wrappedJSObject, Firefox content scripts only) and push it onto the page's own array. Only a CSS
// string crosses into the page realm and nothing comes back, so a page that tampers with its own
// CSSStyleSheet can only affect its own styling. Returns { sheet, remove } or null when not in Firefox.
function adoptInPageRealm(css) {
  const pageWindow = typeof window !== 'undefined' ? window.wrappedJSObject : undefined;
  const pageDocument = document.wrappedJSObject;
  if (!pageWindow || !pageDocument || typeof pageWindow.CSSStyleSheet !== 'function') return null;
  const sheet = new pageWindow.CSSStyleSheet();
  sheet.replaceSync(css);
  pageDocument.adoptedStyleSheets.push(sheet);
  return {
    sheet,
    remove() {
      const list = pageDocument.adoptedStyleSheets;
      for (let index = list.length - 1; index >= 0; index -= 1) {
        if (list[index] === sheet) list.splice(index, 1);
      }
    },
  };
}

// Page-side. Returns the adopted sheet, or null when nothing was applied.
function startCoffinAssignment(context) {
  try {
    if (context.signal && context.signal.aborted) return null;
    if (typeof document === 'undefined' || typeof CSSStyleSheet !== 'function') return null;
    if (typeof DEMON_IMAGES === 'undefined' || !DEMON_IMAGES.length) return null;
    if (!document.querySelector(ASSIGNMENT_BODY)) return null;
    // Region placeholders are in the server HTML; cards are mounted later by Vue.
    const present = ASSIGNMENT_REGIONS.some((selector) => document.querySelector(ASSIGNMENT_BODY + ' ' + selector));
    if (!present) return null;
    const css = buildAssignmentCss(DEMON_IMAGES, pickRegionKinds(Math.random, DEMON_IMAGES.length, ASSIGNMENT_REGIONS.length));
    let adopted = null;
    try {
      adopted = adoptStandard(css);
    } catch {
      adopted = null;
    }
    // If both paths fail, coffins stay empty (Requirement 6.15). Never a <style> node or inline styles.
    if (!adopted) adopted = adoptInPageRealm(css);
    if (!adopted) return null;
    context.signal.addEventListener('abort', () => {
      try {
        adopted.remove();
      } catch {
        // Nothing more to restore.
      }
    }, { once: true });
    return adopted.sheet;
  } catch {
    return null;
  }
}
