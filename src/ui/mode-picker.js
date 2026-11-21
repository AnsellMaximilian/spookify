(() => {
  function renderModes(container, modes, onSelect) {
    container.replaceChildren();
    for (const mode of modes) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mode-card';
      button.dataset.mode = mode.id;
      const sigil = document.createElement('span');
      sigil.className = 'sigil';
      sigil.setAttribute('aria-hidden', 'true');
      sigil.textContent = mode.sigil;
      const copy = document.createElement('span');
      copy.className = 'mode-copy';
      const category = document.createElement('span');
      category.className = 'category';
      category.textContent = mode.category;
      const name = document.createElement('strong');
      name.textContent = mode.name;
      const description = document.createElement('span');
      description.className = 'description';
      description.textContent = mode.description;
      copy.append(category, name, description);
      button.append(sigil, copy);
      button.addEventListener('click', () => onSelect(mode));
      container.append(button);
    }
  }

  globalThis.SpookifyUI = { renderModes };
})();
