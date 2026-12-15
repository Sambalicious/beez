import { defineConfig } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const e2eRoot = __dirname;
const projectRoot = path.resolve(e2eRoot, '../..');
const dataDir = path.join(e2eRoot, '.tmp', 'data');

const apiEnv: Record<string, string> = {
  BEEZ_DATA_DIR: dataDir,
  BEEZ_API_PORT: '3141',
  OLLAMA_BASE_URL: 'http://127.0.0.1:11435',
  BEEZ_AI_PROVIDER: 'ollama',
  ANTHROPIC_API_KEY: '',
  OPENAI_API_KEY: '',
};

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    // The cached Playwright chromium build does not match this Playwright version;
    // use the installed Google Chrome channel instead of downloading browsers.
    channel: 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  webServer: [
    {
      command: 'node support/stub-ollama.mjs',
      cwd: e2eRoot,
      url: 'http://127.0.0.1:11435/api/tags',
      reuseExistingServer: false,
      timeout: 20_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: 'pnpm --filter @beez/api exec tsx src/index.ts',
      cwd: projectRoot,
      env: apiEnv,
      url: 'http://127.0.0.1:3141/v1/health',
      reuseExistingServer: false,
      timeout: 90_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: 'pnpm --filter @beez/web dev',
      cwd: projectRoot,
      env: { ...apiEnv },
      url: 'http://127.0.0.1:5173/',
      reuseExistingServer: false,
      timeout: 90_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
