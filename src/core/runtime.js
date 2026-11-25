// Page-side lifecycle for one applied Spookify package.
// Styles are injected by the platform adapter (scripting.insertCSS), not by this file.
// This file owns only what needs script: the optional overlay stage and a clean stop.
function createSpookify(sites) {
  const registry = new Map(sites.map((site) => [site.id, site]));
  let active = null;

  function stop() {
    if (!active) return;
    const session = active;
    active = null;
    session.lifetime.abort();
    session.host?.remove();
  }

  function start(id) {
    const site = registry.get(id);
    if (!site) throw new Error('Unknown Spookify package: ' + id);
    if (active?.site.id === id) return;
    stop();
    const lifetime = new AbortController();
    const { signal } = lifetime;
    active = { site, lifetime, host: null };
    window.addEventListener('pagehide', stop, { once: true, signal });
    // Packages without a script are pure CSS and need no overlay.
    if (typeof site.start !== 'function') return;
    try {
      const host = document.createElement('spookify-layer');
      const shadow = host.attachShadow({ mode: 'open' });
      const base = new CSSStyleSheet();
      base.replaceSync(`
        :host { all:initial !important; position:fixed !important; inset:0 !important; z-index:2147483647 !important; pointer-events:none !important; }
        * { box-sizing:border-box; }
        .stage { position:absolute; inset:0; overflow:hidden; pointer-events:none; }
      `);
      shadow.adoptedStyleSheets = [base];
      const stage = document.createElement('div');
      stage.className = 'stage';
      shadow.append(stage);
      active.host = host;
      document.documentElement.append(host);
      site.start({
        stage, signal,
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        addStyles(css) {
          const stylesheet = new CSSStyleSheet();
          stylesheet.replaceSync(css);
          shadow.adoptedStyleSheets = [...shadow.adoptedStyleSheets, stylesheet];
        },
      });
    } catch (error) {
      stop();
      throw error;
    }
  }

  return {
    start, stop,
    // What the platform adapter needs in order to remove exactly what it injected.
    state: () => (active ? { id: active.site.id, styles: [...active.site.styles], styleOrigin: active.site.styleOrigin } : null),
    list: () => sites.map(({ start: _start, ...metadata }) => ({ ...metadata })),
  };
}
