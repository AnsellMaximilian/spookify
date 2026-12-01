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
  // Persistence across page loads. A package with persist: true is also registered as content scripts for its own
  // match patterns, so the theme comes back on every page of the site (a full page load drops an injected theme).
  // Two registrations: its CSS at document_start (no flash of the plain page) and the engine plus a boot file at
  // document_idle (the page's structure exists). Registered CSS cannot be removed with removeCSS, so clearing a page
  // that came back this way unregisters and reloads it.
  const AUTO_PREFIX = 'spookify-auto-';
  const autoId = (id, part) => AUTO_PREFIX + id + '-' + part;
  async function unregisterAuto() {
    const scripts = await extension.scripting.getRegisteredContentScripts();
    const ids = scripts.map((script) => script.id).filter((id) => id.startsWith(AUTO_PREFIX));
    if (ids.length) await extension.scripting.unregisterContentScripts({ ids });
  }
  async function registerAuto(theme) {
    await unregisterAuto();
    const common = { matches: theme.matches, persistAcrossSessions: true };
    if (theme.excludeMatches?.length) common.excludeMatches = theme.excludeMatches;
    const scripts = [{ ...common, id: autoId(theme.id, 'js'), js: ['spookify.js', 'boot/' + theme.id + '.js'], runAt: 'document_idle' }];
    if (theme.styles.length) scripts.unshift({ ...common, id: autoId(theme.id, 'css'), css: theme.styles, runAt: 'document_start' });
    await extension.scripting.registerContentScripts(scripts);
  }
  async function clearTab(tabId) {
    const [result] = await extension.scripting.executeScript({
      target: { tabId },
      func: () => {
        const spookify = globalThis.__spookify;
        const state = spookify?.state() ?? null;
        const auto = Boolean(globalThis.__spookifyAuto);
        spookify?.stop();
        return { state, auto };
      },
    });
    const { state: previous = null, auto = false } = result?.result ?? {};
    // CSS that a registered script added is not removable here: the caller reloads the page instead.
    if (previous?.styles?.length && !auto) {
      await extension.scripting.removeCSS(styleInjection(tabId, previous.styles, previous.styleOrigin));
    }
    return { auto };
  }
  // Apply one catalog entry (see catalog.json) to the invoked tab, replacing any earlier one. Resolves to
  // { persistent }: true when the theme will also come back on later pages of the site.
  async function apply(theme) {
    // Asking for site access needs a user action, so this is the first call, before anything is awaited.
    const access = theme.persist ? Promise.resolve(extension.permissions.request({ origins: theme.matches })).catch(() => false) : null;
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
    // One theme per page: whatever was registered for an earlier package goes, and this one is registered if allowed.
    const persistent = access ? Boolean(await access) : false;
    if (persistent) await registerAuto(theme);
    else await unregisterAuto();
    return { persistent };
  }
  async function clear() {
    const { tabId } = await target();
    const { auto } = await clearTab(tabId);
    await unregisterAuto();
    if (auto) await extension.tabs.reload(tabId);
  }
  // Whether the invoked tab currently carries a Spookify theme (the popup opens in the right state).
  async function active() {
    const { tabId } = await target();
    const [result] = await extension.scripting.executeScript({ target: { tabId }, func: () => Boolean(globalThis.__spookify?.state()) });
    return Boolean(result?.result);
  }
  globalThis.SpookifyPlatform = { target, apply, clear, active };
})();
