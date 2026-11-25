import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
const source = await readFile(new URL('../src/platform/extension.js', import.meta.url), 'utf8');
// Objects built inside the vm context have another realm's prototypes; compare plain copies.
const plain = (value) => JSON.parse(JSON.stringify(value));
const theme = { id: 'github', styles: ['themes/github/theme.css'], styleOrigin: 'user' };
function adapter(namespace, { url = 'https://example.com/', pageState = null, start = { ok: true } } = {}) {
  const calls = { scripts: [], inserted: [], removed: [] };
  const api = {
    tabs: { query: async () => [{ id: 19, url }] },
    scripting: {
      executeScript: async (request) => {
        calls.scripts.push(request);
        if (request.files) return [{ result: undefined }];
        return [{ result: request.args ? start : pageState }];
      },
      insertCSS: async (request) => { calls.inserted.push(request); },
      removeCSS: async (request) => { calls.removed.push(request); },
    },
  };
  const context = { [namespace]: api };
  new Script(source).runInNewContext(context);
  return { platform: context.SpookifyPlatform, calls };
}
for (const namespace of ['chrome', 'browser']) {
  test(namespace + ' adapter injects the engine, inserts the package styles with its origin, then starts it', async () => {
    const { platform, calls } = adapter(namespace);
    await platform.apply(theme);
    assert.equal(calls.inserted.length, 1);
    assert.deepEqual(plain(calls.inserted[0]), { target: { tabId: 19 }, files: theme.styles, origin: 'USER' });
    assert.ok(calls.scripts.some((call) => call.files?.[0] === 'spookify.js'));
    const starts = calls.scripts.filter((call) => call.args);
    assert.deepEqual(plain(starts[0].args), ['github']);
    assert.ok(calls.scripts.indexOf(starts[0]) > calls.scripts.findIndex((call) => call.files));
  });
  test(namespace + ' adapter clears with exactly the styles the page engine reports', async () => {
    const { platform, calls } = adapter(namespace, { pageState: { id: 'old', styles: ['themes/old/a.css'], styleOrigin: 'author' } });
    await platform.clear();
    assert.deepEqual(plain(calls.removed), [{ target: { tabId: 19 }, files: ['themes/old/a.css'], origin: 'AUTHOR' }]);
  });
}
test('applying replaces the previous package so its styles are removed first', async () => {
  const { platform, calls } = adapter('chrome', { pageState: { id: 'old', styles: ['themes/old/a.css'], styleOrigin: 'author' } });
  await platform.apply(theme);
  assert.equal(calls.removed.length, 1);
  assert.equal(calls.inserted.length, 1);
});
test('clearing a page that was never themed removes nothing', async () => {
  const { platform, calls } = adapter('chrome');
  await platform.clear();
  assert.equal(calls.removed.length, 0);
});
test('restricted URLs and failed injection are surfaced rather than reported as success', async () => {
  await assert.rejects(adapter('chrome', { url: 'chrome://extensions/' }).platform.apply(theme), /regular website/);
  const context = { chrome: { tabs: { query: async () => [{ id: 1, url: 'https://example.com/' }] }, scripting: { executeScript: async () => { throw new Error('Access denied'); }, insertCSS: async () => {}, removeCSS: async () => {} } } };
  new Script(source).runInNewContext(context);
  await assert.rejects(context.SpookifyPlatform.apply(theme), /Access denied/);
});
test('a package that fails to start has its styles removed and the failure reaches the popup', async () => {
  const { platform, calls } = adapter('browser', { start: { ok: false, message: 'Canvas unavailable' } });
  await assert.rejects(platform.apply(theme), /Canvas unavailable/);
  assert.deepEqual(plain(calls.removed), [{ target: { tabId: 19 }, files: theme.styles, origin: 'USER' }]);
});
