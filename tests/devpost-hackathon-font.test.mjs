import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, MAX_FILE_BYTES, SPACE_ADVANCE } from '../scripts/generate-devpost-hackathon-font.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'generate-devpost-hackathon-font.mjs');
const WOFF2_FILE = path.join(ROOT, 'assets', 'devpost', 'fonts', 'spookify-scramble.woff2');
const MAP_FILE = path.join(ROOT, 'assets', 'devpost', 'fonts', 'spookify-scramble.map.json');
const JS_FILE = path.join(ROOT, 'src', 'sites', 'devpost-hackathon', 'scramble-font.js');

test('generate() is byte-identical across repeated runs', async () => {
  const [a, b] = [await generate(), await generate()];
  assert.ok(a.woff2.equals(b.woff2));
  assert.equal(a.text, b.text);
});

test('committed JS equals the regenerated output and stays within the size cap', async () => {
  const { woff2, text } = await generate();
  assert.ok((await readFile(WOFF2_FILE)).equals(woff2));
  assert.equal((await readFile(JS_FILE, 'utf8')).replace(/\r\n/g, '\n'), text);
  assert.equal(MAX_FILE_BYTES, 40 * 1000);
  assert.ok(text.length <= MAX_FILE_BYTES, `scramble-font.js is ${text.length} bytes`);
});

test('woff2 has the wOF2 magic bytes and the embedded data URL decodes to the same font', async () => {
  const { woff2, text } = await generate();
  assert.deepEqual([...woff2.subarray(0, 4)], [0x77, 0x4f, 0x46, 0x32]);
  assert.equal(woff2.readUInt32BE(8), woff2.length, 'header length matches file');
  const m = /'data:font\/woff2;base64,([A-Za-z0-9+/=]+)'/.exec(text);
  assert.ok(m, 'data URL present');
  assert.ok(Buffer.from(m[1], 'base64').equals(woff2));
});

test('map covers A-Z, a-z, 0-9 and punctuation; letters and digits each have their own glyph, and widths vary', async () => {
  const map = JSON.parse(await readFile(MAP_FILE, 'utf8'));
  const alnum = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'];
  const punct = [...'!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~', '\u2013', '\u2014', '\u2018', '\u2019', '\u201c', '\u201d', '\u2026'];
  const seen = new Set();
  const advances = new Set();
  for (const ch of [...alnum, ...punct]) {
    const entry = map.glyphs[String(ch.codePointAt(0))];
    assert.ok(entry, `${JSON.stringify(ch)} is covered`);
    assert.notEqual(entry.glyph, 'space');
    assert.ok(entry.advance > 0.2 * map.unitsPerEm, `${JSON.stringify(ch)} has a visible width`);
    advances.add(entry.advance);
    if (alnum.includes(ch)) {
      assert.ok(!seen.has(entry.glyph), `${JSON.stringify(ch)} has its own glyph`);
      seen.add(entry.glyph);
    }
  }
  assert.ok(advances.size >= 15, `advances vary (${advances.size} distinct)`);
});

test('space and no-break space are empty glyphs with the 278/1000 em advance; other characters are uncovered', async () => {
  const map = JSON.parse(await readFile(MAP_FILE, 'utf8'));
  assert.equal(SPACE_ADVANCE, 278);
  for (const cp of [0x20, 0xa0]) {
    const entry = map.glyphs[String(cp)];
    assert.equal(entry.glyph, 'space');
    assert.equal(entry.advance, Math.round((SPACE_ADVANCE * map.unitsPerEm) / 1000));
  }
  for (const cp of [0x00e9, 0x4e2d, 0x1f383]) assert.equal(map.glyphs[String(cp)], undefined, `U+${cp.toString(16)} is not covered`);
});

test('--check passes on a fresh copy and fails on stale JS, leaving real files untouched', async () => {
  const beforeJs = await readFile(JS_FILE, 'utf8');
  const beforeFont = await readFile(WOFF2_FILE);
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'spookify-hackathon-font-'));
  try {
    await mkdir(path.join(tmp, 'scripts'), { recursive: true });
    await mkdir(path.join(tmp, 'assets', 'devpost', 'fonts'), { recursive: true });
    await mkdir(path.join(tmp, 'src', 'sites', 'devpost-hackathon'), { recursive: true });
    const copyScript = path.join(tmp, 'scripts', 'generate-devpost-hackathon-font.mjs');
    await copyFile(SCRIPT, copyScript);
    const copyJs = path.join(tmp, 'src', 'sites', 'devpost-hackathon', 'scramble-font.js');
    const copyFont = path.join(tmp, 'assets', 'devpost', 'fonts', 'spookify-scramble.woff2');
    const run = () => spawnSync(process.execPath, [copyScript, '--check'], { encoding: 'utf8' });

    await writeFile(copyJs, beforeJs, 'utf8');
    await writeFile(copyFont, beforeFont);
    assert.equal(run().status, 0, 'fresh copy passes');

    await writeFile(copyJs, `${beforeJs}// stale\n`, 'utf8');
    const staleJs = run();
    assert.notEqual(staleJs.status, 0);
    assert.match(staleJs.stderr, /out of date/);

    await writeFile(copyJs, beforeJs, 'utf8');
    await writeFile(copyFont, Buffer.concat([beforeFont, Buffer.from([0])]));
    const staleFont = run();
    assert.notEqual(staleFont.status, 0);
    assert.match(staleFont.stderr, /out of date/);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
  assert.equal(await readFile(JS_FILE, 'utf8'), beforeJs);
  assert.ok((await readFile(WOFF2_FILE)).equals(beforeFont));
});
