// Live-site check for the devpost package: loads the BUILT dist/chrome extension in Playwright Chromium and applies it to
// the real https://devpost.com/ through the real adapter. Needs network, and Cloudflare may challenge the load.
//   node scripts/live-check-devpost.mjs [desktop|narrow ...]
// Not part of npm run verify (it depends on a third-party site). Prints one JSON report per width and writes screenshots to
// the OS temp folder. Nothing from the page is saved except selector counts and computed values.
// Like extension-check.mjs it builds a temporary copy of the project with host access (activeTab needs a real toolbar click).
import { cp, mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildOutputs, projectRoot, requireNode, writeOutputs } from './lib/project.mjs';
requireNode();
process.env.PLAYWRIGHT_BROWSERS_PATH ||= join(projectRoot, '.cache/playwright');
const { chromium } = await import('playwright');

const widths = { desktop: { width: 1280, height: 900 }, narrow: { width: 375, height: 812 } };
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(widths);
const shots = await mkdtemp(join(tmpdir(), 'devpost-live-'));
const root = await mkdtemp(join(tmpdir(), 'spookify-live-'));
const site = JSON.parse(await readFile(join(projectRoot, 'src/sites/devpost/site.json'), 'utf8'));

for (const directory of ['src', 'targets', 'config']) await cp(join(projectRoot, directory), join(root, directory), { recursive: true });
const manifestPath = join(root, 'src/manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
manifest.host_permissions = ['https://devpost.com/*'];
manifest.background = { service_worker: 'platform/worker.js' };
await writeFile(manifestPath, JSON.stringify(manifest));
await writeFile(join(root, 'src/platform/worker.js'), '// temporary: exposes the extension id to the check\n');
const policyPath = join(root, 'config/permissions.json');
const policy = JSON.parse(await readFile(policyPath, 'utf8'));
policy.hosts = { 'https://devpost.com/*': { reason: 'Temporary live check only.', docs: ['https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns'] } };
await writeFile(policyPath, JSON.stringify(policy));
await writeOutputs(root, await buildOutputs(root));
const extensionPath = join(root, 'dist/chrome');

async function runWidth(name) {
  const size = widths[name];
  const report = { name, size, notes: [] };
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', headless: process.env.HEADED !== '1', viewport: size, args: ['--disable-extensions-except=' + extensionPath, '--load-extension=' + extensionPath] });
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const extensionId = worker.url().split('/')[2];
    const page = await context.newPage();
    const errors = [];
    const messages = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) messages.push(message.type() + ': ' + message.text().slice(0, 200)); });
    const response = await page.goto('https://devpost.com/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    report.status = response?.status();
    report.title = await page.title();
    report.url = page.url();
    if (/just a moment/i.test(report.title) || report.status === 403 || report.status === 503) {
      report.blocked = true;
      await page.waitForTimeout(8000);
      report.titleAfterWait = await page.title();
      if (/just a moment/i.test(report.titleAfterWait)) return report;
      report.blocked = false;
    }
    await page.waitForSelector('body.controller-home .hackathon-tile', { timeout: 30000 }).catch(() => report.notes.push('cards did not mount within 30 s'));
    await page.waitForTimeout(1500);
    report.beaconBefore = await page.evaluate(() => { const frame = document.querySelector('.BeaconFabButtonFrame'); if (!frame) return null; const rect = frame.getBoundingClientRect(); return { x: rect.x, y: rect.y, w: rect.width, h: rect.height, right: innerWidth - rect.right, bottom: innerHeight - rect.bottom, position: getComputedStyle(frame).position }; });
    if (!report.beaconBefore) {
      await page.waitForSelector('.BeaconFabButtonFrame', { timeout: 20000 }).catch(() => report.notes.push('Beacon frame did not appear within 20 s'));
    }

    // 1. Anchors, before the theme (the page as the survey saw it).
    report.anchors = await page.evaluate((anchors) => anchors.map((anchor) => {
      let count = -1;
      try { count = document.querySelectorAll(anchor.selector).length; } catch (error) { return { name: anchor.name, error: String(error) }; }
      return { name: anchor.name, selector: anchor.selector, tier: anchor.tier, min: anchor.min, count, ok: count >= anchor.min };
    }), site.anchors);
    report.anchorFailures = report.anchors.filter((anchor) => !anchor.ok);
    report.anchorCountsSummary = { total: report.anchors.length, failed: report.anchorFailures.length };

    const snapshot = () => page.evaluate(() => {
      const pick = (selector, props, pseudo) => { const element = document.querySelector(selector); if (!element) return null; const style = getComputedStyle(element, pseudo); return Object.fromEntries(props.map((prop) => [prop, style.getPropertyValue(prop)])); };
      return {
        tiles: [...document.querySelectorAll('.hackathon-tile')].map((tile) => tile.outerHTML.length),
        tileBg: pick('.hackathon-tile', ['background-color', 'background-image', 'border-top-width', 'padding-top']),
        hero: pick('#homepage-header', ['background-color', 'background-image', 'height']),
        heroAfter: pick('#homepage-header', ['content', 'display'], '::after'),
        body: pick('body', ['background-color', 'color', 'font-family']),
        html: pick('html', ['background-color', 'color-scheme']),
        search: pick('#homepage-search-form [data-search-field-wrapper]', ['background-color']),
        sheets: document.adoptedStyleSheets.length,
        styleNodes: document.querySelectorAll('style').length,
        layers: document.querySelectorAll('spookify-layer').length,
        scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth,
        bodyChildren: document.body.children.length,
      };
    });
    report.before = await snapshot();
    await page.screenshot({ path: join(shots, name + '-before.png'), fullPage: false });

    // 2. Apply the BUILT extension through the real adapter.
    const popup = await context.newPage();
    await popup.goto('chrome-extension://' + extensionId + '/popup/index.html');
    const run = (action) => popup.evaluate(async ({ pageUrl, action }) => {
      globalThis.realQuery ??= chrome.tabs.query.bind(chrome.tabs);
      const [tab] = await globalThis.realQuery({ url: pageUrl });
      chrome.tabs.query = async () => [{ id: tab.id, url: tab.url }];
      const catalog = await fetch('../catalog.json').then((response) => response.json());
      const resolved = SpookifyResolve.resolveSite(catalog, tab.url);
      if (action === 'apply') await SpookifyPlatform.apply(resolved);
      else if (action === 'clear') await SpookifyPlatform.clear();
      else if (action === 'generic') await SpookifyPlatform.apply(catalog.find((entry) => entry.kind === 'generic'));
      else if (action === 'devto') await SpookifyPlatform.apply(catalog.find((entry) => entry.id === 'devto'));
      return resolved.id;
    }, { pageUrl: 'https://devpost.com/*', action });
    await page.bringToFront();
    report.resolvedId = await run('apply');
    await page.waitForTimeout(1500);
    report.after = await snapshot();
    await page.screenshot({ path: join(shots, name + '-after.png'), fullPage: false });
    await page.screenshot({ path: join(shots, name + '-after-full.png'), fullPage: true });

    // 3. Demon assignment and case numbers.
    report.kinds = await page.locator('.hackathon-tile').evaluateAll((tiles) => tiles.map((tile) => getComputedStyle(tile).getPropertyValue('--devpost-demon-kind').trim()));
    report.caseCounter = await page.evaluate(() => {
      const container = getComputedStyle(document.querySelector('#container'));
      const tiles = [...document.querySelectorAll('.hackathon-tile')];
      return { reset: container.counterReset, increments: [...new Set(tiles.map((tile) => getComputedStyle(tile).counterIncrement))], tagContent: getComputedStyle(tiles[0].querySelector('a.tile-anchor'), '::before').content, tagDisplay: getComputedStyle(tiles[0].querySelector('a.tile-anchor'), '::before').display };
    });
    report.attributesOnCards = await page.evaluate(() => [...document.querySelectorAll('.hackathon-tile')].some((tile) => tile.hasAttribute('style') || [...tile.classList].some((c) => /devpost|spookify/i.test(c))));

    // 4. Lid on hover and on focus. The lid is the tile's ::after.
    const lid = (index) => page.evaluate((i) => getComputedStyle(document.querySelectorAll('.hackathon-tile')[i], '::after').transform, index);
    const tile = page.locator('.hackathon-tile').first();
    await tile.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(800);
    const rest = await lid(0);
    await tile.hover();
    await page.waitForTimeout(900);
    const hovered = await lid(0);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(900);
    const afterOut = await lid(0);
    await page.locator('.hackathon-tile a.tile-anchor').nth(1).focus();
    await page.waitForTimeout(900);
    report.lid = { rest, hovered, afterOut, focusedSecond: await lid(1), firstWhileSecondFocused: await lid(0) };
    await page.evaluate(() => document.activeElement?.blur());
    report.focusRing = await page.evaluate(() => { const link = document.querySelector('.hackathon-tile a.tile-anchor'); link.focus({ focusVisible: true }); const style = getComputedStyle(link); return { outlineStyle: style.outlineStyle, outlineColor: style.outlineColor, outlineWidth: style.outlineWidth, matchesFocusVisible: link.matches(':focus-visible') }; });
    await tile.hover();
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(shots, name + '-hover.png') });
    await page.mouse.move(0, 0);

    // 5. Search form: focus, typing, button.
    const input = page.locator('#homepage-search-form input#search');
    await input.scrollIntoViewIfNeeded();
    await input.focus();
    await input.fill('ghost');
    report.search = await page.evaluate(() => { const form = document.querySelector('#homepage-search-form'); const field = form.querySelector('input#search'); const button = form.querySelector('button'); const wrapper = form.querySelector('[data-search-field-wrapper]'); const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }; return { value: field.value, focused: document.activeElement === field, action: form.getAttribute('action'), input: rect(field), button: rect(button), buttonDisabled: button.disabled, wrapperBg: getComputedStyle(wrapper).backgroundColor, wrapperBoxShadow: getComputedStyle(wrapper).boxShadow.slice(0, 80), placeholderColor: getComputedStyle(field, '::placeholder').color }; });
    await page.screenshot({ path: join(shots, name + '-search.png') });
    await input.fill('');

    // 6. Banner.
    report.banner = await page.evaluate(() => { const hero = document.querySelector('#homepage-header'); const after = getComputedStyle(hero, '::after'); const rectOf = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right) }; }; return { content: after.content, display: after.display, hero: rectOf(hero), mission: rectOf(document.querySelector('#mission-statement')), buttons: [...hero.querySelectorAll('a.button')].map(rectOf), trusted: rectOf(document.querySelector('#trusted-by')), adBanner: !!document.querySelector('.homepage-ad-top-banner') }; });
    await page.evaluate(() => document.querySelector('#homepage-header').scrollIntoView());
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(shots, name + '-banner.png') });

    // 7. Bestiary placement above the real Beacon button, then the modal.
    await page.evaluate(() => scrollTo(0, 0));
    const button = page.locator('spookify-layer .bestiary-button');
    report.bestiaryButtons = await button.count();
    report.placement = await page.evaluate(() => {
      const frame = document.querySelector('.BeaconFabButtonFrame');
      const host = document.querySelector('spookify-layer');
      const stageButton = host?.shadowRoot?.querySelector('.bestiary-button');
      const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(innerWidth - r.right), bottom: Math.round(innerHeight - r.bottom) }; };
      const b = rect(stageButton); const f = rect(frame);
      return { beacon: f, button: b, gapAboveBeacon: b && f ? f.y - (b.y + b.h) : null, rightEdgeDelta: b && f ? b.right - f.right : null, beaconTag: frame ? { position: getComputedStyle(frame).position, z: getComputedStyle(frame).zIndex } : null };
    });
    await page.screenshot({ path: join(shots, name + '-bestiary-button.png') });
    await button.click();
    await page.waitForTimeout(1000);
    report.modal = { dialogs: await page.locator('spookify-layer [role="dialog"]').count(), expanded: await button.getAttribute('aria-expanded') };
    report.modal.focusInside = await page.evaluate(() => { const root = document.querySelector('spookify-layer').shadowRoot; return !!root.activeElement && !!root.querySelector('[role="dialog"]')?.contains(root.activeElement); });
    let leaked = 0;
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press(i % 2 ? 'Shift+Tab' : 'Tab');
      leaked += await page.evaluate(() => { const root = document.querySelector('spookify-layer').shadowRoot; return root.querySelector('[role="dialog"]')?.contains(root.activeElement) ? 0 : 1; });
    }
    report.modal.focusLeaks = leaked;
    await page.screenshot({ path: join(shots, name + '-modal.png') });
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    report.modal.dialogBackgroundOverflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    report.modal.afterEscape = { dialogs: await page.locator('spookify-layer [role="dialog"]').count(), expanded: await button.getAttribute('aria-expanded'), focusOnButton: await page.evaluate(() => document.querySelector('spookify-layer').shadowRoot.activeElement?.classList.contains('bestiary-button') ?? false) };
    await button.click();
    await page.waitForTimeout(600);
    // Backdrop click: click in the top-left corner of the viewport (outside the book).
    await page.mouse.click(2, 2);
    await page.waitForTimeout(400);
    report.modal.afterBackdrop = await page.locator('spookify-layer [role="dialog"]').count();

    // 8. Page still works: links, a link's href untouched, a theme-table link, the stage is non-interactive elsewhere.
    report.pageStillWorks = await page.evaluate(() => { const link = document.querySelector('.hackathon-tile a.tile-anchor'); link.scrollIntoView({ block: 'center' }); const r = link.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, Math.max(0, r.y + r.height / 2)); return { linkHref: !!link.getAttribute('href'), hitIsInsideLink: link.contains(hit) || hit === link, hitTag: hit?.tagName ?? null }; });

    // 9. Replacement by another package, then re-apply, then clear.
    await run('devto');
    await page.waitForTimeout(800);
    report.afterDevto = await page.evaluate(() => ({ sheets: document.adoptedStyleSheets.length, devpostKinds: [...document.querySelectorAll('.hackathon-tile')].filter((t) => getComputedStyle(t).getPropertyValue('--devpost-demon-kind').trim()).length, layers: document.querySelectorAll('spookify-layer').length, bestiary: !!document.querySelector('spookify-layer')?.shadowRoot?.querySelector('.bestiary-button'), tileTagContent: getComputedStyle(document.querySelector('.hackathon-tile a.tile-anchor'), '::before').content }));
    await run('generic');
    await page.waitForTimeout(800);
    report.afterGeneric = await page.evaluate(() => ({ sheets: document.adoptedStyleSheets.length, devpostKinds: [...document.querySelectorAll('.hackathon-tile')].filter((t) => getComputedStyle(t).getPropertyValue('--devpost-demon-kind').trim()).length, layers: document.querySelectorAll('spookify-layer').length, bestiary: !!document.querySelector('spookify-layer')?.shadowRoot?.querySelector('.bestiary-button') }));
    await run('apply');
    await page.waitForTimeout(1200);
    report.reapplied = await page.evaluate(() => ({ layers: document.querySelectorAll('spookify-layer').length, kinds: [...document.querySelectorAll('.hackathon-tile')].filter((t) => getComputedStyle(t).getPropertyValue('--devpost-demon-kind').trim()).length }));
    await run('clear');
    await page.waitForTimeout(800);
    report.cleared = await snapshot();
    report.clearedKinds = await page.locator('.hackathon-tile').evaluateAll((tiles) => tiles.filter((t) => getComputedStyle(t).getPropertyValue('--devpost-demon-kind').trim()).length);
    await page.screenshot({ path: join(shots, name + '-cleared.png') });
    report.clearedMatchesBefore = JSON.stringify({ ...report.before, sheets: 0 }) === JSON.stringify({ ...report.cleared, sheets: 0 });
    report.pageErrors = errors;
    report.consoleMessages = [...new Set(messages)].slice(0, 15);
  } finally {
    await context.close();
  }
  return report;
}

try {
  for (const name of wanted) {
    let report;
    try { report = await runWidth(name); } catch (error) { report = { name, crashed: String(error?.stack ?? error).slice(0, 1500) }; }
    console.log('=== ' + name + ' ===');
    console.log(JSON.stringify(report, (key, value) => (key === 'anchors' ? value.filter((anchor) => !anchor.ok || key === '').length ? value : `all ${value.length} ok` : value), 2));
  }
  console.log('Screenshots: ' + shots);
} finally {
  await rm(root, { recursive: true, force: true });
}
