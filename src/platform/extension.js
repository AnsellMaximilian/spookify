(() => {
  const extension = globalThis.browser ?? globalThis.chrome;

  async function activeTab() {
    const [tab] = await extension.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https?:\/\//i.test(tab.url ?? '')) {
      throw new Error('Open a regular website first.');
    }
    return tab.id;
  }

  async function run(modeId) {
    const tabId = await activeTab();
    await extension.scripting.executeScript({ target: { tabId }, files: ['spookify.js'] });
    const results = await extension.scripting.executeScript({
      target: { tabId },
      func: (id) => {
        try {
          globalThis.__spookify.start(id);
          return { ok: true };
        } catch (error) {
          return { ok: false, message: error.message };
        }
      },
      args: [modeId],
    });
    if (!results[0]?.result?.ok) throw new Error(results[0]?.result?.message || 'This mode could not start here.');
  }

  async function clear() {
    const tabId = await activeTab();
    await extension.scripting.executeScript({
      target: { tabId },
      func: () => globalThis.__spookify?.stop(),
    });
  }

  globalThis.SpookifyPlatform = { run, clear };
})();
