import type { LessonDetail, LessonQaMessage, LessonQaThreadResponse } from '@beez/contracts';
import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { fireEvent } from '@testing-library/react';
import { renderApp, screen, waitFor, within } from './render';
import { apiError, server } from './server';
import { lessonDetail, lessonSummary, offlineAiStatus } from './fixtures';

const READER_PATH = '/w/road-to-devops/lessons/0010';

function adjacentLessons() {
  return [
    lessonSummary({
      id: '0009',
      number: 9,
      numberPadded: '0009',
      slug: 'containers-and-docker-fundamentals',
      filename: '0009-containers-and-docker-fundamentals.html',
      path: 'lessons/0009-containers-and-docker-fundamentals.html',
      title: 'Containers & Docker Fundamentals',
    }),
    lessonSummary(),
    lessonSummary({
      id: '0011',
      number: 11,
      numberPadded: '0011',
      slug: 'github-actions-ci',
      filename: '0011-github-actions-ci.html',
      path: 'lessons/0011-github-actions-ci.html',
      title: 'GitHub Actions CI',
      topicTag: 'Git & CI/CD',
      estimatedMinutes: 9,
    }),
  ];
}

function mockReader(options: { lessons?: boolean } = {}) {
  const detail: LessonDetail = lessonDetail();
  server.use(
    http.get('*/v1/workspaces/road-to-devops/lessons/0010', () => HttpResponse.json({ lesson: detail })),
    http.get('*/v1/workspaces/road-to-devops/lessons', () =>
      HttpResponse.json({ lessons: options.lessons === false ? [] : adjacentLessons() }),
    ),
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

const EXISTING_MESSAGES: LessonQaMessage[] = [
  {
    id: 'qa_old_user',
    role: 'user',
    text: 'Why do volumes outlive containers?',
    citedSources: [],
    selectedExcerpt: null,
    createdAt: '2026-12-14T09:00:00.000Z',
  },
  {
    id: 'qa_old_assistant',
    role: 'assistant',
    text: '**Volumes** live outside the container writable layer.',
    citedSources: ['lessons/0010-docker-compose-fundamentals.html'],
    selectedExcerpt: null,
    createdAt: '2026-12-14T09:00:05.000Z',
  },
];

function threadResponse(messages: LessonQaMessage[]): LessonQaThreadResponse {
  return { lessonId: '0010', messages };
}

describe('persistent lesson Q&A, selection actions, and regeneration', () => {
  it('loads a saved thread, asks about selected text, and saves teacher answers to REVIEW.md and NOTES.md', async () => {
    mockReader();
    const user = userEvent.setup();
    const qaThread = threadResponse(EXISTING_MESSAGES);
    const qaBodies: unknown[] = [];
    const reviewBodies: unknown[] = [];
    let notesMessageId: string | null = null;

    const newAnswer = '**Named volumes** live outside the container layer and survive rebuilds.';
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons/0010/qa', () => HttpResponse.json(qaThread)),
      http.post('*/v1/workspaces/road-to-devops/lessons/0010/qa', async ({ request }) => {
        const body = (await request.json()) as { question: string; selectedExcerpt?: string };
        qaBodies.push(body);
        const userMessage: LessonQaMessage = {
          id: 'qa_new_user',
          role: 'user',
          text: body.question,
          citedSources: [],
          selectedExcerpt: body.selectedExcerpt ?? null,
          createdAt: '2026-12-15T10:01:00.000Z',
        };
        const assistantMessage: LessonQaMessage = {
          id: 'qa_new_assistant',
          role: 'assistant',
          text: newAnswer,
          citedSources: ['lessons/0010-docker-compose-fundamentals.html'],
          selectedExcerpt: null,
          createdAt: '2026-12-15T10:01:02.000Z',
        };
        return HttpResponse.json({
          answerMarkdown: newAnswer,
          citedSources: assistantMessage.citedSources,
          userMessage,
          assistantMessage,
        });
      }),
      http.post('*/v1/workspaces/road-to-devops/reviews', async ({ request }) => {
        const body = await request.json();
        reviewBodies.push(body);
        return HttpResponse.json(
          {
            item: {
              itemNumber: 26,
              correction: 'Named volumes live outside the container layer and survive rebuilds. (Ask: "Why does that matter?")',
              prompt: 'Why does that matter?',
              sourceRef: 'lesson-0010',
              stage: '1d',
              nextReview: '2026-12-16',
              isDue: false,
              isOverdue: false,
              misses: 0,
              retiredOn: null,
              topicTag: 'Containers & Docker',
            },
          },
          { status: 201 },
        );
      }),
      http.post('*/v1/workspaces/road-to-devops/lessons/0010/qa/:messageId/notes', ({ params }) => {
        notesMessageId = String(params.messageId);
        return HttpResponse.json({ path: 'NOTES.md', appended: true });
      }),
    );

    renderApp(READER_PATH);
    await screen.findByTitle('Lesson content');

    postFromIframe(getIframe(), {
      type: 'beez:selection',
      text: 'Named volumes keep data outside the container layer.',
    });
    const selection = await screen.findByRole('region', { name: 'Selected text' });
    expect(selection).toHaveTextContent('Named volumes keep data outside the container layer.');
    await user.click(within(selection).getByRole('button', { name: 'Ask teacher' }));
    const drawer = await screen.findByRole('dialog', { name: 'Ask teacher' });

    expect(await within(drawer).findByText('Why do volumes outlive containers?')).toBeInTheDocument();
    expect(
      within(drawer).getByText((_, element) => element?.tagName === 'STRONG' && element.textContent === 'Volumes'),
    ).toBeInTheDocument();
    expect(within(drawer).getByText('Asking about selected text')).toBeInTheDocument();
    const textarea = within(drawer).getByLabelText('Your question');
    await user.type(textarea, 'Why does that matter?');
    await user.click(within(drawer).getByRole('button', { name: 'Ask' }));

    expect(await within(drawer).findByText('live outside the container layer and survive rebuilds.')).toBeInTheDocument();
    expect(qaBodies).toEqual([
      {
        question: 'Why does that matter?',
        selectedExcerpt: 'Named volumes keep data outside the container layer.',
      },
    ]);
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Selected text' })).not.toBeInTheDocument(),
    );
    expect(within(drawer).queryByText('Asking about selected text')).not.toBeInTheDocument();
    await waitFor(() => expect(textarea).toHaveValue(''));

    const saveButtons = within(drawer).getAllByRole('button', { name: 'Save to REVIEW.md' });
    await user.click(saveButtons.at(-1)!);
    expect(await screen.findByText('Saved to REVIEW.md as review item #26.')).toBeInTheDocument();
    expect(reviewBodies).toEqual([
      {
        prompt: 'Why does that matter?',
        correction: 'Named volumes live outside the container layer and survive rebuilds.',
        sourceRef: 'lesson-0010',
      },
    ]);

    const appendButtons = within(drawer).getAllByRole('button', { name: 'Append to NOTES.md' });
    await user.click(appendButtons.at(-1)!);
    expect(await screen.findByText('Appended the answer to NOTES.md.')).toBeInTheDocument();
    expect(notesMessageId).toBe('qa_new_assistant');
  });

  it('adds selected lesson text to Review.md as a prompt-only card', async () => {
    mockReader();
    const user = userEvent.setup();
    const reviewBodies: unknown[] = [];
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons/0010/qa', () => HttpResponse.json(threadResponse([]))),
      http.post('*/v1/workspaces/road-to-devops/reviews', async ({ request }) => {
        reviewBodies.push(await request.json());
        return HttpResponse.json(
          {
            item: {
              itemNumber: 27,
              correction: 'Ask: "Explain this passage: Named volumes keep data outside the container layer."',
              prompt: 'Explain this passage: Named volumes keep data outside the container layer.',
              sourceRef: 'lesson-0010',
              stage: '1d',
              nextReview: '2026-12-16',
              isDue: false,
              isOverdue: false,
              misses: 0,
              retiredOn: null,
              topicTag: 'Containers & Docker',
            },
          },
          { status: 201 },
        );
      }),
    );

    renderApp(READER_PATH);
    await screen.findByTitle('Lesson content');
    postFromIframe(getIframe(), {
      type: 'beez:selection',
      text: 'Named volumes keep data outside the container layer.',
    });
    const selection = await screen.findByRole('region', { name: 'Selected text' });
    await user.click(within(selection).getByRole('button', { name: 'Add to Review' }));

    expect(await screen.findByText('Added review item #27 to REVIEW.md.')).toBeInTheDocument();
    expect(reviewBodies).toEqual([
      {
        prompt: 'Explain this passage: Named volumes keep data outside the container layer.',
        correction: null,
        sourceRef: 'lesson-0010',
      },
    ]);
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Selected text' })).not.toBeInTheDocument(),
    );
  });

  it('shows a retryable thread error and recovers to the empty conversation state', async () => {
    mockReader();
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons/0010/qa', () => {
        calls += 1;
        if (calls === 1) return apiError(500, 'INTERNAL_ERROR', 'Thread store failed.');
        return HttpResponse.json(threadResponse([]));
      }),
    );

    renderApp(READER_PATH);
    await screen.findByTitle('Lesson content');
    await user.click(screen.getByRole('button', { name: 'Ask teacher' }));
    const drawer = await screen.findByRole('dialog', { name: 'Ask teacher' });
    expect(await within(drawer).findByText('Could not load saved conversation. Try again.')).toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: 'Try again' }));
    expect(
      await within(drawer).findByText('No questions yet. Ask something about this lesson.'),
    ).toBeInTheDocument();
  });

  it('navigates to previous and next lessons and resumes the iframe scroll position', async () => {
    mockReader();
    window.localStorage.setItem('beez.lessonScroll.road-to-devops.0010', '320');
    renderApp(READER_PATH);

    await screen.findByTitle('Lesson content');
    expect(
      screen.getByRole('link', { name: 'Previous lesson: 0009 Containers & Docker Fundamentals' }),
    ).toHaveAttribute('href', '/w/road-to-devops/lessons/0009');
    expect(screen.getByRole('link', { name: 'Next lesson: 0011 GitHub Actions CI' })).toHaveAttribute(
      'href',
      '/w/road-to-devops/lessons/0011',
    );

    const iframe = getIframe();
    const posted: unknown[] = [];
    Object.defineProperty(iframe, 'contentWindow', {
      configurable: true,
      value: { postMessage: (message: unknown) => posted.push(message) },
    });
    fireEvent.load(iframe);
    expect(posted).toContainEqual({ type: 'beez:theme', theme: 'dark' });
    expect(posted).toContainEqual({ type: 'beez:scrollTo', y: 320 });

    postFromIframe(iframe, { type: 'beez:scroll', y: 450 });
    await waitFor(() =>
      expect(window.localStorage.getItem('beez.lessonScroll.road-to-devops.0010')).toBe('450'),
    );
  });

  it('navigates previous and next lessons in Udemy outline order', async () => {
    const placement = (
      sectionNumber: number,
      sectionTitle: string,
      role: 'overview' | 'subsection',
      subsectionNumber: number | null,
      subsectionTitle: string | null,
    ) => ({
      courseUrl: 'https://www.udemy.com/course/demo-course/',
      courseTitle: 'Demo Course',
      sectionId: `sec-${sectionNumber}`,
      sectionNumber,
      sectionTitle,
      role,
      subsectionNumber,
      subsectionTitle,
      overviewLessonId: `000${sectionNumber}`,
    });
    const current = lessonDetail({
      id: '0010',
      number: 10,
      numberPadded: '0010',
      filename: '0010-docker-compose-fundamentals.html',
      path: 'lessons/0010-docker-compose-fundamentals.html',
      course: placement(1, 'Introduction', 'subsection', 2, 'Request Response'),
    });
    const lessons = [
      lessonSummary({
        id: '0001',
        number: 1,
        numberPadded: '0001',
        title: 'Section One Overview',
        filename: '0001-section-one-overview.html',
        path: 'lessons/0001-section-one-overview.html',
        course: placement(1, 'Introduction', 'overview', null, null),
      }),
      lessonSummary({
        id: '0002',
        number: 2,
        numberPadded: '0002',
        title: 'Section Two Overview',
        filename: '0002-section-two-overview.html',
        path: 'lessons/0002-section-two-overview.html',
        course: placement(2, 'Backend Patterns', 'overview', null, null),
      }),
      lessonSummary({
        id: '0009',
        number: 9,
        numberPadded: '0009',
        title: 'Welcome',
        filename: '0009-welcome.html',
        path: 'lessons/0009-welcome.html',
        course: placement(1, 'Introduction', 'subsection', 1, 'Welcome'),
      }),
      lessonSummary({
        id: '0010',
        number: 10,
        numberPadded: '0010',
        title: 'Docker Compose Fundamentals',
        filename: '0010-docker-compose-fundamentals.html',
        path: 'lessons/0010-docker-compose-fundamentals.html',
        course: placement(1, 'Introduction', 'subsection', 2, 'Request Response'),
      }),
      lessonSummary({
        id: '0014',
        number: 14,
        numberPadded: '0014',
        title: 'Patterns Intro',
        filename: '0014-patterns-intro.html',
        path: 'lessons/0014-patterns-intro.html',
        course: placement(2, 'Backend Patterns', 'subsection', 1, 'Backend Intro'),
      }),
    ];
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons/0010', () => HttpResponse.json({ lesson: current })),
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons })),
    );
    renderApp(READER_PATH);

    await screen.findByTitle('Lesson content');
    expect(await screen.findByText('Udemy subsection 1.2 · Request Response')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Previous lesson: 0009 Welcome' })).toHaveAttribute(
      'href',
      '/w/road-to-devops/lessons/0009',
    );
    expect(screen.getByRole('link', { name: 'Next lesson: 0002 Section Two Overview' })).toHaveAttribute(
      'href',
      '/w/road-to-devops/lessons/0002',
    );
  });

  it('regenerates the lesson in place with a depth preset and refinement note', async () => {
    mockReader();
    const user = userEvent.setup();
    let generateBody: unknown = null;
    server.use(
      http.post('*/v1/workspaces/road-to-devops/lessons/generate', async ({ request }) => {
        generateBody = await request.json();
        return HttpResponse.json({ lesson: lessonSummary() }, { status: 201 });
      }),
    );

    renderApp(READER_PATH);
    await screen.findByRole('heading', { level: 1, name: '0010 · Docker Compose Fundamentals' });
    await user.click(screen.getByRole('button', { name: 'Regenerate lesson' }));
    const dialog = await screen.findByRole('dialog', { name: 'Regenerate lesson' });
    expect(
      within(dialog).getByText(
        'Beez overwrites lessons/0010-docker-compose-fundamentals.html in place using the same lesson topic. Saved Q&A for this lesson is cleared.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: 'Standard (~10 min)' })).toBeChecked();

    await user.click(within(dialog).getByRole('radio', { name: 'Deep (~20 min)' }));
    await user.type(
      within(dialog).getByLabelText('Refinement note (optional)'),
      'Add more failure examples',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Regenerate lesson' }));

    expect(
      await screen.findByText('Regenerated lessons/0010-docker-compose-fundamentals.html.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Regenerate lesson' })).not.toBeInTheDocument(),
    );
    expect(generateBody).toEqual({
      topicFocus: 'Docker Compose Fundamentals',
      replaceLessonId: '0010',
      depth: 'deep',
      refinementNote: 'Add more failure examples',
    });
  });

  it('keeps the regenerate dialog open with an error when AI is unavailable', async () => {
    mockReader();
    const user = userEvent.setup();
    server.use(
      http.post('*/v1/workspaces/road-to-devops/lessons/generate', () =>
        apiError(503, 'AI_UNAVAILABLE', 'Ollama is not running. Start Ollama and try again.'),
      ),
    );

    renderApp(READER_PATH);
    await screen.findByRole('heading', { level: 1, name: '0010 · Docker Compose Fundamentals' });
    await user.click(screen.getByRole('button', { name: 'Regenerate lesson' }));
    const dialog = await screen.findByRole('dialog', { name: 'Regenerate lesson' });
    await user.click(within(dialog).getByRole('button', { name: 'Regenerate lesson' }));
    expect(
      await within(dialog).findByText(
        'Lesson regeneration failed. No partial file was written. Check your AI provider and try again.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Regenerate lesson' })).toBeInTheDocument();
  });

  it('disables regenerate when AI is offline', async () => {
    mockReader();
    server.use(http.get('*/v1/ai/status', () => HttpResponse.json(offlineAiStatus())));
    renderApp(READER_PATH);
    await screen.findByRole('heading', { level: 1, name: '0010 · Docker Compose Fundamentals' });
    expect(screen.getByRole('button', { name: 'Regenerate lesson' })).toBeDisabled();
  });
});
