import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/server.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node24',
  outDir: 'dist',
  clean: true,
  splitting: true,
  noExternal: ['@beez/contracts'],
  removeNodeProtocol: false,
  outExtension: () => ({ js: '.mjs' }),
});
