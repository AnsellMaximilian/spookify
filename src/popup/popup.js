const statusLine = document.querySelector('#status');
const toggle = document.querySelector('#toggle');
const riseRect = document.querySelector('#rise-rect');
const FILL_MS = 1800;
const DRAIN_MS = 900;
const REST_Y = 230; // clip rectangle top when empty; the glyph spans about -10 to 210
const FULL_Y = -20; // clip rectangle top when full
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let theme = null;
let active = false;
let level = 0;
let frame = 0;
function setLevel(value) {
  level = value;
  riseRect.setAttribute('y', String(REST_Y + (FULL_Y - REST_Y) * value));
}
// Moves the light-red fill to `target` (0 empty, 1 full). Resolves when it arrives.
function animateTo(target, duration) {
  cancelAnimationFrame(frame);
  if (reducedMotion.matches) {
    setLevel(target);
    return Promise.resolve();
  }
  const from = level;
  const began = performance.now();
  return new Promise((resolve) => {
    const step = (time) => {
      const t = Math.min(1, (time - began) / duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setLevel(from + (target - from) * eased);
      if (t < 1) frame = requestAnimationFrame(step);
      else resolve();
    };
    frame = requestAnimationFrame(step);
  });
}
function show(isActive) {
  active = isActive;
  toggle.textContent = isActive ? 'Banish' : 'Spookify';
  toggle.dataset.state = isActive ? 'on' : 'off';
}
function failure(error) {
  console.warn('Spookify:', error);
  statusLine.textContent = error.message === 'Open a regular website first.'
    ? error.message : 'Spookify cannot change this page. Try a regular website.';
}
async function spookify() {
  toggle.disabled = true;
  statusLine.textContent = '';
  const filling = animateTo(1, FILL_MS);
  try {
    const result = await SpookifyPlatform.apply(theme);
    await filling;
    show(true);
    if (theme.persist && result && result.persistent === false) {
      // Applied, but the site was not allowed, so the theme will not follow the user to other pages.
      statusLine.textContent = 'Applied to this page only. Allow access to ' + theme.name + ' pages to keep the theme on every page.';
    }
  } catch (error) {
    failure(error);
    await animateTo(0, DRAIN_MS);
  }
  toggle.disabled = false;
}
async function banish() {
  toggle.disabled = true;
  statusLine.textContent = '';
  const draining = animateTo(0, DRAIN_MS);
  try {
    await SpookifyPlatform.clear();
    await draining;
    show(false);
  } catch (error) {
    failure(error);
    await animateTo(1, DRAIN_MS);
  }
  toggle.disabled = false;
}
async function init() {
  const catalog = await fetch('../catalog.json').then((response) => {
    if (!response.ok) throw new Error('Catalog unavailable');
    return response.json();
  });
  const { url } = await SpookifyPlatform.target();
  theme = SpookifyResolve.resolveSite(catalog, url);
  if (!theme) throw new Error('No package for this page');
  const already = await SpookifyPlatform.active().catch(() => false);
  setLevel(already ? 1 : 0);
  show(already);
  toggle.disabled = false;
}
toggle.addEventListener('click', () => (active ? banish() : spookify()));
init().catch((error) => {
  console.warn('Spookify:', error);
  statusLine.textContent = error.message === 'Open a regular website first.'
    ? error.message : 'Spookify could not load. Rebuild and reload Spookify.';
});
