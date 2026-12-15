import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const desktopRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mainEntry = path.join(desktopRoot, 'dist', 'main.cjs');

if (!existsSync(mainEntry)) {
  console.error('[desktop] dist/main.cjs is missing. Run "pnpm --filter @beez/desktop build" first.');
  process.exit(1);
}

const requireFromDesktop = createRequire(path.join(desktopRoot, 'package.json'));
const electronBinary = requireFromDesktop('electron');
if (typeof electronBinary !== 'string' || !existsSync(electronBinary)) {
  console.error('[desktop] Electron binary is missing. Run "pnpm install" and, if needed, "node node_modules/electron/install.js".');
  process.exit(1);
}

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
if (!env.BEEZ_WEB_URL && !env.BEEZ_DEV_SERVER_URL) env.BEEZ_WEB_URL = 'http://127.0.0.1:5173';

const child = spawn(electronBinary, ['.'], {
  cwd: desktopRoot,
  env,
  stdio: 'inherit',
});

child.on('error', (error) => {
  console.error(`[desktop] failed to launch Electron: ${error.message}`);
  process.exit(1);
});
child.on('exit', (code, signal) => {
  if (signal) {
    process.exit(1);
  }
  process.exit(code ?? 0);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (!child.killed) child.kill(signal);
  });
}
