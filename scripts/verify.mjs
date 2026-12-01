import { spawnSync } from 'node:child_process';
import { projectRoot, requireNode } from './lib/project.mjs';

requireNode();
for (const args of [['scripts/generate-jumpscare-images.mjs', '--check'], ['scripts/generate-devpost-images.mjs', '--check'], ['scripts/generate-devpost-materials.mjs', '--check'], ['scripts/generate-devpost-banner.mjs', '--check'], ['scripts/generate-devpost-fonts.mjs', '--check'], ['scripts/generate-popup-texture.mjs', '--check'], ['scripts/generate-devpost-hackathon-images.mjs', '--check'], ['scripts/generate-devpost-hackathon-font.mjs', '--check'], ['scripts/generate-devpost-bestiary-data.mjs', '--check'], ['scripts/build.mjs'], ['scripts/build.mjs', '--check'], ['--test']]) {
  const result = spawnSync(process.execPath, args, { cwd: projectRoot, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
