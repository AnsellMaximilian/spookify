// Generates src/sites/devpost/demon-images.js: DEMON_IMAGES (coffin cut-outs from the closed-eyes
// *-1/-2/-3 PNGs) and BESTIARY_PHOTOS (square candid photos *-13/-14/-15).
// Usage: node scripts/generate-devpost-images.mjs [--check]
//
// Only node: built-ins are used. Each source (2172 x 724 RGBA PNG) is decoded, the connected white
// background is removed, the image is box-downscaled with alpha-weighted colour, quantised to an
// indexed palette with a stepped alpha, and re-encoded as a PNG. The largest width whose data: URL
// fits the size cap is chosen, so the output depends only on the sources and this script.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, 'assets', 'devpost');
const OUTPUT = path.join(ROOT, 'src', 'sites', 'devpost', 'demon-images.js');
const REGENERATE_HINT = 'run node scripts/generate-devpost-images.mjs';

/** Hard cap for each emitted data: URL (Requirement 6.4: at most 150 KB). */
export const MAX_DATA_URL_BYTES = 150 * 1000;
/** Candidate output widths, tried from largest to smallest. */
const WIDTHS = [1024, 896, 800, 704, 640, 576, 512, 448, 384, 320];

// Closed-eyes files only (suffix -1, -2, -3). Open-eyed and half-open files are never read.
// Focal points are fractions of the source width and height, centred on the head and upper body.
export const KINDS = [
  { kind: 'horned-widow', suffix: '-1.png', focal: { x: 0.2, y: 0.5 } },
  { kind: 'pale-hollow', suffix: '-2.png', focal: { x: 0.14, y: 0.5 } },
  { kind: 'wrapped-brute', suffix: '-3.png', focal: { x: 0.2, y: 0.5 } },
];

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ALPHA_LEVELS = [255, 170, 85];
const COLOR_COUNT = 80;
const ERODE_PASSES = 2;
const WHITE_MIN = 244;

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

/** Decodes an 8-bit, non-interlaced RGB or RGBA PNG into { width, height, rgba }. */
export function decodePng(bytes) {
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error('Not a PNG file');
  let offset = 8;
  let header = null;
  const parts = [];
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        depth: data[8],
        colorType: data[9],
        interlace: data[12],
      };
    } else if (type === 'IDAT') {
      parts.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (!header) throw new Error('PNG has no IHDR');
  const { width, height, depth, colorType, interlace } = header;
  if (depth !== 8 || interlace !== 0 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG (depth ${depth}, colour type ${colorType}, interlace ${interlace})`);
  }
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(parts));
  if (raw.length !== (stride + 1) * height) throw new Error('PNG data has an unexpected length');
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let i = 0; i < stride; i += 1) {
      const left = i >= channels ? pixels[dst + i - channels] : 0;
      const up = y > 0 ? pixels[dst - stride + i] : 0;
      const upLeft = y > 0 && i >= channels ? pixels[dst - stride + i - channels] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      } else if (filter !== 0) {
        throw new Error(`Unknown PNG filter ${filter}`);
      }
      pixels[dst + i] = (raw[src + i] + predictor) & 0xff;
    }
  }
  if (channels === 4) return { width, height, rgba: pixels };
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    rgba[i * 4] = pixels[i * 3];
    rgba[i * 4 + 1] = pixels[i * 3 + 1];
    rgba[i * 4 + 2] = pixels[i * 3 + 2];
    rgba[i * 4 + 3] = 255;
  }
  return { width, height, rgba };
}

/**
 * Returns a Uint8Array mask (1 = foreground). Background is the near-white region connected to the
 * image border, then eroded so the anti-aliased white fringe does not survive the downscale.
 */
export function foregroundMask({ width, height, rgba }) {
  const total = width * height;
  const isWhite = (p) =>
    rgba[p * 4 + 3] < 8 || (rgba[p * 4] >= WHITE_MIN && rgba[p * 4 + 1] >= WHITE_MIN && rgba[p * 4 + 2] >= WHITE_MIN);
  const background = new Uint8Array(total);
  const stack = new Int32Array(total);
  let top = 0;
  const push = (p) => {
    if (!background[p] && isWhite(p)) {
      background[p] = 1;
      stack[top] = p;
      top += 1;
    }
  };
  for (let x = 0; x < width; x += 1) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    push(y * width);
    push(y * width + width - 1);
  }
  while (top > 0) {
    top -= 1;
    const p = stack[top];
    const x = p % width;
    if (x > 0) push(p - 1);
    if (x < width - 1) push(p + 1);
    if (p >= width) push(p - width);
    if (p < total - width) push(p + width);
  }
  let mask = new Uint8Array(total);
  for (let p = 0; p < total; p += 1) mask[p] = background[p] ? 0 : 1;
  for (let pass = 0; pass < ERODE_PASSES; pass += 1) {
    const next = Uint8Array.from(mask);
    for (let p = 0; p < total; p += 1) {
      if (!mask[p]) continue;
      const x = p % width;
      const touchesBackground =
        (x > 0 && !mask[p - 1]) ||
        (x < width - 1 && !mask[p + 1]) ||
        (p >= width && !mask[p - width]) ||
        (p < total - width && !mask[p + width]);
      if (touchesBackground) next[p] = 0;
    }
    mask = next;
  }
  return mask;
}

/** Box-filter downscale. Colour is weighted by coverage, so removed pixels add no fringe. */
export function downscale({ width, height, rgba }, mask, targetWidth) {
  const targetHeight = Math.max(1, Math.round((height * targetWidth) / width));
  const scaleX = width / targetWidth;
  const scaleY = height / targetHeight;
  const out = new Float64Array(targetWidth * targetHeight * 4);
  for (let ty = 0; ty < targetHeight; ty += 1) {
    const y0 = ty * scaleY;
    const y1 = y0 + scaleY;
    for (let tx = 0; tx < targetWidth; tx += 1) {
      const x0 = tx * scaleX;
      const x1 = x0 + scaleX;
      let r = 0;
      let g = 0;
      let b = 0;
      let covered = 0;
      let area = 0;
      for (let y = Math.floor(y0); y < Math.min(height, Math.ceil(y1)); y += 1) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        for (let x = Math.floor(x0); x < Math.min(width, Math.ceil(x1)); x += 1) {
          const w = wy * (Math.min(x + 1, x1) - Math.max(x, x0));
          area += w;
          const p = y * width + x;
          if (!mask[p]) continue;
          covered += w;
          r += rgba[p * 4] * w;
          g += rgba[p * 4 + 1] * w;
          b += rgba[p * 4 + 2] * w;
        }
      }
      const o = (ty * targetWidth + tx) * 4;
      if (covered > 0) {
        out[o] = r / covered;
        out[o + 1] = g / covered;
        out[o + 2] = b / covered;
      }
      out[o + 3] = (covered / area) * 255;
    }
  }
  return { width: targetWidth, height: targetHeight, pixels: out };
}

/** Median-cut palette of `count` colours from pixels with enough coverage. Deterministic. */
function buildPalette(pixels, count) {
  const entries = [];
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] >= 128) entries.push([Math.round(pixels[i]), Math.round(pixels[i + 1]), Math.round(pixels[i + 2]), entries.length]);
  }
  if (entries.length === 0) return [[0, 0, 0]];
  const rangeOf = (box) => {
    const lo = [255, 255, 255];
    const hi = [0, 0, 0];
    for (const px of box) {
      for (let c = 0; c < 3; c += 1) {
        if (px[c] < lo[c]) lo[c] = px[c];
        if (px[c] > hi[c]) hi[c] = px[c];
      }
    }
    let channel = 0;
    for (let c = 1; c < 3; c += 1) if (hi[c] - lo[c] > hi[channel] - lo[channel]) channel = c;
    return { channel, span: hi[channel] - lo[channel] };
  };
  const boxes = [entries];
  while (boxes.length < count) {
    let best = -1;
    let bestScore = 0;
    for (let i = 0; i < boxes.length; i += 1) {
      const score = rangeOf(boxes[i]).span * boxes[i].length;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best < 0) break;
    const box = boxes[best];
    const { channel } = rangeOf(box);
    box.sort((a, b) => a[channel] - b[channel] || a[3] - b[3]);
    const mid = box.length >> 1;
    boxes.splice(best, 1, box.slice(0, mid), box.slice(mid));
  }
  return boxes.map((box) => {
    const sum = [0, 0, 0];
    for (const px of box) for (let c = 0; c < 3; c += 1) sum[c] += px[c];
    return sum.map((v) => Math.round(v / box.length));
  });
}

/** Per-row PNG filter chosen by smallest sum of absolute signed residuals (ties pick the lower type). */
function filterRows(indices, width, height) {
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    const row = indices.subarray(y * width, (y + 1) * width);
    const prev = y > 0 ? indices.subarray((y - 1) * width, y * width) : new Uint8Array(width);
    let bestType = 0;
    let bestSum = Infinity;
    let bestRow = null;
    for (let type = 0; type <= 4; type += 1) {
      const out = Buffer.alloc(width + 1);
      out[0] = type;
      let sum = 0;
      for (let i = 0; i < width; i += 1) {
        const left = i > 0 ? row[i - 1] : 0;
        const up = prev[i];
        const upLeft = i > 0 ? prev[i - 1] : 0;
        let predictor = 0;
        if (type === 1) predictor = left;
        else if (type === 2) predictor = up;
        else if (type === 3) predictor = (left + up) >> 1;
        else if (type === 4) {
          const q = left + up - upLeft;
          const pa = Math.abs(q - left);
          const pb = Math.abs(q - up);
          const pc = Math.abs(q - upLeft);
          predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        }
        const value = (row[i] - predictor) & 0xff;
        out[i + 1] = value;
        sum += value < 128 ? value : 256 - value;
      }
      if (sum < bestSum) {
        bestSum = sum;
        bestType = type;
        bestRow = out;
      }
    }
    rows.push(bestRow);
    void bestType;
  }
  return rows;
}
/** Encodes the downscaled image as an indexed PNG (index 0 transparent, 3 alpha steps per colour). */
export function encodeIndexedPng({ width, height, pixels }) {
  const colors = buildPalette(pixels, COLOR_COUNT);
  const plte = [0, 0, 0];
  const trns = [0];
  for (const color of colors) {
    for (const alpha of ALPHA_LEVELS) {
      plte.push(color[0], color[1], color[2]);
      trns.push(alpha);
    }
  }
  const indices = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p += 1) {
    const alpha = pixels[p * 4 + 3];
    if (alpha < 43) continue;
    let level = 0;
    for (let l = 1; l < ALPHA_LEVELS.length; l += 1) {
      if (Math.abs(alpha - ALPHA_LEVELS[l]) < Math.abs(alpha - ALPHA_LEVELS[level])) level = l;
    }
    let bestColor = 0;
    let bestDistance = Infinity;
    for (let c = 0; c < colors.length; c += 1) {
      const dr = pixels[p * 4] - colors[c][0];
      const dg = pixels[p * 4 + 1] - colors[c][1];
      const db = pixels[p * 4 + 2] - colors[c][2];
      const distance = dr * dr + dg * dg + db * db;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestColor = c;
      }
    }
    indices[p] = 1 + bestColor * ALPHA_LEVELS.length + level;
  }
  const rows = filterRows(indices, width, height);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 3; // indexed
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('PLTE', Buffer.from(plte)),
    chunk('tRNS', Buffer.from(trns)),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9, memLevel: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}


/** Square candid photo widths tried from largest to smallest, and the number of grey levels kept. */
const PHOTO_WIDTHS = [512, 448, 416, 384, 352, 320, 288, 256];
const PHOTO_LEVELS = 256;
export const PHOTOS = [
  { kind: 'horned-widow', suffix: '-13.png' },
  { kind: 'pale-hollow', suffix: '-14.png' },
  { kind: 'wrapped-brute', suffix: '-15.png' },
];
/** Encodes an opaque square photo as an indexed greyscale PNG with a fixed grey ramp. */
export function encodePhotoPng({ width, height, pixels }) {
  const plte = [];
  for (let i = 0; i < PHOTO_LEVELS; i += 1) {
    const v = Math.round((i * 255) / (PHOTO_LEVELS - 1));
    plte.push(v, v, v);
  }
  const indices = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p += 1) {
    const grey = (pixels[p * 4] + pixels[p * 4 + 1] + pixels[p * 4 + 2]) / 3;
    indices[p] = Math.min(PHOTO_LEVELS - 1, Math.max(0, Math.round((grey / 255) * (PHOTO_LEVELS - 1))));
  }
  const rows = filterRows(indices, width, height);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 3;
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('PLTE', Buffer.from(plte)),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9, memLevel: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function toDataUrl(png) {
  return `data:image/png;base64,${png.toString('base64')}`;
}

/** Finds the closed-eyes source for a kind by its filename suffix. Other files are never read. */
// Sources that end in the same -N.png suffixes as the sprites and photographs above but belong to the Exorcism
// (the burning demons and the skeleton, used by generate-devpost-hackathon-images.mjs). Sources are found by suffix,
// so these exact names are left out of the search.
export const EXORCISM_SOURCES = new Set([
  'Flaming Horned Demon Sprite-4.png',
  'Panicked Three-Eyed Demon Ablaze-3.png',
  'Panicked Burning Demon Sprite-2.png',
  'Semi-Charred Overhead Skeleton Cutout-1.png',
]);
async function findSource(files, suffix) {
  const matches = files.filter((name) => name.endsWith(suffix) && !EXORCISM_SOURCES.has(name)).sort();
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one assets/devpost/*${suffix}, found ${matches.length}`);
  }
  return matches[0];
}

/** Builds the file text in memory. Throws when a source is missing or cannot fit the cap. */
export async function generate() {
  let files;
  try {
    files = await readdir(SOURCE_DIR);
  } catch (error) {
    throw new Error(`Missing source folder assets/devpost/: ${error.code ?? error.message}`);
  }
  const entries = [];
  for (const { kind, suffix, focal } of KINDS) {
    const file = await findSource(files, suffix);
    const image = decodePng(await readFile(path.join(SOURCE_DIR, file)));
    const mask = foregroundMask(image);
    let src = null;
    let dimensions = null;
    for (const width of WIDTHS) {
      const scaled = downscale(image, mask, width);
      const candidate = toDataUrl(encodeIndexedPng(scaled));
      if (candidate.length <= MAX_DATA_URL_BYTES) {
        src = candidate;
        dimensions = `${scaled.width}x${scaled.height}`;
        break;
      }
    }
    if (!src) throw new Error(`${file} cannot be reduced under ${MAX_DATA_URL_BYTES} bytes`);
    entries.push({ kind, src, focal, dimensions });
  }
  const photos = [];
  for (const { kind, suffix } of PHOTOS) {
    const file = await findSource(files, suffix);
    const image = decodePng(await readFile(path.join(SOURCE_DIR, file)));
    const everything = new Uint8Array(image.width * image.height).fill(1);
    let src = null;
    let dimensions = null;
    for (const width of PHOTO_WIDTHS) {
      const scaled = downscale(image, everything, width);
      const candidate = toDataUrl(encodePhotoPng(scaled));
      if (candidate.length <= MAX_DATA_URL_BYTES) {
        src = candidate;
        dimensions = `${scaled.width}x${scaled.height}`;
        break;
      }
    }
    if (!src) throw new Error(`${file} cannot be reduced under ${MAX_DATA_URL_BYTES} bytes`);
    photos.push({ kind, src, dimensions });
  }
  const all = [...entries, ...photos];
  const encodedBytes = all.reduce((sum, entry) => sum + entry.src.length, 0);
  const maxBytes = Math.max(...all.map((entry) => entry.src.length));
  const lines = [
    '// GENERATED, do not edit, run `node scripts/generate-devpost-images.mjs`',
    '// Source art: assets/devpost/*-1.png, *-2.png, *-3.png, closed eyes only (see scripts/generate-devpost-images.mjs).',
    `// Output sizes: ${entries.map((entry) => `${entry.kind} ${entry.dimensions}`).join(', ')}.`,
    'const DEMON_IMAGES = Object.freeze([',
    ...entries.map(({ kind, src }) => `  Object.freeze({ kind: '${kind}', src: '${src}' }),`),
    ']);',
    '',
    '// Square candid photographs for the Bestiary Polaroid (assets/devpost/*-13.png, *-14.png, *-15.png), opaque greyscale.',
    `// Photo sizes: ${photos.map((entry) => `${entry.kind} ${entry.dimensions}`).join(', ')}.`,
    'const BESTIARY_PHOTOS = Object.freeze([',
    ...photos.map(({ kind, src }) => `  Object.freeze({ kind: '${kind}', src: '${src}' }),`),
    ']);',
    '',
  ];
  return { text: lines.join('\n'), encodedBytes, maxBytes, entries, photos };
}

async function main() {
  const check = process.argv.includes('--check');
  const { text, encodedBytes, maxBytes } = await generate();
  console.log(`Encoded Devpost image size: ${encodedBytes} bytes, largest ${maxBytes} (limit ${MAX_DATA_URL_BYTES} each)`);
  if (maxBytes > MAX_DATA_URL_BYTES) {
    throw new Error(`An encoded image exceeds ${MAX_DATA_URL_BYTES} bytes`);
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
      throw new Error(`src/sites/devpost/demon-images.js is out of date: ${REGENERATE_HINT}`);
    }
    const oversized = [...committed.matchAll(/src: '(data:[^']*)'/g)].filter((m) => m[1].length > MAX_DATA_URL_BYTES);
    if (oversized.length > 0) throw new Error('src/sites/devpost/demon-images.js has an oversized image');
    console.log('demon-images.js is up to date.');
    return;
  }
  await writeFile(OUTPUT, text, 'utf8');
  console.log('Wrote src/sites/devpost/demon-images.js');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
