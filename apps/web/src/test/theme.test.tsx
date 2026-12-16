import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from '../shared/hooks/useTheme';
import { ThemeChooser, ThemeToggle } from '../shared/ui/theme-toggle';

function ThemeHarness() {
  return (
    <ThemeProvider>
      <ThemeToggle />
      <ThemeChooser />
    </ThemeProvider>
  );
}

let themeMetas: HTMLMetaElement[] = [];

beforeEach(() => {
  themeMetas = [
    ['dark', '#0e0f11'],
    ['light', '#f6f6f4'],
  ].map(([scheme, color]) => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.media = `(prefers-color-scheme: ${scheme})`;
    meta.content = color as string;
    document.head.append(meta);
    return meta;
  });
  // jsdom's matchMedia reports every media query as matching, so stub it to
  // emulate a system without a light-preference signal (dark fallback).
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));
});

afterEach(() => {
  cleanup();
  themeMetas.forEach((meta) => meta.remove());
  themeMetas = [];
  vi.unstubAllGlobals();
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
  document.documentElement.style.colorScheme = '';
});

describe('theme preference', () => {
  it('defaults to dark when nothing is stored', async () => {
    render(<ThemeHarness />);

    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('toggles between dark and light and persists the preference', async () => {
    const user = userEvent.setup();
    render(<ThemeHarness />);
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));

    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'));
    expect(window.localStorage.getItem('beez.theme')).toBe('light');
    expect(themeMetas.map((meta) => meta.content)).toEqual(['#f6f6f4', '#f6f6f4']);
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
    expect(window.localStorage.getItem('beez.theme')).toBe('dark');
    expect(themeMetas.map((meta) => meta.content)).toEqual(['#0e0f11', '#0e0f11']);
  });

  it('restores a stored theme and lets the chooser select system', async () => {
    window.localStorage.setItem('beez.theme', 'light');
    const user = userEvent.setup();
    render(<ThemeHarness />);

    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'));
    expect(screen.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'System' }));
    expect(window.localStorage.getItem('beez.theme')).toBe('system');
    expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
  });
});
