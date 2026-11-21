import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { isDeepStrictEqual } from 'node:util';

export const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
export const targets = ['chrome', 'edge', 'firefox'];
export const readText = (root, path) => readFile(join(root, path), 'utf8');

export function requireNode() {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Spookify requires Node.js 22+. Select it in your terminal and restart Kiro so hooks use the same PATH.');
}

export async function filesUnder(root, directory) {
  const entries = await readdir(join(root, directory), { withFileTypes: true });
  const files = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const path = directory + '/' + entry.name;
    if (entry.isDirectory()) files.push(...await filesUnder(root, path));
    else if (entry.isFile()) files.push(path);
    else throw new Error('Use ordinary files and directories, not links: ' + path);
  }
  return files;
}

export function mergeManifest(base, patch) {
  const result = structuredClone(base);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete result[key];
    else if (value && typeof value === 'object' && !Array.isArray(value)) result[key] = mergeManifest(result[key] ?? {}, value);
    else result[key] = value;
  }
  return result;
}

export async function loadModes(root) {
  const entries = await readdir(join(root, 'src/modes'), { withFileTypes: true });
  const modes = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^[a-z][a-z0-9-]*$/.test(entry.name)) throw new Error('Each src/modes entry must be a lowercase mode directory: ' + entry.name);
    const id = entry.name;
    const directory = 'src/modes/' + id;
    const descriptor = JSON.parse(await readText(root, directory + '/mode.json'));
    const { name, description, category, sigil, controls, modal, order = 100, scripts = ['index.js'] } = descriptor;
    for (const [key, value] of Object.entries({ name, description, category, sigil, controls })) {
      if (typeof value !== 'string' || !value.trim()) throw new Error(id + ': mode.json needs a nonempty ' + key);
    }
    if (typeof modal !== 'boolean' || !Number.isFinite(order)) throw new Error(id + ': modal must be boolean and order must be a number');
    if (!Array.isArray(scripts) || !scripts.length || new Set(scripts).size !== scripts.length) throw new Error(id + ': scripts must list unique local JavaScript files');
    const sources = [];
    for (const file of scripts) {
      if (typeof file !== 'string' || !/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.js$/.test(file)) throw new Error(id + ': invalid script path ' + file);
      const source = await readText(root, directory + '/' + file);
      new Script(source, { filename: directory + '/' + file });
      sources.push(source);
    }
    const discovered = (await filesUnder(root, directory)).filter((file) => file.endsWith('.js')).map((file) => file.slice(directory.length + 1)).sort();
    if (!isDeepStrictEqual(discovered, [...scripts].sort())) throw new Error(id + ': every JavaScript file must appear in mode.json scripts, in execution order');
    const metadata = { id, name, description, category, sigil, controls, modal, order };
    const source = sources.join('\n');
    // Resolve the public entry point without starting the mode or touching a page.
    const factory = new Script('(() => {\n' + source + '\nreturn typeof startMode;\n})()');
    if (factory.runInNewContext({}, { timeout: 1000 }) !== 'function') throw new Error(id + ': define function startMode(context)');
    modes.push({ metadata, source });
  }
  if (!modes.length) throw new Error('Add at least one mode under src/modes/');
  return modes.sort((a, b) => a.metadata.order - b.metadata.order || a.metadata.id.localeCompare(b.metadata.id, 'en'));
}

export function validatePermissions(manifest, policy, target) {
  if (manifest.manifest_version !== 3) throw new Error(target + ': use Manifest V3');
  for (const [field, section] of [['permissions', 'required'], ['optional_permissions', 'optional'], ['host_permissions', 'hosts'], ['optional_host_permissions', 'optionalHosts']]) {
    const actual = manifest[field] ?? [];
    if (!Array.isArray(actual) || actual.some((value) => typeof value !== 'string') || new Set(actual).size !== actual.length) throw new Error(target + ': invalid ' + field);
    const documented = Object.keys(policy[section] ?? {}).sort();
    if (!isDeepStrictEqual([...actual].sort(), documented)) throw new Error(target + ': ' + field + ' must match config/permissions.json; document the need and review all browsers before changing access');
    for (const value of actual) {
      const declaration = policy[section][value];
      if (!declaration.reason?.trim() || !Array.isArray(declaration.docs) || !declaration.docs.length || declaration.docs.some((url) => !/^https:\/\//.test(url))) throw new Error('Document a reason and official docs for permission ' + value);
    }
  }
  if (target === 'firefox' && (!manifest.browser_specific_settings?.gecko?.id || manifest.minimum_chrome_version)) throw new Error('Firefox needs Gecko metadata and no Chromium minimum version');
}

export async function validateAPIs(root, manifests) {
  const declarations = JSON.parse(await readText(root, 'config/browser-apis.json'));
  const allJS = (await filesUnder(root, 'src')).filter((path) => path.endsWith('.js'));
  const used = new Set();
  for (const path of allJS) {
    const source = await readText(root, path);
    const platform = path.startsWith('src/platform/');
    if (!platform && /\b(?:chrome|browser|extension)\s*(?:\.|\[)/.test(source)) throw new Error(path + ': keep extension APIs in src/platform/ so modes stay portable');
    if (!platform) continue;
    for (const match of source.matchAll(/\bextension\.([A-Za-z]+\.[A-Za-z]+)\s*\(/g)) used.add(match[1]);
  }
  for (const api of used) {
    const declaration = declarations[api];
    if (!declaration) throw new Error(api + ': add a reviewed entry to config/browser-apis.json');
    for (const target of targets) {
      if (!/^https:\/\//.test(declaration.docs?.[target] ?? '')) throw new Error(api + ': missing ' + target + ' documentation');
      for (const permission of declaration.permissions ?? []) {
        if (!manifests.get(target).permissions?.includes(permission)) throw new Error(target + ': ' + api + ' requires ' + permission);
      }
    }
  }
  for (const api of Object.keys(declarations)) if (!used.has(api)) throw new Error('Remove unused API declaration: ' + api);
}

export async function buildOutputs(root = projectRoot) {
  requireNode();
  const base = JSON.parse(await readText(root, 'src/manifest.json'));
  const policy = JSON.parse(await readText(root, 'config/permissions.json'));
  const modes = await loadModes(root);
  const runtime = await readText(root, 'src/core/runtime.js');
  const definitions = modes.map(({ metadata, source }) => '(() => {\n' + source + '\nreturn { ...' + JSON.stringify(metadata) + ', start: startMode };\n})()').join(',\n');
  const body = runtime + '\nconst modes = [\n' + definitions + '\n];\n';
  const hash = createHash('sha256').update(body).digest('hex');
  const bundle = '(() => {\n"use strict";\nif (globalThis.__spookify?.build === ' + JSON.stringify(hash) + ') return;\n' + body + '\nglobalThis.__spookify?.stop();\nglobalThis.__spookify = createSpookify(modes);\nglobalThis.__spookify.build = ' + JSON.stringify(hash) + ';\n})();\n';
  new Script(bundle, { filename: 'spookify.js' });
  const shared = new Map([
    ['spookify.js', bundle],
    ['modes.json', JSON.stringify(modes.map((mode) => mode.metadata), null, 2) + '\n'],
  ]);
  for (const directory of ['popup', 'platform', 'ui']) {
    for (const path of await filesUnder(root, 'src/' + directory)) {
      const contents = await readFile(join(root, path));
      if (path.endsWith('.js')) new Script(contents.toString('utf8'), { filename: path });
      shared.set(path.slice(4), contents);
    }
  }
  const manifests = new Map();
  for (const target of targets) {
    const manifest = mergeManifest(base, JSON.parse(await readText(root, 'targets/' + target + '.json')));
    validatePermissions(manifest, policy, target);
    manifests.set(target, manifest);
  }
  await validateAPIs(root, manifests);
  const outputs = new Map();
  for (const target of targets) {
    outputs.set('dist/' + target + '/manifest.json', Buffer.from(JSON.stringify(manifests.get(target), null, 2) + '\n'));
    for (const [path, content] of shared) outputs.set('dist/' + target + '/' + path, Buffer.from(content));
  }
  return outputs;
}

async function existing(path) {
  try { return await readFile(path); }
  catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
}

export async function verifyOutputs(root, outputs) {
  for (const [path, content] of outputs) {
    if (!isDeepStrictEqual(await existing(join(root, path)), content)) throw new Error(path + ' is missing or stale. Run npm run build.');
  }
  for (const target of targets) {
    for (const path of await filesUnder(root, 'dist/' + target)) {
      if (!outputs.has(path)) throw new Error(path + ' is obsolete. Run npm run build.');
    }
  }
}

export async function writeOutputs(root, outputs) {
  for (const [path, content] of outputs) {
    const fullPath = join(root, path);
    if (isDeepStrictEqual(await existing(fullPath), content)) continue;
    const temporary = fullPath + '.' + randomUUID() + '.tmp';
    await mkdir(dirname(fullPath), { recursive: true });
    try { await writeFile(temporary, content); await rename(temporary, fullPath); }
    finally { await rm(temporary, { force: true }); }
  }
  for (const target of targets) {
    const directory = resolve(root, 'dist', target);
    for (const path of await filesUnder(root, 'dist/' + target)) {
      const absolute = resolve(root, path);
      if (!absolute.startsWith(directory + sep)) throw new Error('Refusing to prune outside ' + directory);
      if (!outputs.has(path) && !path.endsWith('.tmp')) await rm(absolute);
    }
  }
}
