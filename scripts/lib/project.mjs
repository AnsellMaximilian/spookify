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

const ID = /^[a-z][a-z0-9-]*$/;
const FILE = /^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(css|js)$/;
export const bootPath = (id) => 'boot/' + id + '.js';
export const anchorTiers = ['contract', 'semantic', 'structural', 'fragile'];
export async function loadResolver(root) {
  const context = {};
  new Script(await readText(root, 'src/core/resolve.js'), { filename: 'src/core/resolve.js' }).runInNewContext(context, { timeout: 1000 });
  return context.SpookifyResolve;
}
function requireText(id, object, key) {
  if (typeof object?.[key] !== 'string' || !object[key].trim()) throw new Error(id + ': site.json needs a nonempty ' + key);
}
function validatePatterns(id, resolver, key, patterns, required) {
  if (patterns === undefined && !required) return [];
  if (!Array.isArray(patterns) || (required && !patterns.length) || new Set(patterns).size !== patterns.length) throw new Error(id + ': ' + key + ' must be a list of unique match patterns' + (required ? ' (at least one)' : ''));
  for (const pattern of patterns) {
    if (pattern === '<all_urls>') throw new Error(id + ': ' + key + ' must name hosts; the generic package already covers every other site');
    try { resolver.compilePattern(pattern); } catch (error) { throw new Error(id + ': ' + error.message); }
  }
  return patterns;
}
function validateAnchors(id, anchors, required) {
  if (anchors === undefined && !required) return [];
  if (!Array.isArray(anchors) || (required && !anchors.length)) throw new Error(id + ': anchors must list the selectors the theme depends on (at least one)');
  const names = new Set();
  for (const anchor of anchors) {
    for (const key of ['name', 'selector']) requireText(id, anchor, key);
    if (names.has(anchor.name)) throw new Error(id + ': duplicate anchor name ' + anchor.name);
    names.add(anchor.name);
    if (!anchorTiers.includes(anchor.tier)) throw new Error(id + ': anchor "' + anchor.name + '" tier must be one of ' + anchorTiers.join(', '));
    if (!Number.isInteger(anchor.min) || anchor.min < 0) throw new Error(id + ': anchor "' + anchor.name + '" needs an integer min of 0 or more');
    if (anchor.tier === 'fragile' && !(typeof anchor.note === 'string' && anchor.note.trim())) throw new Error(id + ': fragile anchor "' + anchor.name + '" needs a note saying why nothing sturdier exists');
  }
  return anchors;
}
export async function loadPackage(root, directory, id, kind, resolver) {
  const descriptor = JSON.parse(await readText(root, directory + '/site.json'));
  for (const key of ['name', 'description']) requireText(id, descriptor, key);
  const { styleOrigin = 'author', styles = [], scripts = [], persist = false } = descriptor;
  if (!['author', 'user'].includes(styleOrigin)) throw new Error(id + ': styleOrigin must be "author" or "user"');
  if (typeof persist !== 'boolean') throw new Error(id + ': persist must be true or false');
  // A registered content script cannot choose a CSS origin and its CSS cannot be removed with removeCSS.
  if (persist && (kind !== 'site' || styleOrigin !== 'author')) throw new Error(id + ': persist is for site packages with styleOrigin "author"');
  for (const [key, list] of [['styles', styles], ['scripts', scripts]]) {
    if (!Array.isArray(list) || new Set(list).size !== list.length) throw new Error(id + ': ' + key + ' must list unique local files');
    for (const file of list) {
      const extension = key === 'styles' ? 'css' : 'js';
      if (typeof file !== 'string' || !FILE.test(file) || !file.endsWith('.' + extension)) throw new Error(id + ': invalid ' + key + ' path ' + file);
    }
  }
  let matches = [];
  let excludeMatches = [];
  let anchors = [];
  if (kind === 'site') {
    matches = validatePatterns(id, resolver, 'matches', descriptor.matches, true);
    excludeMatches = validatePatterns(id, resolver, 'excludeMatches', descriptor.excludeMatches, false);
    anchors = validateAnchors(id, descriptor.anchors, true);
    const { survey } = descriptor;
    if (typeof survey?.url !== 'string' || !/^https:\/\//.test(survey.url)) throw new Error(id + ': survey.url must be the https page the theme was designed against');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(survey?.date ?? '')) throw new Error(id + ': survey.date must be YYYY-MM-DD');
    requireText(id, survey, 'state');
    if (!styles.length && !scripts.length) throw new Error(id + ': a site package needs at least one style or script');
    await readText(root, directory + '/NOTES.md').catch(() => { throw new Error(id + ': add NOTES.md recording what the survey found and why the hooks were chosen'); });
  } else {
    if (descriptor.matches || descriptor.excludeMatches) throw new Error('generic: the fallback package must not declare matches');
    anchors = validateAnchors(id, descriptor.anchors, false);
  }
  const styleSources = new Map();
  for (const file of styles) {
    const source = await readText(root, directory + '/' + file);
    // Offline and CSP-safe: no network fetches, and no extension URLs that would need web_accessible_resources.
    if (/@import\b/i.test(source)) throw new Error(id + ': ' + file + ' must not use @import');
    if (/url\(\s*['"]?\s*(?:(?:https?|ftp|chrome-extension|moz-extension):|\/\/)/i.test(source)) throw new Error(id + ': ' + file + ' must not load remote or extension URLs; use inline SVG or data: URLs');
    styleSources.set(file, source);
  }
  const sources = [];
  for (const file of scripts) {
    const source = await readText(root, directory + '/' + file);
    new Script(source, { filename: directory + '/' + file });
    sources.push(source);
  }
  const files = (await filesUnder(root, directory)).map((file) => file.slice(directory.length + 1));
  for (const file of files) {
    const declared = styles.includes(file) || scripts.includes(file);
    if (file === 'site.json' || file === 'NOTES.md' || file.startsWith('fixtures/') || declared) continue;
    throw new Error(id + ': ' + file + ' is not declared in site.json. Declare CSS under styles and JavaScript under scripts; other files belong in fixtures/ or are not supported (shipped assets would need web_accessible_resources)');
  }
  let script;
  if (sources.length) {
    const source = sources.join('\n');
    // Resolve the public entry point without starting anything or touching a page.
    const factory = new Script('(() => {\n' + source + '\nreturn typeof startSite;\n})()');
    if (factory.runInNewContext({}, { timeout: 1000 }) !== 'function') throw new Error(id + ': scripts must define function startSite(context)');
    script = source;
  }
  const dist = (file) => 'themes/' + id + '/' + file;
  return {
    metadata: { id, kind, name: descriptor.name, description: descriptor.description, matches, excludeMatches, styles: styles.map(dist), styleOrigin, script: Boolean(script), persist, anchors },
    files: new Map(styles.map((file) => [dist(file), styleSources.get(file)])),
    script,
  };
}
export async function loadThemes(root) {
  const resolver = await loadResolver(root);
  const themes = [await loadPackage(root, 'src/generic', 'generic', 'generic', resolver)];
  const claimed = new Map();
  const entries = (await readdir(join(root, 'src/sites'), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  for (const entry of entries) {
    if (entry.isFile() && (entry.name === '.gitkeep' || entry.name === 'README.md')) continue;
    if (!entry.isDirectory() || !ID.test(entry.name) || entry.name === 'generic') throw new Error('Each src/sites entry must be a lowercase site directory other than "generic": ' + entry.name);
    const theme = await loadPackage(root, 'src/sites/' + entry.name, entry.name, 'site', resolver);
    for (const pattern of theme.metadata.matches) {
      if (claimed.has(pattern)) throw new Error(entry.name + ': match pattern ' + pattern + ' is already claimed by ' + claimed.get(pattern));
      claimed.set(pattern, entry.name);
    }
    themes.push(theme);
  }
  return themes;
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
    if (!platform && /\b(?:chrome|browser|extension)\s*(?:\.|\[)/.test(source)) throw new Error(path + ': keep extension APIs in src/platform/ so packages and the engine stay portable');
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
  const themes = await loadThemes(root);
  const runtime = await readText(root, 'src/core/runtime.js');
  const definitions = themes.map(({ metadata, script }) => '(() => {\n' + (script ?? '') + '\nreturn { ...' + JSON.stringify(metadata) + ', start: ' + (script ? 'startSite' : 'undefined') + ' };\n})()').join(',\n');
  const body = runtime + '\nconst sites = [\n' + definitions + '\n];\n';
  const hash = createHash('sha256').update(body).digest('hex');
  const bundle = '(() => {\n"use strict";\nif (globalThis.__spookify?.build === ' + JSON.stringify(hash) + ') return;\n' + body + '\nglobalThis.__spookify?.stop();\nglobalThis.__spookify = createSpookify(sites);\nglobalThis.__spookify.build = ' + JSON.stringify(hash) + ';\n})();\n';
  new Script(bundle, { filename: 'spookify.js' });
  const shared = new Map([
    ['spookify.js', bundle],
    ['catalog.json', JSON.stringify(themes.map((theme) => theme.metadata), null, 2) + '\n'],
  ]);
  for (const theme of themes) for (const [path, content] of theme.files) shared.set(path, content);
  // Packages that persist across page loads get a boot file for the registered content script: it starts the
  // package in the engine that spookify.js defines, and marks the page so "Clear page" knows to reload it.
  for (const { metadata } of themes) {
    if (metadata.persist) shared.set(bootPath(metadata.id), 'globalThis.__spookify?.start(' + JSON.stringify(metadata.id) + ');\nglobalThis.__spookifyAuto = true;\n');
  }
  for (const directory of ['popup', 'platform', 'icons']) {
    for (const path of await filesUnder(root, 'src/' + directory)) {
      const contents = await readFile(join(root, path));
      if (path.endsWith('.js')) new Script(contents.toString('utf8'), { filename: path });
      shared.set(path.slice(4), contents);
    }
  }
  shared.set('core/resolve.js', await readFile(join(root, 'src/core/resolve.js')));
  const manifests = new Map();
  for (const target of targets) {
    const manifest = mergeManifest(base, JSON.parse(await readText(root, 'targets/' + target + '.json')));
    validatePermissions(manifest, policy, target);
    for (const { metadata } of themes) {
      for (const pattern of metadata.persist ? metadata.matches : []) {
        if (!manifest.optional_host_permissions?.includes(pattern)) throw new Error(target + ': ' + metadata.id + ' persists across page loads, so its match ' + pattern + ' must be in optional_host_permissions (and documented in config/permissions.json)');
      }
    }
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
