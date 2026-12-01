// Generates src/icons/icon-{16,32,48,128}.png and store-assets/ (promo tile, logo) from the popup's sigil.
// Development only: needs Playwright's Chromium (npm run browsers:install). Usage: node scripts/generate-icons.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(path.join(ROOT, 'src/popup/index.html'), 'utf8');
const defs = html.match(/<defs>[\s\S]*?<\/defs>/)[0].replace(/<clipPath[\s\S]*?<\/clipPath>/, '');
const sigil = (size) => '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="-10 -10 220 220" style="color:#ff8f8f;filter:drop-shadow(0 0 4px rgba(255,70,70,.8))">' + defs + '<use href="#glyph"/></svg>';
const page = (size, inner, bg) => '<body style="margin:0;width:' + size + 'px;height:' + size + 'px;display:grid;place-items:center;background:' + bg + '">' + inner + '</body>';
const BG = 'radial-gradient(circle at 50% 45%,#2a0a0e,#0b0f0d 75%)';
const browser = await chromium.launch({ channel: process.env.SPOOKIFY_CHANNEL });
const context = await browser.newContext({ deviceScaleFactor: 1 });
const shot = async (width, height, body, file, transparent = false) => {
  const p = await context.newPage();
  await p.setViewportSize({ width, height });
  await p.setContent('<html><body style="margin:0">' + body + '</body></html>');
  await mkdir(path.dirname(file), { recursive: true });
  await p.screenshot({ path: file, omitBackground: transparent });
  await p.close();
};
for (const size of [16, 32, 48, 128]) {
  const pad = size === 128 ? 0.8 : 0.94;
  await shot(size, size, '<div style="width:' + size + 'px;height:' + size + 'px;display:grid;place-items:center;background:' + BG + ';border-radius:' + Math.round(size * 0.18) + 'px">' + sigil(Math.round(size * pad)) + '</div>', path.join(ROOT, 'src/icons/icon-' + size + '.png'), true);
}
await shot(300, 300, '<div style="width:300px;height:300px;display:grid;place-items:center;background:' + BG + '">' + sigil(230) + '</div>', path.join(ROOT, 'store-assets/edge-logo-300.png'));
await shot(440, 280, '<div style="width:440px;height:280px;display:flex;align-items:center;justify-content:center;gap:18px;background:' + BG + ';font:700 56px Georgia,serif;color:#ff8f8f;text-shadow:0 0 12px rgba(255,70,70,.7)">' + sigil(150) + '<span>Spookify</span></div>', path.join(ROOT, 'store-assets/small-promo-440x280.png'));
await browser.close();
console.log('Wrote src/icons and store-assets');
