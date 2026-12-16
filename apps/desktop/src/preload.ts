import { contextBridge, ipcRenderer } from 'electron';

interface DesktopInfo {
  platform: string;
  appVersion: string;
}

function readInfo(): DesktopInfo {
  try {
    const value = ipcRenderer.sendSync('beez:get-info') as Partial<DesktopInfo> | null;
    if (value && typeof value.platform === 'string' && typeof value.appVersion === 'string') {
      return { platform: value.platform, appVersion: value.appVersion };
    }
  } catch {
    // Fall through to the renderer-safe fallback below.
  }
  return { platform: process.platform, appVersion: '' };
}

contextBridge.exposeInMainWorld('beezDesktop', {
  info: readInfo(),
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke('beez:pick-folder'),
  revealWorkspace: (rootPath: string): Promise<void> => ipcRenderer.invoke('beez:reveal-workspace', rootPath),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('beez:open-external', url),
  isFullscreen: (): Promise<boolean> => ipcRenderer.invoke('beez:is-fullscreen'),
  toggleFullscreen: (): Promise<boolean> => ipcRenderer.invoke('beez:toggle-fullscreen'),
  onFullscreenChange: (callback: (fullscreen: boolean) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, fullscreen: unknown) => {
      callback(fullscreen === true);
    };
    ipcRenderer.on('beez:fullscreen-changed', listener);
    return () => {
      ipcRenderer.removeListener('beez:fullscreen-changed', listener);
    };
  },
});
