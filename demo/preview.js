// Fixture-only glue. The extension popup does this with SpookifyPlatform; here a <link> stands in for insertCSS.
const packages = document.querySelector('#packages');
const status = document.querySelector('#status');
class ShadowCard extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: 'open' }).innerHTML = '<style>p { padding: 8px; border: 1px solid #aaa; }</style><p>Text inside an open shadow root. Page-level CSS cannot reach it.</p>';
  }
}
customElements.define('shadow-card', ShadowCard);
function clearPreview() {
  globalThis.__spookify.stop();
  document.querySelectorAll('link[data-spookify-preview]').forEach((link) => link.remove());
}
function applyPreview(theme) {
  clearPreview();
  for (const href of theme.styles) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/' + href;
    link.dataset.spookifyPreview = theme.id;
    document.head.append(link);
  }
  globalThis.__spookify.start(theme.id);
  status.textContent = 'Applied: ' + theme.name;
}
document.querySelector('#clear').addEventListener('click', () => { clearPreview(); status.textContent = 'Cleared'; });
fetch('/catalog.json').then((response) => response.json()).then((catalog) => {
  for (const theme of catalog) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.package = theme.id;
    button.textContent = theme.name + (theme.kind === 'site' ? ' (site)' : '');
    button.addEventListener('click', () => applyPreview(theme));
    packages.append(button);
  }
});
