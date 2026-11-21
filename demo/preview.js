const statusLine = document.querySelector('#status');

fetch('/modes.json').then((response) => {
  if (!response.ok) throw new Error('Run npm run build first.');
  return response.json();
}).then((modes) => {
  SpookifyUI.renderModes(document.querySelector('#modes'), modes, (mode) => {
    statusLine.textContent = '';
    try { globalThis.__spookify.start(mode.id); }
    catch (error) { statusLine.textContent = error.message; }
  });
}).catch((error) => { statusLine.textContent = error.message; });

document.querySelector('#clear').addEventListener('click', () => globalThis.__spookify?.stop());
