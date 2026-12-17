import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, waitFor, within } from './render';
import { server } from './server';
import { todayResponse } from './fixtures';

const TODAY_PATH = '/w/road-to-devops/today';

describe("today's session", () => {
  it('renders the three stages in strict order with due preview prompts and no corrections (S02_001, S02_012)', async () => {
    server.use(http.get('*/v1/workspaces/road-to-devops/today', () => HttpResponse.json(todayResponse())));
    renderApp(TODAY_PATH);

    expect(await screen.findByRole('heading', { level: 1, name: "Today's session" })).toBeInTheDocument();
    const stageHeadings = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(stageHeadings).toEqual(['1. Daily recall', '2. Due spaced reviews', '3. New material']);

    expect(screen.getByText('Cover topics from your 2026-08-16 session.')).toBeInTheDocument();
    expect(
      screen.getByText('Walk through the RunInstances error chain: Free Tier -> AMI -> SSM.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/non-free-tier instance type/)).not.toBeInTheDocument();
    expect(screen.getByText('Overdue 2026-08-17')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start daily recall' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Start spaced review' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Skip to new material' })).toBeInTheDocument();
  });

  it('shows the same-day skip rule and activates Stage 2 with due items (S02_005)', async () => {
    server.use(
      http.get('*/v1/workspaces/road-to-devops/today', () =>
        HttpResponse.json(
          todayResponse({
            stage1: {
              status: 'skipped_same_day',
              sourceSessionDate: '2026-12-15',
              activeQuizId: null,
              explanation: 'Daily recall runs on a later calendar day, never same-day.',
            },
            stage2: {
              status: 'active',
              dueCount: 2,
              completedTodayCount: 0,
              activeQuizId: null,
              dueItems: [
                {
                  itemNumber: 24,
                  prompt: 'Walk through the RunInstances error chain.',
                  stage: '1d',
                  nextReview: '2026-12-15',
                  isOverdue: false,
                  misses: 1,
                  sourceRef: null,
                },
              ],
            },
          }),
        ),
      ),
    );
    renderApp(TODAY_PATH);

    expect(
      await screen.findByText('Daily recall runs on a later calendar day, never same-day.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start daily recall' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start spaced review' })).toBeEnabled();
    expect(screen.getByText('Skipped')).toBeInTheDocument();
  });

  it('shows the AI offline banner and disables quiz starts with explanation (S02_011)', async () => {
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
      http.get('*/v1/workspaces/road-to-devops/today', () =>
        HttpResponse.json(todayResponse({ aiAvailable: false })),
      ),
    );
    renderApp(TODAY_PATH);

    const banner =
      'AI is offline. Start Ollama or check Settings to run quizzes. You can still view due reviews and open existing lessons.';
    expect(await screen.findByText(banner)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start daily recall' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Start spaced review' })).toBeDisabled();
    expect(
      screen.getByText('Walk through the RunInstances error chain: Free Tier -> AMI -> SSM.'),
    ).toBeInTheDocument();
  });

  it('confirms before skipping locked Stage 3 and posts confirmed=true (S02_010)', async () => {
    const user = userEvent.setup();
    let skipBody: unknown = null;
    let skipped = false;
    const skippedResponse = todayResponse({
      stage3: { status: 'skipped', skippedAt: '2026-12-15T11:00:00.000Z', reason: 'Skipped for today.' },
    });
    server.use(
      http.get('*/v1/workspaces/road-to-devops/today', () =>
        HttpResponse.json(skipped ? skippedResponse : todayResponse()),
      ),
      http.post('*/v1/workspaces/road-to-devops/today/skip-stage3', async ({ request }) => {
        skipBody = await request.json();
        skipped = true;
        return HttpResponse.json(skippedResponse);
      }),
    );
    renderApp(TODAY_PATH);

    await user.click(await screen.findByRole('button', { name: 'Skip to new material' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Skip recall and reviews?' });
    expect(
      within(dialog).getByText(
        'Skipping weakens long-term retention. Due review items will remain queued until you complete them.',
      ),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Skip for today' }));

    await waitFor(() => expect(skipBody).toEqual({ confirmed: true }));
    expect(await screen.findByRole('link', { name: 'Continue to new material' })).toHaveAttribute(
      'href',
      '/w/road-to-devops/lessons',
    );
  });
});
