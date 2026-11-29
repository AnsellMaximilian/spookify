import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { generate, MAX_DATA_URL_BYTES } from '../scripts/generate-devpost-images.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'generate-devpost-images.mjs');
const IMAGES_FILE = path.join(ROOT, 'src', 'sites', 'devpost', 'demon-images.js');
const ASSET_DIR = path.join(ROOT, 'assets', 'devpost');

/** Decodes an 8-bit indexed PNG and returns a function giving the alpha of any pixel. */
function decodeIndexedAlpha(dataUrl) {
  const prefix = 'data:image/png;base64,';
  assert.ok(dataUrl.startsWith(prefix), 'data URL prefix');
  const bytes = Buffer.from(dataUrl.slice(prefix.length), 'base64');
  let offset = 8;
  let width = 0;
  let height = 0;
  let trns = Buffer.alloc(0);
  const idat = [];
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      assert.equal(data[8], 8, 'bit depth');
      assert.equal(data[9], 3, 'indexed colour type');
    } else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const pixels = Buffer.alloc(width * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (width + 1)];
    for (let i = 0; i < width; i += 1) {
      const left = i > 0 ? pixels[y * width + i - 1] : 0;
      const up = y > 0 ? pixels[(y - 1) * width + i] : 0;
      const upLeft = y > 0 && i > 0 ? pixels[(y - 1) * width + i - 1] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      pixels[y * width + i] = (raw[y * (width + 1) + 1 + i] + predictor) & 0xff;
    }
  }
  return { width, height, alphaAt: (x, y) => trns[pixels[y * width + x]] ?? 255 };
}

test('generate() is deterministic across two runs', async () => {
  const [a, b] = [await generate(), await generate()];
  assert.equal(a.text, b.text);
  assert.equal(a.entries.length, 3);
});

test('regenerated output equals the committed demon-images.js', async () => {
  const { text } = await generate();
  assert.equal((await readFile(IMAGES_FILE, 'utf8')).replace(/\r\n/g, '\n'), text);
});

test('every data URL, generated and committed, is a PNG within the 150 KB cap', async () => {
  assert.equal(MAX_DATA_URL_BYTES, 150 * 1000);
  const { entries, photos } = await generate();
  const committed = [...(await readFile(IMAGES_FILE, 'utf8')).matchAll(/src: '(data:[^']*)'/g)].map((m) => m[1]);
  assert.equal(committed.length, 6);
  for (const src of [...entries.map((e) => e.src), ...photos.map((e) => e.src), ...committed]) {
    assert.ok(src.startsWith('data:image/png;base64,'));
    assert.ok(src.length <= MAX_DATA_URL_BYTES, `data URL is ${src.length} bytes`);
  }
});

test('background is removed: all four corners are fully transparent and the centre is not', async () => {
  const { entries } = await generate();
  for (const { kind, src } of entries) {
    const { width, height, alphaAt } = decodeIndexedAlpha(src);
    for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]) {
      assert.equal(alphaAt(x, y), 0, `${kind} corner (${x},${y})`);
    }
    let opaque = 0;
    for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) if (alphaAt(x, y) > 0) opaque += 1;
    assert.ok(opaque > 0, `${kind} has visible pixels`);
  }
});

test('--check passes on the committed file and fails on a stale copy, leaving the real file untouched', async () => {
  const before = await readFile(IMAGES_FILE, 'utf8');
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'spookify-devpost-'));
  try {
    await mkdir(path.join(tmp, 'scripts'), { recursive: true });
    await mkdir(path.join(tmp, 'assets', 'devpost'), { recursive: true });
    await mkdir(path.join(tmp, 'src', 'sites', 'devpost'), { recursive: true });
    await copyFile(SCRIPT, path.join(tmp, 'scripts', 'generate-devpost-images.mjs'));
    for (const name of (await readdir(ASSET_DIR)).filter((n) => /-(1|2|3|13|14|15)\.png$/.test(n))) {
      await copyFile(path.join(ASSET_DIR, name), path.join(tmp, 'assets', 'devpost', name));
    }
    const copyScript = path.join(tmp, 'scripts', 'generate-devpost-images.mjs');
    const copyOutput = path.join(tmp, 'src', 'sites', 'devpost', 'demon-images.js');
    const run = () => spawnSync(process.execPath, [copyScript, '--check'], { encoding: 'utf8' });

    await writeFile(copyOutput, before, 'utf8');
    assert.equal(run().status, 0, 'fresh copy passes');

    await writeFile(copyOutput, `${before}// stale\n`, 'utf8');
    const stale = run();
    assert.notEqual(stale.status, 0);
    assert.match(stale.stderr, /out of date/);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
  assert.equal(await readFile(IMAGES_FILE, 'utf8'), before);
});

test('Bestiary photos are opaque square greyscale PNGs, one per lore kind', async () => {
  const { photos } = await generate();
  assert.deepEqual(photos.map((p) => p.kind), ['horned-widow', 'pale-hollow', 'wrapped-brute']);
  for (const { kind, src } of photos) {
    const bytes = Buffer.from(src.slice('data:image/png;base64,'.length), 'base64');
    assert.equal(bytes.readUInt32BE(16), bytes.readUInt32BE(20), `${kind} is square`);
    assert.ok(!bytes.includes(Buffer.from('tRNS')), `${kind} has no transparency`);
  }
});
