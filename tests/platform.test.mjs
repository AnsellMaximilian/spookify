import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
const source = await readFile(new URL('../src/platform/extension.js', import.meta.url), 'utf8');
// Objects built inside the vm context have another realm's prototypes; compare plain copies.
const plain = (value) => JSON.parse(JSON.stringify(value));
const theme = { id: 'github', styles: ['themes/github/theme.css'], styleOrigin: 'user' };
const hackathon = {
  id: 'hackathon', styles: ['themes/hackathon/theme.css'], styleOrigin: 'author', persist: true,
  matches: ['https://*.example.com/*'], excludeMatches: ['https://www.example.com/*'],
};
// grant: what permissions.request answers (true, false, or 'throw'). auto: the page was themed by registered scripts.
// registered: ids of content scripts registered before the call.
function adapter(namespace, { url = 'https://example.com/', pageState = null, start = { ok: true }, grant = true, auto = false, registered = [] } = {}) {
  const calls = { scripts: [], inserted: [], removed: [], requested: [], registered: [], unregistered: [], reloaded: [], order: [] };
  const live = [...registered];
  const api = {
    tabs: { query: async () => [{ id: 19, url }], reload: async (id) => { calls.reloaded.push(id); } },
    permissions: {
      request: (request) => {
        calls.order.push('request');
        calls.requested.push(request);
        if (grant === 'throw') return Promise.reject(new Error('This function must be called during a user gesture'));
        return Promise.resolve(grant);
      },
    },
    scripting: {
      executeScript: async (request) => {
        calls.order.push('execute');
        calls.scripts.push(request);
        if (request.files) return [{ result: undefined }];
        return [{ result: request.args ? start : { state: pageState, auto } }];
      },
      insertCSS: async (request) => { calls.inserted.push(request); },
      removeCSS: async (request) => { calls.removed.push(request); },
      getRegisteredContentScripts: async () => live.map((id) => ({ id })),
      registerContentScripts: async (scripts) => { calls.registered.push(...scripts); live.push(...scripts.map((script) => script.id)); },
      unregisterContentScripts: async ({ ids }) => { calls.unregistered.push(...ids); for (const id of ids) live.splice(live.indexOf(id), 1); },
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
  const context = { chrome: { tabs: { query: async () => [{ id: 1, url: 'https://example.com/' }] }, scripting: { executeScript: async () => { throw new Error('Access denied'); }, insertCSS: async () => {}, removeCSS: async () => {}, getRegisteredContentScripts: async () => [], unregisterContentScripts: async () => {} } } };
  new Script(source).runInNewContext(context);
  await assert.rejects(context.SpookifyPlatform.apply(theme), /Access denied/);
});
test('a package that fails to start has its styles removed and the failure reaches the popup', async () => {
  const { platform, calls } = adapter('browser', { start: { ok: false, message: 'Canvas unavailable' } });
  await assert.rejects(platform.apply(theme), /Canvas unavailable/);
  assert.deepEqual(plain(calls.removed), [{ target: { tabId: 19 }, files: theme.styles, origin: 'USER' }]);
});
test('a persistent package asks for site access first, then registers its CSS early and its scripts at idle', async () => {
  const { platform, calls } = adapter('chrome');
  const result = await platform.apply(hackathon);
  assert.equal(result.persistent, true);
  assert.deepEqual(calls.order[0], 'request', 'the permission request must be the first call, inside the user action');
  assert.deepEqual(plain(calls.requested), [{ origins: hackathon.matches }]);
  const byId = Object.fromEntries(plain(calls.registered).map((script) => [script.id, script]));
  assert.deepEqual(Object.keys(byId).sort(), ['spookify-auto-hackathon-css', 'spookify-auto-hackathon-js']);
  assert.deepEqual(byId['spookify-auto-hackathon-css'].css, hackathon.styles);
  assert.equal(byId['spookify-auto-hackathon-css'].runAt, 'document_start');
  assert.deepEqual(byId['spookify-auto-hackathon-js'].js, ['spookify.js', 'boot/hackathon.js']);
  assert.equal(byId['spookify-auto-hackathon-js'].runAt, 'document_idle');
  for (const script of Object.values(byId)) {
    assert.deepEqual(script.matches, hackathon.matches);
    assert.deepEqual(script.excludeMatches, hackathon.excludeMatches);
    assert.equal(script.persistAcrossSessions, true);
  }
});
test('a refused or failed access request still themes this page, registers nothing and says so', async () => {
  for (const grant of [false, 'throw']) {
    const { platform, calls } = adapter('browser', { grant });
    const result = await platform.apply(hackathon);
    assert.equal(result.persistent, false);
    assert.equal(calls.inserted.length, 1, 'the page is still themed through insertCSS');
    assert.equal(calls.registered.length, 0);
  }
});
test('registering again replaces the old registration instead of failing on a duplicate id', async () => {
  const { platform, calls } = adapter('chrome', { registered: ['spookify-auto-hackathon-css', 'spookify-auto-hackathon-js'] });
  await platform.apply(hackathon);
  assert.deepEqual(calls.unregistered.sort(), ['spookify-auto-hackathon-css', 'spookify-auto-hackathon-js']);
  assert.equal(calls.registered.length, 2);
});
test('a package without persist never asks for access and drops any earlier registration', async () => {
  const { platform, calls } = adapter('chrome', { registered: ['spookify-auto-hackathon-css', 'spookify-auto-hackathon-js', 'another-extension-script'] });
  const result = await platform.apply(theme);
  assert.equal(result.persistent, false);
  assert.equal(calls.requested.length, 0);
  assert.deepEqual(calls.unregistered.sort(), ['spookify-auto-hackathon-css', 'spookify-auto-hackathon-js'], 'only spookify registrations are touched');
  assert.equal(calls.registered.length, 0);
});
test('clearing a page that came back through registered scripts unregisters them and reloads the page', async () => {
  const { platform, calls } = adapter('chrome', { auto: true, pageState: { id: 'hackathon', styles: hackathon.styles, styleOrigin: 'author' }, registered: ['spookify-auto-hackathon-css', 'spookify-auto-hackathon-js'] });
  await platform.clear();
  assert.equal(calls.removed.length, 0, 'registered CSS cannot be removed with removeCSS');
  assert.equal(calls.unregistered.length, 2);
  assert.deepEqual(calls.reloaded, [19]);
});
test('clearing a page themed from the popup removes its CSS, unregisters, and does not reload', async () => {
  const { platform, calls } = adapter('chrome', { pageState: { id: 'hackathon', styles: hackathon.styles, styleOrigin: 'author' }, registered: ['spookify-auto-hackathon-css', 'spookify-auto-hackathon-js'] });
  await platform.clear();
  assert.equal(calls.removed.length, 1);
  assert.equal(calls.unregistered.length, 2);
  assert.equal(calls.reloaded.length, 0);
});
test('active() runs the page-side check and reports its answer', async () => {
  for (const answer of [true, false]) {
    const requests = [];
    const context = { chrome: { tabs: { query: async () => [{ id: 7, url: 'https://example.com/' }] }, scripting: { executeScript: async (request) => { requests.push(request); return [{ result: answer }]; } } } };
    new Script(source).runInNewContext(context);
    assert.equal(await context.SpookifyPlatform.active(), answer);
    assert.equal(requests[0].target.tabId, 7);
    assert.equal(typeof requests[0].func, 'function');
  }
  await assert.rejects(adapter('chrome', { url: 'about:blank' }).platform.active(), /regular website/);
});
