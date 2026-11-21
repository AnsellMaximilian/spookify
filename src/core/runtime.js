function createSpookify(modes) {
  const registry = new Map(modes.map((mode) => [mode.id, mode]));
  let active = null;

  function stop() {
    if (!active) return;
    const session = active;
    active = null;
    session.lifetime.abort();
    if (session.mode.modal && session.shell.open) session.shell.close();
    session.host.remove();
    if (session.mode.modal && session.focused instanceof HTMLElement && session.focused.isConnected) {
      session.focused.focus({ preventScroll: true });
    }
  }

  function start(id) {
    const mode = registry.get(id);
    if (!mode) throw new Error('Unknown Spookify mode: ' + id);
    if (active?.mode.id === id) return;
    stop();
    const focused = document.activeElement;
    const lifetime = new AbortController();
    const { signal } = lifetime;
    const host = document.createElement('spookify-layer');
    const shadow = host.attachShadow({ mode: 'open' });
    const style = new CSSStyleSheet();
    style.replaceSync(`
      :host { all:initial !important; position:fixed !important; inset:0 !important; z-index:2147483647 !important; pointer-events:none !important; }
      * { box-sizing:border-box; }
      dialog, .ambient { position:fixed; inset:0; width:100%; height:100%; max-width:none; max-height:none; margin:0; padding:0; border:0; overflow:hidden; background:transparent; color:#f2eddf; font:14px/1.5 system-ui,sans-serif; }
      dialog { pointer-events:auto; overscroll-behavior:contain; touch-action:none; }
      dialog::backdrop { background:transparent; }
      dialog:focus { outline:none; }
      .stage { position:absolute; inset:0; pointer-events:none; }
      .bar { position:absolute; inset:12px 12px auto; display:flex; gap:12px; align-items:flex-start; justify-content:space-between; pointer-events:none; }
      .controls, button, .result { border:1px solid #586656; border-radius:8px; background:#121a17; color:#f2eddf; }
      .controls, button { padding:8px 12px; }
      .controls strong { color:#c9e9a1; margin-right:8px; }
      button { font:inherit; cursor:pointer; pointer-events:auto; }
      button:focus-visible { outline:2px solid #c9e9a1; outline-offset:3px; }
      .result { position:absolute; inset:50% auto auto 50%; transform:translate(-50%,-50%); width:max-content; max-width:calc(100% - 44px); padding:24px; text-align:center; pointer-events:auto; }
      .result h2 { margin:0 0 16px; font:28px Georgia,serif; }
      .result button { background:#c9e9a1; color:#121a17; font-weight:700; }
      [hidden] { display:none !important; }
      @media(max-width:600px) { .controls span { display:none; } }
    `);
    shadow.adoptedStyleSheets = [style];
    const shell = document.createElement(mode.modal ? 'dialog' : 'section');
    if (mode.modal) shell.setAttribute('autofocus', '');
    shell.className = mode.modal ? 'game' : 'ambient';
    shell.setAttribute('aria-label', 'Spookify: ' + mode.name);
    const stage = document.createElement('div');
    stage.className = 'stage';
    const bar = document.createElement('div');
    bar.className = 'bar';
    const controls = document.createElement('div');
    controls.className = 'controls';
    controls.id = 'spookify-controls';
    const title = document.createElement('strong');
    title.textContent = mode.name;
    const instructions = document.createElement('span');
    instructions.textContent = mode.controls;
    controls.append(title, instructions);
    shell.setAttribute('aria-describedby', controls.id);
    const quit = document.createElement('button');
    quit.type = 'button';
    quit.textContent = mode.modal ? 'Quit' : 'Clear haunting';
    bar.append(controls, quit);
    const result = document.createElement('div');
    result.className = 'result';
    result.hidden = true;
    result.setAttribute('role', 'status');
    const heading = document.createElement('h2');
    const replay = document.createElement('button');
    replay.type = 'button';
    replay.textContent = 'Play again';
    result.append(heading, replay);
    shell.append(stage, bar, result);
    shadow.append(shell);
    active = { mode, lifetime, host, shell, focused };
    quit.addEventListener('click', stop, { signal });
    replay.addEventListener('click', () => { stop(); start(id); }, { signal });
    window.addEventListener('resize', stop, { signal });
    window.addEventListener('pagehide', stop, { once: true, signal });
    if (mode.modal) {
      shell.addEventListener('cancel', (event) => { event.preventDefault(); stop(); }, { signal });
      shell.addEventListener('close', stop, { signal });
      shell.addEventListener('wheel', (event) => event.preventDefault(), { passive: false, signal });
    } else {
      window.addEventListener('keydown', (event) => {
        if (event.code === 'Escape') stop();
      }, { signal });
    }
    document.documentElement.append(host);
    try {
      // Sample page geometry before a modal dialog obscures hit testing.
      mode.start({
        stage, shell, signal, close: stop,
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        addStyles(css) {
          const stylesheet = new CSSStyleSheet();
          stylesheet.replaceSync(css);
          shadow.adoptedStyleSheets = [...shadow.adoptedStyleSheets, stylesheet];
        },
        finish(message) {
          if (signal.aborted) return;
          heading.textContent = message;
          result.hidden = false;
          replay.focus();
        },
      });
      if (mode.modal && !signal.aborted) {
        shell.showModal();
        // Chromium and Firefox differ in autofocus inside a Shadow DOM dialog.
        // Focus the game surface so Space jumps instead of activating Quit.
        shell.focus({ preventScroll: true });
      }
    } catch (error) {
      stop();
      throw error;
    }
  }

  return {
    start, stop,
    get activeMode() { return active?.mode.id ?? null; },
    list: () => modes.map(({ start, ...metadata }) => ({ ...metadata })),
  };
}
