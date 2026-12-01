// Loads the built extension in Playwright's bundled Chromium and runs the real adapter against a real page.
//   npm run test:extension
// Proves what the fixture suite cannot: scripting.insertCSS / removeCSS with the USER origin, the injected engine,
// and the page's own CSP. Chrome and Edge branded builds cannot sideload extensions, and Firefox needs its own
// path (web-ext or Playwright's Firefox add-on install), so this covers Chromium only.
// It builds a temporary copy of the project with host access for 127.0.0.1 and a throwaway site package,
// because activeTab is granted by a real toolbar click that automation cannot perform.
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildOutputs, projectRoot, requireNode, writeOutputs } from './lib/project.mjs';
requireNode();
// Must be set before Playwright loads, which reads it once.
process.env.PLAYWRIGHT_BROWSERS_PATH ||= join(projectRoot, '.cache/playwright');
const { chromium } = await import('playwright').catch(() => { throw new Error('Install the development tooling with npm ci, then npm run browsers:install.'); });

const root = await mkdtemp(join(tmpdir(), 'spookify-ext-'));
let server;
let context;
try {
  for (const directory of ['src', 'targets', 'config']) await cp(join(projectRoot, directory), join(root, directory), { recursive: true });
  const site = join(root, 'src/sites/probe');
  await mkdir(site, { recursive: true });
  await writeFile(join(site, 'site.json'), JSON.stringify({
    name: 'Probe', description: 'Throwaway package for the injection check.', matches: ['http://127.0.0.1/*'], styles: ['theme.css'], styleOrigin: 'user',
    survey: { url: 'https://example.com/', date: '2026-01-01', state: 'check page' },
    anchors: [{ name: 'body', selector: 'body', tier: 'semantic', min: 1 }],
  }));
  await writeFile(join(site, 'NOTES.md'), '# Probe\n');
  await writeFile(join(site, 'theme.css'), 'body { background: rgb(1, 2, 3) !important; }\n:root { --probe: spooky !important; }\n');
  // Temporary extras: host access instead of activeTab, and a worker so the check can learn the extension id.
  const manifestPath = join(root, 'src/manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  // The hackathon package persists across page loads, which asks for optional host access in the shipped extension.
  // A prompt cannot be answered here, so the check grants the same patterns up front (and the fixture pattern its widened match needs).
  manifest.host_permissions = ['http://127.0.0.1/*', 'https://*.devpost.com/*'];
  manifest.optional_host_permissions = ['https://*.devpost.com/*', 'https://devpost.com/*', 'http://127.0.0.1/fixtures/devpost-hackathon/*'];
  manifest.background = { service_worker: 'platform/worker.js' };
  await writeFile(manifestPath, JSON.stringify(manifest));
  await writeFile(join(root, 'src/platform/worker.js'), '// temporary: exposes the extension id to the check\n');
  // The shipped devpost package, widened to the fixture URL on the loopback host (the real match is the home page of devpost.com).
  const devpostJson = join(root, 'src/sites/devpost/site.json');
  const devpost = JSON.parse(await readFile(devpostJson, 'utf8'));
  devpost.matches = [...devpost.matches, 'http://127.0.0.1/fixtures/devpost/*'];
  await writeFile(devpostJson, JSON.stringify(devpost));
  // The hackathon package, widened the same way (its real match is https://*.devpost.com/*).
  const hackathonJson = join(root, 'src/sites/devpost-hackathon/site.json');
  const hackathon = JSON.parse(await readFile(hackathonJson, 'utf8'));
  hackathon.matches = [...hackathon.matches, 'http://127.0.0.1/fixtures/devpost-hackathon/*'];
  await writeFile(hackathonJson, JSON.stringify(hackathon));
  const policyPath = join(root, 'config/permissions.json');
  const policy = JSON.parse(await readFile(policyPath, 'utf8'));
  const temporary = { reason: 'Temporary check only.', docs: ['https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns'] };
  policy.hosts = { 'http://127.0.0.1/*': temporary, 'https://*.devpost.com/*': temporary };
  policy.optionalHosts['http://127.0.0.1/fixtures/devpost-hackathon/*'] = temporary;
  await writeFile(policyPath, JSON.stringify(policy));
  await writeOutputs(root, await buildOutputs(root));

  // The page fights back: an !important rule, an inline !important style, and a restrictive CSP.
  const fixtureHtml = await readFile(join(projectRoot, 'src/sites/devpost/fixtures/home-feed-with-hackathons.html'), 'utf8');
  const hackathonHtml = await readFile(join(projectRoot, 'src/sites/devpost-hackathon/fixtures/overview-tab.html'), 'utf8');
  server = createServer((request, response) => {
    if (request.url.startsWith('/fixtures/devpost-hackathon/')) {
      // No CSP header either, like the live hackathon pages: data: images and data: fonts work.
      response.writeHead(200, { 'Content-Type': 'text/html' });
      response.end(hackathonHtml);
      return;
    }
    if (request.url.startsWith('/fixtures/devpost/')) {
      // Like the live page: no CSP header, so inline styles and data: images work.
      response.writeHead(200, { 'Content-Type': 'text/html' });
      response.end(fixtureHtml);
      return;
    }
    response.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy': "default-src 'self'; style-src 'unsafe-inline'" });
    response.end('<!doctype html><style>body{background:rgb(255,255,255) !important}:root{--probe:plain}</style><body style="background:rgb(250,250,250) !important"><h1>Hello</h1></body>');
  }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';

  const extensionPath = join(root, 'dist/chrome');
  context = await chromium.launchPersistentContext('', { channel: 'chromium', args: ['--disable-extensions-except=' + extensionPath, '--load-extension=' + extensionPath] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const extensionId = worker.url().split('/')[2];
  const page = await context.newPage();
  await page.goto(url);
  const look = () => page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.documentElement).getPropertyValue('--probe').trim()]);
  assert.deepEqual(await look(), ['rgb(250, 250, 250)', 'plain']);

  const popup = await context.newPage();
  await popup.goto('chrome-extension://' + extensionId + '/popup/index.html');
  // The popup normally asks for the active tab. Here the page tab is not "active" in the popup's window, so point the adapter at it.
  const run = (action) => popup.evaluate(async ({ pageUrl, action }) => {
    globalThis.realQuery ??= chrome.tabs.query.bind(chrome.tabs);
    const [tab] = await globalThis.realQuery({ url: pageUrl });
    chrome.tabs.query = async () => [{ id: tab.id, url: tab.url }];
    const catalog = await fetch('../catalog.json').then((response) => response.json());
    const theme = SpookifyResolve.resolveSite(catalog, tab.url);
    if (action === 'apply') await SpookifyPlatform.apply(theme);
    else if (action === 'clear') await SpookifyPlatform.clear();
    else if (action === 'devto') await SpookifyPlatform.apply(catalog.find((entry) => entry.id === 'devto'));
    else if (action === 'generic') await SpookifyPlatform.apply(catalog.find((entry) => entry.kind === 'generic'));
    return theme.id;
  }, { pageUrl: url, action });

  assert.equal(await run('apply'), 'probe');
  assert.deepEqual(await look(), ['rgb(1, 2, 3)', 'spooky'], 'USER-origin !important must beat page !important and inline !important');
  await run('clear');
  assert.deepEqual(await look(), ['rgb(250, 250, 250)', 'plain'], 'clear must remove exactly what was inserted');
  await run('apply');
  await run('generic');
  assert.deepEqual(await look(), ['rgb(250, 250, 250)', 'plain'], 'switching packages must remove the previous package styles');
  // The shipped generic package through the real adapter: Stage with four cobwebs, no page errors, and a clear that
  // restores the page HTML exactly (document, adopted sheets, no layer).
  const genericErrors = [];
  page.on('pageerror', (error) => genericErrors.push(error.message));
  await run('clear');
  const plain = await page.evaluate(() => document.documentElement.outerHTML);
  await run('generic');
  assert.equal(await page.locator('spookify-layer').count(), 1, 'generic must mount its stage');
  assert.equal(await page.evaluate(() => document.querySelector('spookify-layer').shadowRoot.querySelectorAll('[data-spookify-ornament^="cobweb-"]').length), 4, 'generic must draw four cobwebs');
  await run('generic');
  assert.equal(await page.locator('spookify-layer').count(), 1, 'applying generic twice must keep one stage');
  await run('clear');
  assert.equal(await page.locator('spookify-layer').count(), 0, 'clearing generic must remove its stage');
  assert.equal(await page.evaluate(() => document.documentElement.outerHTML), plain, 'clearing generic must leave the page HTML unchanged');
  assert.equal(await page.evaluate(() => document.adoptedStyleSheets.length), 0, 'clearing generic must leave no adopted sheets');
  assert.deepEqual(genericErrors, [], 'generic apply and clear must not raise page errors');
  // The shipped devto package: apply, confirm it restyles the page and mounts its stage, clear, confirm nothing is left.
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await run('devto');
  // The probe page's inline !important body background beats an author-origin package, so check a devto token instead.
  const token = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--body-bg').trim());
  assert.notEqual(await token(), '', 'devto must set its colour tokens');
  const devtoActive = await page.locator('spookify-layer').count();
  assert.equal(devtoActive, 1, 'devto script must mount its stage');
  await run('clear');
  assert.equal(await token(), '', 'clearing devto must remove its tokens');
  assert.deepEqual(await look(), ['rgb(250, 250, 250)', 'plain'], 'clearing devto must restore the page');
  assert.equal(await page.locator('spookify-layer').count(), 0, 'clearing devto must remove its stage');
  assert.deepEqual(errors, [], 'devto apply and clear must not raise page errors');
  // The shipped devpost package on its fixture: styles, the Stage button, and the page-level adopted sheet
  // assigned from the content-script (isolated) world, then a clean clear.
  const fixture = await context.newPage();
  const fixtureErrors = [];
  fixture.on('pageerror', (error) => fixtureErrors.push(error.message));
  await fixture.goto(url.replace(/\/$/, '') + '/fixtures/devpost/home-feed-with-hackathons.html');
  const fixtureUrl = fixture.url();
  const runOn = (action) => popup.evaluate(async ({ pageUrl, action }) => {
    globalThis.realQuery ??= chrome.tabs.query.bind(chrome.tabs);
    const [tab] = await globalThis.realQuery({ url: pageUrl });
    chrome.tabs.query = async () => [{ id: tab.id, url: tab.url }];
    const catalog = await fetch('../catalog.json').then((response) => response.json());
    if (action === 'apply') await SpookifyPlatform.apply(catalog.find((entry) => entry.id === 'devpost'));
    else await SpookifyPlatform.clear();
  }, { pageUrl: fixtureUrl, action });
  const kinds = () => fixture.locator('#hackathon-recommendations .hackathon-tile').evaluateAll((tiles) => tiles.map((tile) => getComputedStyle(tile).getPropertyValue('--devpost-demon-kind').trim()));
  await runOn('apply');
  const assigned = await kinds();
  assert.equal(assigned.length, 4);
  assert.ok(assigned.every((kind) => /^"(horned-widow|pale-hollow|wrapped-brute)"$/.test(kind)), 'devpost demons must be assigned from the isolated world: ' + JSON.stringify(assigned));
  assert.equal(await fixture.locator('spookify-layer .bestiary-button').count(), 1, 'devpost must mount the Bestiary button');
  await fixture.locator('spookify-layer .bestiary-button').click();
  assert.equal(await fixture.locator('spookify-layer [role="dialog"]').count(), 1, 'the bestiary dialog must open');
  await fixture.keyboard.press('Escape');
  assert.equal(await fixture.locator('spookify-layer [role="dialog"]').count(), 0, 'Escape must close the bestiary');
  await runOn('apply');
  assert.equal(await fixture.locator('spookify-layer').count(), 1, 'applying twice must keep one stage');
  await runOn('clear');
  assert.ok((await kinds()).every((kind) => kind === ''), 'clearing devpost must remove the demon sheet');
  assert.equal(await fixture.locator('spookify-layer').count(), 0, 'clearing devpost must remove its stage');
  assert.deepEqual(fixtureErrors, [], 'devpost apply and clear must not raise page errors');
  // The shipped hackathon package on its overview fixture: apply through the adapter, scramble font from a data: URL,
  // Symbols after an in-page tab change, replace, reduced motion, clear.
  const hack = await context.newPage();
  const hackErrors = [];
  hack.on('pageerror', (error) => hackErrors.push(error.message));
  await hack.goto(url.replace(/\/$/, '') + '/fixtures/devpost-hackathon/overview-tab.html');
  const hackUrl = hack.url();
  const hackPath = new URL(hackUrl).pathname;
  const hackRun = (action, id) => popup.evaluate(async ({ pageUrl, action, id }) => {
    globalThis.realQuery ??= chrome.tabs.query.bind(chrome.tabs);
    const [tab] = await globalThis.realQuery({ url: pageUrl });
    chrome.tabs.query = async () => [{ id: tab.id, url: tab.url }];
    const catalog = await fetch('../catalog.json').then((response) => response.json());
    if (action === 'apply') await SpookifyPlatform.apply(catalog.find((entry) => entry.id === id));
    else await SpookifyPlatform.clear();
  }, { pageUrl: hackUrl, action, id });
  const hackState = () => hack.evaluate(async () => ({
    layer: document.querySelectorAll('spookify-layer').length,
    sheets: document.adoptedStyleSheets.length,
    family: getComputedStyle(document.querySelector('#challenge-description p')).fontFamily,
    font: (await document.fonts.load('16px "Spookify Scramble"')).length,
    marked: [...document.querySelectorAll('#container p')].filter((p) => !['none', 'normal'].includes(getComputedStyle(p, '::before').content)).length,
    key: sessionStorage.getItem('spookify:devpost-hackathon:visit:v2') !== null,
  }));
  const nudge = () => hack.evaluate(() => document.querySelector('#container').append(document.createComment('tab change')));
  await hackRun('apply', 'devpost-hackathon');
  let hs = await hackState();
  assert.equal(hs.layer, 1, 'hackathon must mount its stage');
  assert.match(hs.family, /Spookify Scramble/, 'the scramble sheet must reach the page from the isolated world');
  assert.ok(hs.font > 0, 'the data: scramble font must load on a page without CSP');
  assert.equal(hs.marked, 0, 'a fixture path is not a Content_Tab, so no Symbols yet');
  await hack.evaluate(() => history.replaceState(null, '', '/'));
  await nudge();
  await hack.waitForFunction(() => [...document.querySelectorAll('#container p')].some((p) => !['none', 'normal'].includes(getComputedStyle(p, '::before').content)), null, { timeout: 2000 });
  await hack.evaluate((path) => history.replaceState(null, '', path), hackPath);
  await nudge();
  await hack.waitForFunction(() => ![...document.querySelectorAll('#container p')].some((p) => !['none', 'normal'].includes(getComputedStyle(p, '::before').content)), null, { timeout: 2000 });
  await hack.locator('spookify-layer .bestiary-button').click();
  assert.equal(await hack.locator('spookify-layer [role="dialog"]').count(), 1, 'the hackathon bestiary dialog must open');
  await hack.keyboard.press('Escape');
  await hackRun('apply', 'devpost-hackathon');
  assert.equal((await hackState()).layer, 1, 'applying twice must keep one stage');
  await hackRun('apply', 'devto');
  hs = await hackState();
  assert.equal(hs.sheets, 0, 'replacing the package must drop the hackathon sheets');
  assert.doesNotMatch(hs.family, /Spookify Scramble/, 'replacing must remove the scramble font rule');
  await hackRun('clear');
  hs = await hackState();
  assert.deepEqual([hs.layer, hs.sheets, hs.marked], [0, 0, 0], 'clearing must remove the stage and all sheets');
  assert.doesNotMatch(hs.family, /Spookify Scramble/);
  assert.equal(hs.key, true, 'the Visit key survives a popup clear (recorded gap)');
  // Persistence: a full page load brings the theme back by itself (registered content scripts), and "Clear page"
  // unregisters them and reloads the page so the registered CSS goes too.
  const themed = () => hack.evaluate(() => ({
    layer: document.querySelectorAll('spookify-layer').length,
    token: getComputedStyle(document.body).getPropertyValue('--dp-ink-0').trim(),
  }));
  await hackRun('apply', 'devpost-hackathon');
  await hack.goto(hackUrl);
  await hack.waitForSelector('spookify-layer', { state: 'attached', timeout: 5000 });
  assert.deepEqual(await themed(), { layer: 1, token: '#070b09' }, 'a full page load must bring the theme back');
  await Promise.all([hack.waitForEvent('load'), hackRun('clear')]);
  assert.deepEqual(await themed(), { layer: 0, token: '' }, 'Clear page must reload the page without the registered CSS');
  await hack.goto(hackUrl);
  await hack.waitForTimeout(800);
  assert.deepEqual(await themed(), { layer: 0, token: '' }, 'after Clear page a later page load must stay plain');
  await hackRun('apply', 'devpost-hackathon');
  await hackRun('apply', 'devto');
  await hack.goto(hackUrl);
  await hack.waitForTimeout(800);
  assert.equal((await themed()).layer, 0, 'applying another package must unregister the persisted one');
  await hack.emulateMedia({ reducedMotion: 'reduce' });
  await hackRun('apply', 'devpost-hackathon');
  await hack.locator('spookify-layer .bestiary-button').click();
  assert.match(await hack.locator('spookify-layer .bestiary-backdrop').getAttribute('class'), /is-reduced/, 'reduced motion must reach the isolated-world package');
  await hackRun('clear');
  assert.deepEqual(hackErrors, [], 'hackathon apply, replace and clear must not raise page errors');
  assert.equal(await page.evaluate(() => globalThis.__spookify), undefined, 'the engine must stay in the isolated world');
  console.log('Extension check passed in Playwright Chromium (insertCSS/removeCSS, USER origin, CSP page, switching, isolation, generic apply and clear with residue and page-error detection, devpost fixture: demon sheet assigned from the isolated world, bestiary, clear; devpost-hackathon fixture: persistence across a full page load and Clear page, scramble data: font, Symbols on tab change, replace, reduced motion, clear).');
} finally {
  await context?.close();
  server?.close();
  await rm(root, { recursive: true, force: true });
}
