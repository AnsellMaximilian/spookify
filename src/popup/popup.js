const statusLine = document.querySelector('#status');
const applyButton = document.querySelector('#apply');
const clearButton = document.querySelector('#clear');
let theme = null;

async function perform(action) {
  const buttons = [applyButton, clearButton];
  buttons.forEach((button) => { button.disabled = true; });
  statusLine.textContent = '';
  try {
    const result = await action();
    if (theme?.persist && result && result.persistent === false) {
      // Applied, but the site was not allowed, so the theme will not follow the user to other pages.
      statusLine.textContent = 'Applied to this page only. Allow access to ' + theme.name + ' pages to keep the theme on every page.';
      clearButton.disabled = false;
      applyButton.disabled = false;
      return;
    }
    window.close();
  } catch (error) {
    console.warn('Spookify:', error);
    statusLine.textContent = error.message === 'Open a regular website first.'
      ? error.message : 'Spookify cannot change this page. Try a regular website.';
    clearButton.disabled = false;
    applyButton.disabled = !theme;
  }
}

async function init() {
  const catalog = await fetch('../catalog.json').then((response) => {
    if (!response.ok) throw new Error('Catalog unavailable');
    return response.json();
  });
  const { url } = await SpookifyPlatform.target();
  theme = SpookifyResolve.resolveSite(catalog, url);
  if (!theme) throw new Error('No package for this page');
  document.querySelector('#kind').textContent = theme.kind === 'site' ? 'Known site' : 'Any website';
  document.querySelector('#name').textContent = theme.name;
  document.querySelector('#description').textContent = theme.description;
  applyButton.disabled = false;
}

applyButton.addEventListener('click', () => perform(() => SpookifyPlatform.apply(theme)));
clearButton.addEventListener('click', () => perform(() => SpookifyPlatform.clear()));
init().catch((error) => {
  console.warn('Spookify:', error);
  statusLine.textContent = error.message === 'Open a regular website first.'
    ? error.message : 'Spookify could not load. Rebuild and reload Spookify.';
});
