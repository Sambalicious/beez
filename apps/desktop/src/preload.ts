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
});
