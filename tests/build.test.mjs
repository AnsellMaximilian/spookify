import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { buildOutputs, loadModes, mergeManifest, projectRoot, validatePermissions, verifyOutputs, writeOutputs } from '../scripts/lib/project.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'spookify-test-'));
  t.after(async () => {
    if (!resolve(root).startsWith(resolve(tmpdir()) + sep + 'spookify-test-')) throw new Error('Unsafe test cleanup path');
    await rm(root, { recursive: true, force: true });
  });
  for (const directory of ['src', 'targets', 'config']) await cp(join(projectRoot, directory), join(root, directory), { recursive: true });
  return root;
}

test('a new mode is discovered in all browser bundles and catalogs without changing the build', async (t) => {
  const root = await fixture(t);
  await mkdir(join(root, 'src/modes/test-haunting/poses'), { recursive: true });
  await writeFile(join(root, 'src/modes/test-haunting/mode.json'), JSON.stringify({ name: 'New haunting', description: 'A test mode', category: 'Atmosphere', sigil: '*', controls: 'Esc clears', modal: false, scripts: ['poses/draw.js', 'index.js'] }));
  await writeFile(join(root, 'src/modes/test-haunting/poses/draw.js'), 'function draw() {}');
  await writeFile(join(root, 'src/modes/test-haunting/index.js'), 'function startMode() { draw(); }');
  const outputs = await buildOutputs(root);
  for (const target of ['chrome', 'edge', 'firefox']) {
    assert.ok(JSON.parse(outputs.get('dist/' + target + '/modes.json')).some((mode) => mode.id === 'test-haunting'));
    assert.match(outputs.get('dist/' + target + '/spookify.js').toString(), /function draw\(\)/);
    assert.deepEqual(outputs.get('dist/' + target + '/spookify.js'), outputs.get('dist/chrome/spookify.js'));
  }
  const chrome = JSON.parse(outputs.get('dist/chrome/manifest.json'));
  const edge = JSON.parse(outputs.get('dist/edge/manifest.json'));
  const firefox = JSON.parse(outputs.get('dist/firefox/manifest.json'));
  assert.deepEqual(chrome, edge);
  assert.equal(firefox.minimum_chrome_version, undefined);
  assert.equal(firefox.browser_specific_settings.gecko.strict_min_version, '140.0');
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

test('mode scripts cannot bypass the shared extension adapter or escape their directory', async (t) => {
  const root = await fixture(t);
  const path = join(root, 'src/modes/haunt/index.js');
  await writeFile(path, 'function startMode() { chrome.tabs.query({}); }');
  await assert.rejects(buildOutputs(root), /keep extension APIs in src\/platform/);
  const descriptorPath = join(root, 'src/modes/haunt/mode.json');
  const descriptor = JSON.parse(await readFile(descriptorPath));
  descriptor.scripts = ['../pagefall/index.js'];
  await writeFile(descriptorPath, JSON.stringify(descriptor));
  await assert.rejects(loadModes(root), /invalid script path/);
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
  await writeFile(join(root, 'dist/firefox/modes.json'), '[]');
  await assert.rejects(verifyOutputs(root, outputs), /missing or stale/);
});
