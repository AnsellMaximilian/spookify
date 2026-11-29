// Generates src/sites/devpost/bestiary-fonts.js from the woff2 files in assets/devpost/fonts/.
// Usage: node scripts/generate-devpost-fonts.mjs [--check]
// Offline and deterministic: the fonts are committed development sources (see that folder's README),
// and the output is plain base64, so the file depends only on those bytes and this script.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, 'assets', 'devpost', 'fonts');
const OUTPUT = path.join(ROOT, 'src', 'sites', 'devpost', 'bestiary-fonts.js');
const REGENERATE_HINT = 'run node scripts/generate-devpost-fonts.mjs';
/** Hard cap for the whole generated file. */
export const MAX_FILE_BYTES = 220 * 1000;
export const FONTS = [
  { family: 'Spookify Fell', style: 'normal', file: 'im-fell-english-regular.woff2' },
  { family: 'Spookify Fell', style: 'italic', file: 'im-fell-english-italic.woff2' },
  { family: 'Spookify Meta', style: 'normal', file: 'metamorphous-regular.woff2' },
];
export async function generate() {
  const entries = [];
  for (const { family, style, file } of FONTS) {
    const bytes = await readFile(path.join(SOURCE_DIR, file));
    if (bytes.subarray(0, 4).toString('latin1') !== 'wOF2') throw new Error(`${file} is not a woff2 file`);
    entries.push({ family, style, data: bytes.toString('base64') });
  }
  const text = [
    '// GENERATED, do not edit, run `node scripts/generate-devpost-fonts.mjs`',
    '// Bestiary fonts, embedded so the package needs no network and no web_accessible_resources.',
    '// IM Fell English (c) 2010 Igino Marini, Metamorphous (c) 2011-2012 Sorkin Type Co. Both under the',
    '// SIL Open Font License 1.1, unmodified Google Fonts subsets. See assets/devpost/fonts/ for the licences.',
    '// Loaded through the FontFace API from bytes (not a CSS url), see bestiary.js.',
    'const BESTIARY_FONTS = Object.freeze([',
    ...entries.map(({ family, style, data }) => `  Object.freeze({ family: '${family}', style: '${style}', data: '${data}' }),`),
    ']);',
    '',
  ].join('\n');
  return { text, entries };
}
async function main() {
  const { text } = await generate();
  if (text.length > MAX_FILE_BYTES) throw new Error(`bestiary-fonts.js would be ${text.length} bytes (limit ${MAX_FILE_BYTES})`);
  if (process.argv.includes('--check')) {
    let committed = null;
    try { committed = (await readFile(OUTPUT, 'utf8')).replace(/\r\n/g, '\n'); } catch { /* treated as a difference */ }
    if (committed !== text) throw new Error(`src/sites/devpost/bestiary-fonts.js is out of date: ${REGENERATE_HINT}`);
    console.log('bestiary-fonts.js is up to date.');
    return;
  }
  await writeFile(OUTPUT, text, 'utf8');
  console.log(`Wrote src/sites/devpost/bestiary-fonts.js (${text.length} bytes)`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
