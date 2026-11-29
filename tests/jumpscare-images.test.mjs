import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, MAX_ENCODED_BYTES } from '../scripts/generate-jumpscare-images.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_DIR = path.join(ROOT, 'src', 'sites', 'devto');
const IMAGES_FILE = path.join(SITE_DIR, 'jumpscare-images.js');

async function loadEntries() {
  const text = await readFile(IMAGES_FILE, 'utf8');
  const entries = [...text.matchAll(/\{ stage: '([^']+)', src: '([^']*)' \}/g)].map((m) => ({ stage: m[1], src: m[2] }));
  return { text, entries };
}

test('regenerated output equals the committed jumpscare-images.js', async () => {
  const { text } = await generate();
  // Normalise CRLF so a git core.autocrlf checkout does not read as stale.
  assert.equal((await readFile(IMAGES_FILE, 'utf8')).replace(/\r\n/g, '\n'), text);
});

test('has exactly three entries in order, each a WebP data URL', async () => {
  const { entries } = await loadEntries();
  assert.deepEqual(entries.map((e) => e.stage), ['lurking', 'reaching', 'jumpscare']);
  for (const entry of entries) {
    assert.ok(entry.src.startsWith('data:image/webp;base64,'), `${entry.stage} src prefix`);
  }
});

test('total encoded size is within the limit', async () => {
  const { entries } = await loadEntries();
  const total = entries.reduce((sum, e) => sum + e.src.length, 0);
  assert.ok(total <= 700000, `total ${total}`);
  assert.ok(MAX_ENCODED_BYTES <= 700000);
});

test('file contains no http, chrome-extension or moz-extension URL', async () => {
  const { text } = await loadEntries();
  assert.doesNotMatch(text, /https?:|chrome-extension:|moz-extension:/i);
});

test('site.json lists jumpscare-images.js before ornaments.js', async () => {
  const site = JSON.parse(await readFile(path.join(SITE_DIR, 'site.json'), 'utf8'));
  const a = site.scripts.indexOf('jumpscare-images.js');
  const b = site.scripts.indexOf('ornaments.js');
  assert.ok(a >= 0 && b >= 0 && a < b, JSON.stringify(site.scripts));
});

test('src/sites/devto contains only text files', async () => {
  const binaryExt = /\.(webp|png|jpe?g|gif|ico|avif|woff2?|ttf|otf|mp3|mp4|wasm|zip)$/i;
  const files = (await readdir(SITE_DIR, { recursive: true, withFileTypes: true })).filter((d) => d.isFile());
  assert.ok(files.length > 0);
  for (const file of files) {
    const full = path.join(file.parentPath ?? file.path, file.name);
    assert.doesNotMatch(file.name, binaryExt, full);
    const buf = await readFile(full);
    assert.ok(!buf.includes(0), `${full} contains NUL bytes`);
    assert.doesNotThrow(() => new TextDecoder('utf-8', { fatal: true }).decode(buf), full);
  }
});
