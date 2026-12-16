import { _electron as electron, expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { clickLessonLink } from '../support/app';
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

    const fullscreenBridge = await page.evaluate(async () => {
      const bridge = (window as any).beezDesktop;
      return {
        hasMethods: typeof bridge?.isFullscreen === 'function' && typeof bridge?.toggleFullscreen === 'function',
        initial: typeof bridge?.isFullscreen === 'function' ? await bridge.isFullscreen() : null,
      };
    });
    expect(fullscreenBridge.hasMethods).toBe(true);
    expect(typeof fullscreenBridge.initial).toBe('boolean');
    await expect(page.getByRole('button', { name: 'Enter full screen' }).first()).toBeVisible();
  } finally {
    await app.close();
  }
});

test('Electron production lesson reader: nonce bridge runs under static CSP, follows theme, and navigates links in-app @electron', async () => {
  const executablePath = electronExecutable();
  test.skip(!executablePath || !fs.existsSync(mainCjs) || !fs.existsSync(path.join(webDist, 'index.html')), 'Electron production build prerequisites are missing.');

  const dataDir = path.join(TMP, 'electron-lessons-data');
  fs.rmSync(dataDir, { recursive: true, force: true });
  const env: Record<string, string | undefined> = {
    ...process.env,
    BEEZ_START_API: '1',
    BEEZ_WEB_DIST: webDist,
    BEEZ_DATA_DIR: dataDir,
    OLLAMA_BASE_URL: 'http://127.0.0.1:11435',
    BEEZ_AI_PROVIDER: 'ollama',
    ANTHROPIC_API_KEY: '',
    OPENAI_API_KEY: '',
  };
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
    await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 30_000 });
    const base = new URL(page.url()).origin;

    const created = await fetch(`${base}/v1/workspaces`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Electron lessons', why: 'Verify the production lesson reader.' }),
    });
    expect(created.status).toBe(201);
    const workspace = (await created.json()).workspace as { id: string; rootPath: string };
    const lessonsDir = path.join(workspace.rootPath, 'lessons');
    fs.mkdirSync(lessonsDir, { recursive: true });
    const shell = (title: string, heading: string, link: string) => `<!DOCTYPE html><html lang="en" data-beez-lesson="1"><head><meta charset="utf-8"><title>${title}</title><style>
      :root { color-scheme: dark; --bg: #1c1c1e; --ink: #f5f5f7; }
      :root[data-theme="light"] { color-scheme: light; --bg: #ffffff; --ink: #1c1c1e; }
      body { margin: 0; background: var(--bg); color: var(--ink); font-family: -apple-system, system-ui, sans-serif; }
      .wrap { max-width: 680px; margin: 0 auto; padding: 2rem; }
    </style></head><body><div class="wrap"><h1>${heading}</h1><p><a href="./0002-electron-two.html">${link}</a></p></div></body></html>`;
    fs.writeFileSync(path.join(lessonsDir, '0001-electron-one.html'), shell('Lesson 0001 · Electron one', 'Electron lesson one', 'Go to second lesson'));
    fs.writeFileSync(path.join(lessonsDir, '0002-electron-two.html'), shell('Lesson 0002 · Electron two', 'Second lesson', 'Back to first lesson'));

    await page.evaluate((workspaceId) => {
      window.localStorage.setItem('beez.activeWorkspaceId', workspaceId);
      window.localStorage.setItem('beez.theme', 'dark');
    }, workspace.id);
    await page.goto(`${base}/w/${workspace.id}/lessons/0001`);
    const frame = page.frameLocator('iframe[title="Lesson content"]');
    await expect(frame.getByRole('heading', { name: 'Electron lesson one' })).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(() => frame.locator('body').evaluate(() => getComputedStyle(document.body).backgroundColor))
      .toBe('rgb(28, 28, 30)');
    await expect.poll(() => frame.locator('html').evaluate((el) => el.dataset.theme)).toBe('dark');

    await page.getByRole('button', { name: 'Switch to light theme' }).first().click();
    await expect
      .poll(() => frame.locator('body').evaluate(() => getComputedStyle(document.body).backgroundColor))
      .toBe('rgb(255, 255, 255)');
    await expect.poll(() => frame.locator('html').evaluate((el) => el.dataset.theme)).toBe('light');

    await clickLessonLink(frame.getByRole('link', { name: 'Go to second lesson' }), page);
    await expect(page).toHaveURL(new RegExp(`/w/${workspace.id}/lessons/0002/?$`));
    await expect(frame.getByRole('heading', { name: 'Second lesson' })).toBeVisible({ timeout: 15_000 });
  } finally {
    await app.close();
  }
});
