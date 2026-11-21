const statusLine = document.querySelector('#status');

async function perform(action) {
  const buttons = [...document.querySelectorAll('button')];
  buttons.forEach((button) => { button.disabled = true; });
  statusLine.textContent = '';
  try {
    await action();
    window.close();
  } catch (error) {
    console.warn('Spookify:', error);
    statusLine.textContent = error.message === 'Open a regular website first.'
      ? error.message : 'This page cannot be haunted. Try a regular website.';
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

document.querySelector('#clear').addEventListener('click', () => perform(() => SpookifyPlatform.clear()));

fetch('../modes.json').then((response) => {
  if (!response.ok) throw new Error('Mode catalog unavailable');
  return response.json();
}).then((modes) => {
  SpookifyUI.renderModes(document.querySelector('#modes'), modes, (mode) => perform(() => SpookifyPlatform.run(mode.id)));
}).catch(() => { statusLine.textContent = 'The haunting cabinet is empty. Rebuild and reload Spookify.'; });
