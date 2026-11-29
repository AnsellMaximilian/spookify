// Development-only browser QA for the delivered catalogue, not the live extension.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ||= join(root, '../../../.cache/playwright');
const { chromium, firefox } = await import('@playwright/test');
const url = pathToFileURL(join(root, 'preview.html')).href;
const results = [];
const browsers = [
  { name: 'chrome', launch: () => chromium.launch({ channel: 'chrome' }) },
  { name: 'edge', launch: () => chromium.launch({ channel: 'msedge' }) },
  { name: 'firefox', launch: () => firefox.launch() },
];
for (const item of browsers) {
  let browser;
  try {
    browser = await item.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 960 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('requestfailed', req => errors.push(req.url() + ': ' + req.failure()?.errorText));
    await page.goto(url);
    await page.locator('.object img').last().waitFor();
    await page.evaluate(async () => Promise.all([...document.images].map(img => img.decode())));
    const desktop = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, images: [...document.images].map(i => ({ src: i.getAttribute('src'), width: i.naturalWidth, height: i.naturalHeight })), assetVariable: getComputedStyle(document.body).getPropertyValue('--mk-steel-aged').startsWith('url(') }));
    const missingImages = desktop.images.filter(i => !i.width || !i.height);
    if (missingImages.length || errors.length || desktop.scrollWidth > desktop.width || !desktop.assetVariable) throw new Error(JSON.stringify({ missingImages, errors, desktop }));
    await page.locator('#guides').click();
    if (await page.locator('#guides').getAttribute('aria-pressed') !== 'true') throw new Error('Tile guide control failed');
    await page.locator('#guides').click();
    await page.locator('#background').click();
    if (await page.locator('#background').getAttribute('aria-pressed') !== 'true') throw new Error('Backing control failed');
    await page.locator('#background').click();
    await page.locator('#scale').fill('128');
    if (await page.locator('.swatch').first().evaluate(e => e.style.getPropertyValue('--tile')) !== '128px 128px') throw new Error('Texture scale control failed');
    await page.locator('#scale').fill('192');
    if (item.name === 'edge') {
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: join(root, 'preview', 'catalogue.png'), fullPage: true });
      await page.locator('.composition').screenshot({ path: join(root, 'preview', 'component-study.png') });
      await page.locator('#repeat-proof').screenshot({ path: join(root, 'preview', 'repeat-proof.png') });
    }
    await page.setViewportSize({ width: 375, height: 900 });
    const mobile = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    if (mobile.scrollWidth > mobile.width) throw new Error('Mobile overflow: ' + JSON.stringify(mobile));
    if (item.name === 'edge') await page.screenshot({ path: join(root, 'preview', 'mobile.png'), fullPage: true });
    results.push({ browser: item.name, result: 'passed', desktop: { width: desktop.width, scrollWidth: desktop.scrollWidth, decodedImages: desktop.images.length, embeddedAssetTokens: desktop.assetVariable }, mobile, controls: 'tile boundaries, hardware backing, texture scale passed', errors });
  } catch (error) {
    results.push({ browser: item.name, result: 'failed or unavailable', error: error.message });
  } finally { await browser?.close(); }
}
await writeFile(join(root, 'preview', 'qa.json'), JSON.stringify({ scope: 'offline asset catalogue only; not the integrated live Devpost theme or extension', results }, null, 2) + '\n');
console.log(JSON.stringify(results, null, 2));
if (results.some(r => r.result !== 'passed')) process.exitCode = 1;
