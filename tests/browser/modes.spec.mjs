import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => { await page.goto('/'); });

test('every discovered mode launches, clears, and leaves the original page intact', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await expect(page.locator('#modes button')).not.toHaveCount(0);
  if (testInfo.project.name === 'chrome') await page.screenshot({ path: testInfo.outputPath('playground.png'), fullPage: true });
  const modes = await page.request.get('/modes.json').then((response) => response.json());
  const original = await page.locator('.story').textContent();
  for (const mode of modes) {
    await page.locator('#modes [data-mode="' + mode.id + '"]').click();
    await expect(page.locator('spookify-layer')).toHaveCount(1);
    if (testInfo.project.name === 'chrome' && mode.id === 'haunt') await page.screenshot({ path: testInfo.outputPath('haunt.png') });
    if (mode.modal) await expect(page.locator('spookify-layer dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('spookify-layer')).toHaveCount(0);
    await expect(page.locator('.story')).toHaveText(original);
  }
  expect(errors).toEqual([]);
});

test('ambient effect permits page interaction and switching cleans up the previous mode', async ({ page }) => {
  await page.locator('[data-mode="haunt"]').click();
  // Clicking the original control through the overlay must still work.
  await page.locator('[data-mode="pagefall"]').click();
  await expect(page.locator('spookify-layer')).toHaveCount(1);
  await expect(page.locator('spookify-layer dialog')).toBeVisible();
  await expect(page.locator('spookify-layer dialog')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('spookify-layer')).toHaveCount(1);
  await page.getByRole('button', { name: 'Quit', exact: true }).click();
  await expect(page.locator('spookify-layer')).toHaveCount(0);
  await expect(page.locator('[data-mode="pagefall"]')).toBeFocused();
});

test('repeat launch is idempotent, resize clears, and the mode can be relaunched', async ({ page }) => {
  await page.locator('[data-mode="haunt"]').click();
  await page.locator('[data-mode="haunt"]').click();
  await expect(page.locator('spookify-layer')).toHaveCount(1);
  await page.setViewportSize({ width: 1100, height: 760 });
  await expect(page.locator('spookify-layer')).toHaveCount(0);
  await page.locator('[data-mode="haunt"]').click();
  await page.getByRole('button', { name: 'Clear haunting', exact: true }).click();
  await expect(page.locator('spookify-layer')).toHaveCount(0);
});

test('reduced-motion mode mounts and clears without console errors', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.locator('[data-mode="haunt"]').click();
  await expect(page.locator('spookify-layer canvas')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('spookify-layer')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Pagefall reaches an outcome and replay starts one fresh game', async ({ page }) => {
  await page.clock.install();
  await page.locator('[data-mode="pagefall"]').click();
  await page.clock.runFor(16000);
  await expect(page.locator('spookify-layer .result')).toBeVisible();
  await expect(page.locator('spookify-layer .result h2')).toHaveText(/Escaped!|The fire caught you\./);
  await page.getByRole('button', { name: 'Play again', exact: true }).click();
  await expect(page.locator('spookify-layer')).toHaveCount(1);
  await expect(page.locator('spookify-layer .result')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('spookify-layer')).toHaveCount(0);
});
