// Generates src/sites/devpost-hackathon/stage-images.js: STAGE_IMAGES, the nine demon Banner images
// (3 kinds x 3 stages) as data: URLs.
// Usage: node scripts/generate-devpost-hackathon-images.mjs [--check]
//
// Stage 1 (closed eyes) is copied byte for byte from src/sites/devpost/demon-images.js, so both
// packages show the same art and no size is spent twice. Stage 2 (half-open) and Stage 3 (fully open)
// are encoded here with the decoder and encoder of scripts/generate-devpost-images.mjs. The largest
// width whose data: URL fits the cap is chosen, so a stage is shrunk, never dropped.
// Only node: built-ins are used and the output depends only on the sources and the scripts.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXORCISM_SOURCES, MAX_DATA_URL_BYTES, decodePng, downscale, encodeIndexedPng, foregroundMask } from './generate-devpost-images.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, 'assets', 'devpost');
const HOME_IMAGES = path.join(ROOT, 'src', 'sites', 'devpost', 'demon-images.js');
const OUTPUT = path.join(ROOT, 'src', 'sites', 'devpost-hackathon', 'stage-images.js');
const REGENERATE_HINT = 'run node scripts/generate-devpost-hackathon-images.mjs';

export { MAX_DATA_URL_BYTES };
/** Candidate output widths, largest first. */
const WIDTHS = [896, 800, 704, 640, 576, 512, 448, 384, 320, 256];

// Mapping checked by eye against the PNGs (the file names do not say which demon is which):
// horned-widow = two horns, long hair, ragged dress; pale-hollow = hornless, three-eyed, grey shift;
// wrapped-brute = single horn, muscular, charcoal wrap.
// Stage 2 = eyes half open, Stage 3 = eyes fully open. Suffixes are unique in assets/devpost/.
export const STAGES = [
  { kind: 'horned-widow', stage2: '-10.png', stage3: '-5.png' },
  { kind: 'pale-hollow', stage2: '-12.png', stage3: '-6.png' },
  { kind: 'wrapped-brute', stage2: '-16.png', stage3: '-4.png' },
];

// The burning flash images and the skeleton, by exact file name (their names end in the same -N.png suffixes as
// the stage sources above, so they are excluded from the suffix search). Mapping checked by eye: the two-horned,
// long-haired demon is horned-widow, the single-horned muscular one is wrapped-brute, the hornless three-eyed one
// is pale-hollow. The skeleton is shared by all three kinds: it replaces the corpse in the banner on Exorcism.
export const BURNING = [
  { kind: 'horned-widow', file: 'Flaming Horned Demon Sprite-4.png' },
  { kind: 'pale-hollow', file: 'Panicked Three-Eyed Demon Ablaze-3.png' },
  { kind: 'wrapped-brute', file: 'Panicked Burning Demon Sprite-2.png' },
];
export const SKELETON_FILE = 'Semi-Charred Overhead Skeleton Cutout-1.png';
for (const name of [...BURNING.map((item) => item.file), SKELETON_FILE]) {
  if (!EXORCISM_SOURCES.has(name)) throw new Error(`${name} is missing from EXORCISM_SOURCES in generate-devpost-images.mjs`);
}
const RESERVED = EXORCISM_SOURCES; // the same four names as BURNING and SKELETON_FILE above
async function findSource(files, suffix) {
  const matches = files.filter((name) => name.endsWith(suffix) && !RESERVED.has(name)).sort();
  if (matches.length !== 1) throw new Error(`Expected exactly one assets/devpost/*${suffix}, found ${matches.length}`);
  return matches[0];
}

async function readHomeImages() {
  let text;
  try {
    text = await readFile(HOME_IMAGES, 'utf8');
  } catch (error) {
    throw new Error(`Missing src/sites/devpost/demon-images.js (${error.code ?? error.message}): run node scripts/generate-devpost-images.mjs`);
  }
  const split = text.indexOf('const BESTIARY_PHOTOS');
  if (split < 0) throw new Error('demon-images.js has no BESTIARY_PHOTOS: run node scripts/generate-devpost-images.mjs');
  const pick = (part) => {
    const found = new Map();
    for (const m of part.matchAll(/kind: '([a-z-]+)', src: '(data:image\/png;base64,[A-Za-z0-9+/=]+)'/g)) found.set(m[1], m[2]);
    return found;
  };
  // DEMON_IMAGES (the closed-eyes sprites) come before BESTIARY_PHOTOS (the square photographs).
  return { stageOne: pick(text.slice(0, split)), photos: pick(text.slice(split)) };
}

async function encodeStage(files, suffix) {
  return encodeFile(await findSource(files, suffix));
}
async function encodeFile(file) {
  const image = decodePng(await readFile(path.join(SOURCE_DIR, file)));
  const mask = foregroundMask(image);
  for (const width of WIDTHS) {
    const scaled = downscale(image, mask, width);
    const src = `data:image/png;base64,${encodeIndexedPng(scaled).toString('base64')}`;
    if (src.length <= MAX_DATA_URL_BYTES) return { src, dimensions: `${scaled.width}x${scaled.height}` };
  }
  throw new Error(`${file} cannot be reduced under ${MAX_DATA_URL_BYTES} bytes`);
}

/** Builds the file text in memory. Throws when a source is missing or cannot fit the cap. */
export async function generate() {
  let files;
  try {
    files = await readdir(SOURCE_DIR);
  } catch (error) {
    throw new Error(`Missing source folder assets/devpost/: ${error.code ?? error.message}`);
  }
  const { stageOne, photos } = await readHomeImages();
  const entries = [];
  for (const { kind, stage2, stage3 } of STAGES) {
    const first = stageOne.get(kind);
    if (!first) throw new Error(`demon-images.js has no ${kind} image`);
    const second = await encodeStage(files, stage2);
    const third = await encodeStage(files, stage3);
    entries.push({ kind, srcs: [first, second.src, third.src], dimensions: `${second.dimensions}, ${third.dimensions}` });
  }
  const burning = [];
  for (const { kind, file } of BURNING) {
    if (!files.includes(file)) throw new Error(`Missing assets/devpost/${file}`);
    burning.push({ kind, ...(await encodeFile(file)) });
  }
  if (!files.includes(SKELETON_FILE)) throw new Error(`Missing assets/devpost/${SKELETON_FILE}`);
  const skeleton = await encodeFile(SKELETON_FILE);
  for (const { kind } of STAGES) if (!photos.get(kind)) throw new Error(`demon-images.js has no ${kind} photograph`);
  const all = [...entries.flatMap((entry) => entry.srcs), ...STAGES.map(({ kind }) => photos.get(kind)), ...burning.map((item) => item.src), skeleton.src];
  const encodedBytes = all.reduce((sum, src) => sum + src.length, 0);
  const maxBytes = Math.max(...all.map((src) => src.length));
  const lines = [
    '// GENERATED, do not edit, run `node scripts/generate-devpost-hackathon-images.mjs`',
    '// STAGE_IMAGES[kind] is [stage 1 closed, stage 2 half open, stage 3 fully open] as data: URLs.',
    '// Stage 1 is copied from src/sites/devpost/demon-images.js; stages 2 and 3 come from assets/devpost/ (see NOTES.md).',
    `// Stage 2 and 3 sizes: ${entries.map((entry) => `${entry.kind} ${entry.dimensions}`).join('; ')}.`,
    'const STAGE_IMAGES = Object.freeze({',
    ...entries.map(({ kind, srcs }) => `  '${kind}': Object.freeze([${srcs.map((src) => `'${src}'`).join(', ')}]),`),
    '});',
    '// BESTIARY_PHOTOS[kind] is the square candid photograph of the Bestiary Polaroid, copied byte for byte from',
    '// src/sites/devpost/demon-images.js so the book shows the same picture as the home page.',
    'const BESTIARY_PHOTOS = Object.freeze({',
    ...STAGES.map(({ kind }) => `  '${kind}': '${photos.get(kind)}',`),
    '});',
    '// BURNING_IMAGES[kind] is the demon on fire, flashed full screen when the Exorcism succeeds. SKELETON_IMAGE replaces the',
    `// corpse in the banner afterwards (all kinds). Sizes: ${burning.map((item) => `${item.kind} ${item.dimensions}`).join('; ')}; skeleton ${skeleton.dimensions}.`,
    'const BURNING_IMAGES = Object.freeze({',
    ...burning.map(({ kind, src }) => `  '${kind}': '${src}',`),
    '});',
    `const SKELETON_IMAGE = '${skeleton.src}';`,
    '',
  ];
  return { text: lines.join('\n'), encodedBytes, maxBytes };
}

async function main() {
  const check = process.argv.includes('--check');
  const { text, encodedBytes, maxBytes } = await generate();
  console.log(`Encoded stage image size: ${encodedBytes} bytes, largest ${maxBytes} (limit ${MAX_DATA_URL_BYTES} each)`);
  if (maxBytes > MAX_DATA_URL_BYTES) throw new Error(`An encoded image exceeds ${MAX_DATA_URL_BYTES} bytes`);
  if (check) {
    let committed = null;
    try {
      committed = (await readFile(OUTPUT, 'utf8')).replace(/\r\n/g, '\n');
    } catch {
      // Treated as a difference below.
    }
    if (committed !== text) throw new Error(`src/sites/devpost-hackathon/stage-images.js is out of date: ${REGENERATE_HINT}`);
    const oversized = [...committed.matchAll(/'(data:[^']*)'/g)].filter((m) => m[1].length > MAX_DATA_URL_BYTES);
    if (oversized.length > 0) throw new Error('src/sites/devpost-hackathon/stage-images.js has an oversized image');
    console.log('stage-images.js is up to date.');
    return;
  }
  await writeFile(OUTPUT, text, 'utf8');
  console.log('Wrote src/sites/devpost-hackathon/stage-images.js');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
