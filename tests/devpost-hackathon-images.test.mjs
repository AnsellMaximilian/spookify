import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BURNING, SKELETON_FILE, generate, MAX_DATA_URL_BYTES, STAGES } from '../scripts/generate-devpost-hackathon-images.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'generate-devpost-hackathon-images.mjs');
const HOME_SCRIPT = path.join(ROOT, 'scripts', 'generate-devpost-images.mjs');
const HOME_IMAGES = path.join(ROOT, 'src', 'sites', 'devpost', 'demon-images.js');
const OUTPUT = path.join(ROOT, 'src', 'sites', 'devpost-hackathon', 'stage-images.js');
const ASSET_DIR = path.join(ROOT, 'assets', 'devpost');
const PREFIX = 'data:image/png;base64,';

const urlsOf = (text) => [...text.matchAll(/'(data:[^']*)'/g)].map((m) => m[1]);

test('generate() is byte-identical across repeated runs', async () => {
  const [a, b] = [await generate(), await generate()];
  assert.equal(a.text, b.text);
  assert.equal(urlsOf(a.text).length, 16, 'nine stage images, three photographs, three burning images and the skeleton');
});

test('regenerated output equals the committed stage-images.js', async () => {
  const { text } = await generate();
  assert.equal((await readFile(OUTPUT, 'utf8')).replace(/\r\n/g, '\n'), text);
});

test('every data URL is a PNG within the 150 KB cap, in generated and committed output', async () => {
  assert.equal(MAX_DATA_URL_BYTES, 150 * 1000);
  const { text, maxBytes } = await generate();
  assert.ok(maxBytes <= MAX_DATA_URL_BYTES);
  const committed = urlsOf(await readFile(OUTPUT, 'utf8'));
  for (const list of [urlsOf(text), committed]) {
    assert.equal(list.length, 16, 'nine stage images, three photographs, three burning images and the skeleton');
    for (const src of list) {
      assert.ok(src.startsWith(PREFIX));
      assert.ok(src.length <= MAX_DATA_URL_BYTES, `data URL is ${src.length} bytes`);
      const bytes = Buffer.from(src.slice(PREFIX.length), 'base64');
      assert.equal(bytes.toString('latin1', 1, 4), 'PNG');
    }
  }
});

test('three kinds with three stages each, stage 1 copied from the home package', async () => {
  const { text } = await generate();
  const home = urlsOf(await readFile(HOME_IMAGES, 'utf8'));
  for (const { kind } of STAGES) {
    const line = text.split('\n').find((l) => l.startsWith(`  '${kind}':`));
    assert.ok(line, `${kind} present`);
    const [first, second, third] = urlsOf(line);
    assert.ok(home.includes(first), `${kind} stage 1 comes from demon-images.js`);
    assert.notEqual(second, third);
    assert.notEqual(first, second);
  }
});

test('BESTIARY_PHOTOS holds the three square photographs of the home page, byte for byte', async () => {
  const { text } = await generate();
  const homeText = await readFile(HOME_IMAGES, 'utf8');
  const homePhotos = urlsOf(homeText.slice(homeText.indexOf('const BESTIARY_PHOTOS')));
  assert.equal(homePhotos.length, 3);
  const mine = urlsOf(text.slice(text.indexOf('const BESTIARY_PHOTOS'), text.indexOf('// BURNING_IMAGES')));
  assert.deepEqual(mine, homePhotos);
});
test('BURNING_IMAGES has one burning image per kind and SKELETON_IMAGE one skeleton, all distinct from the stage art', async () => {
  const { text } = await generate();
  const burning = urlsOf(text.slice(text.indexOf('const BURNING_IMAGES'), text.indexOf('const SKELETON_IMAGE')));
  const skeleton = urlsOf(text.slice(text.indexOf('const SKELETON_IMAGE')));
  assert.equal(burning.length, 3);
  assert.equal(skeleton.length, 1);
  assert.deepEqual(BURNING.map((item) => item.kind).sort(), STAGES.map((item) => item.kind).sort());
  const stage = urlsOf(text.slice(0, text.indexOf('const BESTIARY_PHOTOS')));
  assert.equal(new Set([...burning, ...skeleton, ...stage]).size, 13, 'no image is reused');
});
test('--check passes on a fresh copy and fails on a stale one, leaving the real file untouched', async () => {
  const before = await readFile(OUTPUT, 'utf8');
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'spookify-hackathon-images-'));
  try {
    await mkdir(path.join(tmp, 'scripts'), { recursive: true });
    await mkdir(path.join(tmp, 'assets', 'devpost'), { recursive: true });
    await mkdir(path.join(tmp, 'src', 'sites', 'devpost'), { recursive: true });
    await mkdir(path.join(tmp, 'src', 'sites', 'devpost-hackathon'), { recursive: true });
    const copyScript = path.join(tmp, 'scripts', 'generate-devpost-hackathon-images.mjs');
    await copyFile(SCRIPT, copyScript);
    await copyFile(HOME_SCRIPT, path.join(tmp, 'scripts', 'generate-devpost-images.mjs'));
    await copyFile(HOME_IMAGES, path.join(tmp, 'src', 'sites', 'devpost', 'demon-images.js'));
    for (const name of (await readdir(ASSET_DIR)).filter((n) => /-(4|5|6|10|12|16)\.png$/.test(n) || BURNING.some((item) => item.file === n) || n === SKELETON_FILE)) {
      await copyFile(path.join(ASSET_DIR, name), path.join(tmp, 'assets', 'devpost', name));
    }
    const copyOutput = path.join(tmp, 'src', 'sites', 'devpost-hackathon', 'stage-images.js');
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
  assert.equal(await readFile(OUTPUT, 'utf8'), before);
});
