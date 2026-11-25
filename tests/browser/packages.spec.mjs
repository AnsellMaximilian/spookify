import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => { await page.goto('/'); });
test('every package applies, clears, and leaves the original page intact', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const catalog = await page.request.get('/catalog.json').then((response) => response.json());
  await expect(page.locator('#packages button')).toHaveCount(catalog.length);
  const original = await page.locator('#articles').textContent();
  for (const theme of catalog) {
    await page.locator('#packages [data-package="' + theme.id + '"]').click();
    expect(await page.evaluate(() => globalThis.__spookify.state()?.id)).toBe(theme.id);
    await expect(page.locator('link[data-spookify-preview]')).toHaveCount(theme.styles.length);
    await expect(page.locator('#articles')).toHaveText(original);
    await page.locator('#clear').click();
    expect(await page.evaluate(() => globalThis.__spookify.state())).toBeNull();
    await expect(page.locator('link[data-spookify-preview]')).toHaveCount(0);
    await expect(page.locator('spookify-layer')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
test('page controls keep working while a package is applied', async ({ page }) => {
  await page.locator('#packages button').first().click();
  await page.locator('input[name="name"]').fill('Ada');
  await expect(page.locator('input[name="name"]')).toHaveValue('Ada');
  await page.locator('nav a[href="#data"]').click();
  await expect(page).toHaveURL(/#data$/);
});
test('applying the same package twice leaves a single set of styles', async ({ page }) => {
  const first = page.locator('#packages button').first();
  await first.click();
  await first.click();
  const links = await page.locator('link[data-spookify-preview]').count();
  expect(links).toBe(await page.evaluate(() => globalThis.__spookify.state().styles.length));
});
test('reduced motion applies and clears without console errors', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.locator('#packages button').first().click();
  await page.locator('#clear').click();
  expect(errors).toEqual([]);
});
