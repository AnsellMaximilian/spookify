// Devpost package against its fixtures (src/sites/devpost/fixtures/), in Chrome, Edge and Firefox.
// The engine and the package CSS are loaded into the page itself (a <link> stands in for insertCSS), so this
// does NOT exercise a content-script realm or extension permissions: see scripts/extension-check*.mjs.
import { test, expect } from '@playwright/test';

const KINDS = ['horned-widow', 'pale-hollow', 'wrapped-brute'];
const FEED = '/fixtures/devpost/home-feed-with-hackathons.html';
const TILE = '#hackathon-recommendations .hackathon-tile';

async function applyDevpost(page, fixture = FEED) {
  await page.goto(fixture);
  await page.addScriptTag({ url: '/spookify.js' });
  await page.addStyleTag({ url: '/themes/devpost/theme.css' });
  await page.evaluate(() => globalThis.__spookify.start('devpost'));
}

// The lid is the real card face (a.tile-anchor). It keeps its size and slides right to open, so its offset from the
// tile's left edge is the width of the opening.
const lidOffset = (locator) => locator.evaluate((tile) => tile.querySelector('a.tile-anchor').getBoundingClientRect().left - tile.getBoundingClientRect().left);
const demonKind = (locator) => locator.evaluate((tile) => getComputedStyle(tile).getPropertyValue('--devpost-demon-kind').trim().replaceAll('"', ''));

test.describe('coffins', () => {
  test('the lid slides open on hover and closes again', async ({ page }) => {
    await applyDevpost(page);
    const tile = page.locator(TILE).first();
    expect(await lidOffset(tile)).toBeLessThan(1);
    await tile.hover();
    // The card face itself has moved right, so the demon behind it shows.
    await expect.poll(() => lidOffset(tile)).toBeGreaterThan(20);
    await page.mouse.move(0, 0);
    await expect.poll(() => lidOffset(tile)).toBeLessThan(1);
  });
  test('cards outside Hackathons for you are plates without a coffin opening', async ({ page }) => {
    await applyDevpost(page);
    const featured = page.locator('#featured-hackathons .hackathon-tile').first();
    expect(await featured.evaluate((tile) => getComputedStyle(tile).display)).not.toBe('grid');
    expect(await featured.evaluate((tile) => [getComputedStyle(tile, '::before').content, getComputedStyle(tile.querySelector('a.tile-anchor'), '::before').content, getComputedStyle(tile.querySelector('a.tile-anchor'), '::after').content])).toEqual(['none', 'none', 'none']);
    await featured.hover();
    await page.waitForTimeout(700);
    expect(await lidOffset(featured)).toBeLessThan(1);
    expect(await featured.evaluate((tile) => getComputedStyle(tile).getPropertyValue('--devpost-demon-kind').trim())).toBe('');
  });

  test('keyboard focus inside a card opens only that lid (:focus-within)', async ({ page }) => {
    await applyDevpost(page);
    const tiles = page.locator(TILE);
    await tiles.nth(1).locator('a.tile-anchor').focus();
    await expect.poll(() => lidOffset(tiles.nth(1))).toBeGreaterThan(20);
    expect(await lidOffset(tiles.nth(0))).toBeLessThan(1);
    await tiles.nth(1).locator('a.tile-anchor').evaluate((el) => el.blur());
    await expect.poll(() => lidOffset(tiles.nth(1))).toBeLessThan(1);
  });

  test('reduced motion: no sliding transition, state still changes', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await applyDevpost(page);
    const tile = page.locator(TILE).first();
    const transition = await tile.evaluate((el) => getComputedStyle(el.querySelector('a.tile-anchor')).transitionProperty);
    expect(transition).toBe('none');
    await tile.hover();
    // No transition, so the final position is reached at once (well inside the normal 550 ms).
    await expect.poll(() => lidOffset(tile), { timeout: 400 }).toBeGreaterThan(20);
  });

  test('case tags use the counter on every wide coffin and are hidden on narrow ones', async ({ page }) => {
    await applyDevpost(page);
    // getComputedStyle does not resolve counter() into text, so the rendered numbers (1..N in document
    // order) are covered by the Node property test (tests/devpost-case-numbering.test.mjs), not here.
    const tags = await page.locator('#hackathon-recommendations .hackathon-tile > a.tile-anchor').evaluateAll((anchors) => anchors.map((a) => [getComputedStyle(a, '::before').content, getComputedStyle(a, '::before').display]));
    expect(tags).toHaveLength(4);
    for (const [content, display] of tags) {
      expect(content).toContain('CASE NO.');
      expect(content).toContain('counter(devpost-case');
      expect(display).not.toBe('none');
    }
    await page.goto('/fixtures/devpost/home-feed-narrow-card.html');
    await page.addScriptTag({ url: '/spookify.js' });
    await page.addStyleTag({ url: '/themes/devpost/theme.css' });
    await page.evaluate(() => globalThis.__spookify.start('devpost'));
    const narrow = await page.locator('#hackathon-recommendations .hackathon-tile > a.tile-anchor').evaluateAll((anchors) => anchors.map((a) => getComputedStyle(a, '::before').display));
    expect(narrow.length).toBeGreaterThan(0);
    expect(narrow.every((display) => display === 'none'), 'container query hides the tag on narrow cards').toBe(true);
  });

  test('every coffin gets one of the three kinds and all three kinds occur across starts', async ({ page }) => {
    await applyDevpost(page);
    const seen = new Set();
    for (let run = 0; run < 12; run += 1) {
      const kinds = await page.locator(TILE).evaluateAll((tiles) => tiles.map((tile) => getComputedStyle(tile).getPropertyValue('--devpost-demon-kind').trim().replaceAll('"', '')));
      expect(kinds).toHaveLength(4);
      for (const kind of kinds) { expect(KINDS).toContain(kind); seen.add(kind); }
      const image = await page.locator(TILE).first().evaluate((tile) => getComputedStyle(tile).getPropertyValue('--devpost-demon-image').trim());
      expect(image).toContain('data:image/png');
      await page.evaluate(() => { globalThis.__spookify.stop(); globalThis.__spookify.start('devpost'); });
    }
    expect([...seen].sort()).toEqual([...KINDS].sort());
    // A kind lives on its position, so it must not change while the package stays applied.
    const before = await demonKind(page.locator(TILE).nth(2));
    await page.locator(TILE).nth(2).hover();
    expect(await demonKind(page.locator(TILE).nth(2))).toBe(before);
  });

  test('clearing removes the assignment sheet and the stage, and writes nothing to page cards', async ({ page }) => {
    await applyDevpost(page);
    expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(1);
    expect(await page.locator('.hackathon-tile[style], .hackathon-tile[class*="devpost"]').count()).toBe(0);
    await page.evaluate(() => globalThis.__spookify.stop());
    expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(0);
    await expect(page.locator('spookify-layer')).toHaveCount(0);
  });
});

test.describe('bestiary', () => {
  const geometry = (page) => page.evaluate(() => {
    const button = document.querySelector('spookify-layer').shadowRoot.querySelector('.bestiary-button').getBoundingClientRect();
    const help = document.querySelector('.BeaconFabButtonFrame')?.getBoundingClientRect() ?? null;
    return { button: { top: button.top, right: button.right, bottom: button.bottom, width: button.width, height: button.height }, help: help && { top: help.top, right: help.right }, viewport: { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight } };
  });

  test('the button sits at least 8 px above the help button and is a 44 px target', async ({ page }) => {
    await applyDevpost(page);
    const { button, help } = await geometry(page);
    expect(help.top - button.bottom).toBeGreaterThanOrEqual(8 - 0.5);
    expect(Math.abs(help.right - button.right)).toBeLessThanOrEqual(1);
    expect(button.width).toBeGreaterThanOrEqual(44);
    expect(button.height).toBeGreaterThanOrEqual(44);
    await page.setViewportSize({ width: 700, height: 500 });
    await expect.poll(async () => { const g = await geometry(page); return g.help.top - g.button.bottom; }).toBeGreaterThanOrEqual(7.5);
  });

  test('without a help button the button falls back to 24 px offsets', async ({ page }) => {
    await applyDevpost(page, '/fixtures/devpost/home-feed-empty.html');
    const { button, viewport } = await geometry(page);
    expect(Math.round(viewport.width - button.right)).toBe(24);
    expect(Math.round(viewport.height - button.bottom)).toBe(24);
  });

  test('open, focus moves in, Tab stays inside, Escape closes, focus returns, reopen gives one dialog', async ({ page }) => {
    await applyDevpost(page);
    const button = page.locator('spookify-layer .bestiary-button');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await button.click();
    const dialog = page.locator('spookify-layer [role="dialog"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    const inside = () => page.evaluate(() => { const root = document.querySelector('spookify-layer').shadowRoot; return root.activeElement?.closest('[role="dialog"]') !== null && root.activeElement !== null; });
    expect(await inside()).toBe(true);
    for (let press = 0; press < 6; press += 1) { await page.keyboard.press('Tab'); expect(await inside()).toBe(true); }
    for (let press = 0; press < 6; press += 1) { await page.keyboard.press('Shift+Tab'); expect(await inside()).toBe(true); }
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('spookify-layer [role="status"]')).not.toBeEmpty();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(await page.evaluate(() => document.querySelector('spookify-layer').shadowRoot.activeElement?.classList.contains('bestiary-button'))).toBe(true);
    await button.click();
    await expect(page.locator('spookify-layer [role="dialog"]')).toHaveCount(1);
  });

  test('a page turn lifts the whole page and the copy under it does not move the photo', async ({ page }) => {
    await applyDevpost(page);
    await page.locator('spookify-layer .bestiary-button').click();
    await expect(page.locator('spookify-layer .bestiary-backdrop.is-open')).toHaveCount(1);
    await page.waitForTimeout(700);
    const read = () => page.evaluate(() => {
      const root = document.querySelector('spookify-layer').shadowRoot;
      const rect = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 2) / 2); };
      const sheet = root.querySelector('.bestiary-sheet.is-right');
      const leaf = root.querySelector('.bestiary-slot.is-leaf');
      const underlay = root.querySelector('.bestiary-slot.is-underlay');
      return {
        real: rect(root.querySelector('.bestiary-sheet.is-left .bestiary-photo')),
        copy: underlay ? rect(underlay.querySelector('.bestiary-photo')) : null,
        sheet: [sheet.offsetTop, sheet.offsetHeight],
        leaf: leaf ? [leaf.offsetTop, leaf.offsetHeight] : null,
        faceParts: leaf ? [...leaf.querySelectorAll('.bestiary-face > .bestiary-sheet')].map((el) => [...el.children].map((kid) => kid.className.split(' ')[0])) : null,
      };
    });
    await page.keyboard.press('ArrowRight');
    const turning = await read();
    // The copy of the old left page sits exactly where the real page's photo is.
    expect(turning.copy).toEqual(turning.real);
    // The leaf covers the full height of the page, so its head and foot turn with it.
    expect(turning.leaf).toEqual(turning.sheet);
    expect(turning.faceParts).toEqual([['bestiary-head', 'bestiary-page', 'bestiary-foot'], ['bestiary-head', 'bestiary-page', 'bestiary-foot']]);
    await expect(page.locator('spookify-layer .bestiary-slot')).toHaveCount(0, { timeout: 3000 });
    // After the turn the real photo has not moved relative to where the copy showed it.
    expect((await read()).real).toEqual(turning.real);
  });
  test('reduced motion uses the short cross-fade for the book', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await applyDevpost(page);
    await page.locator('spookify-layer .bestiary-button').click();
    const backdrop = page.locator('spookify-layer .bestiary-backdrop');
    await expect(backdrop).toHaveClass(/is-reduced/);
    const book = await page.locator('spookify-layer .bestiary-book').evaluate((el) => [getComputedStyle(el).transitionProperty, getComputedStyle(el).transitionDuration]);
    expect(book).toEqual(['opacity', '0.12s']);
  });

  test('normal motion animates the book with transform and opacity only', async ({ page }) => {
    await applyDevpost(page);
    await page.locator('spookify-layer .bestiary-button').click();
    const props = await page.locator('spookify-layer .bestiary-book').evaluate((el) => getComputedStyle(el).transitionProperty);
    expect(props.split(',').map((p) => p.trim()).sort()).toEqual(['opacity', 'transform']);
  });
});

test.describe('generated content', () => {
  test('the banner phrase paints with an empty alt text', async ({ page }) => {
    await applyDevpost(page);
    const content = await page.locator('#homepage-header').evaluate((el) => getComputedStyle(el, '::after').content);
    expect(content).toContain('Some cases should stay closed.');
  });

  test('banner phrase and case tags are absent from the real accessibility tree (Chromium engines)', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright exposes the real accessibility tree through CDP in Chromium only. Firefox is checked by scripts/extension-check-firefox.mjs.');
    await applyDevpost(page);
    // Control: generated text WITHOUT an alt text must show up, otherwise this check could pass vacuously.
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent = '#leak-probe::after { content: "leakprobe"; }';
      document.head.append(style);
      const probe = document.createElement('p');
      probe.id = 'leak-probe';
      document.body.append(probe);
    });
    const client = await page.context().newCDPSession(page);
    await client.send('Accessibility.enable');
    const { nodes } = await client.send('Accessibility.getFullAXTree');
    const text = nodes.map((node) => [node.name?.value, node.value?.value].filter(Boolean).join(' ')).join('\n');
    expect(text, 'control: unlabelled generated text is exposed').toContain('leakprobe');
    expect(text).not.toContain('Some cases should stay closed');
    expect(text).not.toContain('CASE NO');
    expect(text).not.toContain('CASE REGISTRY');
    expect(text).not.toContain('NIGHT SHIFT');
    expect(text).not.toContain('INVENTORY');
  });
});
