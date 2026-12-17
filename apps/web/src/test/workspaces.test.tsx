import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, waitFor } from './render';
import { apiError, server } from './server';
import { workspaceSummary } from './fixtures';

describe('workspace hub', () => {
  it('renders the first-run empty state with Create and Import actions (S01_010)', async () => {
    renderApp('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Workspaces' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Start your first learning workspace' })).toBeInTheDocument();
    expect(screen.getByText(/copy-import an existing workspace folder/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create workspace' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Import existing workspace' })).toBeInTheDocument();
  });

  it('maps a 403 import response to the permission alert and keeps no result on screen (S01_018)', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('*/v1/workspaces/import', () =>
        apiError(
          403,
          'PERMISSION_DENIED',
          'Beez cannot read that folder. Grant read permission in macOS settings or choose another folder.',
        ),
      ),
    );
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Import existing workspace' }));
    const dialog = await screen.findByRole('dialog', { name: 'Import existing workspace' });
    await user.type(screen.getByLabelText('Folder path'), '/Users/me/secret');
    await user.click(screen.getByRole('button', { name: 'Import workspace' }));

    expect(
      await screen.findByText(
        'Beez cannot read that folder. Grant read permission in macOS settings or choose another folder.',
      ),
    ).toBeInTheDocument();
    expect(dialog).toBeInTheDocument();
  });

  it('maps a 422 import response to the invalid workspace alert (S01_019)', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('*/v1/workspaces/import', () =>
        apiError(
          422,
          'INVALID_WORKSPACE',
          'No recognizable workspace files found in that folder.',
        ),
      ),
    );
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Import existing workspace' }));
    await screen.findByRole('dialog', { name: 'Import existing workspace' });
    await user.type(screen.getByLabelText('Folder path'), '/Users/me/random-folder');
    await user.click(screen.getByRole('button', { name: 'Import workspace' }));

    expect(
      await screen.findByText(
        'No recognizable workspace files found in that folder. Choose a folder containing MISSION.md, REVIEW.md, lessons, or learning records.',
      ),
    ).toBeInTheDocument();
  });

  it('shows the interpolated import summary with warnings after a successful import (S01_011)', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('*/v1/workspaces/import', () =>
        HttpResponse.json(
          {
            workspace: workspaceSummary(),
            warnings: [
              {
                code: 'SYMLINK_SKIPPED',
                message: 'Skipped symlink lessons/escape.html during import.',
                path: 'lessons/escape.html',
              },
            ],
          },
          { status: 201 },
        ),
      ),
    );
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Import existing workspace' }));
    await screen.findByRole('dialog', { name: 'Import existing workspace' });
    await user.type(screen.getByLabelText('Folder path'), '/Users/me/devops/road-to-devops');
    await user.click(screen.getByRole('button', { name: 'Import workspace' }));

    expect(
      await screen.findByText(
        'Imported a safe copy: 10 lessons, 18 learning records, 10 active reviews (10 due), 15 retired, and 13 sessions. Source folder untouched.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Skipped symlink lessons/escape.html during import.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Open Today's session" })).toBeInTheDocument();
  });

  it('supports creating a workspace with repeatable mission fields (S01_001)', async () => {
    const user = userEvent.setup();
    let submitted: unknown = null;
    server.use(
      http.post('*/v1/workspaces', async ({ request }) => {
        submitted = await request.json();
        return HttpResponse.json({ workspace: workspaceSummary({ id: 'rust-cli', displayName: 'Rust CLI' }) }, { status: 201 });
      }),
    );
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Create workspace' }));
    await screen.findByRole('dialog', { name: 'Create workspace' });
    await user.click(screen.getByRole('button', { name: 'Save workspace' }));
    expect(await screen.findByText('Name is required.')).toBeInTheDocument();
    expect(screen.getByText('Why is required.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Name'), 'Rust CLI');
    await user.type(screen.getByLabelText('Why'), 'Ship a Rust CLI tool for log parsing at work');
    await user.click(screen.getAllByRole('button', { name: 'Add item' })[0]!);
    await user.type(screen.getByLabelText('Success looks like 1'), 'Parse 1GB logs under 2s');
    await user.click(screen.getByRole('button', { name: 'Save workspace' }));

    await waitFor(() => {
      expect(submitted).toMatchObject({
        name: 'Rust CLI',
        why: 'Ship a Rust CLI tool for log parsing at work',
        successCriteria: ['Parse 1GB logs under 2s'],
        constraints: [],
        outOfScope: [],
      });
    });
  });
});
