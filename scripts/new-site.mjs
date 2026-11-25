// Scaffold a known-site package from templates/site/.
//   npm run new:site -- <id> <https-url> --state "logged out, light mode"
// Survey the page first (see .kiro/skills/inspect-page): the state records what the theme was built against.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { projectRoot, requireNode } from './lib/project.mjs';
requireNode();
const args = process.argv.slice(2);
const flag = args.indexOf('--state');
const state = flag >= 0 ? args.splice(flag, 2)[1] : undefined;
const [id, url] = args;
try {
  if (!id || !/^[a-z][a-z0-9-]*$/.test(id) || id === 'generic') throw new Error('Give a lowercase site id other than "generic", for example: github');
  let page;
  try { page = new URL(url); } catch { throw new Error('Give the https URL of the page you surveyed.'); }
  if (page.protocol !== 'https:') throw new Error('Give the https URL of the page you surveyed.');
  if (!state?.trim()) throw new Error('Describe the surveyed page state with --state, for example --state "logged out, light mode".');
  const destination = join(projectRoot, 'src/sites', id);
  const values = { id, name: id.charAt(0).toUpperCase() + id.slice(1), url: page.href, match: 'https://' + page.hostname + '/*', date: new Date().toISOString().slice(0, 10), state: state.trim() };
  await mkdir(destination);
  for (const file of await readdir(join(projectRoot, 'templates/site'))) {
    const text = (await readFile(join(projectRoot, 'templates/site', file), 'utf8')).replace(/\{\{(\w+)\}\}/g, (_, key) => (key === 'state' && file === 'site.json' ? JSON.stringify(values[key]).slice(1, -1) : values[key]));
    await writeFile(join(destination, file), text);
  }
  console.log('Created src/sites/' + id + '. Edit theme.css, list every selector it relies on under anchors in site.json, then run npm run build.');
} catch (error) {
  console.error(error.code === 'EEXIST' ? 'src/sites/' + id + ' already exists.' : error.message);
  process.exitCode = 1;
}
