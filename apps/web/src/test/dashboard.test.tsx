import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, within } from './render';
import { apiError, server } from './server';
import { dashboardResponse, todayResponse } from './fixtures';

const PROGRESS_PATH = '/w/road-to-devops/progress';

describe('progress dashboard', () => {
  it('renders the guided empty state with CTAs when there is no activity (S04_009)', async () => {
    server.use(
      http.get('*/v1/workspaces/road-to-devops/dashboard', () =>
        HttpResponse.json(dashboardResponse({ isEmpty: true, topicMastery: [], timeline: [] })),
      ),
    );
    renderApp(PROGRESS_PATH);

    expect(await screen.findByRole('heading', { level: 1, name: 'Progress' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'No learning activity recorded yet' })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Start Today's session or generate your first lesson to track streaks, reviews, and topic mastery.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Start Today's session" })).toHaveAttribute(
      'href',
      '/w/road-to-devops/today',
    );
    expect(screen.getByRole('link', { name: 'Generate a lesson' })).toHaveAttribute(
      'href',
      '/w/road-to-devops/lessons',
    );
  });

  it('renders streak, due, recall, retired, mastery breakdown and timeline links (S04_001, S04_005, S04_006)', async () => {
    server.use(
      http.get('*/v1/workspaces/road-to-devops/dashboard', () => HttpResponse.json(dashboardResponse())),
    );
    renderApp(PROGRESS_PATH);

    expect(await screen.findByText('Study streak')).toBeInTheDocument();
    expect(screen.getByText('0d')).toBeInTheDocument();
    expect(screen.getByText(/best 5d/)).toBeInTheDocument();
    expect(screen.getByText('10 due')).toBeInTheDocument();
    expect(screen.getByText('10 overdue')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.getByText('78%')).toBeInTheDocument();
    expect(screen.getByText('2 learning records · 1 lesson · 7 retired · 2 active')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /Session log 2026-08-16/ })).toHaveAttribute(
      'href',
      '/w/road-to-devops/files?path=NOTES.md',
    );
    expect(screen.getByRole('link', { name: /Docker Compose Fundamentals/ })).toHaveAttribute(
      'href',
      '/w/road-to-devops/lessons/0010',
    );
    expect(screen.getByText('10 due')).toBeInTheDocument();
  });

  it('navigates from the due reviews card into Today\'s session (S04_007)', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/v1/workspaces/road-to-devops/dashboard', () => HttpResponse.json(dashboardResponse())),
      http.get('*/v1/workspaces/road-to-devops/today', () => HttpResponse.json(todayResponse())),
    );
    renderApp(PROGRESS_PATH);

    const dueCard = await screen.findByRole('link', {
      name: "Open Today's session to review 10 due items",
    });
    await user.click(dueCard);

    expect(await screen.findByRole('heading', { level: 1, name: "Today's session" })).toBeInTheDocument();
    const stages = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(stages).toEqual(['1. Daily recall', '2. Due spaced reviews', '3. New material']);
  });

  it('shows the load error panel with retry on 500 (S04_008)', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    server.use(
      http.get('*/v1/workspaces/road-to-devops/dashboard', () => {
        attempts += 1;
        if (attempts === 1) return apiError(500, 'INTERNAL_ERROR', 'An unexpected local server error occurred. Try again.');
        return HttpResponse.json(dashboardResponse());
      }),
    );
    renderApp(PROGRESS_PATH);

    expect(
      await screen.findByText('Could not load progress data. Try again to refresh your workspace metrics.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Study streak')).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByText('78%')).toBeInTheDocument();
  });
});
