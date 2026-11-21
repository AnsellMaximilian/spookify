import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const source = await readFile(new URL('../src/platform/extension.js', import.meta.url), 'utf8');

for (const namespace of ['chrome', 'browser']) {
  test(namespace + ' adapter uses the invoked HTTP tab and passes the selected mode to the runtime', async () => {
    const calls = [];
    const context = { [namespace]: {
      tabs: { query: async () => [{ id: 19, url: 'https://example.com/' }] },
      scripting: { executeScript: async (request) => { calls.push(request); return [{ result: { ok: true } }]; } },
    } };
    new Script(source).runInNewContext(context);
    await context.SpookifyPlatform.run('haunt');
    assert.equal(calls.length, 2);
    assert.equal(calls[0].target.tabId, 19);
    assert.equal(calls[0].files[0], 'spookify.js');
    assert.equal(calls[1].args[0], 'haunt');
    await context.SpookifyPlatform.clear();
    assert.equal(calls.length, 3);
  });
}

test('restricted URLs and failed injection are surfaced rather than reported as success', async () => {
  let tab = { id: 1, url: 'chrome://extensions/' };
  const context = { chrome: { tabs: { query: async () => [tab] }, scripting: { executeScript: async () => { throw new Error('Access denied'); } } } };
  new Script(source).runInNewContext(context);
  await assert.rejects(context.SpookifyPlatform.run('haunt'), /regular website/);
  tab = { id: 1, url: 'https://example.com/' };
  await assert.rejects(context.SpookifyPlatform.run('haunt'), /Access denied/);
});

test('an injected mode failure reaches the popup caller', async () => {
  const context = { browser: { tabs: { query: async () => [{ id: 1, url: 'https://example.com/' }] }, scripting: { executeScript: async () => [{ result: { ok: false, message: 'Canvas unavailable' } }] } } };
  new Script(source).runInNewContext(context);
  await assert.rejects(context.SpookifyPlatform.run('pagefall'), /Canvas unavailable/);
});
