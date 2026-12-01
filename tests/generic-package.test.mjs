import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const dir = new URL('../src/generic/', import.meta.url);
const site = JSON.parse(await readFile(new URL('site.json', dir), 'utf8'));
const css = await readFile(new URL('theme.css', dir), 'utf8');
const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');

test('site.json describes the working fallback package', () => {
  assert.equal(typeof site.name, 'string');
  assert.ok(site.name.length > 0);
  assert.equal(typeof site.description, 'string');
  assert.doesNotMatch(site.description, /placeholder/i);
  assert.match(site.description, /Escape/);
  assert.match(site.description, /popup/i);
  assert.ok(Array.isArray(site.styles) && site.styles.length > 0);
  assert.deepEqual(site.scripts, ['cobwebs.js', 'creature.js']);
  assert.ok(site.scripts.indexOf('cobwebs.js') < site.scripts.indexOf('creature.js'));
  for (const key of ['matches', 'excludeMatches', 'persist']) assert.equal(key in site, false, key);
});

test('theme.css avoids imports, urls and hiding', () => {
  assert.doesNotMatch(stripped, /@import/i);
  assert.doesNotMatch(stripped, /url\(/i);
  assert.doesNotMatch(stripped, /display\s*:\s*none/i);
  assert.doesNotMatch(stripped, /visibility\s*:\s*hidden/i);
});

test('theme.css applies no visual-effect properties to :root, html or body', () => {
  const banned = /(^|[;\s{])(filter|transform|opacity|mix-blend-mode|backdrop-filter)\s*:/i;
  for (const [, selector, body] of stripped.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const targetsRoot = selector.split(',').some((part) => /(^|[\s>+~])(:root|html|body)(?![\w-])/i.test(part.trim()) || /^(:root|html|body)(?![\w-])/i.test(part.trim()));
    if (targetsRoot) assert.doesNotMatch(body, banned, selector.trim());
  }
});

test('theme.css leaves ::selection to the page and sets accent-color on :root', () => {
  assert.doesNotMatch(stripped, /::selection/i);
  assert.match(stripped, /:root\s*\{[^}]*accent-color\s*:/i);
});

test('src/generic holds only site.json, declared files and optional fixtures/', async () => {
  const allowed = new Set(['site.json', ...site.styles, ...site.scripts, 'fixtures']);
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    assert.ok(allowed.has(entry.name), `unexpected entry ${entry.name}`);
    if (entry.name === 'fixtures') assert.ok(entry.isDirectory());
  }
  for (const name of ['site.json', ...site.styles, ...site.scripts]) {
    assert.ok(entries.some((e) => e.name === name && e.isFile()), `missing ${name}`);
  }
});
