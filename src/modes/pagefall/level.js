const platformSelectors = [
  'h1', 'h2', 'h3', 'p', 'pre', 'blockquote', 'img', 'button', 'hr',
  '[data-pagefall-platform]', '[role="heading"]',
].join(', ');

function getPlatforms(width, height) {
  const platforms = [];
  const candidates = document.querySelectorAll(platformSelectors);
  for (const element of candidates) {
    if (platforms.length >= 48) break;
    if (element.closest('[hidden], [aria-hidden="true"], [inert], dialog, form, nav, [contenteditable="true"]')) continue;

    const rect = element.getBoundingClientRect();
    const x = Math.round(Math.max(8, rect.left));
    const y = Math.round(rect.top);
    const right = Math.round(Math.min(width - 8, rect.right));
    if (right - x < 42 || rect.height < 6 || y < 64 || y > height - 70) continue;

    const style = getComputedStyle(element);
    if (style.visibility !== 'visible' || Number(style.opacity) === 0) continue;
    const visibleElement = document.elementFromPoint((x + right) / 2, Math.min(height - 1, y + 4));
    if (!element.contains(visibleElement)) continue;
    if (platforms.some((platform) => Math.abs(platform.y - y) < 10 && x < platform.right && platform.x < right)) continue;
    platforms.push({ x, right, y, fromPage: true, burned: false });
  }

  if (platforms.length < 4) {
    const offsets = [.22, .53, .12, .44];
    for (const [index, offset] of offsets.entries()) {
      const ledgeWidth = Math.round(width * .34);
      const x = Math.round(width * offset);
      const y = Math.round(58 + (height - 132) * (index + 1) / 5);
      if (platforms.some((platform) => Math.abs(platform.y - y) < 12 && x < platform.right && platform.x < x + ledgeWidth)) continue;
      platforms.push({ x, right: x + ledgeWidth, y, fromPage: false, burned: false });
    }
  }

  return platforms.sort((left, right) => left.y - right.y);
}
