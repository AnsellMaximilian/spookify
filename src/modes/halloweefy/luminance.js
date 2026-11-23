// luminance.js — WCAG luminance math and batched DOM classifier

/**
 * Linearize a single sRGB channel integer [0, 255] per WCAG 2.1.
 * @param {number} c - Integer channel value in [0, 255]
 * @returns {number} Linearized value in [0, 1]
 */
function linearizeSRGB(c) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * Compute WCAG 2.1 relative luminance from integer RGB channels.
 * @param {number} r - Red channel [0, 255]
 * @param {number} g - Green channel [0, 255]
 * @param {number} b - Blue channel [0, 255]
 * @returns {number} Relative luminance in [0, 1]
 */
function relativeLuminance(r, g, b) {
  return 0.2126 * linearizeSRGB(r) + 0.7152 * linearizeSRGB(g) + 0.0722 * linearizeSRGB(b);
}

/**
 * Classify a relative luminance value into a palette bucket.
 * @param {number} L - Relative luminance in [0, 1]
 * @returns {'light'|'mid'|'dark'}
 */
function classifyLuminance(L) {
  if (L >= 0.4) return 'light';
  if (L >= 0.1) return 'mid';
  return 'dark';
}

/**
 * Parse a CSS `rgb(…)` or `rgba(…)` string into integer RGB components.
 * Returns `null` for transparent (`rgba(0,0,0,0)`) or unrecognized syntax.
 * @param {string} str
 * @returns {{ r: number, g: number, b: number } | null}
 */
function parseCSSColor(str) {
  const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*(\d*\.?\d+))?\s*\)/.exec(str);
  if (!m) return null;
  // transparent: rgba(0,0,0,0)
  if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
  return { r: parseInt(m[1], 10), g: parseInt(m[2], 10), b: parseInt(m[3], 10) };
}

const EXCLUDED_TAGS = new Set(['FORM', 'INPUT', 'SELECT', 'TEXTAREA', 'CANVAS', 'IMG', 'VIDEO', 'PICTURE', 'IFRAME']);

/**
 * Two-phase batched DOM classifier.
 *
 * Phase 1 (read only): queries all elements, skips excluded tags, hidden
 * elements, and transparent backgrounds; caps at 500 elements; reads
 * computed styles and classifies luminance — no style writes.
 *
 * Phase 2 (write only): assigns unique `data-hw-id` attributes to sampled
 * elements and returns selector/bucket pairs — no DOM reads.
 *
 * @returns {Array<{ selector: string, bucket: 'light'|'mid'|'dark' }>}
 */
function classifyElements() {
  const all = document.querySelectorAll('*');
  const records = [];

  // Phase 1: read — no style writes
  for (let i = 0; i < all.length && records.length < 500; i++) {
    const el = all[i];
    if (EXCLUDED_TAGS.has(el.tagName)) continue;
    if (el.matches('[role="alert"],[role="status"],svg[data-chart]')) continue;
    const cs = window.getComputedStyle(el);
    if (cs.visibility !== 'visible' || cs.opacity === '0' || cs.display === 'none') continue;
    const bg = parseCSSColor(cs.backgroundColor);
    if (!bg) continue; // transparent — skip
    const lum = relativeLuminance(bg.r, bg.g, bg.b);
    const bucket = classifyLuminance(lum);
    records.push({ element: el, bucket });
  }

  // Phase 2: assign ids and return selectors — no DOM reads
  return records.map((rec, idx) => {
    rec.element.setAttribute('data-hw-id', String(idx));
    return { selector: `[data-hw-id="${idx}"]`, bucket: rec.bucket };
  });
}

