// Zips dist/<browser> into store-upload/spookify-<browser>-<version>.zip (manifest.json at the zip root),
// and the git-tracked source into store-upload/spookify-source-<version>.zip for Firefox review.
// Dependency-free: a minimal zip writer (deflate) on node:zlib. Run `npm run package`.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { crc32, deflateRawSync } from 'node:zlib';
import { join } from 'node:path';
function zip(entries) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const packed = deflateRawSync(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(8, 8);
    header.writeUInt16LE(0x0021, 12); // fixed date 1980-01-01 keeps the zip reproducible
    header.writeUInt32LE(crc32(data), 14);
    header.writeUInt32LE(packed.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBytes.length, 26);
    const entry = Buffer.concat([header, nameBytes, packed]);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    header.copy(dir, 6, 4, 30);
    dir.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([dir, nameBytes]));
    parts.push(entry);
    offset += entry.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}
async function walk(root, prefix = '') {
  const found = [];
  for (const item of (await readdir(join(root, prefix), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = prefix ? prefix + '/' + item.name : item.name;
    if (item.isDirectory()) found.push(...await walk(root, path));
    else found.push(path);
  }
  return found;
}
const { version } = JSON.parse(await readFile('src/manifest.json', 'utf8'));
await mkdir('store-upload', { recursive: true });
for (const target of ['chrome', 'edge', 'firefox']) {
  const files = await walk('dist/' + target);
  const out = 'store-upload/spookify-' + target + '-' + version + '.zip';
  await rm(out, { force: true });
  await writeFile(out, zip(await Promise.all(files.map(async (path) => [path, await readFile('dist/' + target + '/' + path)]))));
  console.log('Wrote ' + out + ' (' + files.length + ' files)');
}
const tracked = execFileSync('git', ['ls-files', '-z'], { maxBuffer: 1 << 28 }).toString().split('\0').filter(Boolean);
const source = 'store-upload/spookify-source-' + version + '.zip';
await rm(source, { force: true });
const present = [];
for (const path of tracked) { try { present.push([path, await readFile(path)]); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
await writeFile(source, zip(present));
console.log('Wrote ' + source + ' (' + present.length + ' tracked files; commit first so new files are included)');
