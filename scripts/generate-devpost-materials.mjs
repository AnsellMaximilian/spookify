// Generates src/sites/devpost/material-assets.css from the development asset kit in
// assets/devpost/mortuary-kit/extension-assets.css (data: URL custom properties only).
// Usage: node scripts/generate-devpost-materials.mjs [--check]
// Only the tokens the theme uses are copied, so the shipped file stays smaller than the full kit.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'assets', 'devpost', 'mortuary-kit', 'extension-assets.css');
const OUTPUT = path.join(ROOT, 'src', 'sites', 'devpost', 'material-assets.css');
const REGENERATE_HINT = 'run node scripts/generate-devpost-materials.mjs';
export const TOKENS = [
  'enamel-dark', 'steel-aged', 'paper-ivory', 'ribbed-metal', 'grime-overlay',
  'drawer-pull', 'wax-seal', 'case-tag', 'twine-loop', 'coffin-bezel', 'drawer-bezel',
  'compass-ornament', 'sigil-trident', 'rivet', 'screw-slotted', 'inventory-stamp-frame',
];
export async function generate() {
  const source = (await readFile(SOURCE, 'utf8')).replace(/\r\n/g, '\n');
  const lines = [];
  for (const token of TOKENS) {
    const match = source.match(new RegExp(`^  --mk-${token}: (url\\("data:[^"]*"\\));$`, 'm'));
    if (!match) throw new Error(`Token --mk-${token} not found in the asset kit`);
    lines.push(`  --mk-${token}: ${match[1]};`);
  }
  return [
    '/* GENERATED, do not edit, run `node scripts/generate-devpost-materials.mjs`.',
    ' * Embedded data: URLs from assets/devpost/mortuary-kit (textures, hardware, vectors). No network or extension URLs. */',
    'body.controller-home {',
    ...lines,
    '}',
    '',
  ].join('\n');
}
async function main() {
  const text = await generate();
  if (process.argv.includes('--check')) {
    let committed = null;
    try { committed = (await readFile(OUTPUT, 'utf8')).replace(/\r\n/g, '\n'); } catch { /* treated as a difference */ }
    if (committed !== text) throw new Error(`src/sites/devpost/material-assets.css is out of date: ${REGENERATE_HINT}`);
    console.log('material-assets.css is up to date.');
    return;
  }
  await writeFile(OUTPUT, text, 'utf8');
  console.log(`Wrote src/sites/devpost/material-assets.css (${text.length} bytes)`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
