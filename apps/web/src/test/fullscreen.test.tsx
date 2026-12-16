import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { FullscreenToggle } from '../shared/ui/fullscreen-toggle';

afterEach(() => {
  cleanup();
  delete window.beezDesktop;
});

describe('fullscreen toggle', () => {
  it('toggles fullscreen through the desktop bridge and follows main-process events', async () => {
    let fullscreen = false;
    let emit: ((value: boolean) => void) | null = null;
    const toggleFullscreen = vi.fn(async () => {
      fullscreen = !fullscreen;
      emit?.(fullscreen);
      return fullscreen;
    });
    window.beezDesktop = {
      info: { platform: 'darwin', appVersion: '0.1.0' },
      pickFolder: async () => null,
      revealWorkspace: async () => undefined,
      openExternal: async () => undefined,
      isFullscreen: async () => fullscreen,
      toggleFullscreen,
      onFullscreenChange: (callback) => {
        emit = callback;
        return () => {
          emit = null;
        };
      },
    };
    const user = userEvent.setup();
    render(<FullscreenToggle />);

    const enter = await screen.findByRole('button', { name: 'Enter full screen' });
    await user.click(enter);
    expect(toggleFullscreen).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: 'Exit full screen' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Exit full screen' }));
    expect(toggleFullscreen).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enter full screen' })).toBeInTheDocument());
  });
});
