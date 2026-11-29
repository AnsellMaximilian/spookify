// Development-only export tooling. Nothing here is shipped by Spookify's build.
// Uses sharp from the Codex bundled runtime, or from a developer's own installation.
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';

const require = createRequire(import.meta.url);
const bundle = process.env.SPOOKIFY_IMAGE_TOOL_ROOT || join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const sharp = require(require.resolve('sharp', { paths: [dirname(fileURLToPath(import.meta.url)), bundle] }));
const root = dirname(fileURLToPath(import.meta.url));
const manifest = { version: 1, generated: '2026-11-28', generator: 'built-in image_gen; technical exports with sharp', assets: [] };
for (const folder of ['textures', 'hardware', 'vectors', 'preview']) await mkdir(join(root, folder), { recursive: true });

// Correct only narrow edge bands of generated material tiles; no mirrored quadrants.
// Matching opposite pixels are mapped to the same palette entry, then encoded losslessly.
// The center of each AI-generated material remains intact.
function periodicEdges(data, width, height, band = 24) {
  const rgba = Buffer.from(data);
  const smooth = t => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
  for (let y = 0; y < height; y++) for (let c = 0; c < 4; c++) {
    const a = (y * width) * 4 + c, b = (y * width + width - 1) * 4 + c;
    const delta = rgba[b] - rgba[a];
    for (let x = 0; x < band; x++) {
      const w = (1 - smooth(x / band)) / 2;
      rgba[(y * width + x) * 4 + c] = Math.max(0, Math.min(255, Math.round(rgba[(y * width + x) * 4 + c] + delta * w)));
      rgba[(y * width + width - 1 - x) * 4 + c] = Math.max(0, Math.min(255, Math.round(rgba[(y * width + width - 1 - x) * 4 + c] - delta * w)));
    }
    // Integer rounding must not introduce an off-by-one at the join.
    rgba[b] = rgba[a];
  }
  for (let x = 0; x < width; x++) for (let c = 0; c < 4; c++) {
    const a = x * 4 + c, b = ((height - 1) * width + x) * 4 + c;
    const delta = rgba[b] - rgba[a];
    for (let y = 0; y < band; y++) {
      const w = (1 - smooth(y / band)) / 2;
      rgba[(y * width + x) * 4 + c] = Math.max(0, Math.min(255, Math.round(rgba[(y * width + x) * 4 + c] + delta * w)));
      rgba[((height - 1 - y) * width + x) * 4 + c] = Math.max(0, Math.min(255, Math.round(rgba[((height - 1 - y) * width + x) * 4 + c] - delta * w)));
    }
    rgba[b] = rgba[a];
  }
  return rgba;
}

async function record(id, file, details) {
  const bytes = await readFile(join(root, file));
  const info = await sharp(bytes).metadata();
  manifest.assets.push({ id, file, width: info.width, height: info.height, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), ...details });
}

const textures = [
  { id: 'enamel-dark', size: 256, cssSize: 256, colours: 48, use: 'Page, navigation, dark panels, drawer carcass.' },
  { id: 'steel-aged', size: 384, cssSize: 320, colours: 64, use: 'Coffin lids, drawer fronts, trim, search surround.' },
  { id: 'paper-ivory', size: 384, cssSize: 320, colours: 32, use: 'Live text backing, card labels, search input, paper tags.' },
  { id: 'ribbed-metal', size: 256, cssSize: 384, colours: 48, use: 'Hero backing and recessed vertical wall sections.' },
  { id: 'grime-overlay', size: 256, cssSize: 224, colours: 96, use: 'Optional local dirt layer at low opacity, away from small text.' },
];
for (const item of textures) {
  const { data, info } = await sharp(join(root, 'masters', item.id + '.png')).resize(item.size, item.size, { fit: 'cover' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const tile = periodicEdges(data, info.width, info.height, Math.round(item.size / 16));
  const png = await sharp(tile, { raw: { width: info.width, height: info.height, channels: 4 } }).png({ palette: true, colours: item.colours, dither: 0, compressionLevel: 9 }).toBuffer();
  // WebP lossless preserves matching opposite edges and alpha after palette quantisation.
  const file = 'textures/' + item.id + '.webp';
  await sharp(png).webp({ lossless: true, effort: 6 }).toFile(join(root, file));
  await record(item.id, file, { type: 'texture', mime: 'image/webp', repeat: 'repeat', seamless: 'both-axes; opposite edge pixels identical after export', cssSize: `${item.cssSize}px ${item.cssSize}px`, use: item.use });
}

const hardware = [
  { id: 'drawer-pull', width: 384, cssWidth: 128, use: 'Large submission-drawer handle; reuse at 52px for leaderboard drawers.' },
  { id: 'binder-clip', width: 96, cssWidth: 24, use: 'Metal clip above a case tag.' },
  { id: 'wax-seal', width: 192, cssWidth: 52, use: 'Oxblood seal on coffin paper face.' },
  { id: 'case-tag', width: 640, cssWidth: 300, use: 'Blank paper tag with eyelet. Place real HTML text over the right portion.' },
  { id: 'twine-loop', width: 240, cssWidth: 64, use: 'Tie through the case-tag eyelet; decorative only.' },
  { id: 'label-holder', width: 480, cssWidth: 192, use: 'Open label frame; keep real text and paper behind the transparent aperture.' },
  { id: 'coffin-bezel', width: 768, cssWidth: 600, slice: 76, use: 'Weathered photoreal coffin bezel; nine-slice border-image slice 76, width 28–38px. Keep center transparent.' },
  { id: 'drawer-bezel', width: 768, cssWidth: 480, slice: 42, use: 'Weathered photoreal drawer or sign bezel; nine-slice border-image slice 42, width 12–18px. Keep center transparent.' },
];
for (const item of hardware) {
  const source = await sharp(join(root, 'masters', item.id + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = source.info.width, top = source.info.height, right = -1, bottom = -1;
  // Bounds are calculated from alpha, never inferred from a white/black colour key.
  for (let y = 0; y < source.info.height; y++) for (let x = 0; x < source.info.width; x++) {
    if (source.data[(y * source.info.width + x) * 4 + 3] > 8) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  }
  if (right < left) throw new Error(item.id + ': empty alpha');
  const inset = Math.max(2, Math.round((right - left) / 100));
  left = Math.max(0, left - inset); top = Math.max(0, top - inset);
  right = Math.min(source.info.width - 1, right + inset); bottom = Math.min(source.info.height - 1, bottom + inset);
  const file = 'hardware/' + item.id + '.webp';
  await sharp(join(root, 'masters', item.id + '.png')).extract({ left, top, width: right - left + 1, height: bottom - top + 1 }).resize({ width: item.width }).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile(join(root, file));
  await record(item.id, file, { type: item.slice ? 'frame' : 'hardware', mime: 'image/webp', repeat: 'no-repeat', cssWidth: item.cssWidth, ...(item.slice ? { borderImageSlice: item.slice } : {}), use: item.use, sourceCrop: { left, top, width: right - left + 1, height: bottom - top + 1 } });
}

const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" fill="none">${body}</svg>`;
const metal = '<defs><linearGradient id="m" x2="0" y2="1"><stop stop-color="#a6a594"/><stop offset=".18" stop-color="#4e554c"/><stop offset=".5" stop-color="#292e29"/><stop offset=".82" stop-color="#777a6c"/><stop offset="1" stop-color="#171c19"/></linearGradient></defs>';
const vectors = [
  ['coffin-frame', svg(metal + '<path d="M22 1H178L199 22V78L178 99H22L1 78V22Z M25 13H175L187 25V75L175 87H25L13 75V25Z" fill="url(#m)" fill-rule="evenodd"/><path d="M22 2H178L198 22V78L178 98H22L2 78V22Z" stroke="#97998a"/><path d="M25 12H175L188 25V75L175 88H25L12 75V25Z" stroke="#0a100e" stroke-width="2"/><path d="M22 6H178L194 22V78L178 94H22L6 78V22Z" stroke="#c0bda1" stroke-opacity=".25"/>'), 'Scalable chamfered frame. border-image slice 26; border-width 26px; center remains transparent.'],
  ['plate-frame', svg(metal + '<path d="M8 1H192L199 8V92L192 99H8L1 92V8Z M11 9H189L191 11V89L189 91H11L9 89V11Z" fill="url(#m)" fill-rule="evenodd"/><path d="M8 2H192L198 8V92L192 98H8L2 92V8Z" stroke="#858c7d"/><path d="M10 9H190V91H10Z" stroke="#080f0c"/>'), 'Straight panel frame. border-image slice 12; border-width 12px.'],
  ['rivet', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><radialGradient id="r" cx=".35" cy=".25" r=".7"><stop stop-color="#b2aa8e"/><stop offset=".38" stop-color="#6c6c59"/><stop offset=".8" stop-color="#2a2f26"/><stop offset="1" stop-color="#111710"/></radialGradient></defs><circle cx="12" cy="13" r="10" fill="#080d0b" fill-opacity=".7"/><circle cx="12" cy="11" r="8" fill="url(#r)" stroke="#22291f"/><path d="M7 9a6 6 0 0 1 5-4" fill="none" stroke="#c2b89c" stroke-opacity=".45"/></svg>', 'Small deterministic rivet, 8–12 CSS pixels.'],
  ['screw-slotted', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="s" x2=".3" y2="1"><stop stop-color="#b2b09b"/><stop offset=".5" stop-color="#656d60"/><stop offset="1" stop-color="#252e26"/></linearGradient></defs><circle cx="12" cy="13" r="10" fill="#070e0b" fill-opacity=".75"/><circle cx="12" cy="11" r="8" fill="url(#s)" stroke="#182118"/><path d="m7 15 10-8" stroke="#151c16" stroke-width="2.3"/><path d="m7 16 10-8" stroke="#c2bda2" stroke-opacity=".4"/></svg>', 'Slotted fastener, 9–14 CSS pixels.'],
  ['compass-ornament', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 64" fill="none" stroke="#302f24" stroke-width="1.5"><path d="M55 32h290M150 23v18m-8-14v10m116-14v18m-8-14v10M200 4v56M172 32h56"/><circle cx="200" cy="32" r="25"/><circle cx="200" cy="32" r="20"/><path d="m200 10 5 17 17 5-17 5-5 17-5-17-17-5 17-5z"/><path d="M68 15a18 18 0 1 0 0 34 20 20 0 0 1 0-34ZM332 15a18 18 0 1 1 0 34 20 20 0 0 0 0-34Z"/></svg>', 'Wide etched compass and crescent ornament for the coffin lid, 180–300px wide.'],
  ['sigil-trident', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96" fill="none" stroke="#d8ccb0" stroke-width="2"><path d="M32 8v80M15 24h34L32 45ZM12 48h40L32 69ZM24 17l8-9 8 9M25 77l7 9 7-9"/></svg>', 'Hero brass linework sigil, 24–38px wide.'],
  ['inventory-stamp-frame', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 72" fill="none"><rect x="2" y="2" width="156" height="68" rx="3" stroke="#a9382e" stroke-width="2"/><path d="M6 8h17m104 56h25M3 24v9m154 11v10" stroke="#141e19" stroke-width="2"/></svg>', 'Blank red stamp border. Render inventory text in CSS/HTML, never bake dynamic content into art.'],
  ['label-plate', svg(metal + '<path d="M9 24H191L199 32V68L191 76H9L1 68V32Z" fill="url(#m)" stroke="#a29f8d"/><path d="M12 28H188L195 35V65L188 72H12L5 65V35Z" stroke="#1d241e"/><circle cx="12" cy="50" r="3" fill="#1c221c"/><circle cx="188" cy="50" r="3" fill="#1c221c"/>'), 'Blank beveled metal plaque. Use as a no-repeat background behind live text.'],
];
for (const [id, contents, use] of vectors) {
  const file = 'vectors/' + id + '.svg';
  await writeFile(join(root, file), contents + '\n');
  await record(id, file, { type: 'vector', mime: 'image/svg+xml', repeat: 'no-repeat', use });
}

let css = '/* Generated asset tokens only: no theme geometry is changed.\n * Copy declarations into the existing body.controller-home rule, or declare this CSS before theme.css.\n * All bitmap URLs are local data: values; no extension URLs, remote fetches, scripts or filters. */\nbody.controller-home, .mk-preview {\n';
for (const asset of manifest.assets) {
  const bytes = await readFile(join(root, asset.file));
  const uri = asset.mime === 'image/svg+xml' ? 'data:image/svg+xml,' + encodeURIComponent(bytes.toString('utf8').trim()) : 'data:' + asset.mime + ';base64,' + bytes.toString('base64');
  css += `  --mk-${asset.id}: url("${uri}");\n`;
}
css += '}\n';
await writeFile(join(root, 'extension-assets.css'), css);
manifest.runtimeImageBytes = manifest.assets.reduce((sum, a) => sum + a.bytes, 0);
manifest.embeddedCssBytes = Buffer.byteLength(css);
await writeFile(join(root, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

const validation = { textures: [], hardware: [], allAssetsBytes: manifest.runtimeImageBytes, embeddedCssBytes: manifest.embeddedCssBytes };
for (const asset of manifest.assets) {
  const { data, info } = await sharp(join(root, asset.file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (asset.type === 'texture') {
    let xMax = 0, yMax = 0;
    for (let y = 0; y < info.height; y++) for (let c = 0; c < 4; c++) xMax = Math.max(xMax, Math.abs(data[(y * info.width) * 4 + c] - data[(y * info.width + info.width - 1) * 4 + c]));
    for (let x = 0; x < info.width; x++) for (let c = 0; c < 4; c++) yMax = Math.max(yMax, Math.abs(data[x * 4 + c] - data[((info.height - 1) * info.width + x) * 4 + c]));
    validation.textures.push({ id: asset.id, horizontalMaxChannelDelta: xMax, verticalMaxChannelDelta: yMax });
    if (xMax || yMax) throw new Error(asset.id + ': edge continuity failed');
  }
  if (asset.type === 'hardware' || asset.type === 'frame' || asset.id === 'grime-overlay') {
    let clear = 0, partial = 0, solid = 0;
    for (let i = 3; i < data.length; i += 4) { if (!data[i]) clear++; else if (data[i] < 255) partial++; else solid++; }
    validation.hardware.push({ id: asset.id, clearPixels: clear, partialPixels: partial, solidPixels: solid });
    if (!clear) throw new Error(asset.id + ': expected genuine transparency');
    if (asset.type === 'frame' || asset.id === 'label-holder') {
      const centerAlpha = data[(Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4 + 3];
      if (centerAlpha !== 0) throw new Error(asset.id + ': expected a fully transparent center aperture');
      validation.hardware.at(-1).centerAlpha = centerAlpha;
    }
  }
}
await writeFile(join(root, 'validation.json'), JSON.stringify(validation, null, 2) + '\n');
console.log(`Exported ${manifest.assets.length} assets: ${Math.round(manifest.runtimeImageBytes / 1024)} KiB; embedded CSS ${Math.round(manifest.embeddedCssBytes / 1024)} KiB. All repeating edges match exactly.`);
