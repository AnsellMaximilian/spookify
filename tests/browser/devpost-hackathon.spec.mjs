// Devpost hackathon package against its fixtures (src/sites/devpost-hackathon/fixtures/), in Chrome, Edge and Firefox.
// The engine and the package CSS are loaded into the page itself (a <link> stands in for insertCSS), so this does
// NOT exercise a content-script realm or extension permissions: see scripts/extension-check*.mjs.
// Tab detection reads location.pathname only, and fixtures live under /fixtures/..., so tests set the path with
// history.replaceState (same origin) before starting, which also lets them simulate in-page tab changes.
import { test, expect } from '@playwright/test';
const ID = 'devpost-hackathon';
const VISIT_KEY = 'spookify:devpost-hackathon:visit:v2';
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
  test('a correct click lights the paragraph, a second click on it does nothing, and a reload keeps the light', async ({ page }) => {
    await apply(page);
    const visit = () => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), VISIT_KEY);
    const lit = () => page.evaluate(() => [...document.querySelectorAll('#container p')].map((p, index) => (getComputedStyle(p).boxShadow !== 'none' && getComputedStyle(p).cursor === 'default' ? index : -1)).filter((index) => index >= 0));
    const start = await visit();
    expect(await lit()).toEqual([]);
    // The keyboard list names each Symbol paragraph: pick one that carries the seal the cycle asks for first.
    const letter = 'ABC'[start.sequence[0]];
    const label = await page.locator('spookify-layer li button', { hasText: 'symbol ' + letter }).first().textContent();
    const position = Number(/Paragraph (\d+)/.exec(label)[1]) - 1;
    const target = page.locator('#container p').nth(position);
    await target.scrollIntoViewIfNeeded();
    await target.click({ position: { x: 20, y: 6 } });
    await expect.poll(async () => (await visit()).step).toBe(1);
    expect(await lit()).toEqual([position]);
    await target.click({ position: { x: 20, y: 6 } });
    await page.waitForTimeout(200);
    const again = await visit();
    expect([again.step, again.mistakes]).toEqual([1, 0]);
    // A full page load: the Visit key is still there, and the paragraph is lit again once the package runs.
    await page.goto(OVERVIEW);
    await page.evaluate(() => history.replaceState(null, '', '/'));
    await page.addScriptTag({ url: '/spookify.js' });
    await page.addStyleTag({ url: '/themes/devpost-hackathon/material-assets.css' });
    await page.addStyleTag({ url: '/themes/devpost-hackathon/theme.css' });
    await page.evaluate((id) => globalThis.__spookify.start(id), ID);
    await expect.poll(lit).toEqual([position]);
  });
  test('a wrong click crosses the paragraph out in red and a second click on it is not another Mistake', async ({ page }) => {
    await apply(page);
    const visit = () => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), VISIT_KEY);
    const crossed = () => page.evaluate(() => [...document.querySelectorAll('#container p')].map((p, index) => (getComputedStyle(p).textDecorationLine === 'line-through' ? index : -1)).filter((index) => index >= 0));
    const start = await visit();
    const wrongLetter = 'ABC'[(start.sequence[0] + 1) % 3];
    const label = await page.locator('spookify-layer li button', { hasText: 'symbol ' + wrongLetter }).first().textContent();
    const position = Number(/Paragraph (\d+)/.exec(label)[1]) - 1;
    const target = page.locator('#container p').nth(position);
    await target.scrollIntoViewIfNeeded();
    await target.click({ position: { x: 20, y: 6 } });
    await expect.poll(async () => (await visit()).mistakes).toBe(1);
    expect(await crossed()).toEqual([position]);
    await target.click({ position: { x: 20, y: 6 } });
    await page.waitForTimeout(200);
    expect((await visit()).mistakes, 'a crossed-out paragraph counts for nothing').toBe(1);
    expect((await visit()).spent).toEqual([position]);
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
test.describe('achievements block', () => {
  // WCAG contrast of the level pill's text over the pill's own background, read from computed colours.
  const luminance = ([r, g, b]) => { const c = [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  test('the level pill is a dark plate with light text, at 4.5:1 or better at both ends of its gradient', async ({ page }) => {
    await apply(page, '/fixtures/devpost-hackathon/overview-achievements.html');
    const read = await page.locator('#possible-achievements .level').first().evaluate((el) => {
      const style = getComputedStyle(el);
      const parse = (text) => (text.match(/rgba?\(([^)]+)\)/g) || []).map((part) => part.match(/[\d.]+/g).slice(0, 3).map(Number));
      return { color: parse(style.color)[0], stops: parse(style.backgroundImage), backgroundColor: style.backgroundColor, icon: getComputedStyle(el.querySelector('i')).color };
    });
    expect(read.stops.length).toBeGreaterThanOrEqual(2);
    for (const stop of read.stops) expect(ratio(read.color, stop)).toBeGreaterThanOrEqual(4.5);
    expect(read.backgroundColor).not.toBe('rgb(255, 255, 255)');
    expect(read.icon).toBe(`rgb(${read.color.join(', ')})`);
  });
});
test.describe('exorcism sequence', () => {
  // Confirms the three seals of the Visit's own cycle through the keyboard list, the accessible path.
  async function exorcise(page) {
    const visit = () => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), VISIT_KEY);
    const start = await visit();
    for (let step = 0; step < 3; step += 1) {
      const letter = 'ABC'[start.sequence[step]];
      await page.locator('spookify-layer li button', { hasText: 'symbol ' + letter }).first().evaluate((el) => el.click());
      await expect.poll(async () => (await visit()).step + ((await visit()).outcome === 'exorcised' ? 1 : 0)).toBeGreaterThanOrEqual(step + 1);
    }
    expect((await visit()).outcome).toBe('exorcised');
    return start;
  }
  const bannerSrc = (page) => page.evaluate(() => document.querySelector('spookify-layer').shadowRoot.querySelector('.bn-img:last-of-type, .bn-img')?.src ?? '');
  test('scrolls up to the banner, burns the demon in its coffin, swaps the corpse for the skeleton, then shows the Victory_Screen', async ({ page }) => {
    await page.goto(OVERVIEW);
    await page.evaluate(() => history.replaceState(null, '', '/'));
    await page.evaluate(() => { const gap = document.createElement('div'); gap.style.height = '1600px'; document.querySelector('#challenge-description').before(gap); });
    await page.addScriptTag({ url: '/spookify.js' });
    await page.addStyleTag({ url: '/themes/devpost-hackathon/material-assets.css' });
    await page.addStyleTag({ url: '/themes/devpost-hackathon/theme.css' });
    await page.evaluate((id) => globalThis.__spookify.start(id), ID);
    await page.waitForTimeout(500);
    const corpse = await bannerSrc(page);
    await page.evaluate(() => window.scrollTo(0, 1200));
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(500);
    await exorcise(page);
    // The burning demon is the banner's own image, so it sits where the coffin is, not over the middle of the page.
    await expect.poll(() => bannerSrc(page)).not.toBe(corpse);
    const burning = await bannerSrc(page);
    await expect(page.locator('spookify-layer .ex-flash')).toHaveCount(0);
    await expect(page.locator('spookify-layer .bn-img.is-burning')).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(0);
    const frame = await page.locator('spookify-layer .bn-frame').boundingBox();
    const anchor = await page.locator('#challenge-header #logo-container').boundingBox();
    expect(Math.abs(frame.y - anchor.y)).toBeLessThanOrEqual(1);
    expect(frame.y).toBeGreaterThanOrEqual(0);
    // It burns for a few seconds, then the skeleton replaces it.
    await expect.poll(() => bannerSrc(page), { timeout: 8000 }).not.toBe(burning);
    expect(await bannerSrc(page)).not.toBe(corpse);
    await expect(page.locator('spookify-layer .bn-img.is-burning')).toHaveCount(0);
    // The Victory_Screen follows with plain wording and one button.
    const dialog = page.locator('spookify-layer .victory-screen');
    await expect(dialog).toHaveCount(1, { timeout: 6000 });
    await expect(dialog).toHaveAttribute('role', 'dialog');
    await expect(dialog.locator('p')).toHaveText('You have exorcised the demon. You can now read the page.');
    expect(await dialog.innerText()).not.toMatch(/skelet|bone/i);
    await expect(dialog.locator('button')).toHaveCount(1);
    await expect(dialog.locator('button')).toHaveText('Okay');
    expect(await page.evaluate(() => document.querySelector('spookify-layer').shadowRoot.activeElement?.textContent)).toBe('Okay');
    // The page text is readable again (no scramble sheet).
    expect(await page.evaluate(() => document.adoptedStyleSheets.filter((sheet) => [...sheet.cssRules].some((rule) => rule.cssText.includes('Spookify Scramble'))).length)).toBe(0);
    await dialog.locator('button').click();
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)).outcome, VISIT_KEY)).toBe('exorcised');
  });
  test('reduced motion: no scroll animation and a still glow, the same order of events', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await apply(page);
    await exorcise(page);
    const burning = page.locator('spookify-layer .bn-img.is-burning-still');
    await expect(burning).toHaveCount(1);
    expect(await burning.evaluate((img) => getComputedStyle(img).animationName)).toBe('none');
    await expect(page.locator('spookify-layer .victory-screen')).toHaveCount(1, { timeout: 8000 });
    await page.keyboard.press('Escape');
    await expect(page.locator('spookify-layer .victory-screen')).toHaveCount(0);
  });
  test('a reload after the Exorcism shows the skeleton at once, with no burn and no Victory_Screen', async ({ page }) => {
    await apply(page);
    await exorcise(page);
    await expect(page.locator('spookify-layer .victory-screen')).toHaveCount(1, { timeout: 8000 });
    await page.goto(OVERVIEW);
    await page.evaluate(() => history.replaceState(null, '', '/'));
    await page.addScriptTag({ url: '/spookify.js' });
    await page.addStyleTag({ url: '/themes/devpost-hackathon/material-assets.css' });
    await page.addStyleTag({ url: '/themes/devpost-hackathon/theme.css' });
    await page.evaluate((id) => globalThis.__spookify.start(id), ID);
    await page.waitForTimeout(1200);
    await expect(page.locator('spookify-layer .ex-flash')).toHaveCount(0);
    await expect(page.locator('spookify-layer .victory-screen')).toHaveCount(0);
    expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(0);
  });
});
test.describe('participants list', () => {
  const luminance = ([r, g, b]) => { const c = [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const rgb = (text) => (text.match(/rgba?\(([^)]+)\)/g) || []).map((part) => part.match(/[\d.]+/g).slice(0, 3).map(Number));
  const ENAMEL = [16, 26, 21]; // the flat base under the content wrapper's texture, #101a15
  test('role label, tags, linked tags and the outline tag all read at 4.5:1 or better, with no white pill left', async ({ page }) => {
    await apply(page, '/fixtures/devpost-hackathon/participants.html', '/participants');
    const read = await page.evaluate(() => {
      const pick = (selector) => [...document.querySelectorAll(selector)].map((el) => { const s = getComputedStyle(el); return { color: s.color, image: s.backgroundImage, background: s.backgroundColor }; });
      const links = [...document.querySelectorAll('[data-participant-id] span.cp-tag a')].map((el) => ({ color: getComputedStyle(el).color, bg: getComputedStyle(el.parentElement).backgroundImage }));
      return { role: pick('[data-participant-id] span.role'), solid: pick('[data-participant-id] span.cp-tag:not(.faded)'), faded: pick('[data-participant-id] span.cp-tag.faded'), links };
    });
    expect(read.role.length).toBe(2);
    expect(read.solid.length).toBeGreaterThanOrEqual(6);
    expect(read.faded.length).toBe(2);
    expect(read.links.length).toBeGreaterThanOrEqual(3);
    for (const tag of [...read.role, ...read.solid]) {
      const stops = rgb(tag.image);
      expect(stops.length, 'a dark gradient replaces the white pill').toBeGreaterThanOrEqual(2);
      for (const stop of stops) expect(ratio(rgb(tag.color)[0], stop)).toBeGreaterThanOrEqual(4.5);
      expect(tag.background).not.toBe('rgb(255, 255, 255)');
    }
    for (const link of read.links) for (const stop of rgb(link.bg)) expect(ratio(rgb(link.color)[0], stop)).toBeGreaterThanOrEqual(4.5);
    for (const tag of read.faded) {
      expect(tag.background).toBe('rgba(0, 0, 0, 0)');
      expect(ratio(rgb(tag.color)[0], ENAMEL)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
