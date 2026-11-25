// Maps a page URL to the Spookify package that should theme it.
// Shared by the popup and the build, so the build can reject patterns the popup could not read.
// Pure functions only: no DOM, no WebExtension calls.
(() => {
  const PATTERN = /^(\*|https?):\/\/(\*|\*\.[^/*]+|[^/*]+)(\/.*)$/;

  // Compile one WebExtension match pattern such as "https://*.example.com/docs/*".
  function compilePattern(pattern) {
    const parts = typeof pattern === 'string' ? PATTERN.exec(pattern) : null;
    if (!parts) throw new Error('Invalid match pattern: ' + pattern);
    const [, scheme, host, path] = parts;
    const escape = (text) => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    const pathRule = new RegExp('^' + path.split('*').map(escape).join('.*') + '$');
    const hostName = host.toLowerCase();
    // 3 = exact host, 2 = "*.host", 1 = any host. Longer paths are more specific on ties.
    const specificity = hostName === '*' ? 1 : hostName.startsWith('*.') ? 2 : 3;
    return {
      pattern,
      weight: specificity * 1000 + path.replace(/\*/g, '').length,
      test(url) {
        const target = url instanceof URL ? url : new URL(url);
        const protocol = target.protocol.slice(0, -1);
        if (scheme === '*' ? protocol !== 'http' && protocol !== 'https' : protocol !== scheme) return false;
        const name = target.hostname.toLowerCase();
        if (hostName.startsWith('*.')) {
          const base = hostName.slice(2);
          if (name !== base && !name.endsWith('.' + base)) return false;
        } else if (hostName !== '*' && name !== hostName) return false;
        return pathRule.test(target.pathname + target.search);
      },
    };
  }

  // Pick the most specific known site for a URL, or the generic package, or null.
  function resolveSite(catalog, url) {
    let target;
    try { target = new URL(url); } catch { return null; }
    let best = null;
    for (const entry of catalog) {
      if (entry.kind !== 'site') continue;
      if ((entry.excludeMatches ?? []).some((pattern) => compilePattern(pattern).test(target))) continue;
      for (const pattern of entry.matches) {
        const rule = compilePattern(pattern);
        if (rule.test(target) && (!best || rule.weight > best.weight)) best = { entry, weight: rule.weight };
      }
    }
    return best?.entry ?? catalog.find((entry) => entry.kind === 'generic') ?? null;
  }

  globalThis.SpookifyResolve = { compilePattern, resolveSite };
})();
