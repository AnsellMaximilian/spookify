// theme.js — Halloween palette constants and Theme Layer injection

const HALLOWEEN_PALETTE = {
  bgDeep:       '#161013',
  bgElevated:   '#1E1E24',
  bgMid:        '#121214',
  textBody:     '#FFF1DC',
  textBone:     '#E6E1D6',
  accentOrange: '#FF7518',
  linkDarkBg:   '#FF9A40',
  linkLightBg:  '#9A3800',
};

/**
 * buildBaseCSS() — assemble all base Theme Layer rules into a single CSS string.
 *
 * Rules included (in order):
 *   1. :root — CSS custom property declarations for all 8 palette tokens
 *   2. html, body — background-color and color base overrides
 *   3. h1, h2, h3 — heading color and spooky font-family
 *   4. a — default link color for dark backgrounds
 *   5. ::selection — Halloween-themed text selection highlight
 *   6. img, video — brightness filter for atmospheric dimming
 *   7. svg:not([data-hw-chart]) — currentColor remap to textBone
 *   8. body — cursor reset
 *
 * No Protected_Properties (display, position, float, grid-template, width, height,
 * padding, margin, border-width, font-size, line-height, z-index) are present.
 *
 * @returns {string} A concatenated CSS rule string ready for <style> textContent.
 */
function buildBaseCSS() {
  const p = HALLOWEEN_PALETTE;

  return (
    // 1. CSS custom properties on :root
    ':root {' +
      ' --hw-bg-deep: '       + p.bgDeep       + ';' +
      ' --hw-bg-elevated: '   + p.bgElevated   + ';' +
      ' --hw-bg-mid: '        + p.bgMid        + ';' +
      ' --hw-text-body: '     + p.textBody     + ';' +
      ' --hw-text-bone: '     + p.textBone     + ';' +
      ' --hw-accent-orange: ' + p.accentOrange + ';' +
      ' --hw-link-dark-bg: '  + p.linkDarkBg   + ';' +
      ' --hw-link-light-bg: ' + p.linkLightBg  + ';' +
    ' }' +

    // 2. html, body — background and body text color
    ' html, body { background-color: ' + p.bgMid + '; color: ' + p.textBody + '; }' +

    // 3. Headings — pumpkin orange with spooky serif font
    ' h1, h2, h3 { color: ' + p.accentOrange + '; font-family: Cinzel, Georgia, serif; }' +

    // 4. Anchors — readable orange on dark backgrounds
    ' a { color: ' + p.linkDarkBg + '; }' +

    // 5. Text selection — orange highlight, dark text
    ' ::selection { background-color: ' + p.accentOrange + '; color: ' + p.bgDeep + '; }' +

    // 6. Media elements — subtle atmospheric dimming only (no color overrides)
    ' img, video { filter: brightness(0.85); }' +

    // 7. Monochrome SVG icon remap via currentColor
    ' svg:not([data-hw-chart]) { color: ' + p.textBone + '; }' +

    // 8. Body cursor reset (no layout impact)
    ' body { cursor: default; }'
  );
}

/**
 * buildElementRules(samples) — emit one scoped CSS rule per classified element.
 *
 * Each sample record from classifyElements() carries a `selector` (the
 * [data-hw-id="N"] attribute selector) and a `bucket` ('light', 'mid', or 'dark').
 * This function maps each bucket to the correct background-color / color pair from
 * HALLOWEEN_PALETTE and returns the concatenated string of all those rules.
 *
 * Palette mapping:
 *   light → background: bgMid  (#121214), color: textBody (#FFF1DC)
 *   mid   → background: bgElevated (#1E1E24), color: textBone (#E6E1D6)
 *   dark  → background: bgDeep (#161013), color: textBody (#FFF1DC)
 *
 * Records with an unrecognized bucket are silently skipped.
 *
 * @param {Array<{ selector: string, bucket: 'light'|'mid'|'dark' }>} samples
 * @returns {string} A concatenated CSS rule string to append to the Theme Layer.
 */
function buildElementRules(samples) {
  const p = HALLOWEEN_PALETTE;

  /** @type {Record<string, { bg: string, text: string }>} */
  const BUCKET_TO_PALETTE = {
    light: { bg: p.bgMid,      text: p.textBody },
    mid:   { bg: p.bgElevated, text: p.textBone },
    dark:  { bg: p.bgDeep,     text: p.textBody },
  };

  let rules = '';
  for (let i = 0; i < samples.length; i++) {
    const { selector, bucket } = samples[i];
    const palette = BUCKET_TO_PALETTE[bucket];
    if (!palette) continue;
    rules +=
      ' ' + selector +
      ' { background-color: ' + palette.bg +
      '; color: ' + palette.text + '; }';
  }
  return rules;
}

/**
 * buildThemeLayer(signal) — assemble and inject the Halloween Theme Layer stylesheet.
 *
 * Creates a single <style data-spookify="halloweefy"> element containing:
 *   - All base palette/typography rules from buildBaseCSS()
 *   - All per-element scoped overrides from buildElementRules(classifyElements())
 *
 * The two rule strings are concatenated and assigned in one textContent write,
 * so the browser performs a single style recalculation.
 *
 * Cleanup (on signal abort, { once: true }):
 *   - Remove the injected <style> element from document.head
 *   - Strip every data-hw-id attribute assigned during classification so the
 *     host page is returned to its original state with no residual attributes.
 *
 * @param {AbortSignal} signal — lifetime signal supplied by the runtime
 */
function buildThemeLayer(signal) {
  const samples = classifyElements();
  const css = buildBaseCSS() + buildElementRules(samples);

  const styleEl = document.createElement('style');
  styleEl.setAttribute('data-spookify', 'halloweefy');
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  signal.addEventListener('abort', () => {
    styleEl.remove();
    document.querySelectorAll('[data-hw-id]').forEach(el => {
      el.removeAttribute('data-hw-id');
    });
  }, { once: true });
}
