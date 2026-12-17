import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { fireEvent } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, waitFor, within } from './render';
import { apiError, server } from './server';
import { lessonDetail, lessonSummary, todayResponse } from './fixtures';

const TODAY_PATH = '/w/road-to-devops/today';

function openWithShortcut() {
  fireEvent.keyDown(window, { key: 'k', metaKey: true });
}

describe('workspace search palette', () => {
  it('opens with Cmd+K, searches offline content, highlights snippets, and exposes direct links', async () => {
    const user = userEvent.setup();
    const queries: string[] = [];
    server.use(
      http.get('*/v1/workspaces/road-to-devops/today', () => HttpResponse.json(todayResponse())),
      http.get('*/v1/workspaces/road-to-devops/search', ({ request }) => {
        queries.push(new URL(request.url).searchParams.get('q') ?? '');
        return HttpResponse.json({
          query: 'kernel',
          results: [
            {
              kind: 'lesson',
              path: 'lessons/0001-alpha-lesson.html',
              title: 'Alpha Lesson',
              snippet: 'Docker <mark>kernel</mark> isolation keeps containers light.',
              lessonId: '0001',
            },
            {
              kind: 'core',
              path: 'NOTES.md',
              title: 'Working Notes',
              snippet: 'Remember the <mark>kernel</mark> module notes.',
              lessonId: null,
            },
            {
              kind: 'reference',
              path: 'reference/GLOSSARY.md',
              title: 'Glossary',
              snippet: '<mark>Kernel</mark> is the core of the operating system.',
              lessonId: null,
            },
          ],
        });
      }),
    );
    renderApp(TODAY_PATH);
    await screen.findByRole('heading', { level: 1, name: "Today's session" });

    openWithShortcut();
    const dialog = await screen.findByRole('dialog', { name: 'Search workspace' });
    expect(within(dialog).getByText(/No AI needed/)).toBeInTheDocument();
    const input = within(dialog).getByLabelText('Search lessons, notes, and references');
    await user.type(input, 'kernel');

    const lessonLink = await within(dialog).findByRole('link', { name: /Alpha Lesson/ });
    expect(queries).toContain('kernel');
    expect(lessonLink).toHaveAttribute('href', '/w/road-to-devops/lessons/0001');
    expect(lessonLink.querySelector('mark')?.textContent).toBe('kernel');
    expect(within(dialog).getByRole('link', { name: /Working Notes/ })).toHaveAttribute(
      'href',
      '/w/road-to-devops/files?path=NOTES.md',
    );
    expect(within(dialog).getByRole('link', { name: /Glossary/ })).toHaveAttribute(
      'href',
      '/w/road-to-devops/reference/reference/GLOSSARY.md',
    );
    expect(within(dialog).getByRole('link', { name: /Alpha Lesson/ })).toHaveTextContent('Lesson');

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search workspace' })).not.toBeInTheDocument());
  });

  it('navigates to the selected lesson result and closes the palette', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/v1/workspaces/road-to-devops/today', () => HttpResponse.json(todayResponse())),
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons: [lessonSummary()] })),
      http.get('*/v1/workspaces/road-to-devops/lessons/0010', () =>
        HttpResponse.json({ lesson: lessonDetail() }),
      ),
      http.get('*/v1/workspaces/road-to-devops/search', () =>
        HttpResponse.json({
          query: 'compose',
          results: [
            {
              kind: 'lesson',
              path: 'lessons/0010-docker-compose-fundamentals.html',
              title: 'Docker Compose Fundamentals',
              snippet: 'The <mark>compose</mark> file declares services.',
              lessonId: '0010',
            },
          ],
        }),
      ),
    );
    renderApp(TODAY_PATH);
    await screen.findByRole('heading', { level: 1, name: "Today's session" });

    await user.click(screen.getAllByRole('button', { name: 'Search workspace' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Search workspace' });
    await user.type(within(dialog).getByLabelText('Search lessons, notes, and references'), 'compose');
    await user.click(await within(dialog).findByRole('link', { name: /Docker Compose Fundamentals/ }));

    expect(
      await screen.findByRole('heading', { level: 1, name: '0010 · Docker Compose Fundamentals' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search workspace' })).not.toBeInTheDocument());
  });

  it('shows a retryable error and an empty state', async () => {
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.get('*/v1/workspaces/road-to-devops/today', () => HttpResponse.json(todayResponse())),
      http.get('*/v1/workspaces/road-to-devops/search', () => {
        calls += 1;
        if (calls === 1) return apiError(500, 'INTERNAL_ERROR', 'Search index failed.');
        return HttpResponse.json({ query: 'missing', results: [] });
      }),
    );
    renderApp(TODAY_PATH);
    await screen.findByRole('heading', { level: 1, name: "Today's session" });

    openWithShortcut();
    const dialog = await screen.findByRole('dialog', { name: 'Search workspace' });
    await user.type(within(dialog).getByLabelText('Search lessons, notes, and references'), 'missing');

    expect(await within(dialog).findByText('Could not search this workspace. Try again.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Try again' }));
    expect(
      await within(dialog).findByText('No matches for "missing". Try a different word or phrase.'),
    ).toBeInTheDocument();
  });
});
