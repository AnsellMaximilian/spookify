(() => {
  const extension = globalThis.browser ?? globalThis.chrome;

  async function target() {
    const [tab] = await extension.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https?:\/\//i.test(tab.url ?? '')) {
      throw new Error('Open a regular website first.');
    }
    return { tabId: tab.id, url: tab.url };
  }

  const origin = (styleOrigin) => (styleOrigin === 'user' ? 'USER' : 'AUTHOR');

  // removeCSS only matches an identical insertCSS call, so both use this one shape.
  const styleInjection = (tabId, styles, styleOrigin) => ({ target: { tabId }, files: styles, origin: origin(styleOrigin) });

  async function clearTab(tabId) {
    const [result] = await extension.scripting.executeScript({
      target: { tabId },
      func: () => {
        const spookify = globalThis.__spookify;
        const state = spookify?.state() ?? null;
        spookify?.stop();
        return state;
      },
    });
    const previous = result?.result;
    if (previous?.styles?.length) {
      await extension.scripting.removeCSS(styleInjection(tabId, previous.styles, previous.styleOrigin));
    }
  }

  // Apply one catalog entry (see catalog.json) to the invoked tab, replacing any earlier one.
  async function apply(theme) {
    const { tabId } = await target();
    await clearTab(tabId);
    await extension.scripting.executeScript({ target: { tabId }, files: ['spookify.js'] });
    if (theme.styles.length) await extension.scripting.insertCSS(styleInjection(tabId, theme.styles, theme.styleOrigin));
    let started;
    try {
      [started] = await extension.scripting.executeScript({
        target: { tabId },
        func: (id) => {
          try {
            globalThis.__spookify.start(id);
            return { ok: true };
          } catch (error) {
            return { ok: false, message: error.message };
          }
        },
        args: [theme.id],
      });
    } catch (error) {
      await clearTab(tabId).catch(() => {});
      throw error;
    }
    if (!started?.result?.ok) {
      if (theme.styles.length) await extension.scripting.removeCSS(styleInjection(tabId, theme.styles, theme.styleOrigin));
      throw new Error(started?.result?.message || 'Spookify could not start here.');
    }
  }

  async function clear() {
    await clearTab((await target()).tabId);
  }

  globalThis.SpookifyPlatform = { target, apply, clear };
})();
