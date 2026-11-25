import { isDeepStrictEqual } from 'node:util';
import { buildOutputs, projectRoot, targets, verifyOutputs, writeOutputs } from './lib/project.mjs';

try {
  let outputs = await buildOutputs();
  if (process.argv.includes('--check')) {
    await verifyOutputs(projectRoot, outputs);
    console.log('Verified packages, permissions, API declarations, and all three browser outputs.');
  } else {
    let stable = false;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await writeOutputs(projectRoot, outputs);
      const latest = await buildOutputs();
      if (isDeepStrictEqual(outputs, latest)) {
        stable = true;
        break;
      }
      outputs = latest;
    }
    if (!stable) throw new Error('Source files are still changing. Run npm run build again.');
    console.log('Built Spookify: ' + targets.map((target) => 'dist/' + target).join(', '));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
