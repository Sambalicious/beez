import { _electron as electron, expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { E2E_ROOT, TMP } from '../support/paths';

const mainCjs = path.resolve(E2E_ROOT, '../desktop/dist/main.cjs');
const webDist = path.resolve(E2E_ROOT, '../web/dist');
const electronDist = path.resolve(E2E_ROOT, '../desktop/node_modules/electron/dist');

function electronExecutable(): string | null {
  const candidates = [
    path.join(electronDist, 'Electron.app', 'Contents', 'MacOS', 'Electron'),
    path.join(electronDist, 'electron'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

test('Electron production shell smoke: in-process API, window title/heading, preload bridge info @electron', async () => {
  const executablePath = electronExecutable();
  const missing: string[] = [];
  if (!fs.existsSync(mainCjs)) missing.push(mainCjs);
  if (!fs.existsSync(path.join(webDist, 'index.html'))) missing.push(path.join(webDist, 'index.html'));
  if (!executablePath) missing.push(path.join(electronDist, 'Electron executable'));

  test.skip(
    missing.length > 0,
    `Electron smoke prerequisites not built yet: ${missing.join(', ')}. Build apps/web and apps/desktop (pnpm --filter @beez/web build && pnpm --filter @beez/desktop build) and rerun.`,
  );

  const env: Record<string, string | undefined> = {
    ...process.env,
    BEEZ_START_API: '1',
    BEEZ_WEB_DIST: webDist,
    BEEZ_DATA_DIR: path.join(TMP, 'electron-data'),
    OLLAMA_BASE_URL: 'http://127.0.0.1:11435',
    BEEZ_AI_PROVIDER: 'ollama',
    ANTHROPIC_API_KEY: '',
    OPENAI_API_KEY: '',
  };
  // The shell exports ELECTRON_RUN_AS_NODE=1 globally; the Electron binary must not inherit it.
  delete env.ELECTRON_RUN_AS_NODE;

  const app = await electron.launch({
    executablePath: executablePath as string,
    args: [mainCjs],
    env: env as Record<string, string>,
    timeout: 30_000,
  });

  try {
    const page = await app.firstWindow({ timeout: 30_000 });
    await page.waitForLoadState('domcontentloaded');

    await expect(page).toHaveTitle(/Beez/i, { timeout: 30_000 });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Workspaces' })).toBeVisible();

    const bridgeInfo = await page.evaluate(() => {
      const bridge = (window as any).beezDesktop;
      return bridge?.info ?? null;
    });
    expect(bridgeInfo).toBeTruthy();
    expect(typeof bridgeInfo.platform).toBe('string');
    expect(bridgeInfo.platform.length).toBeGreaterThan(0);
    expect(typeof bridgeInfo.appVersion).toBe('string');
  } finally {
    await app.close();
  }
});
