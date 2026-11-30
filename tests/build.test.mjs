import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { buildOutputs, loadThemes, mergeManifest, projectRoot, validatePermissions, verifyOutputs, writeOutputs } from '../scripts/lib/project.mjs';
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'spookify-test-'));
  t.after(async () => {
    if (!resolve(root).startsWith(resolve(tmpdir()) + sep + 'spookify-test-')) throw new Error('Unsafe test cleanup path');
    await rm(root, { recursive: true, force: true });
  });
  for (const directory of ['src', 'targets', 'config']) await cp(join(projectRoot, directory), join(root, directory), { recursive: true });
  return root;
}
const validSite = () => ({
  name: 'Example', description: 'A test site', matches: ['https://example.com/*'], styles: ['theme.css'],
  survey: { url: 'https://example.com/', date: '2026-01-02', state: 'logged out' },
  anchors: [{ name: 'root', selector: 'html', tier: 'semantic', min: 1 }],
});
async function addSite(root, id, descriptor = validSite(), files = {}) {
  const directory = join(root, 'src/sites', id);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, 'site.json'), JSON.stringify(descriptor));
  const all = { 'theme.css': 'html { color: red; }', 'NOTES.md': '# Example', ...files };
  for (const [name, text] of Object.entries(all)) {
    await mkdir(join(directory, name, '..'), { recursive: true });
    await writeFile(join(directory, name), text);
  }
}
test('the repository builds the generic, devpost and devto packages for every browser', async () => {
  const outputs = await buildOutputs();
  for (const target of ['chrome', 'edge', 'firefox']) {
    const catalog = JSON.parse(outputs.get('dist/' + target + '/catalog.json'));
    assert.deepEqual(catalog.map((entry) => entry.id), ['generic', 'devpost', 'devpost-hackathon', 'devpost-pages', 'devto']);
    assert.ok(outputs.has('dist/' + target + '/themes/generic/theme.css'));
    assert.ok(outputs.has('dist/' + target + '/core/resolve.js'));
    assert.deepEqual(outputs.get('dist/' + target + '/spookify.js'), outputs.get('dist/chrome/spookify.js'));
  }
  const chrome = JSON.parse(outputs.get('dist/chrome/manifest.json'));
  const firefox = JSON.parse(outputs.get('dist/firefox/manifest.json'));
  assert.deepEqual(chrome, JSON.parse(outputs.get('dist/edge/manifest.json')));
  assert.equal(firefox.minimum_chrome_version, undefined);
  assert.equal(firefox.browser_specific_settings.gecko.strict_min_version, '140.0');
});
test('a new site package is discovered with its styles, script and anchors, without changing the build', async (t) => {
  const root = await fixture(t);
  const descriptor = { ...validSite(), scripts: ['ornaments/draw.js', 'index.js'], excludeMatches: ['https://example.com/admin/*'] };
  await addSite(root, 'example', descriptor, { 'ornaments/draw.js': 'function draw() {}', 'index.js': 'function startSite() { draw(); }', 'fixtures/skeleton.html': '<html></html>' });
  const outputs = await buildOutputs(root);
  for (const target of ['chrome', 'edge', 'firefox']) {
    const catalog = JSON.parse(outputs.get('dist/' + target + '/catalog.json'));
    const site = catalog.find((entry) => entry.id === 'example');
    assert.deepEqual(site.styles, ['themes/example/theme.css']);
    assert.equal(site.script, true);
    assert.equal(site.kind, 'site');
    assert.equal(site.anchors[0].tier, 'semantic');
    assert.equal(outputs.get('dist/' + target + '/themes/example/theme.css').toString(), 'html { color: red; }');
    assert.match(outputs.get('dist/' + target + '/spookify.js').toString(), /function draw\(\)/);
    assert.equal(outputs.has('dist/' + target + '/themes/example/fixtures/skeleton.html'), false);
  }
});
test('site packages must record their survey, anchors and notes', async (t) => {
  const cases = [
    [/survey\.url/, (d) => { d.survey.url = 'http://example.com/'; }],
    [/YYYY-MM-DD/, (d) => { d.survey.date = 'yesterday'; }],
    [/nonempty state/, (d) => { d.survey.state = ' '; }],
    [/anchors must list/, (d) => { d.anchors = []; }],
    [/tier must be one of/, (d) => { d.anchors[0].tier = 'hopeful'; }],
    [/integer min/, (d) => { d.anchors[0].min = -1; }],
    [/fragile anchor.*needs a note/, (d) => { d.anchors = [{ name: 'x', selector: '.a-1x2y', tier: 'fragile', min: 1 }]; }],
    [/duplicate anchor/, (d) => { d.anchors.push({ ...d.anchors[0] }); }],
    [/Invalid match pattern/, (d) => { d.matches = ['example.com']; }],
    [/must name hosts/, (d) => { d.matches = ['<all_urls>']; }],
    [/at least one style or script/, (d) => { d.styles = []; }],
  ];
  for (const [pattern, edit] of cases) {
    const root = await fixture(t);
    const descriptor = validSite();
    edit(descriptor);
    await addSite(root, 'example', descriptor);
    await assert.rejects(loadThemes(root), pattern, String(pattern));
  }
  const root = await fixture(t);
  await addSite(root, 'example');
  await rm(join(root, 'src/sites/example/NOTES.md'));
  await assert.rejects(loadThemes(root), /add NOTES\.md/);
});
test('package files are limited to declared CSS and JavaScript, offline and without extension URLs', async (t) => {
  const cases = [
    [/not declared in site\.json/, { 'extra.css': 'a{}' }],
    [/not declared in site\.json/, { 'ghost.png': 'x' }],
    [/must not use @import/, { 'theme.css': '@import "other.css";' }],
    [/remote or extension URLs/, { 'theme.css': 'a { background: url(https://cdn.example/x.png); }' }],
    [/remote or extension URLs/, { 'theme.css': 'a { background: url("//cdn.example/x.png"); }' }],
    [/remote or extension URLs/, { 'theme.css': 'a { background: url(chrome-extension://abc/x.png); }' }],
  ];
  for (const [pattern, files] of cases) {
    const root = await fixture(t);
    await addSite(root, 'example', validSite(), files);
    await assert.rejects(loadThemes(root), pattern, String(pattern));
  }
  const root = await fixture(t);
  await addSite(root, 'example', validSite(), { 'theme.css': 'a { background: url("data:image/svg+xml,%3Csvg/%3E"); }' });
  await loadThemes(root);
});
test('package layout rules protect the generic fallback and match ownership', async (t) => {
  let root = await fixture(t);
  await addSite(root, 'generic');
  await assert.rejects(loadThemes(root), /other than "generic"/);
  root = await fixture(t);
  await addSite(root, 'Bad_Name');
  await assert.rejects(loadThemes(root), /lowercase site directory/);
  root = await fixture(t);
  await addSite(root, 'one');
  await addSite(root, 'two');
  await assert.rejects(loadThemes(root), /already claimed by one/);
  root = await fixture(t);
  const generic = join(root, 'src/generic/site.json');
  await writeFile(generic, JSON.stringify({ ...JSON.parse(await readFile(generic)), matches: ['https://example.com/*'] }));
  await assert.rejects(loadThemes(root), /must not declare matches/);
  root = await fixture(t);
  await addSite(root, 'noscript', { ...validSite(), scripts: ['index.js'] }, { 'index.js': 'function other() {}' });
  await assert.rejects(loadThemes(root), /define function startSite/);
});
test('new permissions and API calls require documented decisions', async (t) => {
  const root = await fixture(t);
  const manifestPath = join(root, 'src/manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath));
  manifest.permissions.push('tabs');
  await writeFile(manifestPath, JSON.stringify(manifest));
  await assert.rejects(buildOutputs(root), /permissions must match/);
  manifest.permissions.pop();
  await writeFile(manifestPath, JSON.stringify(manifest));
  const adapterPath = join(root, 'src/platform/extension.js');
  await writeFile(adapterPath, await readFile(adapterPath, 'utf8') + '\nextension.storage.get();');
  await assert.rejects(buildOutputs(root), /storage.get.*reviewed entry/);
});
test('packages cannot call the extension adapter APIs themselves', async (t) => {
  const root = await fixture(t);
  await addSite(root, 'example', { ...validSite(), scripts: ['index.js'] }, { 'index.js': 'function startSite() { chrome.tabs.query({}); }' });
  await assert.rejects(buildOutputs(root), /keep extension APIs in src\/platform/);
});
test('nested manifest patches preserve siblings and null removes Chromium-only keys', () => {
  assert.deepEqual(mergeManifest({ minimum_chrome_version: '120', action: { default_title: 'Spookify', default_popup: 'popup/index.html' } }, { minimum_chrome_version: null, action: { default_title: 'New title' } }), { action: { default_title: 'New title', default_popup: 'popup/index.html' } });
});
test('optional and host access are checked as well as required permissions', () => {
  const manifest = { manifest_version: 3, optional_permissions: ['storage'] };
  assert.throws(() => validatePermissions(manifest, {}, 'chrome'), /optional_permissions/);
  assert.throws(() => validatePermissions({ manifest_version: 3, host_permissions: ['<all_urls>'] }, {}, 'chrome'), /host_permissions/);
});
test('build removes obsolete output and check detects stale content', async (t) => {
  const root = await fixture(t);
  const outputs = await buildOutputs(root);
  await writeOutputs(root, outputs);
  await writeFile(join(root, 'dist/chrome/game.js'), 'obsolete bundle');
  await assert.rejects(verifyOutputs(root, outputs), /obsolete/);
  await writeOutputs(root, outputs);
  await verifyOutputs(root, outputs);
  await writeFile(join(root, 'dist/firefox/catalog.json'), '[]');
  await assert.rejects(verifyOutputs(root, outputs), /missing or stale/);
});
