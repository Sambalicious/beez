import { useCallback, useEffect, useState } from 'react';
import { getDesktopBridge } from '../desktop/bridge';

export interface FullscreenState {
  isFullscreen: boolean;
  supported: boolean;
  toggleFullscreen: () => void;
}

/** Keeps renderer fullscreen state in sync with the Electron window or the browser Fullscreen API. */
export function useFullscreen(): FullscreenState {
  const bridge = getDesktopBridge();
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (bridge?.isFullscreen && bridge.onFullscreenChange) {
      let active = true;
      void bridge
        .isFullscreen()
        .then((value) => {
          if (active) setIsFullscreen(value);
        })
        .catch(() => {
          // Keep the last known state when the main process is unavailable.
        });
      const unsubscribe = bridge.onFullscreenChange((value) => setIsFullscreen(value));
      return () => {
        active = false;
        unsubscribe();
      };
    }

    if (typeof document === 'undefined') return undefined;
    const sync = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, [bridge]);

  const toggleFullscreen = useCallback(() => {
    if (bridge?.toggleFullscreen) {
      void bridge
        .toggleFullscreen()
        .then((value) => setIsFullscreen(value))
        .catch(() => {
          // The fullscreen-changed event will correct the state if the request fails.
        });
      return;
    }

    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {
        // Ignore browsers that reject exit without a fullscreen element.
      });
      return;
    }
    void document.documentElement.requestFullscreen?.().catch(() => {
      // Ignore browsers that block fullscreen without a user gesture.
    });
  }, [bridge]);

  const supported =
    Boolean(bridge?.toggleFullscreen) ||
    (typeof document !== 'undefined' && typeof document.documentElement?.requestFullscreen === 'function');

  return { isFullscreen, supported, toggleFullscreen };
}
