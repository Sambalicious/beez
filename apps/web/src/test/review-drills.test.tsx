import type { ReviewItem } from '@beez/contracts';
import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, waitFor, within } from './render';
import { apiError, server } from './server';
import {
  dashboardResponse,
  filesResponse,
  quizDetail,
  readFileResponse,
  reviewsResponse,
} from './fixtures';

const FILES_PATH = '/w/road-to-devops/files';
const PROGRESS_PATH = '/w/road-to-devops/progress';

async function chooseOption(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

function mockFiles() {
  server.use(
    http.get('*/v1/workspaces/road-to-devops/files', () => HttpResponse.json(filesResponse())),
    http.get('*/v1/workspaces/road-to-devops/files/content', ({ request }) => {
      const path = new URL(request.url).searchParams.get('path') ?? 'MISSION.md';
      return HttpResponse.json(readFileResponse(path));
    }),
  );
}

function withAskSuffix(prompt: string, correction: string | null): string {
  const ask = `Ask: "${prompt}"`;
  return correction ? `${correction} (${ask})` : ask;
}

describe('editable review tracker', () => {
  it('adds, edits, resets to 1d, and retires review items while preserving REVIEW.md rows', async () => {
    const user = userEvent.setup();
    mockFiles();
    const base = reviewsResponse();
    let active: ReviewItem[] = base.active.map((item) => ({
      ...item,
      stage: '3d',
      nextReview: '2026-12-18',
      isDue: false,
      isOverdue: false,
    }));
    let retired: ReviewItem[] = base.retired.map((item) => ({ ...item }));
    const createBodies: unknown[] = [];
    const updateBodies: unknown[] = [];

    server.use(
      http.get('*/v1/workspaces/road-to-devops/reviews', () =>
        HttpResponse.json(reviewsResponse({ active, retired })),
      ),
      http.post('*/v1/workspaces/road-to-devops/reviews', async ({ request }) => {
        const body = (await request.json()) as {
          prompt: string;
          correction?: string | null;
          sourceRef?: string | null;
        };
        createBodies.push(body);
        const item: ReviewItem = {
          itemNumber: Math.max(...active.map((entry) => entry.itemNumber), ...retired.map((entry) => entry.itemNumber)) + 1,
          correction: withAskSuffix(body.prompt, body.correction ?? null),
          prompt: body.prompt,
          sourceRef: body.sourceRef ?? null,
          stage: '1d',
          nextReview: '2026-12-16',
          isDue: false,
          isOverdue: false,
          misses: 0,
          retiredOn: null,
          topicTag: 'Containers & Docker',
        };
        active = [...active, item];
        return HttpResponse.json({ item }, { status: 201 });
      }),
      http.patch('*/v1/workspaces/road-to-devops/reviews/:itemNumber', async ({ params, request }) => {
        const itemNumber = Number(params.itemNumber);
        const body = (await request.json()) as {
          prompt: string;
          correction?: string | null;
          sourceRef?: string | null;
        };
        updateBodies.push({ itemNumber, body });
        const existing = active.find((item) => item.itemNumber === itemNumber);
        if (!existing) return apiError(404, 'REVIEW_ITEM_NOT_FOUND', 'Not found.');
        const updated: ReviewItem = {
          ...existing,
          correction: withAskSuffix(body.prompt, body.correction ?? null),
          prompt: body.prompt,
          sourceRef: body.sourceRef ?? null,
        };
        active = active.map((item) => (item.itemNumber === itemNumber ? updated : item));
        return HttpResponse.json({ item: updated });
      }),
      http.post('*/v1/workspaces/road-to-devops/reviews/:itemNumber/reset', ({ params }) => {
        const itemNumber = Number(params.itemNumber);
        const existing = active.find((item) => item.itemNumber === itemNumber);
        if (!existing) return apiError(404, 'REVIEW_ITEM_NOT_FOUND', 'Not found.');
        const updated: ReviewItem = {
          ...existing,
          stage: '1d',
          nextReview: '2026-12-16',
          isDue: false,
          isOverdue: false,
        };
        active = active.map((item) => (item.itemNumber === itemNumber ? updated : item));
        return HttpResponse.json({ item: updated });
      }),
      http.post('*/v1/workspaces/road-to-devops/reviews/:itemNumber/retire', ({ params }) => {
        const itemNumber = Number(params.itemNumber);
        const existing = active.find((item) => item.itemNumber === itemNumber);
        if (!existing) return apiError(404, 'REVIEW_ITEM_NOT_FOUND', 'Not found.');
        const updated: ReviewItem = {
          ...existing,
          stage: 'retired',
          nextReview: 'retired',
          isDue: false,
          isOverdue: false,
          retiredOn: '2026-12-15',
        };
        active = active.filter((item) => item.itemNumber !== itemNumber);
        retired = [...retired.filter((item) => item.itemNumber !== itemNumber), updated];
        return HttpResponse.json({ item: updated });
      }),
    );

    renderApp(FILES_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Workspace files' });
    await user.click(screen.getByRole('tab', { name: 'Review tracker' }));
    await screen.findByText('Active items');

    const item24Row = screen.getByRole('button', { name: 'Reset review item #24 to 1d' }).closest('tr');
    expect(item24Row).not.toBeNull();
    expect(within(item24Row!).getByText('3d')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add review item' }));
    let dialog = await screen.findByRole('dialog', { name: 'Add review item' });
    await user.click(within(dialog).getByRole('button', { name: 'Add review item' }));
    expect(within(dialog).getByText('Prompt is required.')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Prompt'), 'Why do named volumes persist?');
    await user.type(
      within(dialog).getByLabelText('Correction / answer detail (optional)'),
      'Docker stores volume data outside the container layer.',
    );
    await user.type(within(dialog).getByLabelText('Source (optional)'), 'lesson-0001');
    await user.click(within(dialog).getByRole('button', { name: 'Add review item' }));
    expect(await screen.findByText('Added review item #25 to REVIEW.md.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add review item' })).not.toBeInTheDocument());
    expect(createBodies).toEqual([
      {
        prompt: 'Why do named volumes persist?',
        correction: 'Docker stores volume data outside the container layer.',
        sourceRef: 'lesson-0001',
      },
    ]);
    const createdRow = (await screen.findByText('Why do named volumes persist?')).closest('tr');
    expect(createdRow).not.toBeNull();
    expect(within(createdRow!).getByText('1d')).toBeInTheDocument();
    expect(within(createdRow!).getByText('Containers & Docker')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit review item #25' }));
    dialog = await screen.findByRole('dialog', { name: 'Edit review item' });
    expect(within(dialog).getByLabelText('Prompt')).toHaveValue('Why do named volumes persist?');
    expect(within(dialog).getByLabelText('Correction / answer detail (optional)')).toHaveValue(
      'Docker stores volume data outside the container layer.',
    );
    await user.clear(within(dialog).getByLabelText('Prompt'));
    await user.type(within(dialog).getByLabelText('Prompt'), 'Why do volumes outlive containers?');
    await user.clear(within(dialog).getByLabelText('Correction / answer detail (optional)'));
    await user.type(
      within(dialog).getByLabelText('Correction / answer detail (optional)'),
      'Named volumes live in Docker storage | outside the container.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Updated review item #25 in REVIEW.md.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit review item' })).not.toBeInTheDocument());
    expect(updateBodies).toEqual([
      {
        itemNumber: 25,
        body: {
          prompt: 'Why do volumes outlive containers?',
          correction: 'Named volumes live in Docker storage | outside the container.',
          sourceRef: 'lesson-0001',
        },
      },
    ]);
    expect(await screen.findByText('Why do volumes outlive containers?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset review item #24 to 1d' }));
    expect(await screen.findByText('Reset review item #24 to 1d.')).toBeInTheDocument();
    await waitFor(() => {
      const row = screen.getByRole('button', { name: 'Reset review item #24 to 1d' }).closest('tr');
      expect(within(row!).getByText('1d')).toBeInTheDocument();
      expect(within(row!).getByText('2026-12-16')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Retire review item #25' }));
    expect(await screen.findByText('Retired review item #25.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Edit review item #25' })).not.toBeInTheDocument(),
    );
    expect(screen.getAllByText('Why do volumes outlive containers?')).toHaveLength(1);
  });

  it('filters review items by keyword and topic and starts a topic drill from the filtered results', async () => {
    const user = userEvent.setup();
    mockFiles();
    const quiz = quizDetail({ id: 'qz_topic1234', type: 'topic_drill', topicTag: 'AWS & Virtualization' });
    const quizBodies: unknown[] = [];
    server.use(
      http.get('*/v1/workspaces/road-to-devops/reviews', () => HttpResponse.json(reviewsResponse())),
      http.post('*/v1/workspaces/road-to-devops/quizzes', async ({ request }) => {
        quizBodies.push(await request.json());
        return HttpResponse.json({ resumed: false, quiz }, { status: 201 });
      }),
      http.get('*/v1/workspaces/road-to-devops/quizzes/qz_topic1234', () =>
        HttpResponse.json({ quiz, completion: null }),
      ),
    );

    renderApp(FILES_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Workspace files' });
    await user.click(screen.getByRole('tab', { name: 'Review tracker' }));
    await screen.findByText('Active items');

    await user.type(screen.getByLabelText('Filter review items'), 'hypervisor');
    expect(screen.getByText("What's the defining difference between a Type 1 and Type 2 hypervisor?")).toBeInTheDocument();
    expect(screen.getByText('No review items match these filters.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit review item #24' })).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText('Filter review items'));
    await chooseOption(user, 'Topic', 'AWS & Virtualization');
    const practice = screen.getByRole('button', { name: 'Practice this topic' });
    await user.click(practice);

    await waitFor(() =>
      expect(quizBodies).toEqual([
        { type: 'topic_drill', lessonId: null, topicTag: 'AWS & Virtualization' },
      ]),
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Topic drill: AWS & Virtualization' }),
    ).toBeInTheDocument();
  });
});

describe('topic drills from Progress mastery', () => {
  it('starts a topic drill for a mastery topic and opens the quiz', async () => {
    const user = userEvent.setup();
    const quiz = quizDetail({ id: 'qz_progress1', type: 'topic_drill', topicTag: 'Linux & Shell' });
    const quizBodies: unknown[] = [];
    server.use(
      http.get('*/v1/workspaces/road-to-devops/dashboard', () => HttpResponse.json(dashboardResponse())),
      http.post('*/v1/workspaces/road-to-devops/quizzes', async ({ request }) => {
        quizBodies.push(await request.json());
        return HttpResponse.json({ resumed: false, quiz }, { status: 201 });
      }),
      http.get('*/v1/workspaces/road-to-devops/quizzes/qz_progress1', () =>
        HttpResponse.json({ quiz, completion: null }),
      ),
    );

    renderApp(PROGRESS_PATH);
    await screen.findByRole('button', { name: 'Practice this topic: Linux & Shell' });
    await user.click(screen.getByRole('button', { name: 'Practice this topic: Linux & Shell' }));

    await waitFor(() =>
      expect(quizBodies).toEqual([{ type: 'topic_drill', lessonId: null, topicTag: 'Linux & Shell' }]),
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Topic drill: Linux & Shell' }),
    ).toBeInTheDocument();
  });

  it('reports topic drill failures inline and disables practice when AI is offline', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/v1/workspaces/road-to-devops/dashboard', () => HttpResponse.json(dashboardResponse())),
      http.post('*/v1/workspaces/road-to-devops/quizzes', () =>
        apiError(422, 'NO_TOPIC_MATERIAL', 'No lessons or review items were found for that topic.'),
      ),
    );
    const view = renderApp(PROGRESS_PATH);
    await screen.findByRole('button', { name: 'Practice this topic: Linux & Shell' });
    await user.click(screen.getByRole('button', { name: 'Practice this topic: Linux & Shell' }));
    expect(
      await screen.findByText('No lessons or review items were found for that topic.'),
    ).toBeInTheDocument();
    view.unmount();

    server.use(
      http.get('*/v1/ai/status', () =>
        HttpResponse.json({
          provider: 'ollama',
          model: 'gemma4:12b-it-qat',
          baseUrl: 'http://127.0.0.1:11434',
          available: false,
          detail: 'Ollama is not running. Start Ollama and try again.',
          envHint: null,
          dataDir: '/Users/me/.beez',
          providers: [],
        }),
      ),
    );
    renderApp(PROGRESS_PATH);
    await screen.findByRole('button', { name: 'Practice this topic: Linux & Shell' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Practice this topic: Linux & Shell' })).toBeDisabled(),
    );
  });
});
