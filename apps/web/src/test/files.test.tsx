import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, waitFor, within } from './render';
import { apiError, server } from './server';
import { filesResponse, readFileResponse, reviewsResponse, saveFileResponse } from './fixtures';

const FILES_PATH = '/w/road-to-devops/files';

function mockFileEndpoints() {
  server.use(
    http.get('*/v1/workspaces/road-to-devops/files', () => HttpResponse.json(filesResponse())),
    http.get('*/v1/workspaces/road-to-devops/files/content', ({ request }) => {
      const path = new URL(request.url).searchParams.get('path') ?? 'MISSION.md';
      return HttpResponse.json(readFileResponse(path));
    }),
  );
}

describe('workspace files and review tracker', () => {
  it('saves an edited file, shows the saved toast and surfaces parse warnings (S01_020, S01_021)', async () => {
    const user = userEvent.setup();
    mockFileEndpoints();
    let savedBody: unknown = null;
    server.use(
      http.put('*/v1/workspaces/road-to-devops/files/content', async ({ request }) => {
        savedBody = await request.json();
        return HttpResponse.json(
          saveFileResponse('REVIEW.md', {
            parseWarnings: [
              {
                file: 'REVIEW.md',
                line: 28,
                message: 'Line 28 in REVIEW.md could not be parsed as a table row.',
              },
            ],
          }),
        );
      }),
    );
    renderApp(`${FILES_PATH}?path=REVIEW.md`);

    expect(await screen.findByRole('heading', { level: 1, name: 'Workspace files' })).toBeInTheDocument();
    const textarea = await screen.findByLabelText('Content');
    expect(textarea).toHaveValue('# REVIEW.md\n\nOriginal content.');
    expect(screen.getByRole('button', { name: 'Save file' })).toBeDisabled();

    await user.type(textarea, '\n| broken row');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save file' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Save file' }));

    expect(
      await screen.findByText(
        'File saved, but line 28 in REVIEW.md could not be parsed. Fix the table row and save again.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByText('Saved REVIEW.md and updated index.')).toBeInTheDocument();
    await waitFor(() => {
      expect(savedBody).toEqual({ path: 'REVIEW.md', content: '# REVIEW.md\n\nOriginal content.\n| broken row' });
    });
    await waitFor(() => expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument());
  });

  it('warns before switching files with unsaved edits and keeps or discards the draft (S01_020)', async () => {
    const user = userEvent.setup();
    mockFileEndpoints();
    renderApp(`${FILES_PATH}?path=MISSION.md`);

    const textarea = await screen.findByLabelText('Content');
    await user.type(textarea, ' edited');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'REVIEW.md' }));
    let dialog = await screen.findByRole('alertdialog', { name: 'Discard unsaved changes?' });
    expect(
      within(dialog).getByText('Your edits to MISSION.md have not been saved.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog', { name: 'Discard unsaved changes?' })).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText('Content')).toHaveValue('# MISSION.md\n\nOriginal content. edited');

    await user.click(screen.getByRole('button', { name: 'REVIEW.md' }));
    dialog = await screen.findByRole('alertdialog', { name: 'Discard unsaved changes?' });
    await user.click(within(dialog).getByRole('button', { name: 'Discard changes' }));

    await waitFor(() => expect(screen.getByLabelText('Content')).toHaveValue('# REVIEW.md\n\nOriginal content.'));
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  });

  it('shows the review tracker tables and parse warnings', async () => {
    const user = userEvent.setup();
    mockFileEndpoints();
    server.use(
      http.get('*/v1/workspaces/road-to-devops/reviews', () =>
        HttpResponse.json(
          reviewsResponse({
            parseWarnings: [
              {
                file: 'REVIEW.md',
                line: 31,
                message: 'Line 31 in REVIEW.md could not be parsed as a table row.',
              },
            ],
          }),
        ),
      ),
    );
    renderApp(FILES_PATH);

    await screen.findByLabelText('Content');
    await user.click(screen.getByRole('tab', { name: 'Review tracker' }));

    expect(await screen.findByText('Active items')).toBeInTheDocument();
    expect(screen.getByText('Retired items (nailed)')).toBeInTheDocument();
    expect(screen.getByText('Walk through the RunInstances error chain: Free Tier -> AMI -> SSM.')).toBeInTheDocument();
    expect(screen.getByText('Line 31 in REVIEW.md could not be parsed as a table row.')).toBeInTheDocument();
    expect(screen.getByText('#24')).toBeInTheDocument();
    expect(screen.getByText('#1')).toBeInTheDocument();
  });

  it('maps a 413 save response to the size error and keeps the draft (S01_024)', async () => {
    const user = userEvent.setup();
    mockFileEndpoints();
    server.use(
      http.put('*/v1/workspaces/road-to-devops/files/content', () =>
        apiError(413, 'PAYLOAD_TOO_LARGE', 'File exceeds the 2 MB limit. Shorten the file before saving.'),
      ),
    );
    renderApp(`${FILES_PATH}?path=NOTES.md`);

    const textarea = await screen.findByLabelText('Content');
    await user.type(textarea, ' more');
    await user.click(screen.getByRole('button', { name: 'Save file' }));

    expect(
      await screen.findByText('File exceeds the 2 MB limit. Shorten the file before saving.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Content')).toHaveValue('# NOTES.md\n\nOriginal content. more');
  });
});
