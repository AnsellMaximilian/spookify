// Generates material-assets.css for the Devpost packages from the development asset kit in
// assets/devpost/mortuary-kit/extension-assets.css (data: URL custom properties only).
// Usage: node scripts/generate-devpost-materials.mjs [--check]
// Only the tokens a package uses are copied, so each shipped file stays smaller than the full kit.
// Targets: the home page package, the hackathon package and the public pages package (smaller token sets, own scopes).
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'assets', 'devpost', 'mortuary-kit', 'extension-assets.css');
const REGENERATE_HINT = 'run node scripts/generate-devpost-materials.mjs';
export const TOKENS = [
  'enamel-dark', 'steel-aged', 'paper-ivory', 'ribbed-metal', 'grime-overlay',
  'drawer-pull', 'wax-seal', 'case-tag', 'twine-loop', 'coffin-bezel', 'drawer-bezel',
  'compass-ornament', 'sigil-trident', 'rivet', 'screw-slotted', 'inventory-stamp-frame',
];
// The hackathon theme uses textures plus hardware: screws and rivets for the metal plates, rivets for the coffin frame.
export const HACKATHON_TOKENS = ['enamel-dark', 'steel-aged', 'paper-ivory', 'ribbed-metal', 'grime-overlay', 'screw-slotted', 'rivet'];
export const TARGETS = [
  { dir: 'devpost', scope: 'body.controller-home', tokens: TOKENS },
  // Same scope selector as src/sites/devpost-hackathon/theme.css. #challenge-header is a declared anchor.
  { dir: 'devpost-hackathon', scope: 'body:has(#challenge-header)', tokens: HACKATHON_TOKENS },
  // Same scope selector as src/sites/devpost-pages/theme.css (every public devpost.com page except the home page).
  { dir: 'devpost-pages', scope: 'body.foundation-grid:not(.controller-home)', tokens: HACKATHON_TOKENS },
];
const outputPath = (target) => path.join(ROOT, 'src', 'sites', target.dir, 'material-assets.css');
const outputName = (target) => `src/sites/${target.dir}/material-assets.css`;
export async function generateFor(target, sourceText) {
  const source = (sourceText ?? await readFile(SOURCE, 'utf8')).replace(/\r\n/g, '\n');
  const lines = [];
  for (const token of target.tokens) {
    const match = source.match(new RegExp(`^  --mk-${token}: (url\\("data:[^"]*"\\));$`, 'm'));
    if (!match) throw new Error(`Token --mk-${token} not found in the asset kit`);
    lines.push(`  --mk-${token}: ${match[1]};`);
  }
  return [
    '/* GENERATED, do not edit, run `node scripts/generate-devpost-materials.mjs`.',
    ' * Embedded data: URLs from assets/devpost/mortuary-kit (textures, hardware, vectors). No network or extension URLs. */',
    `${target.scope} {`,
    ...lines,
    '}',
    '',
  ].join('\n');
}
// Kept for the home page package (existing callers).
export async function generate() {
  return generateFor(TARGETS[0]);
}
async function main() {
  const check = process.argv.includes('--check');
  const source = await readFile(SOURCE, 'utf8');
  const stale = [];
  for (const target of TARGETS) {
    const text = await generateFor(target, source);
    if (check) {
      let committed = null;
      try { committed = (await readFile(outputPath(target), 'utf8')).replace(/\r\n/g, '\n'); } catch { /* treated as a difference */ }
      if (committed !== text) stale.push(outputName(target));
      continue;
    }
    await writeFile(outputPath(target), text, 'utf8');
    console.log(`Wrote ${outputName(target)} (${text.length} bytes)`);
  }
  if (check) {
    if (stale.length) throw new Error(`${stale.join(', ')} out of date: ${REGENERATE_HINT}`);
    console.log('material-assets.css files are up to date.');
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
