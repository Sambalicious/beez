import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const desktopRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectRoot = path.resolve(desktopRoot, '..', '..');
const apiEntry = path.join(projectRoot, 'apps', 'api', 'src', 'server.ts');
const distDir = path.join(desktopRoot, 'dist');

if (!existsSync(apiEntry)) {
  console.error(`Missing API entry ${apiEntry}.`);
  console.error('The main process bundles apps/api/src/server.ts; build once that file exists.');
  process.exit(1);
}

const shared = {
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  external: ['electron', '@resvg/resvg-js'],
  absWorkingDir: desktopRoot,
  logLevel: 'info',
  sourcemap: false,
  legalComments: 'none',
};

try {
  await build({
    ...shared,
    entryPoints: [path.join(desktopRoot, 'src', 'main.ts')],
    outfile: path.join(distDir, 'main.cjs'),
  });
  await build({
    ...shared,
    entryPoints: [path.join(desktopRoot, 'src', 'preload.ts')],
    outfile: path.join(distDir, 'preload.cjs'),
  });
  console.log('Built dist/main.cjs and dist/preload.cjs');
} catch (error) {
  console.error('Build failed:', error instanceof Error ? error.message : error);
  process.exit(1);
}
