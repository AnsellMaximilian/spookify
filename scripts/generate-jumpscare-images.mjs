// Generates src/sites/devto/jumpscare-images.js from assets/devto/jumpscare/*.webp.
// Usage: node scripts/generate-jumpscare-images.mjs [--check]
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, 'assets', 'devto', 'jumpscare');
const OUTPUT = path.join(ROOT, 'src', 'sites', 'devto', 'jumpscare-images.js');
export const MAX_ENCODED_BYTES = 700000;
const REGENERATE_HINT = 'run npm run generate:devto-images';

// Fixed order: lurking, reaching, jumpscare.
const STAGES = [
  { stage: 'lurking', file: '01-lurking.webp' },
  { stage: 'reaching', file: '02-reaching.webp' },
  { stage: 'jumpscare', file: '03-jumpscare.webp' },
];

/** Builds the file text and encoded size in memory. Throws when a source image is missing. */
export async function generate() {
  const entries = [];
  for (const { stage, file } of STAGES) {
    const full = path.join(SOURCE_DIR, file);
    let bytes;
    try {
      bytes = await readFile(full);
    } catch (error) {
      throw new Error(`Missing source image assets/devto/jumpscare/${file}: ${error.code ?? error.message}`);
    }
    entries.push({ stage, src: `data:image/webp;base64,${bytes.toString('base64')}` });
  }
  const encodedBytes = entries.reduce((sum, entry) => sum + entry.src.length, 0);
  const lines = [
    '// GENERATED, do not edit, run `npm run generate:devto-images`',
    '// Source art: assets/devto/jumpscare/*.webp (see scripts/generate-jumpscare-images.mjs).',
    'const JUMPSCARE_IMAGES = Object.freeze([',
    ...entries.map(({ stage, src }) => `  { stage: '${stage}', src: '${src}' },`),
    ']);',
    '',
  ];
  return { text: lines.join('\n'), encodedBytes };
}

async function main() {
  const check = process.argv.includes('--check');
  const { text, encodedBytes } = await generate();
  console.log(`Encoded jumpscare image size: ${encodedBytes} bytes (limit ${MAX_ENCODED_BYTES})`);
  if (encodedBytes > MAX_ENCODED_BYTES) {
    throw new Error(`Encoded size ${encodedBytes} exceeds ${MAX_ENCODED_BYTES} bytes`);
  }
  if (check) {
    let committed = null;
    try {
      // Normalise CRLF so a git core.autocrlf checkout does not read as stale.
      committed = (await readFile(OUTPUT, 'utf8')).replace(/\r\n/g, '\n');
    } catch {
      // Treated as a difference below.
    }
    if (committed !== text) {
      throw new Error(`src/sites/devto/jumpscare-images.js is out of date: ${REGENERATE_HINT}`);
    }
    console.log('jumpscare-images.js is up to date.');
    return;
  }
  await writeFile(OUTPUT, text, 'utf8');
  console.log('Wrote src/sites/devto/jumpscare-images.js');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
