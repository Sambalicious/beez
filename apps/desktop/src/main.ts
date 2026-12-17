import { app, BrowserWindow, dialog, ipcMain, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from '../../api/src/server.ts';
import { fetchCoursePageInWindow, isCourseFetchContents } from './udemy-fetch.ts';

const APP_NAME = 'Beez';
const BACKGROUND_COLOR = '#0B0F0E';
const DEFAULT_DEV_URL = 'http://127.0.0.1:5173';
const MAX_PATH_LENGTH = 4096;
const MAX_URL_LENGTH = 2048;

app.setName(APP_NAME);

let mainWindow: BrowserWindow | null = null;
let appUrl = '';
let allowedOrigin = '';
let closeApi: (() => void | Promise<void>) | null = null;
let apiClosed = false;
let ipcRegistered = false;

function envValue(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function dataDirectory(): string {
  return path.resolve(envValue('BEEZ_DATA_DIR') ?? app.getPath('userData'));
}

function configureDevDockIcon(): void {
  if (process.platform !== 'darwin' || app.isPackaged || !app.dock) return;
  const iconPath = path.resolve(__dirname, '..', 'build', 'icon.png');
  if (fs.existsSync(iconPath)) app.dock.setIcon(iconPath);
}

function toggleMainWindowFullscreen(): boolean {
  const win = mainWindow;
  if (!win || win.isDestroyed() || !win.isFullScreenable()) return Boolean(win && !win.isDestroyed() && win.isFullScreen());
  const next = !win.isFullScreen();
  win.setFullScreen(next);
  return next;
}

function isAllowedUrl(rawUrl: string): boolean {
  if (!allowedOrigin) return false;
  try {
    return new URL(rawUrl).origin === allowedOrigin;
  } catch {
    return false;
  }
}

function configureContents(contents: Electron.WebContents): void {
  contents.on('will-navigate', (event, url) => {
    if (isCourseFetchContents(contents)) return;
    if (!isAllowedUrl(url)) {
      event.preventDefault();
      console.warn(`[desktop] blocked navigation to ${url}`);
    }
  });
  contents.on('will-redirect', (event, url) => {
    if (isCourseFetchContents(contents)) return;
    if (!isAllowedUrl(url)) {
      event.preventDefault();
      console.warn(`[desktop] blocked redirect to ${url}`);
    }
  });
  contents.setWindowOpenHandler(({ url }) => {
    console.warn(`[desktop] blocked window.open to ${url}`);
    return { action: 'deny' };
  });
}

app.on('web-contents-created', (_event, contents) => {
  configureContents(contents);
});

function lockDownSession(): void {
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
}

function senderIsMainWindow(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean {
  return mainWindow !== null && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents;
}

function registerIpc(): void {
  if (ipcRegistered) return;
  ipcRegistered = true;

  ipcMain.on('beez:get-info', (event) => {
    event.returnValue = { platform: process.platform, appVersion: app.getVersion() };
  });

  ipcMain.handle('beez:is-fullscreen', (event) => {
    if (!senderIsMainWindow(event) || !mainWindow || mainWindow.isDestroyed()) return false;
    return mainWindow.isFullScreen();
  });

  ipcMain.handle('beez:toggle-fullscreen', (event) => {
    if (!senderIsMainWindow(event)) return false;
    return toggleMainWindowFullscreen();
  });

  ipcMain.handle('beez:pick-folder', async (event) => {
    if (!senderIsMainWindow(event)) return null;
    const options: Electron.OpenDialogOptions = {
      title: 'Choose a workspace folder to import',
      properties: ['openDirectory', 'createDirectory'],
    };
    const owner = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
    if (result.canceled) return null;
    return result.filePaths[0] ?? null;
  });

  ipcMain.handle('beez:reveal-workspace', async (event, rootPath: unknown) => {
    if (!senderIsMainWindow(event)) return;
    if (typeof rootPath !== 'string') return;
    if (rootPath.length === 0 || rootPath.length > MAX_PATH_LENGTH) return;
    if (rootPath.includes('\0')) return;
    if (!path.isAbsolute(rootPath)) return;

    const resolved = path.resolve(rootPath);
    const workspacesRoot = path.join(dataDirectory(), 'workspaces');
    let realRoot: string;
    let realTarget: string;
    try {
      realRoot = await fs.promises.realpath(workspacesRoot);
      realTarget = await fs.promises.realpath(resolved);
    } catch {
      return;
    }
    if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) return;
    if (realTarget.split(path.sep).some((segment) => segment.toLowerCase().endsWith('.app'))) return;
    shell.showItemInFolder(realTarget);
  });

  ipcMain.handle('beez:open-external', async (event, rawUrl: unknown) => {
    if (!senderIsMainWindow(event)) return;
    if (typeof rawUrl !== 'string') return;
    if (rawUrl.length === 0 || rawUrl.length > MAX_URL_LENGTH) return;

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return;
    }
    if (parsed.protocol !== 'https:') {
      console.warn('[desktop] blocked openExternal for non-https URL');
      return;
    }
    try {
      await shell.openExternal(parsed.toString());
    } catch (error) {
      console.warn('[desktop] openExternal failed:', error);
    }
  });
}

interface LaunchTarget {
  url: string;
  closeApi: (() => void | Promise<void>) | null;
}

async function resolveLaunchTarget(): Promise<LaunchTarget> {
  const envWebUrl = app.isPackaged
    ? undefined
    : (envValue('BEEZ_WEB_URL') ?? envValue('BEEZ_DEV_SERVER_URL'));
  const smokeWebDist = envValue('BEEZ_WEB_DIST');
  const smokeStartApi = !app.isPackaged && envValue('BEEZ_START_API') === '1' && Boolean(smokeWebDist);
  const useDevServer = !app.isPackaged && !smokeStartApi;

  if (useDevServer) {
    return { url: envWebUrl ?? DEFAULT_DEV_URL, closeApi: null };
  }

  const webDistDir = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.resolve(smokeWebDist as string);
  if (!fs.existsSync(path.join(webDistDir, 'index.html'))) {
    throw new Error(`Built web app was not found at ${webDistDir}. Run "pnpm build" before starting the production smoke.`);
  }

  const dataDir = dataDirectory();
  const started = await startServer({
    dataDir,
    port: 0,
    hostname: '127.0.0.1',
    webDistDir,
    fetchCoursePage: fetchCoursePageInWindow,
  });
  console.log(`[desktop] in-process API listening on ${started.url} (data: ${dataDir})`);
  return { url: started.url, closeApi: started.close };
}

function createWindow(): BrowserWindow {
  const devToolsEnabled = !app.isPackaged || envValue('BEEZ_DEVTOOLS') === '1';
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: APP_NAME,
    backgroundColor: BACKGROUND_COLOR,
    fullscreenable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: devToolsEnabled,
      spellcheck: false,
    },
  });

  mainWindow = win;

  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    win.show();
    console.log('[desktop] ready-to-show');
  });
  win.webContents.on('did-finish-load', () => {
    console.log(`[desktop] window loaded: ${win.webContents.getURL()}`);
  });
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    console.error(`[desktop] failed to load ${validatedURL}: ${errorDescription} (${errorCode})`);
  });
  win.webContents.on('render-process-gone', (_event, details) => {
    console.error(`[desktop] renderer process gone: ${details.reason}`);
  });
  if (!devToolsEnabled) {
    win.webContents.on('devtools-opened', () => {
      win.webContents.closeDevTools();
    });
  }
  win.on('enter-full-screen', () => {
    if (!win.isDestroyed()) win.webContents.send('beez:fullscreen-changed', true);
  });
  win.on('leave-full-screen', () => {
    if (!win.isDestroyed()) win.webContents.send('beez:fullscreen-changed', false);
  });
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.key !== 'F11' || input.isAutoRepeat) return;
    event.preventDefault();
    toggleMainWindowFullscreen();
  });
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  win.loadURL(appUrl).catch((error: unknown) => {
    console.error('[desktop] could not load app URL:', error instanceof Error ? error.message : error);
  });
  return win;
}

function startWindowLifecycle(): void {
  app.whenReady().then(
    async () => {
      lockDownSession();
      registerIpc();
      configureDevDockIcon();

      try {
        const target = await resolveLaunchTarget();
        appUrl = target.url;
        allowedOrigin = new URL(appUrl).origin;
        closeApi = target.closeApi;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[desktop] startup failed: ${message}`);
        dialog.showErrorBox('Beez could not start', message);
        app.exit(1);
        return;
      }

      createWindow();

      app.on('activate', () => {
        if (apiClosed) return;
        if (BrowserWindow.getAllWindows().length === 0 && appUrl) createWindow();
      });
    },
    (error: unknown) => {
      console.error('[desktop] app failed before ready:', error instanceof Error ? error.message : error);
      app.exit(1);
    },
  );
}

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', (event) => {
  if (apiClosed) return;
  const closer = closeApi;
  if (!closer) return;
  apiClosed = true;
  event.preventDefault();
  Promise.resolve()
    .then(() => closer())
    .then(() => {
      console.log('[desktop] in-process API closed');
    })
    .catch((error: unknown) => {
      console.error('[desktop] error while closing API:', error instanceof Error ? error.message : error);
    })
    .finally(() => {
      app.quit();
    });
});

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(signal, () => {
    app.quit();
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  console.log('[desktop] another Beez instance is already running; focusing it instead');
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
  startWindowLifecycle();
}
