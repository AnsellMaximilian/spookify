// Devpost hackathon package against its fixtures (src/sites/devpost-hackathon/fixtures/), in Chrome, Edge and Firefox.
// The engine and the package CSS are loaded into the page itself (a <link> stands in for insertCSS), so this does
// NOT exercise a content-script realm or extension permissions: see scripts/extension-check*.mjs.
// Tab detection reads location.pathname only, and fixtures live under /fixtures/..., so tests set the path with
// history.replaceState (same origin) before starting, which also lets them simulate in-page tab changes.
import { test, expect } from '@playwright/test';
const ID = 'devpost-hackathon';
const VISIT_KEY = 'spookify:devpost-hackathon:visit:v1';
const OVERVIEW = '/fixtures/devpost-hackathon/overview-tab.html';
async function apply(page, fixture = OVERVIEW, path = '/') {
  await page.goto(fixture);
  await page.evaluate((next) => history.replaceState(null, '', next), path);
  await page.addScriptTag({ url: '/spookify.js' });
  await page.addStyleTag({ url: '/themes/devpost-hackathon/material-assets.css' });
  await page.addStyleTag({ url: '/themes/devpost-hackathon/theme.css' });
  await page.evaluate((id) => globalThis.__spookify.start(id), ID);
}
// Indices of the <p> elements in #container that carry a Symbol (generated ::before content).
const marked = (page) => page.evaluate(() => [...document.querySelectorAll('#container p')]
  .map((p, index) => (getComputedStyle(p, '::before').content !== 'none' && getComputedStyle(p, '::before').content !== 'normal' ? index : -1))
  .filter((index) => index >= 0));
const nudge = (page) => page.evaluate(() => { document.querySelector('#container').append(document.createComment('tab change')); });
test.describe('hackathon package', () => {
  test('apply mounts the stage, the scramble font loads from its data URL, and the page text is untouched', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(OVERVIEW);
    const before = await page.locator('#container').innerHTML();
    await apply(page);
    await expect(page.locator('spookify-layer')).toHaveCount(1);
    expect(await page.locator('#container').innerHTML(), 'no element, attribute or class is added to the page').toBe(before);
    const family = await page.locator('#challenge-description p').first().evaluate((el) => getComputedStyle(el).fontFamily);
    expect(family).toContain('Spookify Scramble');
    // The face must really load: with a CSP that has no font-src for data: this resolves to an empty list.
    expect(await page.evaluate(() => document.fonts.load('16px "Spookify Scramble"').then((faces) => faces.length))).toBeGreaterThan(0);
    expect(await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)).outcome, VISIT_KEY)).toBe('active');
    expect(errors).toEqual([]);
  });
  test('Symbols appear on the overview path and follow in-page tab changes within a second', async ({ page }) => {
    await apply(page);
    await expect.poll(() => marked(page).then((list) => list.length)).toBeGreaterThan(0);
    await page.evaluate(() => history.pushState(null, '', '/participants'));
    await nudge(page);
    await expect.poll(() => marked(page).then((list) => list.length), { timeout: 1500 }).toBe(0);
    await page.evaluate(() => history.pushState(null, '', '/'));
    await nudge(page);
    await expect.poll(() => marked(page).then((list) => list.length), { timeout: 1500 }).toBeGreaterThan(0);
  });
  test('a tab with no paragraphs places nothing and raises no error', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await apply(page, '/fixtures/devpost-hackathon/no-paragraphs-tab.html', '/resources');
    expect(await marked(page)).toEqual([]);
    await expect(page.locator('spookify-layer')).toHaveCount(1);
    expect(errors).toEqual([]);
  });
  test('clear removes the stage and every adopted sheet, restores the page and keeps the Visit key', async ({ page }) => {
    await page.goto(OVERVIEW);
    const before = await page.evaluate(() => document.documentElement.outerHTML);
    await apply(page);
    expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBeGreaterThan(0);
    await page.evaluate(() => globalThis.__spookify.stop());
    expect(await page.evaluate(() => globalThis.__spookify.state())).toBeNull();
    await expect(page.locator('spookify-layer')).toHaveCount(0);
    expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(0);
    expect(await marked(page)).toEqual([]);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('#introduction p')).fontFamily)).not.toContain('Spookify Scramble');
    // Only our injected <link> tags differ from the original markup.
    const after = await page.evaluate(() => { document.querySelectorAll('link[rel="stylesheet"], style[data-spookify]').forEach((node) => { if (node.href && node.href.includes('/themes/')) node.remove(); }); document.querySelectorAll('script[src="/spookify.js"]').forEach((node) => node.remove()); return document.documentElement.outerHTML; });
    expect(after.replace(/\s+/g, ' ')).toBe(before.replace(/\s+/g, ' '));
    // By design the Visit survives a clear (NOTES.md, popup-clear gap).
    expect(await page.evaluate((key) => sessionStorage.getItem(key) !== null, VISIT_KEY)).toBe(true);
  });
  test('applying twice keeps one stage, and starting another package replaces this one', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await apply(page);
    await page.evaluate((id) => globalThis.__spookify.start(id), ID);
    await expect(page.locator('spookify-layer')).toHaveCount(1);
    const other = await page.evaluate((id) => globalThis.__spookify.list().find((entry) => entry.id !== id && entry.id === 'devto')?.id, ID);
    expect(other).toBe('devto');
    await page.evaluate((id) => globalThis.__spookify.start(id), other);
    expect(await page.evaluate(() => globalThis.__spookify.state().id)).toBe('devto');
    expect(await page.evaluate(() => document.adoptedStyleSheets.length), 'hackathon sheets are gone').toBe(0);
    await expect(page.locator('spookify-layer')).toHaveCount(1);
    expect(await marked(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
  test('the Visit resumes after a restart of the package on the same tab', async ({ page }) => {
    await apply(page);
    const first = await page.evaluate((key) => sessionStorage.getItem(key), VISIT_KEY);
    await page.evaluate((id) => { globalThis.__spookify.stop(); globalThis.__spookify.start(id); }, ID);
    expect(await page.evaluate((key) => sessionStorage.getItem(key), VISIT_KEY)).toBe(first);
  });
  test('without sessionStorage the package still starts', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }));
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await apply(page);
    await expect(page.locator('spookify-layer')).toHaveCount(1);
    expect(errors).toEqual([]);
  });
  test('the Bestiary button opens a dialog and Escape closes it', async ({ page }) => {
    await apply(page);
    const button = page.locator('spookify-layer .bestiary-button');
    await button.click();
    await expect(page.locator('spookify-layer [role="dialog"]')).toHaveAttribute('aria-modal', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('spookify-layer [role="dialog"]')).toHaveCount(0);
  });
  test('reduced motion uses the short cross-fade for the book', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await apply(page);
    await page.locator('spookify-layer .bestiary-button').click();
    await expect(page.locator('spookify-layer .bestiary-backdrop')).toHaveClass(/is-reduced/);
    const book = await page.locator('spookify-layer .bestiary-book').evaluate((el) => [getComputedStyle(el).transitionProperty, getComputedStyle(el).transitionDuration]);
    expect(book).toEqual(['opacity', '0.12s']);
  });
  test('the page controls keep working while the package is applied', async ({ page }) => {
    await apply(page);
    await page.locator('#challenge-navigation a').first().focus();
    expect(await page.evaluate(() => document.activeElement.closest('#challenge-navigation') !== null)).toBe(true);
    const hits = await page.evaluate(() => { const link = document.querySelector('#challenge-navigation a'); const box = link.getBoundingClientRect(); return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('a') === link; });
    expect(hits, 'decoration never covers the tab bar').toBe(true);
  });
});
