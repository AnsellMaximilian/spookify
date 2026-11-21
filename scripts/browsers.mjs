import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { projectRoot, requireNode } from './lib/project.mjs';

requireNode();
const cli = join(projectRoot, 'node_modules/playwright/cli.js');
if (!existsSync(cli)) {
  console.error('Install the development tooling with npm ci first.');
  process.exit(1);
}
const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
  cwd: projectRoot,
  stdio: 'inherit',
  env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH || join(projectRoot, '.cache/playwright') },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
