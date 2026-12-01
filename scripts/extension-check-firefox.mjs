// Loads the built Firefox extension (dist/firefox) into an installed Firefox over WebDriver BiDi and runs the
// real adapter (platform/extension.js) against local pages.
//   npm run test:extension:firefox
// Covers what Playwright cannot in Firefox: a temporary add-on install, scripting.insertCSS/executeScript into a
// content-script realm (Xray wrappers), and, for the devpost package, whether a CSSStyleSheet constructed in that
// realm can be pushed into the page's document.adoptedStyleSheets. It also checks whether CSS generated content
// with an empty alt text ("text" / "") reaches the accessibility tree, using BiDi's accessibility locator.
//
// BiDi may not navigate to moz-extension:// pages, and activeTab needs a real toolbar click, so a temporary copy
// of the project gets host access for 127.0.0.1 and a temporary background script that long-polls this script's
// local server for commands and runs SpookifyPlatform.apply/clear. Nothing of this reaches dist/ of the project.
// Firefox binary: FIREFOX_BIN, else the default install path. No dependencies: Node's built-in WebSocket.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildOutputs, projectRoot, requireNode, writeOutputs } from './lib/project.mjs';
requireNode();

const candidates = [process.env.FIREFOX_BIN, 'C:/Program Files/Mozilla Firefox/firefox.exe', '/Applications/Firefox.app/Contents/MacOS/firefox', '/usr/bin/firefox'].filter(Boolean);
const firefoxBin = candidates.find((path) => existsSync(path));
if (!firefoxBin) {
  console.error('No Firefox found. Set FIREFOX_BIN to a Firefox 140+ executable.');
  process.exit(1);
}

const DRIVER = `// temporary: test driver for scripts/extension-check-firefox.mjs
(async () => {
  const base = __BASE__;
  const realQuery = browser.tabs.query.bind(browser.tabs);
  // permissions.request needs a real user action and a prompt, which automation cannot give. The origins are already
  // granted by the temporary host permission, so the grant is simulated; the registration calls that follow are real.
  browser.permissions.request = async () => true;
  for (;;) {
    let command;
    try { command = await fetch(base + '/__command').then((response) => response.json()); } catch { await new Promise((r) => setTimeout(r, 200)); continue; }
    if (command.done) return;
    let result;
    try {
      // Firefox match patterns carry no port, so filter the URL here (readable through the host permission).
      const tab = (await realQuery({})).find((item) => item.url === command.url);
      if (!tab) throw new Error('no tab for ' + command.url);
      browser.tabs.query = async () => [{ id: tab.id, url: tab.url }];
      const catalog = await fetch('catalog.json').then((response) => response.json());
      if (command.action === 'apply') await SpookifyPlatform.apply(catalog.find((entry) => entry.id === command.id || (command.id === 'generic' && entry.kind === 'generic')));
      else if (command.action === 'fallback') await browser.scripting.executeScript({ target: { tabId: tab.id }, files: ['platform/ff-fallback-probe.js'] });
      else if (command.action === 'fallback-hackathon') await browser.scripting.executeScript({ target: { tabId: tab.id }, files: ['platform/ff-hackathon-fallback-probe.js'] });
      else if (command.action === 'fallback-hackathon-remove') await browser.scripting.executeScript({ target: { tabId: tab.id }, func: () => { globalThis.ffHackathonFallbackProbe.remove(); } });
      else if (command.action === 'fallback-remove') await browser.scripting.executeScript({ target: { tabId: tab.id }, func: () => { globalThis.ffFallbackProbe.remove(); } });
      else await SpookifyPlatform.clear();
      result = { ok: true };
    } catch (error) {
      result = { ok: false, message: String((error && error.message) || error) };
    }
    await fetch(base + '/__result', { method: 'POST', body: JSON.stringify(result) });
  }
})();
`;

const PROBE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>a11y probe</title>
<style>
#control-plain::after { content: "leakprobe"; }
#control-alt::after { content: "leakprobe" / ""; }
</style></head>
<body id="body-home" class="controller-home"><section id="container">
<div id="homepage-header" role="heading" aria-level="2">bannerword</div>
<div id="hackathon-recommendations"><div class="hackathon-grid-layout"><div class="hackathon-grid-tile"><div class="hackathon-tile"><a class="tile-anchor" href="#c">tileword</a></div></div></div></div>
<p><a id="control-plain" href="#p">plainword</a> <a id="control-alt" href="#a">altword</a></p>
</section></body></html>`;

const root = await mkdtemp(join(tmpdir(), 'spookify-ffext-'));
const profile = join(root, 'profile');
let server;
let firefox;
let socket;
try {
  // Local server: the devpost feed fixture (no CSP, like the live page), the accessibility probe page (uses the
  // devpost route class so theme.css applies; fixture-only roles give the probes a name from content), and the
  // command channel for the background driver.
  const feed = await readFile(join(projectRoot, 'src/sites/devpost/fixtures/home-feed-with-hackathons.html'), 'utf8');
  const hackathonPage = await readFile(join(projectRoot, 'src/sites/devpost-hackathon/fixtures/overview-tab.html'), 'utf8');
  const commands = [];
  let waitingDriver = null;
  let waitingResult = null;
  server = createServer((request, response) => {
    if (request.url === '/__command') {
      const reply = (command) => response.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }).end(JSON.stringify(command));
      if (commands.length) reply(commands.shift()); else waitingDriver = reply;
      return;
    }
    if (request.url === '/__result') {
      let body = '';
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => {
        response.writeHead(204, { 'Access-Control-Allow-Origin': '*' }).end();
        waitingResult?.(JSON.parse(body));
        waitingResult = null;
      });
      return;
    }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(request.url.startsWith('/probe') ? PROBE : request.url.startsWith('/fixtures/devpost-hackathon/') ? hackathonPage : feed);
  }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const run = (url, action, id) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('driver timed out on ' + action + ' ' + (id ?? ''))), 20000);
    waitingResult = (result) => { clearTimeout(timer); if (result.ok) resolve(); else reject(new Error(action + ' failed: ' + result.message)); };
    const command = { url, action, id };
    if (waitingDriver) { const reply = waitingDriver; waitingDriver = null; reply(command); } else commands.push(command);
  });

  for (const directory of ['src', 'targets', 'config']) await cp(join(projectRoot, directory), join(root, directory), { recursive: true });
  const manifestPath = join(root, 'src/manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  manifest.host_permissions = ['http://127.0.0.1/*'];
  manifest.optional_host_permissions = ['https://*.devpost.com/*', 'https://devpost.com/*', 'http://127.0.0.1/fixtures/devpost-hackathon/*'];
  manifest.background = { scripts: ['platform/extension.js', 'platform/ff-driver.js'] };
  await writeFile(manifestPath, JSON.stringify(manifest));
  await writeFile(join(root, 'src/platform/ff-driver.js'), DRIVER.replace('__BASE__', JSON.stringify(origin)));
  // The shipped coffin-assignment.js source, run as a content script with its page-realm fallback forced, so the
  // Firefox-before-153 path is exercised in a real content-script realm of this (newer) Firefox.
  const assignmentSource = await readFile(join(projectRoot, 'src/sites/devpost/coffin-assignment.js'), 'utf8');
  await writeFile(join(root, 'src/platform/ff-fallback-probe.js'), '// temporary: fallback probe for scripts/extension-check-firefox.mjs\n(() => {\n'
    + 'const DEMON_IMAGES = [{ kind: "horned-widow", src: "data:image/png;base64,AA==" }, { kind: "pale-hollow", src: "data:image/png;base64,AA==" }, { kind: "wrapped-brute", src: "data:image/png;base64,AA==" }];\n'
    + assignmentSource
    + '\nconst css = buildAssignmentCss(DEMON_IMAGES, pickRegionKinds(Math.random, DEMON_IMAGES.length, ASSIGNMENT_REGIONS.length));\n'
    + 'globalThis.ffFallbackProbe = adoptInPageRealm(css);\n})();\n');
  // The shipped symbols.js, run as a content script with its page-realm fallback forced (Firefox before 153).
  const symbolsSource = await readFile(join(projectRoot, 'src/sites/devpost-hackathon/symbols.js'), 'utf8');
  await writeFile(join(root, 'src/platform/ff-hackathon-fallback-probe.js'), '// temporary: hackathon fallback probe for scripts/extension-check-firefox.mjs\n(() => {\n'
    + symbolsSource
    + '\nglobalThis.ffHackathonFallbackProbe = adoptInPageRealm(buildSymbolCss([{ path: "#container #challenge-description p", symbolKind: 0, confirmed: false }]));\n})();\n');
  const policyPath = join(root, 'config/permissions.json');
  const policy = JSON.parse(await readFile(policyPath, 'utf8'));
  policy.hosts = { 'http://127.0.0.1/*': { reason: 'Temporary check only.', docs: ['https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/host_permissions'] } };
  policy.optionalHosts['http://127.0.0.1/fixtures/devpost-hackathon/*'] = { reason: 'Temporary check only.', docs: ['https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/optional_host_permissions'] };
  await writeFile(policyPath, JSON.stringify(policy));
  // The devpost package widened to the loopback fixture URL (its real match is the devpost.com home page).
  const devpostJson = join(root, 'src/sites/devpost/site.json');
  const devpost = JSON.parse(await readFile(devpostJson, 'utf8'));
  devpost.matches = [...devpost.matches, 'http://127.0.0.1/fixtures/devpost/*', 'http://127.0.0.1/probe'];
  await writeFile(devpostJson, JSON.stringify(devpost));
  // The hackathon package widened to the loopback fixture URL (its real match is https://*.devpost.com/*).
  const hackathonJson = join(root, 'src/sites/devpost-hackathon/site.json');
  const hackathon = JSON.parse(await readFile(hackathonJson, 'utf8'));
  hackathon.matches = [...hackathon.matches, 'http://127.0.0.1/fixtures/devpost-hackathon/*'];
  await writeFile(hackathonJson, JSON.stringify(hackathon));
  await writeOutputs(root, await buildOutputs(root));

  await mkdir(profile, { recursive: true });
  await writeFile(join(profile, 'user.js'), [
    'user_pref("extensions.originControls.grantByDefault", true);',
    'user_pref("extensions.background.idle.enabled", false);',
    'user_pref("browser.shell.checkDefaultBrowser", false);',
    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
    'user_pref("ui.prefersReducedMotion", 0);',
  ].join('\n'));
  const port = 9300 + Math.floor(Math.random() * 400);
  firefox = spawn(firefoxBin, ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', String(port), '--width', '1280', '--height', '900', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  firefox.stderr.on('data', (chunk) => { stderr += chunk; });
  await new Promise((resolve, reject) => {
    const started = Date.now();
    (function wait() {
      if (/WebDriver BiDi listening/.test(stderr)) resolve();
      else if (Date.now() - started > 30000) reject(new Error('Firefox did not start BiDi:\n' + stderr));
      else setTimeout(wait, 100);
    })();
  });

  socket = new WebSocket('ws://127.0.0.1:' + port + '/session');
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('BiDi connection failed')); });
  let nextId = 0;
  const pending = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id === undefined || !pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.type === 'error') reject(new Error(message.error + ': ' + message.message));
    else resolve(message.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });

  const session = await send('session.new', { capabilities: {} });
  const browserVersion = session.capabilities.browserVersion;
  const newTab = async (url) => {
    const { context } = await send('browsingContext.create', { type: 'tab' });
    await send('browsingContext.setViewport', { context, viewport: { width: 1280, height: 900 } });
    await send('browsingContext.navigate', { context, url, wait: 'complete' });
    return context;
  };
  const feedUrl = origin + '/fixtures/devpost/home-feed-with-hackathons.html';
  const probeUrl = origin + '/probe';
  const feedTab = await newTab(feedUrl);
  const probeTab = await newTab(probeUrl);
  await send('webExtension.install', { extensionData: { type: 'path', path: join(root, 'dist/firefox') } });

  const evaluate = async (context, body) => {
    const reply = await send('script.evaluate', { target: { context }, expression: 'JSON.stringify((() => { ' + body + ' })())', awaitPromise: false, resultOwnership: 'none' });
    if (reply.type === 'exception') throw new Error('Evaluation failed: ' + reply.exceptionDetails.text);
    return JSON.parse(reply.result.value);
  };

  // 1. devpost on the feed fixture through the real Firefox adapter.
  await run(feedUrl, 'apply', 'devpost');
  const applied = await evaluate(feedTab, `
    const tiles = [...document.querySelectorAll('#hackathon-recommendations .hackathon-tile')];
    const layer = document.querySelector('spookify-layer');
    return {
      kinds: tiles.map((tile) => getComputedStyle(tile).getPropertyValue('--devpost-demon-kind').trim()),
      image: getComputedStyle(tiles[0]).getPropertyValue('--devpost-demon-image').trim().slice(0, 20),
      sheets: document.adoptedStyleSheets.length,
      lid: getComputedStyle(tiles[0], '::before').content,
      layer: Boolean(layer), button: Boolean(layer && layer.shadowRoot && layer.shadowRoot.querySelector('.bestiary-button')),
      tileAttributes: tiles.some((tile) => tile.hasAttribute('style')),
    };`);
  console.log('Firefox ' + browserVersion + ' devpost apply:', JSON.stringify(applied));
  assert.equal(applied.lid, '""', 'theme.css must be inserted (lid pseudo-element present)');
  assert.ok(applied.layer && applied.button, 'devpost must mount its stage and Bestiary button');
  assert.equal(applied.tileAttributes, false, 'nothing may be written onto page cards');
  const demonsShown = applied.kinds.length === 4 && applied.kinds.every((kind) => /^"(horned-widow|pale-hollow|wrapped-brute)"$/.test(kind));
  assert.ok(demonsShown, 'content-script CSSStyleSheet in document.adoptedStyleSheets must reach page cards in Firefox: ' + JSON.stringify(applied.kinds));
  assert.match(applied.image, /^url\("data:image\/png/);
  // Bestiary: open, Escape (real BiDi key input) closes and returns focus.
  await evaluate(feedTab, `document.querySelector('spookify-layer').shadowRoot.querySelector('.bestiary-button').click(); return true;`);
  assert.equal(await evaluate(feedTab, `return document.querySelector('spookify-layer').shadowRoot.querySelectorAll('[role="dialog"]').length;`), 1, 'the bestiary dialog must open');
  await send('input.performActions', { context: feedTab, actions: [{ type: 'key', id: 'kb', actions: [{ type: 'keyDown', value: '\uE00C' }, { type: 'keyUp', value: '\uE00C' }] }] });
  const closed = await evaluate(feedTab, `const root = document.querySelector('spookify-layer').shadowRoot; return [root.querySelectorAll('[role="dialog"]').length, root.activeElement && root.activeElement.className];`);
  assert.deepEqual(closed, [0, 'bestiary-button'], 'Escape must close the bestiary and return focus to the button');
  await run(feedUrl, 'apply', 'devpost');
  assert.equal(await evaluate(feedTab, `return document.querySelectorAll('spookify-layer').length;`), 1, 'applying twice must keep one stage');
  await run(feedUrl, 'clear');
  const cleared = await evaluate(feedTab, `const tile = document.querySelector('.hackathon-tile'); return { sheets: document.adoptedStyleSheets.length, layer: document.querySelectorAll('spookify-layer').length, kind: getComputedStyle(tile).getPropertyValue('--devpost-demon-kind'), lid: getComputedStyle(tile, '::before').content };`);
  assert.deepEqual(cleared, { sheets: 0, layer: 0, kind: '', lid: 'none' }, 'clearing must restore the page');
  await run(feedUrl, 'apply', 'devpost');
  await run(feedUrl, 'apply', 'generic');
  // Generic mounts its own stage (four cobwebs); devpost's sheets and Bestiary button must be gone.
  assert.deepEqual(await evaluate(feedTab, `const layers = document.querySelectorAll('spookify-layer'); const root = layers[0] && layers[0].shadowRoot; return [document.adoptedStyleSheets.length, layers.length, root ? root.querySelectorAll('.bestiary-button').length : -1, root ? root.querySelectorAll('[data-spookify-ornament^="cobweb-"]').length : -1];`), [0, 1, 0, 4], 'switching to generic must remove devpost and leave only the generic stage');
  await run(feedUrl, 'clear');

  // 1b. The Firefox-before-153 fallback (page-realm sheet via wrappedJSObject), forced in a real content script.
  await run(feedUrl, 'fallback');
  const viaFallback = await evaluate(feedTab, `return { sheets: document.adoptedStyleSheets.length, kinds: [...document.querySelectorAll('#hackathon-recommendations .hackathon-tile')].map((tile) => getComputedStyle(tile).getPropertyValue('--devpost-demon-kind').trim()) };`);
  console.log('Firefox ' + browserVersion + ' page-realm fallback:', JSON.stringify(viaFallback));
  assert.equal(viaFallback.sheets, 1);
  assert.ok(viaFallback.kinds.length === 4 && viaFallback.kinds.every((kind) => /^"(horned-widow|pale-hollow|wrapped-brute)"$/.test(kind)), 'fallback sheet must reach page cards');
  await run(feedUrl, 'fallback-remove');
  assert.equal(await evaluate(feedTab, `return document.adoptedStyleSheets.length;`), 0, 'fallback remove must restore the page');

  // 1c. The hackathon package through the real Firefox adapter: scramble data: font, Symbols after an in-page tab
  // change, tab bar, replace, clear, and the forced page-realm fallback of symbols.js.
  const hackUrl = origin + '/fixtures/devpost-hackathon/overview-tab.html';
  const hackTab = await newTab(hackUrl);
  const hackProbe = `const marked = [...document.querySelectorAll('#container p')].filter((p) => !['none', 'normal'].includes(getComputedStyle(p, '::before').content)).length;
    return { layer: document.querySelectorAll('spookify-layer').length, sheets: document.adoptedStyleSheets.length, family: getComputedStyle(document.querySelector('#challenge-description p')).fontFamily, marked, key: sessionStorage.getItem('spookify:devpost-hackathon:visit:v2') !== null, fonts: [...document.fonts].filter((face) => face.family.includes('Spookify Scramble')).map((face) => face.status) };`;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 700));
  await run(hackUrl, 'apply', 'devpost-hackathon');
  let hack = await evaluate(hackTab, hackProbe);
  console.log('Firefox ' + browserVersion + ' devpost-hackathon apply:', JSON.stringify(hack));
  assert.equal(hack.layer, 1, 'hackathon must mount its stage');
  assert.match(hack.family, /Spookify Scramble/, 'the scramble sheet must reach the page from the content script');
  assert.ok(hack.fonts.length > 0, 'the scramble @font-face must be registered with the page');
  assert.equal(hack.marked, 0, 'a fixture path is not a Content_Tab, so no Symbols yet');
  await evaluate(hackTab, `history.replaceState(null, '', '/'); document.querySelector('#container').append(document.createComment('tab change')); return true;`);
  await settle();
  hack = await evaluate(hackTab, hackProbe);
  assert.ok(hack.marked > 0, 'Symbols must appear within a second of an in-page tab change: ' + JSON.stringify(hack));
  await evaluate(hackTab, `history.replaceState(null, '', '/fixtures/devpost-hackathon/overview-tab.html'); document.querySelector('#container').append(document.createComment('tab change')); return true;`);
  await settle();
  assert.equal((await evaluate(hackTab, hackProbe)).marked, 0, 'Symbols must go when the tab is not a Content_Tab');
  await evaluate(hackTab, `document.querySelector('spookify-layer').shadowRoot.querySelector('.bestiary-button').click(); return true;`);
  assert.equal(await evaluate(hackTab, `return document.querySelector('spookify-layer').shadowRoot.querySelectorAll('[role="dialog"]').length;`), 1, 'the hackathon bestiary dialog must open');
  await send('input.performActions', { context: hackTab, actions: [{ type: 'key', id: 'kb', actions: [{ type: 'keyDown', value: '\uE00C' }, { type: 'keyUp', value: '\uE00C' }] }] });
  assert.equal(await evaluate(hackTab, `return document.querySelector('spookify-layer').shadowRoot.querySelectorAll('[role="dialog"]').length;`), 0, 'Escape must close the hackathon bestiary');
  await run(hackUrl, 'apply', 'devpost-hackathon');
  assert.equal((await evaluate(hackTab, hackProbe)).layer, 1, 'applying twice must keep one stage');
  await run(hackUrl, 'apply', 'generic');
  hack = await evaluate(hackTab, hackProbe);
  assert.deepEqual([hack.layer, hack.sheets], [1, 0], 'switching to generic must replace the hackathon stage with the generic stage and remove its sheets');
  assert.doesNotMatch(hack.family, /Spookify Scramble/, 'replacing must remove the scramble font rule');
  await run(hackUrl, 'apply', 'devpost-hackathon');
  await run(hackUrl, 'clear');
  hack = await evaluate(hackTab, hackProbe);
  assert.deepEqual([hack.layer, hack.sheets, hack.marked], [0, 0, 0], 'clearing must restore the page');
  assert.doesNotMatch(hack.family, /Spookify Scramble/);
  assert.equal(hack.key, true, 'the Visit key survives a popup clear (recorded gap)');
  // Persistence: a full page load brings the theme back (registered content scripts); "Clear page" unregisters them
  // and reloads the page; later loads stay plain.
  const reload = async () => { await send('browsingContext.navigate', { context: hackTab, url: hackUrl, wait: 'complete' }); await settle(); await settle(); };
  await run(hackUrl, 'apply', 'devpost-hackathon');
  await reload();
  hack = await evaluate(hackTab, hackProbe);
  console.log('Firefox ' + browserVersion + ' devpost-hackathon after a full page load:', JSON.stringify(hack));
  assert.equal(hack.layer, 1, 'a full page load must bring the hackathon theme back');
  assert.match(hack.family, /Spookify Scramble/);
  assert.equal(await evaluate(hackTab, `return getComputedStyle(document.body).getPropertyValue('--dp-ink-0').trim();`), '#070b09', 'the registered CSS must be applied');
  await run(hackUrl, 'clear');
  await settle(); await settle();
  assert.equal(await evaluate(hackTab, `return getComputedStyle(document.body).getPropertyValue('--dp-ink-0').trim() + '|' + document.querySelectorAll('spookify-layer').length;`), '|0', 'Clear page must reload the page without the registered CSS');
  await reload();
  assert.equal((await evaluate(hackTab, hackProbe)).layer, 0, 'after Clear page a later page load must stay plain');
  await run(hackUrl, 'fallback-hackathon');
  const hackFallback = await evaluate(hackTab, `return { sheets: document.adoptedStyleSheets.length, content: getComputedStyle(document.querySelector('#challenge-description p'), '::before').content.slice(0, 12) };`);
  console.log('Firefox ' + browserVersion + ' devpost-hackathon page-realm fallback:', JSON.stringify(hackFallback));
  assert.equal(hackFallback.sheets, 1);
  assert.notEqual(hackFallback.content, 'none', 'fallback Symbol sheet must reach page paragraphs');
  await run(hackUrl, 'fallback-hackathon-remove');
  assert.equal(await evaluate(hackTab, `return document.adoptedStyleSheets.length;`), 0, 'fallback remove must restore the page');

  // 2. Accessibility tree: generated content with and without an alt text, then the shipped devpost rules.
  await run(probeUrl, 'apply', 'devpost');
  const painted = await evaluate(probeTab, `return [getComputedStyle(document.querySelector('#homepage-header'), '::after').content, getComputedStyle(document.querySelector('.tile-anchor'), '::before').content];`);
  assert.match(painted[0], /Some cases should stay closed\./, 'banner phrase must be painted at 1280 px');
  assert.match(painted[1], /CASE NO\./, 'case tag must be painted');
  const named = async (name) => (await send('browsingContext.locateNodes', { context: probeTab, locator: { type: 'accessibility', value: { name } } })).nodes.length;
  const a11y = {
    controlPlainLeaks: await named('plainwordleakprobe') + await named('plainword leakprobe'),
    controlPlainClean: await named('plainword'),
    controlAltClean: await named('altword'),
    bannerClean: await named('bannerword'),
    tileClean: await named('tileword'),
  };
  console.log('Firefox ' + browserVersion + ' accessible names:', JSON.stringify(a11y));
  assert.ok(a11y.controlPlainLeaks > 0 && a11y.controlPlainClean === 0, 'control: generated text without alt text must be exposed, or this check proves nothing');
  assert.equal(a11y.controlAltClean, 1, 'control: alt text "" must hide generated text');
  assert.equal(a11y.bannerClean, 1, 'banner phrase must not reach the accessibility tree (heading name must be its own text)');
  assert.equal(a11y.tileClean, 1, 'case tag must not reach the card link name');
  await run(probeUrl, 'clear');
  commands.push({ done: true });
  if (waitingDriver) { const reply = waitingDriver; waitingDriver = null; reply(commands.shift()); }
  console.log('Firefox extension check passed in Firefox ' + browserVersion + ' (temporary add-on, real adapter, devpost demons via adoptedStyleSheets from the content script, bestiary, clear, switching, devpost-hackathon scramble font, Symbols on tab change, replace, persistence across a full page load, clear and forced fallback, generated-content accessibility).');
} finally {
  try { socket?.close(); } catch { /* closing */ }
  firefox?.kill();
  server?.closeAllConnections?.();
  server?.close();
  await new Promise((resolve) => setTimeout(resolve, 1000));
  await rm(root, { recursive: true, force: true }).catch(() => {});
}
