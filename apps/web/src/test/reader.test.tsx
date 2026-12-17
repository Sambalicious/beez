import type { GetLessonResponse, LessonDetail } from '@beez/contracts';
import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { fireEvent } from '@testing-library/react';
import { renderApp, screen, waitFor, within } from './render';
import { apiError, server } from './server';
import { lessonDetail, lessonSummary, offlineAiStatus } from './fixtures';

const READER_PATH = '/w/road-to-devops/lessons/0010';

function lessonsById() {
  const nine: LessonDetail = {
    ...lessonSummary({
      id: '0009',
      number: 9,
      numberPadded: '0009',
      slug: 'containers-and-docker-fundamentals',
      filename: '0009-containers-and-docker-fundamentals.html',
      path: 'lessons/0009-containers-and-docker-fundamentals.html',
      title: 'Containers & Docker Fundamentals',
      topicTag: 'Containers & Docker',
    }),
    primarySource: null,
    relatedLinks: [],
    sanitizedHtml: '<!DOCTYPE html><html><body><h1>Containers &amp; Docker Fundamentals</h1></body></html>',
  };
  const ten = lessonDetail();
  const byId: Record<string, LessonDetail> = { '0009': nine, '0010': ten };
  return byId;
}

function mockLessons() {
  const byId = lessonsById();
  server.use(
    http.get('*/v1/workspaces/road-to-devops/lessons/:lessonId', ({ params }) => {
      const lesson = byId[params.lessonId as keyof typeof byId];
      if (!lesson) return apiError(404, 'LESSON_NOT_FOUND', 'Lesson was not found.');
      const response: GetLessonResponse = { lesson };
      return HttpResponse.json(response);
    }),
    http.get('*/v1/workspaces/road-to-devops/files/content', ({ request }) => {
      const path = new URL(request.url).searchParams.get('path') ?? '';
      if (path !== 'reference/GLOSSARY.md') {
        return apiError(404, 'FILE_NOT_FOUND', 'Requested workspace file was not found.');
      }
      return HttpResponse.json({
        path,
        name: 'GLOSSARY.md',
        group: 'reference',
        content: '# Glossary\n\n**RunInstances** starts EC2 instances.',
        sizeBytes: 48,
        mtimeIso: '2026-07-10T12:00:00.000Z',
      });
    }),
  );
}

function getIframe(): HTMLIFrameElement {
  const element = screen.getByTitle('Lesson content');
  if (!(element instanceof HTMLIFrameElement)) throw new Error('Lesson iframe not found');
  return element;
}

function postFromIframe(iframe: HTMLIFrameElement, data: unknown) {
  window.dispatchEvent(new MessageEvent('message', { data, source: iframe.contentWindow }));
}

describe('lesson reader', () => {
  it('renders lesson HTML only inside the sandboxed iframe (S03_011, S03_012)', async () => {
    mockLessons();
    renderApp(READER_PATH);

    expect(
      await screen.findByRole('heading', { level: 1, name: '0010 · Docker Compose Fundamentals' }),
    ).toBeInTheDocument();
    const iframe = getIframe();
    expect(iframe.tagName).toBe('IFRAME');
    expect(iframe).toHaveAttribute('sandbox', 'allow-scripts allow-modals');
    expect(iframe.getAttribute('sandbox')).not.toContain('allow-same-origin');
    expect(iframe.getAttribute('srcdoc')).toContain('<h1>Docker Compose Fundamentals</h1>');
    expect(screen.queryByText('Lesson body text.')).not.toBeInTheDocument();
    expect(screen.getByText('Docker Compose Overview')).toBeInTheDocument();
    expect(screen.getByText('About 6 min')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print or export lesson as PDF' })).toBeInTheDocument();
  });

  it('minimizes and maximizes the lesson panel while keeping the lesson iframe mounted', async () => {
    mockLessons();
    const user = userEvent.setup();
    renderApp(READER_PATH);

    await screen.findByTitle('Lesson content');
    const iframe = getIframe();
    const panel = iframe.closest('.lesson-panel');
    expect(panel).toHaveAttribute('data-mode', 'normal');

    await user.click(screen.getByRole('button', { name: 'Minimize lesson' }));
    expect(panel).toHaveAttribute('data-mode', 'minimized');
    expect(getIframe()).toBe(iframe);
    expect(iframe).toHaveClass('hidden');
    expect(screen.getByText('Minimized')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restore lesson' }));
    expect(panel).toHaveAttribute('data-mode', 'normal');
    expect(getIframe()).toBe(iframe);
    expect(iframe).not.toHaveClass('hidden');

    await user.click(screen.getByRole('button', { name: 'Maximize lesson' }));
    expect(panel).toHaveAttribute('data-mode', 'maximized');
    expect(getIframe()).toBe(iframe);
    expect(iframe).toHaveClass('flex-1');

    await user.click(screen.getByRole('button', { name: 'Restore lesson size' }));
    expect(panel).toHaveAttribute('data-mode', 'normal');
    expect(screen.getByRole('button', { name: 'Maximize lesson' })).toBeInTheDocument();
  });

  it('deletes the current lesson after confirmation and returns to the lessons library', async () => {
    mockLessons();
    const user = userEvent.setup();
    const deletes: string[] = [];
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () =>
        HttpResponse.json({
          lessons: [
            lessonSummary({
              id: '0009',
              number: 9,
              numberPadded: '0009',
              slug: 'containers-and-docker-fundamentals',
              filename: '0009-containers-and-docker-fundamentals.html',
              path: 'lessons/0009-containers-and-docker-fundamentals.html',
              title: 'Containers & Docker Fundamentals',
            }),
          ],
        }),
      ),
      http.delete('*/v1/workspaces/road-to-devops/lessons/:lessonId', ({ params }) => {
        deletes.push(String(params.lessonId));
        return HttpResponse.json({
          deleted: true,
          lessonId: '0010',
          filename: '0010-docker-compose-fundamentals.html',
        });
      }),
    );
    renderApp(READER_PATH);

    await screen.findByRole('heading', { level: 1, name: '0010 · Docker Compose Fundamentals' });
    await user.click(screen.getByRole('button', { name: 'Delete lesson' }));
    let dialog = await screen.findByRole('alertdialog', { name: 'Delete lesson?' });
    expect(
      within(dialog).getByText(
        "This permanently deletes lessons/0010-docker-compose-fundamentals.html from this workspace's managed folder. It cannot be undone.",
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(deletes).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Delete lesson' }));
    dialog = await screen.findByRole('alertdialog', { name: 'Delete lesson?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete lesson' }));

    expect(await screen.findByText('Deleted lessons/0010-docker-compose-fundamentals.html.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Lessons' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: '0009 Containers & Docker Fundamentals' })).toBeInTheDocument();
    expect(deletes).toEqual(['0010']);
  });

  it('opens the Ask teacher sheet at a wider desktop width', async () => {
    mockLessons();
    const user = userEvent.setup();
    renderApp(READER_PATH);

    await screen.findByTitle('Lesson content');
    await user.click(screen.getByRole('button', { name: 'Ask teacher' }));
    const drawer = await screen.findByRole('dialog', { name: 'Ask teacher' });
    expect(drawer).toHaveClass('md:w-[560px]');
    expect(drawer).toHaveClass('md:max-w-[92vw]');
  });

  it('syncs the app theme into the sandboxed lesson iframe on load and theme change', async () => {
    mockLessons();
    const user = userEvent.setup();
    renderApp(READER_PATH);

    await screen.findByTitle('Lesson content');
    const iframe = getIframe();
    const posted: unknown[] = [];
    Object.defineProperty(iframe, 'contentWindow', {
      configurable: true,
      value: { postMessage: (message: unknown) => posted.push(message) },
    });

    fireEvent.load(iframe);
    expect(posted).toContainEqual({ type: 'beez:theme', theme: 'dark' });

    await user.click(screen.getAllByRole('button', { name: 'Switch to light theme' })[0]!);
    await waitFor(() => expect(posted).toContainEqual({ type: 'beez:theme', theme: 'light' }));
  });

  it('navigates to a sibling lesson when the iframe posts a lesson link (S03_013)', async () => {
    mockLessons();
    renderApp(READER_PATH);

    await screen.findByTitle('Lesson content');
    const iframe = getIframe();
    postFromIframe(iframe, {
      type: 'beez:navigate',
      href: './0009-containers-and-docker-fundamentals.html',
    });

    expect(
      await screen.findByRole('heading', { level: 1, name: '0009 · Containers & Docker Fundamentals' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Link blocked. Only sibling lessons, workspace references, and HTTPS links can open here.')).not.toBeInTheDocument();
  });

  it('opens workspace references in the in-app reference viewer and blocks unsafe links (S03_013, S03_014)', async () => {
    mockLessons();
    renderApp(READER_PATH);

    await screen.findByTitle('Lesson content');
    const iframe = getIframe();
    postFromIframe(iframe, { type: 'beez:navigate', href: '../../../etc/passwd' });
    expect(
      await screen.findByText(
        'Link blocked. Only sibling lessons, workspace references, and HTTPS links can open here.',
      ),
    ).toBeInTheDocument();

    postFromIframe(iframe, { type: 'beez:navigate', href: 'javascript:alert(1)' });
    expect(
      screen.getByText(
        'Link blocked. Only sibling lessons, workspace references, and HTTPS links can open here.',
      ),
    ).toBeInTheDocument();

    postFromIframe(iframe, { type: 'beez:navigate', href: '../reference/GLOSSARY.md' });
    expect(await screen.findByRole('heading', { level: 1, name: 'GLOSSARY.md' })).toBeInTheDocument();
    expect(await screen.findByText('RunInstances')).toBeInTheDocument();
  });

  it('shows the offline explanation and disables Ask when AI is offline (S03_017)', async () => {
    mockLessons();
    server.use(http.get('*/v1/ai/status', () => HttpResponse.json(offlineAiStatus())));
    const user = userEvent.setup();
    renderApp(READER_PATH);

    await screen.findByRole('heading', { level: 1, name: '0010 · Docker Compose Fundamentals' });
    await user.click(screen.getByRole('button', { name: 'Ask teacher' }));
    const drawer = await screen.findByRole('dialog', { name: 'Ask teacher' });
    expect(
      within(drawer).getByText(
        'AI is offline. Start Ollama or check Settings to ask follow-up questions. You can keep reading and printing this lesson.',
      ),
    ).toBeInTheDocument();
    expect(within(drawer).getByLabelText('Your question')).toBeDisabled();
    expect(within(drawer).getByRole('button', { name: 'Ask' })).toBeDisabled();
  });

  it('keeps the question on a 503 and renders the grounded answer with cited sources on retry (S03_016)', async () => {
    mockLessons();
    const user = userEvent.setup();
    let qaCalls = 0;
    server.use(
      http.post('*/v1/workspaces/road-to-devops/lessons/0010/qa', async ({ request }) => {
        qaCalls += 1;
        const body = (await request.json()) as { question: string };
        expect(body.question).toBe('When should I use named volumes vs bind mounts?');
        if (qaCalls === 1) {
          return apiError(
            503,
            'AI_UNAVAILABLE',
            'Ollama took too long to respond. Try again with a shorter request or a smaller model.',
          );
        }
        const answerMarkdown = 'Use **named volumes** for state Docker manages; bind mounts map a host path.';
        const citedSources = ['lessons/0010-docker-compose-fundamentals.html', 'MISSION.md'];
        return HttpResponse.json({
          answerMarkdown,
          citedSources,
          userMessage: {
            id: 'qa_user_1',
            role: 'user',
            text: body.question,
            citedSources: [],
            selectedExcerpt: null,
            createdAt: '2026-12-15T10:01:00.000Z',
          },
          assistantMessage: {
            id: 'qa_assistant_1',
            role: 'assistant',
            text: answerMarkdown,
            citedSources,
            selectedExcerpt: null,
            createdAt: '2026-12-15T10:01:01.000Z',
          },
        });
      }),
    );
    renderApp(READER_PATH);

    await screen.findByRole('heading', { level: 1, name: '0010 · Docker Compose Fundamentals' });
    await user.click(screen.getByRole('button', { name: 'Ask teacher' }));
    const drawer = await screen.findByRole('dialog', { name: 'Ask teacher' });
    const textarea = within(drawer).getByLabelText('Your question');
    await user.type(textarea, 'When should I use named volumes vs bind mounts?');
    await user.click(within(drawer).getByRole('button', { name: 'Ask' }));

    expect(
      await within(drawer).findByText(
        'Ollama took too long to respond. Try again with a shorter request or a smaller model.',
      ),
    ).toBeInTheDocument();
    expect(
      within(drawer).queryByText(
        'AI is offline. Start Ollama or check Settings to ask follow-up questions. You can keep reading and printing this lesson.',
      ),
    ).not.toBeInTheDocument();
    expect(textarea).toHaveValue('When should I use named volumes vs bind mounts?');

    await user.click(within(drawer).getByRole('button', { name: 'Ask' }));

    expect(
      await within(drawer).findByText((_, element) => element?.tagName === 'STRONG' && element.textContent === 'named volumes'),
    ).toBeInTheDocument();
    expect(within(drawer).getByText('lessons/0010-docker-compose-fundamentals.html')).toBeInTheDocument();
    expect(within(drawer).getByText('MISSION.md')).toBeInTheDocument();
    await waitFor(() => expect(textarea).toHaveValue(''));
  });
});
