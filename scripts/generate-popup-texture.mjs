// Generates src/popup/stone.png, the repeating popup texture, from assets/popup/ritual-stone.png.
// Usage: node scripts/generate-popup-texture.mjs [--check]
//
// Only node: built-ins and the PNG decoder from generate-devpost-images.mjs are used. The source
// (a seamless 1254 x 1254 RGB tile) is box-downscaled by 3 to 418 x 418, which keeps it seamless
// because every output pixel averages whole source pixels, and is re-encoded with Paeth filtering.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { decodePng } from './generate-devpost-images.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'assets', 'popup', 'ritual-stone.png');
const OUTPUT = path.join(ROOT, 'src', 'popup', 'stone.png');
const FACTOR = 3;
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}
export function downscaleRgb({ width, height, rgba }, factor) {
  if (width % factor || height % factor) throw new Error('Source size is not a multiple of ' + factor);
  const outWidth = width / factor;
  const outHeight = height / factor;
  const out = Buffer.alloc(outWidth * outHeight * 3);
  const area = factor * factor;
  for (let y = 0; y < outHeight; y += 1) {
    for (let x = 0; x < outWidth; x += 1) {
      const sum = [0, 0, 0];
      for (let dy = 0; dy < factor; dy += 1) {
        for (let dx = 0; dx < factor; dx += 1) {
          const i = ((y * factor + dy) * width + x * factor + dx) * 4;
          sum[0] += rgba[i];
          sum[1] += rgba[i + 1];
          sum[2] += rgba[i + 2];
        }
      }
      const o = (y * outWidth + x) * 3;
      for (let c = 0; c < 3; c += 1) out[o + c] = Math.round(sum[c] / area);
    }
  }
  return { width: outWidth, height: outHeight, rgb: out };
}
function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}
export function encodeRgbPng({ width, height, rgb }) {
  const stride = width * 3;
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(stride + 1);
    row[0] = 4;
    for (let i = 0; i < stride; i += 1) {
      const left = i >= 3 ? rgb[y * stride + i - 3] : 0;
      const up = y > 0 ? rgb[(y - 1) * stride + i] : 0;
      const upLeft = y > 0 && i >= 3 ? rgb[(y - 1) * stride + i - 3] : 0;
      row[i + 1] = (rgb[y * stride + i] - paeth(left, up, upLeft)) & 0xff;
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9, memLevel: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
export async function generate() {
  return encodeRgbPng(downscaleRgb(decodePng(await readFile(SOURCE)), FACTOR));
}
async function main() {
  const png = await generate();
  if (process.argv.includes('--check')) {
    let committed = null;
    try { committed = await readFile(OUTPUT); } catch { /* reported below */ }
    if (!committed || !committed.equals(png)) throw new Error('src/popup/stone.png is out of date: run node scripts/generate-popup-texture.mjs');
    console.log('popup stone.png is up to date.');
    return;
  }
  await writeFile(OUTPUT, png);
  console.log('Wrote src/popup/stone.png (' + png.length + ' bytes)');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
