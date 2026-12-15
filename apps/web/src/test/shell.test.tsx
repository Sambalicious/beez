import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, within } from './render';
import { server } from './server';
import { offlineAiStatus, workspaceSummary } from './fixtures';

describe('app shell', () => {
  it('renders workspace navigation and the AI ready status pill', async () => {
    server.use(http.get('*/v1/workspaces', () => HttpResponse.json({ workspaces: [workspaceSummary()] })));
    window.localStorage.setItem('beez.activeWorkspaceId', 'road-to-devops');
    renderApp('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Workspaces' })).toBeInTheDocument();
    const nav = await screen.findByRole('navigation', { name: 'Navigation' });
    expect(within(nav).getByRole('link', { name: 'Workspaces' })).toHaveAttribute('href', '/');
    expect(within(nav).getByRole('link', { name: "Today's session" })).toHaveAttribute(
      'href',
      '/w/road-to-devops/today',
    );
    expect(within(nav).getByRole('link', { name: 'Lessons' })).toHaveAttribute(
      'href',
      '/w/road-to-devops/lessons',
    );
    expect(within(nav).getByRole('link', { name: 'Progress' })).toHaveAttribute(
      'href',
      '/w/road-to-devops/progress',
    );
    expect(within(nav).getByRole('link', { name: 'Workspace files' })).toHaveAttribute(
      'href',
      '/w/road-to-devops/files',
    );
    expect(within(nav).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
    expect(await screen.findAllByRole('link', { name: 'AI ready' })).not.toHaveLength(0);
  });

  it('shows the AI offline pill in the shell and keeps non-AI navigation available', async () => {
    server.use(http.get('*/v1/ai/status', () => HttpResponse.json(offlineAiStatus())));
    renderApp('/');

    expect((await screen.findAllByText('AI offline')).length).toBeGreaterThan(0);
    const nav = await screen.findByRole('navigation', { name: 'Navigation' });
    expect(within(nav).getByRole('link', { name: 'Workspaces' })).toBeInTheDocument();
  });
});
