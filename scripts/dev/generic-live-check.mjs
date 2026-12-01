// Development-only live check for the generic package (task 8.4). Not shipped, not part of npm run verify.
//   node scripts/dev/generic-live-check.mjs            run everything (about 5 minutes: it waits for real timers)
//   node scripts/dev/generic-live-check.mjs only=I6,I9b   run only the listed item ids
// It builds temporary copies of the project and loads each as a real unpacked extension in Playwright Chromium,
// then applies and clears the generic package through the real platform adapter (scripting.insertCSS and
// executeScript), the same code path the popup uses. Three variants are built:
//   real  - the shipped constants
//   fast  - only the spawn interval is shortened (400-600 ms); every other constant is the shipped one
//   mid   - only the spawn interval is shortened (fixed 3000 ms), so timer behaviour can be measured
// The report labels every item with the variant it ran in.
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildOutputs, projectRoot, requireNode, writeOutputs } from '../lib/project.mjs';
requireNode();
process.env.PLAYWRIGHT_BROWSERS_PATH ||= join(projectRoot, '.cache/playwright');
const { chromium } = await import('playwright');
const only = process.argv.find((arg) => arg.startsWith('only='))?.slice(5);

// ---- in-page inspection (runs in the page's main world; the Stage's shadow root is open) ----
const INFO = () => {
  const host = document.querySelector('spookify-layer');
  const layers = document.querySelectorAll('spookify-layer').length;
  if (!host) return { layers, none: true };
  const stage = host.shadowRoot.querySelector('.stage');
  const cobwebs = stage.querySelectorAll('[data-spookify-ornament^="cobweb-"]');
  const c = stage.querySelector('[data-spookify-ornament="creature"]');
  const d = stage.querySelector('[data-spookify-ornament="darkness"]');
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  let creature = null;
  if (c) {
    const shape = c.querySelector('[data-creature-shape]');
    creature = {
      side: ['top', 'bottom', 'left', 'right'].find((s) => c.style[s] === '0px'),
      opacity: c.style.opacity, transition: c.style.transition, transform: c.style.transform, z: c.style.zIndex,
      iris: c.querySelector('circle[r="4.2"]').getAttribute('fill'),
      body: shape.querySelector('g').getAttribute('fill'),
      pe: shape.style.pointerEvents, rect: rect(c), shapeRect: rect(shape), ariaHidden: c.getAttribute('aria-hidden'),
      tabindex: c.querySelector('[tabindex]') !== null || c.hasAttribute('tabindex'), text: c.textContent.trim(),
    };
  }
  let dark = null;
  if (d) {
    const [fill, cover] = d.children;
    dark = {
      bg: fill.style.background, clip: fill.style.clipPath, op: fill.style.opacity, trans: fill.style.transition,
      cover: cover.style.opacity, rect: rect(d), z: d.style.zIndex, ariaHidden: d.getAttribute('aria-hidden'), text: d.textContent.trim(),
      computedBg: getComputedStyle(fill).backgroundColor,
    };
  }
  const web = cobwebs[0];
  return {
    layers, cobwebs: cobwebs.length, creature, dark, count: stage.children.length,
    sway: web ? web.hasAttribute('data-sway') : null,
    swayName: web ? getComputedStyle(web.querySelector('svg')).animationName : null,
    stageDisplay: getComputedStyle(stage).display,
    viewport: { w: innerWidth, h: innerHeight },
  };
};
const snapshot = (page) => page.evaluate(() => ({
  html: document.documentElement.outerHTML,
  sheets: document.adoptedStyleSheets.length,
  accent: getComputedStyle(document.documentElement).accentColor,
  layers: document.querySelectorAll('spookify-layer').length,
  scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
}));
const info = (page) => page.evaluate(INFO);
const until = (page, cond, timeout = 25000) => page.waitForFunction(`(() => { const i = (${INFO})(); return !!((${cond})(i)); })()`, null, { timeout, polling: 50 });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ok = (condition, message) => { if (!condition) throw new Error(message); };
const green = (rgb) => Number(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(rgb)[2]);
const spy = (page) => page.evaluate(() => {
  window.__spy = { pointerdown: 0, click: 0, keys: [], types: {} };
  window.addEventListener('pointerdown', () => { window.__spy.pointerdown += 1; });
  window.addEventListener('click', () => { window.__spy.click += 1; });
  for (const type of ['pointerup', 'mousedown', 'mouseup', 'click', 'pointerdown', 'touchstart', 'touchend', 'contextmenu']) {
    window.addEventListener(type, () => { window.__spy.types[type] = (window.__spy.types[type] || 0) + 1; });
  }
  window.addEventListener('keydown', (e) => { window.__spy.keys.push({ key: e.key, prevented: e.defaultPrevented }); });
});
const spyState = (page) => page.evaluate(() => window.__spy);
// The recorder notes when the Stage and the first Creature appear, from inside the page.
const recorder = (page) => page.evaluate(() => {
  window.__rec = { layer: null, creature: null };
  new MutationObserver(() => {
    const host = document.querySelector('spookify-layer');
    if (host && window.__rec.layer === null) {
      window.__rec.layer = performance.now();
      new MutationObserver(() => {
        if (window.__rec.creature === null && host.shadowRoot.querySelector('[data-spookify-ornament="creature"]')) window.__rec.creature = performance.now();
      }).observe(host.shadowRoot, { subtree: true, childList: true });
    }
  }).observe(document.documentElement, { childList: true });
});

// ---- environments ----
const demoHtml = (await readFile(join(projectRoot, 'demo/index.html'), 'utf8')).replace(/<script[^>]*><\/script>/g, '');
const demoCss = await readFile(join(projectRoot, 'demo/demo.css'));
const server = createServer((request, response) => {
  if (request.url === '/demo.css') { response.writeHead(200, { 'Content-Type': 'text/css' }); response.end(demoCss); return; }
  response.writeHead(200, { 'Content-Type': 'text/html' });
  response.end(demoHtml);
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const base = 'http://127.0.0.1:' + server.address().port;

const roots = [];
async function makeEnv(variant) {
  const root = await mkdtemp(join(tmpdir(), 'spookify-live-' + variant + '-'));
  roots.push(root);
  for (const directory of ['src', 'targets', 'config']) await cp(join(projectRoot, directory), join(root, directory), { recursive: true });
  const creaturePath = join(root, 'src/generic/creature.js');
  let source = await readFile(creaturePath, 'utf8');
  const spawn = { fast: [400, 600], mid: [3000, 3000], real: [8000, 20000] }[variant];
  source = source.replace('const SPAWN_MIN_MS = 8000;', 'const SPAWN_MIN_MS = ' + spawn[0] + ';').replace('const SPAWN_MAX_MS = 20000;', 'const SPAWN_MAX_MS = ' + spawn[1] + ';');
  await writeFile(creaturePath, source);
  const manifestPath = join(root, 'src/manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  manifest.host_permissions = ['http://127.0.0.1/*', 'https://example.com/*'];
  manifest.background = { service_worker: 'platform/worker.js' };
  await writeFile(manifestPath, JSON.stringify(manifest));
  await writeFile(join(root, 'src/platform/worker.js'), '// temporary: exposes the extension id\n');
  const policyPath = join(root, 'config/permissions.json');
  const policy = JSON.parse(await readFile(policyPath, 'utf8'));
  const temporary = { reason: 'Temporary check only.', docs: ['https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns'] };
  policy.hosts = { 'http://127.0.0.1/*': temporary, 'https://example.com/*': temporary };
  await writeFile(policyPath, JSON.stringify(policy));
  await writeOutputs(root, await buildOutputs(root));
  const extensionPath = join(root, 'dist/chrome');
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', args: ['--disable-extensions-except=' + extensionPath, '--load-extension=' + extensionPath] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const popup = await context.newPage();
  await popup.goto('chrome-extension://' + worker.url().split('/')[2] + '/popup/index.html');
  const errors = [];
  const keys = new WeakMap();
  const watch = (page, label) => {
    page.on('pageerror', (error) => errors.push(label + ': ' + error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(label + ' console: ' + message.text()); });
  };
  const page = await context.newPage();
  watch(page, variant);
  async function run(target, action, id) {
    if (!keys.has(target)) keys.set(target, target.url());
    return popup.evaluate(async ({ key, action, id }) => {
      globalThis.realQuery ??= chrome.tabs.query.bind(chrome.tabs);
      globalThis.ids ??= new Map();
      if (!globalThis.ids.has(key)) globalThis.ids.set(key, (await globalThis.realQuery({ url: key }))[0].id);
      const tab = await chrome.tabs.get(globalThis.ids.get(key));
      chrome.tabs.query = async () => [{ id: tab.id, url: tab.url }];
      const catalog = await fetch('../catalog.json').then((response) => response.json());
      if (action === 'clear') await SpookifyPlatform.clear();
      else await SpookifyPlatform.apply(catalog.find((entry) => (id ? entry.id === id : entry.kind === 'generic')));
    }, { key: keys.get(target), action, id });
  }
  return { variant, context, popup, page, errors, run, watch, close: () => context.close() };
}

// ---- items ----
const results = [];
async function item(id, name, variant, how, fn) {
  if (only && !only.split(',').includes(id)) return;
  const started = Date.now();
  try {
    const detail = await fn();
    results.push({ id, name, status: 'CHECKED', variant, how, detail });
  } catch (error) {
    results.push({ id, name, status: 'FAILED', variant, how, detail: String(error.message ?? error).slice(0, 600) });
  }
  const last = results.at(-1);
  console.log(last.status.padEnd(8), id, name, '(' + Math.round((Date.now() - started) / 1000) + 's)', last.status === 'FAILED' ? '\n   ' + last.detail : '');
}
async function fresh(env, url = base + '/') {
  const { page } = env;
  await page.emulateMedia({ reducedMotion: 'no-preference', media: 'screen' });
  await page.goto(url);
  await spy(page);
  return page;
}
async function clickShape(page) {
  const r = (await info(page)).creature.shapeRect;
  const x = r.x + r.w / 2, y = r.y + r.h / 2;
  const hit = await page.evaluate(([px, py]) => {
    const el = document.querySelector('spookify-layer').shadowRoot.elementFromPoint(px, py);
    return Boolean(el && el.closest('[data-creature-shape]'));
  }, [x, y]);
  ok(hit, 'the point at the centre of the Creature shape does not hit the shape');
  await page.mouse.click(x, y);
}
const shown = (i) => i.creature && i.creature.pe === 'auto';
async function tapCentre(page, count, gap) {
  for (let n = 0; n < count; n += 1) {
    await page.mouse.click(640, 360);
    if (gap && n < count - 1) await sleep(gap);
  }
}
const noLayer = (i) => i.none === true;

const real = {};
try {
  // ======== fast variant ========
  const fast = await makeEnv('fast');
  const { page, run } = fast;
  const baseline = async () => { await fresh(fast); return snapshot(page); };

  await item('I1', 'Creature enters from each of four sides; tap before IGNORE_LIMIT retreats it; taps never reach the page', 'fast', 'Chromium, real extension apply via popup adapter, demo fixture', async () => {
    await fresh(fast);
    await run(page, 'apply');
    const sides = new Set();
    let firstChecked = false;
    for (let cycle = 0; cycle < 80 && sides.size < 4; cycle += 1) {
      await until(page, '(i) => i.creature && i.creature.pe === "auto"');
      const i = await info(page);
      sides.add(i.creature.side);
      if (!firstChecked) {
        firstChecked = true;
        const { creature: c, viewport: v } = i;
        ok(c.rect.w <= 0.3 * v.w * 1.0001 && c.rect.h <= 0.3 * v.h * 1.0001 + 1, 'creature larger than 30% per axis: ' + JSON.stringify(c.rect));
        ok(c.rect.w * c.rect.h <= 0.09 * v.w * v.h, 'creature area above 9%');
        ok(c.shapeRect.w >= 44 && c.shapeRect.h >= 44, 'touch target below 44px');
        ok(c.ariaHidden === 'true' && !c.tabindex && c.text === '', 'creature must be aria-hidden, no tabindex, no text');
        ok(i.cobwebs === 4, 'expected 4 cobwebs');
        ok(i.count <= 40, 'stage element cap');
        ok(i.swayName === 'spookify-cobweb-sway' && i.sway === true, 'cobweb sway should run with motion allowed, got ' + i.swayName);
        // a page control still works while the Creature is shown
        await page.click('button[type=submit]');
        ok((await spyState(page)).click >= 1, 'page control did not receive its click while the Creature was shown');
      }
      const before = await spyState(page);
      const t0 = Date.now();
      await clickShape(page);
      await until(page, '(i) => !i.creature', 4000);
      const after = await spyState(page);
      ok(JSON.stringify(after.types) === JSON.stringify(before.types), 'a Creature tap reached the page: ' + JSON.stringify({ before: before.types, after: after.types }));
      ok(Date.now() - t0 < 3000, 'retreat too slow');
      ok(i.creature.side && (await info(page)).dark === null, 'no Darkness after an early tap');
    }
    ok(sides.size === 4, 'sides seen: ' + [...sides]);
    // after the last retreat the cycle continues: a new Creature spawns
    await until(page, '(i) => i.creature', 5000);
    return 'sides seen ' + [...sides].sort().join(',') + '; edge-band size, 44px target, aria-hidden, sway running verified on first Creature; page click passed through; Creature taps not delivered to page';
  });

  await item('I2-I3', 'Escalation, Darkness start at IGNORE_LIMIT, clearing by 12 taps (page gets none)', 'fast', 'Chromium, real extension apply, demo fixture; real 8 s ignore limit', async () => {
    await fresh(fast);
    await run(page, 'apply');
    await until(page, '(i) => i.creature && i.creature.pe === "auto"');
    const t0 = Date.now();
    const samples = [];
    const takes = [800, 4000, 7200];
    for (const at of takes) {
      await sleep(Math.max(0, at - (Date.now() - t0)));
      const c = (await info(page)).creature;
      samples.push({ at: Date.now() - t0, iris: green(c.iris), body: green(c.body) });
    }
    ok(samples[0].iris < samples[1].iris && samples[1].iris < samples[2].iris, 'eye brightness did not rise: ' + JSON.stringify(samples));
    ok(samples[0].body > samples[1].body && samples[1].body > samples[2].body, 'body did not darken: ' + JSON.stringify(samples));
    await until(page, '(i) => i.dark', 4000);
    const started = Date.now() - t0;
    ok(started >= 7000 && started <= 9500, 'Darkness started at ' + started + ' ms after the Creature was clickable');
    await sleep(1200);
    const i = await info(page);
    ok(i.dark.z < i.creature.z, 'Creature must be above the Darkness');
    ok(i.dark.op === '0.97' && /rgb\(10,\s*10,\s*10\)/.test(i.dark.computedBg), 'Darkness colour/opacity: ' + i.dark.op + ' ' + i.dark.computedBg);
    ok(i.dark.rect.w >= i.viewport.w && i.dark.rect.h >= i.viewport.h, 'Darkness must cover the viewport');
    ok(i.dark.ariaHidden === 'true' && i.dark.text === '', 'Darkness aria-hidden, no text');
    ok(green(i.creature.body) <= 14, 'Creature body at its darkest under the Darkness: ' + i.creature.body);
    const before = await spyState(page);
    await tapCentre(page, 6, 100);
    await sleep(450);
    const mid = (await info(page)).dark;
    ok(/radial-gradient/.test(mid.bg), 'Clear_Progress not drawn after 6 taps: ' + mid.bg);
    await tapCentre(page, 6, 100);
    await until(page, '(i) => !i.dark && !i.creature', 5000);
    const after = await spyState(page);
    ok(JSON.stringify(after.types) === JSON.stringify(before.types), 'Clear_Taps reached the page: ' + JSON.stringify({ before: before.types, after: after.types }));
    ok((await info(page)).cobwebs === 4, 'cobwebs must stay after the clear');
    await until(page, '(i) => i.creature', 5000);
    return 'escalation samples ' + JSON.stringify(samples) + '; Darkness began ' + started + ' ms after the Creature became clickable; 12 taps cleared; new Creature spawned afterwards; page received 0 of the taps';
  });

  await item('I4', 'Relapse after the Tap_Gap, then a later clear', 'fast', 'Chromium, real extension apply, demo fixture', async () => {
    await fresh(fast);
    await run(page, 'apply');
    await until(page, '(i) => i.dark', 20000);
    await sleep(1000);
    await tapCentre(page, 5, 100);
    await sleep(450);
    ok(/radial-gradient/.test((await info(page)).dark.bg), 'no progress after 5 taps');
    // sample the cover layer while the gap passes
    const maxCover = await page.evaluate(async () => {
      const cover = () => document.querySelector('spookify-layer').shadowRoot.querySelector('[data-spookify-ornament="darkness"]').children[1].style.opacity;
      let max = 0;
      for (let n = 0; n < 40; n += 1) { max = Math.max(max, Number(cover())); await new Promise((r) => setTimeout(r, 40)); }
      return max;
    });
    ok(maxCover >= 0.95, 'Relapse cover never reached full extent (max ' + maxCover + ')');
    const solid = (await info(page)).dark;
    ok(!/radial-gradient/.test(solid.bg), 'Darkness not back to full extent after the Relapse: ' + solid.bg);
    await tapCentre(page, 12, 100);
    await until(page, '(i) => !i.dark && !i.creature', 5000);
    return 'after 5 taps and a 600 ms gap the cover reached opacity ' + maxCover + ', the hole closed, and a later 12-tap run cleared it';
  });

  await item('I5', 'Escape from entering, shown and darkening; page still receives Escape', 'fast', 'Chromium, real extension apply, demo fixture', async () => {
    await fresh(fast);
    await run(page, 'apply');
    await until(page, '(i) => i.creature', 5000);
    await page.keyboard.press('Escape');
    ok(!(await info(page)).creature, 'Escape during entering left the Creature');
    await until(page, '(i) => i.creature && i.creature.pe === "auto"', 5000);
    await sleep(500);
    await page.keyboard.press('Escape');
    ok(!(await info(page)).creature, 'Escape during shown left the Creature');
    await until(page, '(i) => i.dark', 20000);
    await sleep(500);
    await page.keyboard.press('Escape');
    const i = await info(page);
    ok(!i.dark && !i.creature && i.cobwebs === 4, 'Escape during Darkness: ' + JSON.stringify({ dark: !!i.dark, creature: !!i.creature, cobwebs: i.cobwebs }));
    const keys = (await spyState(page)).keys;
    ok(keys.length === 3 && keys.every((k) => k.key === 'Escape' && !k.prevented), 'page did not receive an unprevented Escape each time: ' + JSON.stringify(keys));
    await until(page, '(i) => i.creature', 5000);
    return 'Escape removed the Creature (entering, shown) and Creature plus Darkness (darkening); cobwebs stayed; window keydown listener saw all 3 events, none defaultPrevented; a new Creature spawned afterwards';
  });

  await item('I7', 'Popup/engine "Clear page" during Darkness leaves no residue', 'fast', 'Chromium, real extension apply and clear via popup adapter, demo fixture', async () => {
    const before = await baseline();
    await run(page, 'apply');
    await until(page, '(i) => i.dark', 20000);
    await sleep(500);
    await run(page, 'clear');
    const after = await snapshot(page);
    ok(after.layers === 0, 'layer remained');
    ok(after.html === before.html && after.sheets === before.sheets && after.accent === before.accent, 'DOM/computed style differ after clear (accent ' + before.accent + ' -> ' + after.accent + ')');
    await sleep(2500);
    ok((await snapshot(page)).html === before.html, 'something reappeared after clear (a timer survived)');
    return 'document HTML, adoptedStyleSheets and root accent-color identical to before apply, and still identical 2.5 s later (spawn interval is 0.5 s here, so a surviving timer would have shown)';
  });

  await item('I8', 'Clear mid-Appearance (entering and shown) leaves no residue', 'fast', 'Chromium, real extension apply and clear via popup adapter, demo fixture', async () => {
    const before = await baseline();
    await run(page, 'apply');
    await until(page, '(i) => i.creature', 5000);
    const entering = (await info(page)).creature.pe;
    await run(page, 'clear');
    let after = await snapshot(page);
    ok(after.html === before.html && after.layers === 0, 'residue after clear during entering (pe=' + entering + ')');
    await run(page, 'apply');
    await until(page, '(i) => i.creature && i.creature.pe === "auto"', 5000);
    await sleep(1500);
    await run(page, 'clear');
    after = await snapshot(page);
    ok(after.html === before.html && after.layers === 0 && after.accent === before.accent, 'residue after clear during shown');
    await sleep(2000);
    ok((await snapshot(page)).html === before.html, 'something reappeared');
    return 'cleared while the Creature element existed (entering, pointer-events ' + entering + ') and while shown; HTML identical, nothing reappeared after 2 s';
  });

  await item('I9', 'Reduced motion on: cobwebs, Creature, Darkness, 1500 ms tap gap', 'fast', 'Chromium with emulated prefers-reduced-motion: reduce, real extension apply, demo fixture', async () => {
    await fresh(fast);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await run(page, 'apply');
    await until(page, '(i) => i.creature && i.creature.pe === "auto"', 5000);
    let i = await info(page);
    ok(i.sway === false && i.swayName === 'none', 'cobwebs animate under reduced motion: ' + i.swayName);
    ok(/^opacity \d+ms/.test(i.creature.transition) && !/transform/.test(i.creature.transition), 'entry transition not opacity-only: ' + i.creature.transition);
    ok(Number(/(\d+)ms/.exec(i.creature.transition)[1]) >= 600, 'entry shorter than 600 ms');
    ok(i.creature.transform === 'none', 'entry moved the Creature: ' + i.creature.transform);
    const irises = new Set();
    for (let n = 0; n < 12; n += 1) { irises.add((await info(page)).creature?.iris); await sleep(650); }
    ok(irises.size <= 4, 'escalation not stepped: ' + irises.size + ' distinct eye colours');
    await until(page, '(i) => i.dark', 5000);
    await sleep(1000);
    i = await info(page);
    ok(i.dark.clip === '' && /opacity/.test(i.dark.trans) && !/clip-path/.test(i.dark.trans), 'Darkness moves under reduced motion: ' + JSON.stringify(i.dark));
    // 12 taps one second apart: only possible with the 1500 ms gap
    await tapCentre(page, 12, 1000);
    await until(page, '(i) => !i.dark && !i.creature', 5000);
    return 'cobwebs static (animation none); entry opacity-only ' + 'with no transform; ' + irises.size + ' distinct eye colours over 8 s (stepped); Darkness opacity-only; 12 taps at 1000 ms spacing cleared (needs the 1500 ms gap)';
  });

  await item('I9b', 'Reduced motion off: tap gap 600 ms (1000 ms spacing Relapses) and continuous motion; reduce toggled mid-Appearance affects only the next one', 'fast', 'Chromium, emulateMedia toggled live, real extension apply, demo fixture', async () => {
    await fresh(fast);
    await run(page, 'apply');
    await until(page, '(i) => i.creature && i.creature.pe === "auto"', 5000);
    let i = await info(page);
    ok(/transform/.test(i.creature.transition), 'motion-allowed entry should use transform: ' + i.creature.transition);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await sleep(300);
    i = await info(page);
    ok(/transform/.test(i.creature.transition), 'the Appearance in progress changed motion mode');
    ok(i.swayName === 'none', 'cobweb sway must stop at once when the preference changes (CSS guard): ' + i.swayName);
    await clickShape(page);
    await until(page, '(i) => !i.creature', 4000);
    await until(page, '(i) => i.creature && i.creature.pe === "auto"', 5000);
    i = await info(page);
    ok(!/transform/.test(i.creature.transition), 'next Appearance should be opacity-only: ' + i.creature.transition);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await clickShape(page);
    await until(page, '(i) => !i.creature', 4000);
    await until(page, '(i) => i.creature && i.creature.pe === "auto"', 5000);
    ok(/transform/.test((await info(page)).creature.transition), 'back to motion on the next Appearance');
    await until(page, '(i) => i.dark', 12000);
    await sleep(1000);
    ok((await info(page)).dark.clip.startsWith('circle'), 'motion Darkness should use clip-path');
    await tapCentre(page, 3, 1000);
    await sleep(1300);
    ok(!/radial-gradient/.test((await info(page)).dark.bg), 'with motion allowed a 1000 ms gap must Relapse');
    await run(page, 'clear');
    return 'live toggle: in-progress Appearance kept its motion mode, next ones followed the preference; 1000 ms tap spacing Relapsed with motion allowed (gap 600 ms)';
  });

  await item('I13', 'A full page load removes the package', 'fast', 'Chromium, real extension apply, then page.reload and navigation, demo fixture', async () => {
    const before = await baseline();
    await run(page, 'apply');
    await until(page, '(i) => i.cobwebs === 4', 3000);
    await page.reload();
    await sleep(2000);
    let after = await snapshot(page);
    ok(after.layers === 0 && after.html === before.html && after.accent === before.accent, 'package survived reload');
    await run(page, 'apply');
    await page.goto(base + '/other');
    await sleep(1500);
    ok((await snapshot(page)).layers === 0, 'package survived navigation to another URL');
    return 'after reload and after navigating to a new URL: no Stage, HTML identical to the plain page, accent-color reset';
  });

  await item('I14', 'Applying devto over generic, and generic over devto; clearing leaves no residue', 'fast', 'Chromium, real extension apply via popup adapter (devto is a shipped package), demo fixture', async () => {
    const before = await baseline();
    await run(page, 'apply');
    await until(page, '(i) => i.cobwebs === 4', 3000);
    await run(page, 'apply');
    ok((await info(page)).layers === 1, 'applying generic twice must keep one Stage');
    // devto names its own ornaments cobweb-* too, so identify the generic Stage by node identity instead
    await page.evaluate(() => { window.__generic = document.querySelector('spookify-layer'); });
    await run(page, 'apply', 'devto');
    let i = await info(page);
    ok(await page.evaluate(() => !window.__generic.isConnected && document.querySelector('spookify-layer') !== window.__generic), 'generic Stage remained after applying devto');
    ok(i.layers === 1 && !i.creature && !i.dark, 'unexpected generic Creature/Darkness after devto');
    await sleep(2500);
    i = await info(page);
    ok(i.layers === 1 && !i.creature && !i.dark, 'generic timer fired after devto replaced it');
    ok(await page.evaluate(() => !window.__generic.shadowRoot.querySelector('[data-spookify-ornament="creature"]')), 'old generic Stage gained a Creature after replacement');
    await run(page, 'apply');
    await until(page, '(i) => i.cobwebs === 4', 3000);
    const devtoToken = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--body-bg').trim());
    ok(devtoToken === '', 'devto tokens remained after generic replaced devto: ' + devtoToken);
    await until(page, '(i) => i.creature', 5000);
    await run(page, 'clear');
    const after = await snapshot(page);
    ok(after.html === before.html && after.layers === 0 && after.sheets === before.sheets && after.accent === before.accent, 'residue after clearing');
    return 'generic twice kept one Stage; devto over generic left 0 generic cobwebs and no Creature after 2 s; generic over devto removed devto tokens, cobwebs and Creature then ran; clear restored the page HTML exactly';
  });

  await item('I15', 'Print emulation hides the Stage and blocks a new Darkness', 'fast', 'Chromium page.emulateMedia({media:"print"}); not a real print preview', async () => {
    await fresh(fast);
    await run(page, 'apply');
    await until(page, '(i) => i.creature && i.creature.pe === "auto"', 5000);
    await page.emulateMedia({ media: 'print' });
    await sleep(200);
    ok((await info(page)).stageDisplay === 'none', 'Stage not hidden for print');
    // sample for 9 s, past the 8 s ignore limit: a Darkness must never appear (a new Creature after the Appearance ends is expected)
    const sawDark = await page.evaluate(async () => {
      let seen = false;
      for (let n = 0; n < 90; n += 1) {
        if (document.querySelector('spookify-layer').shadowRoot.querySelector('[data-spookify-ornament="darkness"]')) seen = true;
        await new Promise((r) => setTimeout(r, 100));
      }
      return seen;
    });
    ok(!sawDark, 'a Darkness started while printing');
    await page.emulateMedia({ media: 'screen' });
    await sleep(200);
    ok((await info(page)).stageDisplay !== 'none', 'Stage not restored after print');
    await run(page, 'clear');
    return 'with print media emulated the Stage computed display was none; the ignore limit passed without a Darkness (Appearance ended); Stage visible again on screen media';
  });

  await item('I16', 'Real page (https://example.com/): apply, Creature, clear', 'fast', 'Chromium, real extension apply, live https://example.com/ (host permission added to the temporary build only)', async () => {
    await fresh(fast, 'https://example.com/');
    const before = await snapshot(page);
    await run(page, 'apply');
    await until(page, '(i) => i.cobwebs === 4', 3000);
    await until(page, '(i) => i.creature && i.creature.pe === "auto"', 5000);
    await run(page, 'clear');
    const after = await snapshot(page);
    ok(after.html === before.html && after.layers === 0, 'residue on example.com');
    return 'cobwebs and a Creature appeared; clear restored the HTML exactly. Only example.com was used; no other live site was exercised here';
  });

  // Last in this env: the 60 s dismissal runs in real time.
  await item('I6', '60 s forced dismissal of the Darkness (real 60 s)', 'fast', 'Chromium, real extension apply, demo fixture, real DARKNESS_TIMEOUT_MS', async () => {
    await fresh(fast);
    await run(page, 'apply');
    await until(page, '(i) => i.dark', 20000);
    const t0 = Date.now();
    await sleep(55000);
    ok((await info(page)).dark, 'Darkness ended before 55 s');
    await until(page, '(i) => !i.dark && !i.creature', 10000);
    const elapsed = Date.now() - t0;
    ok(elapsed >= 59000 && elapsed <= 62500, 'dismissed after ' + elapsed + ' ms');
    ok((await info(page)).cobwebs === 4, 'cobwebs gone after dismissal');
    await until(page, '(i) => i.creature', 5000);
    return 'Darkness dismissed ' + elapsed + ' ms after it appeared with no taps; cobwebs stayed and a new Creature followed';
  });
  const fastErrors = fast.errors;
  await fast.close();

  // ======== mid variant ========
  const mid = await makeEnv('mid');
  const mp = mid.page;
  await item('I12', 'Same-document navigation keeps cobwebs and the spawn timer', 'mid', 'Chromium, real extension apply, demo fixture, spawn interval fixed at 3000 ms (shortened)', async () => {
    await fresh(mid);
    await recorder(mp);
    await mid.run(mp, 'apply');
    await until(mp, '(i) => i.cobwebs === 4', 3000);
    await mp.evaluate(() => { document.querySelector('spookify-layer').shadowRoot.querySelectorAll('[data-spookify-ornament^="cobweb-"]').forEach((el, n) => { el.__tag = n + 1; }); window.__host = document.querySelector('spookify-layer'); });
    await sleep(1200);
    await mp.evaluate(() => { history.pushState({}, '', '/pushed'); location.hash = '#next'; history.replaceState({}, '', '/replaced#x'); dispatchEvent(new PopStateEvent('popstate')); });
    await sleep(300);
    const same = await mp.evaluate(() => ({ host: window.__host === document.querySelector('spookify-layer'), tags: [...window.__host.shadowRoot.querySelectorAll('[data-spookify-ornament^="cobweb-"]')].map((e) => e.__tag) }));
    ok(same.host && same.tags.join() === '1,2,3,4', 'cobwebs replaced by navigation: ' + JSON.stringify(same));
    await until(mp, '(i) => i.creature', 6000);
    const rec = await mp.evaluate(() => window.__rec);
    const wait = rec.creature - rec.layer;
    ok(wait >= 2700 && wait <= 3600, 'Creature came ' + Math.round(wait) + ' ms after the Stage (expected about 3000; a restarted timer would be about 4500)');
    return 'same cobweb nodes after pushState/hash/replaceState/popstate; Creature appeared ' + Math.round(wait) + ' ms after the Stage with navigation at about 1500 ms (timer not restarted)';
  });

  // This environment never reports a tab as hidden (tab switching, minimising and a second window were all tried and
  // visibilityState stayed "visible"), so the hidden state is SIMULATED inside the extension's own isolated world: the
  // check evaluates in the content-script context through the DevTools protocol, overrides document.hidden and
  // document.visibilityState there and dispatches visibilitychange. The real engine code and real extension run.
  const hiddenWork = async () => {
    await fresh(mid);
    const cdp = await mid.context.newCDPSession(mp);
    const contexts = [];
    cdp.on('Runtime.executionContextCreated', ({ context }) => contexts.push(context));
    await cdp.send('Runtime.enable');
    await mid.run(mp, 'apply');
    await sleep(300);
    const isolated = contexts.filter((c) => c.auxData?.type === 'isolated' && !/playwright/i.test(c.name) && c.origin.startsWith('chrome-extension://')).at(-1);
    ok(isolated, 'no isolated-world context found: ' + JSON.stringify(contexts.map((c) => [c.name, c.origin, c.auxData?.type])));
    const setHidden = async (hidden) => {
      const result = await cdp.send('Runtime.evaluate', {
        contextId: isolated.id,
        expression: `Object.defineProperty(document, 'hidden', { configurable: true, get: () => ${hidden} });
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => ${hidden ? "'hidden'" : "'visible'"} });
          document.dispatchEvent(new Event('visibilitychange')); typeof __spookify + ':' + document.hidden`,
      });
      ok(!result.exceptionDetails && result.result.value === 'object:' + hidden, 'simulated visibility change failed: ' + JSON.stringify(result));
    };
    const other = { bringToFront: () => setHidden(true), close: async () => {} };
    mp.bringToFront = () => setHidden(false);
    return { other, visible: 'visible' };
  };
  await item('I11', 'Tab hidden pauses the spawn timer and the Ignore_Time clock; visible resumes with a new interval', 'mid', 'SIMULATED hidden state (isolated-world document.hidden override plus visibilitychange via CDP; no real hidden tab was obtainable), spawn interval fixed at 3000 ms (shortened); ignore limit real', async () => {
    const { other, visible } = await hiddenWork();
    ok(visible === 'visible', 'main tab not visible at start');
    await other.bringToFront();
    await sleep(300);
    // hidden state is simulated in the isolated world; the page's own main-world visibilityState is not changed
    await sleep(4500);
    ok(!(await info(mp)).creature, 'Creature appeared while hidden (waiting state should be paused)');
    await mp.bringToFront();
    await sleep(300);
    const tBack = Date.now();
    await until(mp, '(i) => i.creature', 6000);
    const afterBack = Date.now() - tBack;
    ok(afterBack >= 2200 && afterBack <= 3800, 'new Creature ' + afterBack + ' ms after returning (expected about 3000)');
    // now hide while a Creature is shown, for longer than the ignore limit
    await until(mp, '(i) => i.creature && i.creature.pe === "auto"', 5000);
    await sleep(700);
    await other.bringToFront();
    await sleep(9200);
    const hiddenInfo = await info(mp);
    ok(hiddenInfo.creature && !hiddenInfo.dark, 'Darkness started or the Creature vanished while hidden (clock should be paused)');
    await mp.bringToFront();
    await sleep(500);
    const resumed = await info(mp);
    ok(!resumed.dark && !resumed.creature, 'Appearance should end when the tab returns');
    await until(mp, '(i) => i.creature', 6000);
    await other.close();
    return 'hidden in waiting for 4.5 s: no Creature; visible again: Creature after ' + afterBack + ' ms. Hidden in shown for 9.2 s (longer than the 8 s ignore limit): Creature still present, no Darkness; on return the Appearance ended and a new one spawned';
  });
  const midErrors = mid.errors;
  await mid.close();

  // ======== real variant ========
  const realEnv = await makeEnv('real');
  await item('I17', 'Shipped spawn interval is 8 to 20 s and the first Creature uses it', 'real', 'Chromium, real extension apply, demo fixture, shipped constants', async () => {
    await fresh(realEnv);
    await recorder(realEnv.page);
    await realEnv.run(realEnv.page, 'apply');
    await until(realEnv.page, '(i) => i.creature', 24000);
    const rec = await realEnv.page.evaluate(() => window.__rec);
    const wait = rec.creature - rec.layer;
    ok(wait >= 7900 && wait <= 20300, 'first Creature after ' + Math.round(wait) + ' ms');
    await realEnv.run(realEnv.page, 'clear');
    return 'first Creature appeared ' + Math.round(wait) + ' ms after the Stage (one sample, range 8000 to 20000)';
  });
  real.errors = realEnv.errors;
  await realEnv.close();

  const allErrors = [...fastErrors, ...midErrors, ...real.errors];
  await item('E', 'No page errors or console errors during any item', 'all', 'pageerror and console error listeners on the main page of each variant', async () => {
    ok(allErrors.length === 0, allErrors.slice(0, 5).join(' | '));
    return 'none recorded';
  });
} finally {
  server.close();
  for (const root of roots) await rm(root, { recursive: true, force: true });
}
console.log('\n' + JSON.stringify(results, null, 1));
process.exitCode = results.some((r) => r.status === 'FAILED') ? 1 : 0;
