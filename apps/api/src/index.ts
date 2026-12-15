import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { startServer } from './server';

const entryPath = process.argv[1] ? resolve(process.argv[1]) : '';

if (entryPath && entryPath === resolve(fileURLToPath(import.meta.url))) {
  startServer()
    .then(({ url }) => {
      console.log(`Beez API listening on ${url}`);
    })
    .catch((error: unknown) => {
      console.error('Failed to start Beez API:', error instanceof Error ? error.message : 'unknown error');
      process.exitCode = 1;
    });
}
