// Generates src/sites/devpost/banner-assets.css: the hanging skeleton for the ad side margins, as a data: URL.
// Source: assets/devpost/hanging-skeleton-banner.webp, a 320x960 reduction of "Upside-down horned demon skeleton.png".
// Usage: node scripts/generate-devpost-banner.mjs [--check]
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'assets', 'devpost', 'hanging-skeleton-banner.webp');
const OUTPUT = path.join(ROOT, 'src', 'sites', 'devpost', 'banner-assets.css');
export async function generate() {
  const data = (await readFile(SOURCE)).toString('base64');
  return [
    '/* GENERATED, do not edit, run `node scripts/generate-devpost-banner.mjs`.',
    ' * Embedded data: URL of assets/devpost/hanging-skeleton-banner.webp. No network or extension URLs. */',
    'body.controller-home {',
    `  --dp-hanging-skeleton: url("data:image/webp;base64,${data}");`,
    '}',
    '',
  ].join('\n');
}
async function main() {
  const text = await generate();
  if (process.argv.includes('--check')) {
    let committed = null;
    try { committed = (await readFile(OUTPUT, 'utf8')).replace(/\r\n/g, '\n'); } catch { /* a difference */ }
    if (committed !== text) throw new Error('src/sites/devpost/banner-assets.css is out of date: run node scripts/generate-devpost-banner.mjs');
    console.log('banner-assets.css is up to date.');
    return;
  }
  await writeFile(OUTPUT, text, 'utf8');
  console.log(`Wrote src/sites/devpost/banner-assets.css (${text.length} bytes)`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
