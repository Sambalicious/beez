import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, waitFor } from './render';
import { apiError, server } from './server';
import { lessonDetail, lessonSummary, offlineAiStatus } from './fixtures';

const LESSONS_PATH = '/w/road-to-devops/lessons';

describe('lesson library and generator', () => {
  it('shows the empty state and disables generation with the offline note when AI is offline (S03_010, S03_023)', async () => {
    server.use(
      http.get('*/v1/ai/status', () => HttpResponse.json(offlineAiStatus())),
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons: [] })),
    );
    renderApp(LESSONS_PATH);

    expect(await screen.findByRole('heading', { level: 1, name: 'Lessons' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'No lessons in this workspace yet' })).toBeInTheDocument();
    expect(screen.getByLabelText('Topic focus (optional)')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Generate lesson' })).not.toBeInTheDocument();
    const generateFirst = screen.getByRole('button', { name: 'Generate first lesson' });
    expect(generateFirst).toBeDisabled();
    expect(generateFirst).toHaveAttribute('aria-describedby', 'lessons-offline-note');
    expect(
      screen.getAllByText(
        'AI is offline. Start Ollama or check Settings to generate lessons. Existing lessons remain readable.',
      ),
    ).toHaveLength(1);
    expect(document.querySelectorAll('#lessons-offline-note')).toHaveLength(1);
    expect(
      screen.getAllByText('Leave blank to let Beez pick the next topic from your mission and learning records.'),
    ).toHaveLength(1);
  });

  it('generates the first lesson from the empty state action with the topic focus (S03_010, S03_018)', async () => {
    const user = userEvent.setup();
    const first = lessonSummary({
      id: '0001',
      number: 1,
      numberPadded: '0001',
      slug: 'linux-permissions',
      filename: '0001-linux-permissions.html',
      path: 'lessons/0001-linux-permissions.html',
      title: 'Linux Permissions',
    });
    let generateBody: unknown = null;
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons: [] })),
      http.post('*/v1/workspaces/road-to-devops/lessons/generate', async ({ request }) => {
        generateBody = await request.json();
        return HttpResponse.json({ lesson: first }, { status: 201 });
      }),
      http.get('*/v1/workspaces/road-to-devops/lessons/0001', () =>
        HttpResponse.json({
          lesson: lessonDetail({
            id: '0001',
            number: 1,
            numberPadded: '0001',
            slug: 'linux-permissions',
            filename: '0001-linux-permissions.html',
            path: 'lessons/0001-linux-permissions.html',
            title: 'Linux Permissions',
          }),
        }),
      ),
    );
    renderApp(LESSONS_PATH);

    await screen.findByRole('heading', { name: 'No lessons in this workspace yet' });
    await user.type(screen.getByLabelText('Topic focus (optional)'), 'Linux permissions');
    await user.click(screen.getByRole('button', { name: 'Generate first lesson' }));

    await waitFor(() => expect(generateBody).toEqual({ topicFocus: 'Linux permissions' }));
    expect(await screen.findByText('Saved lessons/0001-linux-permissions.html.')).toBeInTheDocument();
  });

  it('lists lessons in numeric order and opens the generated lesson reader with a saved toast (S03_008, S03_018)', async () => {
    const user = userEvent.setup();
    const first = lessonSummary({
      id: '0001',
      number: 1,
      numberPadded: '0001',
      slug: 'path-to-production',
      filename: '0001-path-to-production.html',
      path: 'lessons/0001-path-to-production.html',
      title: 'Path to Production',
    });
    const tenth = lessonSummary();
    const eleventh = lessonSummary({
      id: '0011',
      number: 11,
      numberPadded: '0011',
      slug: 'github-actions-ci',
      filename: '0011-github-actions-ci.html',
      path: 'lessons/0011-github-actions-ci.html',
      title: 'GitHub Actions CI',
      topicTag: 'Git & CI/CD',
    });
    let generateBody: unknown = null;
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons: [first, tenth] })),
      http.post('*/v1/workspaces/road-to-devops/lessons/generate', async ({ request }) => {
        generateBody = await request.json();
        return HttpResponse.json({ lesson: eleventh }, { status: 201 });
      }),
      http.get('*/v1/workspaces/road-to-devops/lessons/0011', () =>
        HttpResponse.json({
          lesson: lessonDetail({
            id: '0011',
            number: 11,
            numberPadded: '0011',
            slug: 'github-actions-ci',
            filename: '0011-github-actions-ci.html',
            path: 'lessons/0011-github-actions-ci.html',
            title: 'GitHub Actions CI',
          }),
        }),
      ),
    );
    renderApp(LESSONS_PATH);

    const rowLinks = await screen.findAllByRole('link', { name: /^00\d\d / });
    expect(rowLinks.map((link) => link.getAttribute('href'))).toEqual([
      '/w/road-to-devops/lessons/0001',
      '/w/road-to-devops/lessons/0010',
    ]);

    await user.type(screen.getByLabelText('Topic focus (optional)'), 'GitHub Actions CI');
    await user.click(screen.getByRole('button', { name: 'Generate lesson' }));

    await waitFor(() => expect(generateBody).toEqual({ topicFocus: 'GitHub Actions CI' }));
    expect(await screen.findByText('Saved lessons/0011-github-actions-ci.html.')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: '0011 · GitHub Actions CI' }),
    ).toBeInTheDocument();
  });

  it('shows the generation conflict message on 409 and the retryable error panel on AI failure (S03_020, S03_022)', async () => {
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons: [lessonSummary()] })),
      http.post('*/v1/workspaces/road-to-devops/lessons/generate', () => {
        calls += 1;
        if (calls === 1) {
          return apiError(409, 'GENERATION_IN_PROGRESS', 'Lesson generation is already in progress for this workspace.');
        }
        return apiError(503, 'AI_UNAVAILABLE', 'Ollama is not running. Start Ollama and try again.');
      }),
    );
    renderApp(LESSONS_PATH);

    await screen.findByRole('link', { name: /0010/ });
    await user.click(screen.getByRole('button', { name: 'Generate lesson' }));

    expect(
      await screen.findByText('Lesson generation is already in progress for this workspace.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate lesson' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByText(
        'Lesson generation failed. No partial file was written. Check your AI provider and try again.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
