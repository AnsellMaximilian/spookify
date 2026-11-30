import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { buildOutputs, projectRoot } from '../scripts/lib/project.mjs';
async function copy(t) {
  const root = await mkdtemp(join(tmpdir(), 'spookify-test-'));
  t.after(async () => {
    if (!resolve(root).startsWith(resolve(tmpdir()) + sep + 'spookify-test-')) throw new Error('Unsafe test cleanup path');
    await rm(root, { recursive: true, force: true });
  });
  for (const directory of ['src', 'targets', 'config', 'scripts', 'templates']) await cp(join(projectRoot, directory), join(root, directory), { recursive: true });
  return root;
}
const scaffold = (root, ...args) => spawnSync(process.execPath, ['scripts/new-site.mjs', ...args], { cwd: root, encoding: 'utf8' });
test('the scaffold creates a package that already satisfies the build contract', async (t) => {
  const root = await copy(t);
  const result = scaffold(root, 'github', 'https://github.com/', '--state', 'logged out, "light" mode');
  assert.equal(result.status, 0, result.stderr);
  const descriptor = JSON.parse(await readFile(join(root, 'src/sites/github/site.json'), 'utf8'));
  assert.deepEqual(descriptor.matches, ['https://github.com/*']);
  assert.equal(descriptor.survey.state, 'logged out, "light" mode');
  assert.match(descriptor.survey.date, /^\d{4}-\d{2}-\d{2}$/);
  const catalog = JSON.parse((await buildOutputs(root)).get('dist/chrome/catalog.json'));
  assert.deepEqual(catalog.map((entry) => entry.id), ['generic', 'devpost', 'devpost-hackathon', 'devpost-pages', 'devto', 'github']);
  assert.match(await readFile(join(root, 'src/sites/github/NOTES.md'), 'utf8'), /logged out/);
});
test('the scaffold refuses missing surveys, bad ids and existing packages', async (t) => {
  const root = await copy(t);
  assert.match(scaffold(root, 'github', 'https://github.com/').stderr, /--state/);
  assert.match(scaffold(root, 'generic', 'https://github.com/', '--state', 'x').stderr, /other than "generic"/);
  assert.match(scaffold(root, 'github', 'http://github.com/', '--state', 'x').stderr, /https URL/);
  assert.equal(scaffold(root, 'github', 'https://github.com/', '--state', 'x').status, 0);
  assert.match(scaffold(root, 'github', 'https://github.com/', '--state', 'x').stderr, /already exists/);
});
