// Generates src/sites/devpost-hackathon/scramble-font.js from assets/devpost/fonts/spookify-scramble.woff2.
// Usage: node scripts/generate-devpost-hackathon-font.mjs [--check]
// Offline and deterministic, node: built-ins only. The woff2 itself is built from Google's Noto Sans Runic
// (SIL OFL 1.1) by the dev-time tool scripts/dev/build-runic-scramble.py, which re-maps Latin characters onto
// runic glyphs so the text reads as an unknown script. This script only embeds that file as a data: URL.
// Characters outside the font's cmap are drawn by the next font in the stack (Requirement 5.11).
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WOFF2_OUTPUT = path.join(ROOT, 'assets', 'devpost', 'fonts', 'spookify-scramble.woff2');
const JS_OUTPUT = path.join(ROOT, 'src', 'sites', 'devpost-hackathon', 'scramble-font.js');
const REGENERATE_HINT = 'run node scripts/generate-devpost-hackathon-font.mjs';

export const FAMILY = 'Spookify Scramble';
/** Arial and Helvetica space is 278 units per 1000. */
export const SPACE_ADVANCE = 278;
export const MAX_FILE_BYTES = 40 * 1000;

async function readNormalised(file, encoding) {
  try {
    const data = await readFile(file, encoding);
    return encoding ? data.replace(/\r\n/g, '\n') : data;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export function render(woff2) {
  return [
    '// GENERATED, do not edit, run `node scripts/generate-devpost-hackathon-font.mjs`',
    '// Scramble_Font: Latin letters, digits and common punctuation are drawn with glyphs of Noto Sans Runic',
    '// (Google Fonts, SIL Open Font License 1.1), re-mapped by scripts/dev/build-runic-scramble.py, so text reads',
    '// as an unknown script while the DOM text stays intact. See assets/devpost/fonts/README.md.',
    '// Space keeps a 278/1000 em advance. Characters the font does not cover are drawn by the next font in the stack.',
    `const SCRAMBLE_FONT = 'data:font/woff2;base64,${woff2.toString('base64')}';`,
    '',
  ].join('\n');
}

export async function generate() {
  const woff2 = await readNormalised(WOFF2_OUTPUT);
  if (!woff2) throw new Error(`assets/devpost/fonts/spookify-scramble.woff2 is missing: run python scripts/dev/build-runic-scramble.py`);
  return { woff2, text: render(woff2) };
}

async function main() {
  const { woff2, text } = await generate();
  if (text.length > MAX_FILE_BYTES) throw new Error(`scramble-font.js would be ${text.length} bytes (limit ${MAX_FILE_BYTES})`);

  if (process.argv.includes('--check')) {
    const committedJs = await readNormalised(JS_OUTPUT, 'utf8');
    if (committedJs !== text) throw new Error(`src/sites/devpost-hackathon/scramble-font.js is out of date: ${REGENERATE_HINT}`);
    console.log('scramble-font.js is up to date.');
    return;
  }
  await writeFile(JS_OUTPUT, text, 'utf8');
  console.log(`Wrote src/sites/devpost-hackathon/scramble-font.js (${text.length} bytes)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
