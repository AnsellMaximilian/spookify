// Generates src/sites/devpost/bestiary-fonts.js and src/sites/devpost-hackathon/bestiary-fonts.js from the
// woff2 files in assets/devpost/fonts/. Both packages show the same book, so both get the same bytes.
// Usage: node scripts/generate-devpost-fonts.mjs [--check]
// Offline and deterministic: the fonts are committed development sources (see that folder's README),
// and the output is plain base64, so the file depends only on those bytes and this script.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, 'assets', 'devpost', 'fonts');
export const OUTPUTS = [
  path.join(ROOT, 'src', 'sites', 'devpost', 'bestiary-fonts.js'),
  path.join(ROOT, 'src', 'sites', 'devpost-hackathon', 'bestiary-fonts.js'),
];
const REGENERATE_HINT = 'run node scripts/generate-devpost-fonts.mjs';
/** Hard cap for each generated file. */
export const MAX_FILE_BYTES = 220 * 1000;
export const FONTS = [
  { family: 'Spookify Hand', style: 'normal', weight: '400 700', file: 'caveat.woff2' },
];
export async function generate() {
  const entries = [];
  for (const { family, style, weight, file } of FONTS) {
    const bytes = await readFile(path.join(SOURCE_DIR, file));
    if (bytes.subarray(0, 4).toString('latin1') !== 'wOF2') throw new Error(`${file} is not a woff2 file`);
    entries.push({ family, style, weight, data: bytes.toString('base64') });
  }
  const text = [
    '// GENERATED, do not edit, run `node scripts/generate-devpost-fonts.mjs`',
    '// Bestiary font, embedded so the package needs no network and no web_accessible_resources.',
    '// Caveat (c) 2014 The Caveat Project Authors, SIL Open Font License 1.1, an unmodified Google Fonts Latin subset.',
    '// See assets/devpost/fonts/ for the licence. Loaded through the FontFace API from bytes (not a CSS url), see bestiary.js.',
    'const BESTIARY_FONTS = Object.freeze([',
    ...entries.map(({ family, style, weight, data }) => `  Object.freeze({ family: '${family}', style: '${style}', weight: '${weight}', data: '${data}' }),`),
    ']);',
    '',
  ].join('\n');
  return { text, entries };
}
async function main() {
  const { text } = await generate();
  if (text.length > MAX_FILE_BYTES) throw new Error(`bestiary-fonts.js would be ${text.length} bytes (limit ${MAX_FILE_BYTES})`);
  const check = process.argv.includes('--check');
  for (const output of OUTPUTS) {
    const relative = path.relative(ROOT, output).split(path.sep).join('/');
    if (check) {
      let committed = null;
      try { committed = (await readFile(output, 'utf8')).replace(/\r\n/g, '\n'); } catch { /* treated as a difference */ }
      if (committed !== text) throw new Error(`${relative} is out of date: ${REGENERATE_HINT}`);
      console.log(`${relative} is up to date.`);
    } else {
      await writeFile(output, text, 'utf8');
      console.log(`Wrote ${relative} (${text.length} bytes)`);
    }
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
