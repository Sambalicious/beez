export interface BeezDesktopInfo {
  platform: string;
  appVersion: string;
}

export interface BeezDesktopBridge {
  info: BeezDesktopInfo;
  pickFolder(): Promise<string | null>;
  revealWorkspace(rootPath: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  isFullscreen(): Promise<boolean>;
  toggleFullscreen(): Promise<boolean>;
  onFullscreenChange(callback: (fullscreen: boolean) => void): () => void;
}

declare global {
  interface Window {
    beezDesktop?: BeezDesktopBridge;
  }
}

export function getDesktopBridge(): BeezDesktopBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.beezDesktop;
}

export function isHttpsUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

export async function openExternalSafe(url: string): Promise<boolean> {
  if (!isHttpsUrl(url)) return false;
  const bridge = getDesktopBridge();
  if (bridge) {
    await bridge.openExternal(url);
    return true;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

export async function revealWorkspaceSafe(rootPath: string): Promise<void> {
  const bridge = getDesktopBridge();
  if (bridge) {
    await bridge.revealWorkspace(rootPath);
  }
}
