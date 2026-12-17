import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, waitFor, within } from './render';
import { server } from './server';
import { lessonSummary, todayResponse } from './fixtures';

const LESSONS_PATH = '/w/road-to-devops/lessons';
const TODAY_PATH = '/w/road-to-devops/today';

async function chooseOption(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

const LIBRARY_LESSONS = [
  lessonSummary({
    id: '0001',
    number: 1,
    numberPadded: '0001',
    slug: 'linux-permissions',
    filename: '0001-linux-permissions.html',
    path: 'lessons/0001-linux-permissions.html',
    title: 'Linux Permissions',
    topicTag: 'Linux & Shell',
    status: 'saved',
    estimatedMinutes: 4,
  }),
  lessonSummary({
    id: '0002',
    number: 2,
    numberPadded: '0002',
    slug: 'containers',
    filename: '0002-containers.html',
    path: 'lessons/0002-containers.html',
    title: 'Containers',
    topicTag: 'Containers & Docker',
    status: 'quizzed',
    estimatedMinutes: 12,
  }),
  lessonSummary({
    id: '0003',
    number: 3,
    numberPadded: '0003',
    slug: 'docker-compose',
    filename: '0003-docker-compose.html',
    path: 'lessons/0003-docker-compose.html',
    title: 'Docker Compose',
    topicTag: 'Containers & Docker',
    status: 'saved',
    estimatedMinutes: 8,
  }),
  lessonSummary({
    id: '0004',
    number: 4,
    numberPadded: '0004',
    slug: 'github-actions',
    filename: '0004-github-actions.html',
    path: 'lessons/0004-github-actions.html',
    title: 'GitHub Actions',
    topicTag: 'Git & CI/CD',
    status: 'saved',
    estimatedMinutes: 20,
  }),
];

function visibleLessonLinks() {
  return screen.getAllByRole('link', { name: /^\d{4} / }).map((link) => link.getAttribute('aria-label'));
}

describe('lesson library filters and time budgeting', () => {
  it('filters by keyword, status, topic, and time budget, sorts by length, and shows remaining unquizzed time', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons: LIBRARY_LESSONS })),
    );
    renderApp(LESSONS_PATH);

    await screen.findByRole('heading', { name: 'Lesson library' });
    expect(screen.getByText('Unquizzed time remaining: 32 min')).toBeInTheDocument();
    expect(screen.getByText('3 lessons left to quiz')).toBeInTheDocument();
    expect(screen.getByText('Showing 4 of 4 lessons')).toBeInTheDocument();
    expect(visibleLessonLinks()).toEqual([
      '0001 Linux Permissions',
      '0002 Containers',
      '0003 Docker Compose',
      '0004 GitHub Actions',
    ]);

    await user.type(screen.getByLabelText('Filter by keyword'), 'docker');
    expect(screen.getByText('Showing 2 of 4 lessons')).toBeInTheDocument();
    expect(visibleLessonLinks()).toEqual(['0002 Containers', '0003 Docker Compose']);
    await user.clear(screen.getByLabelText('Filter by keyword'));

    await chooseOption(user, 'Status', 'Not quizzed');
    expect(visibleLessonLinks()).toEqual(['0001 Linux Permissions', '0003 Docker Compose', '0004 GitHub Actions']);
    expect(screen.getByText('Showing 3 of 4 lessons')).toBeInTheDocument();
    await chooseOption(user, 'Status', 'Quizzed');
    expect(visibleLessonLinks()).toEqual(['0002 Containers']);
    await chooseOption(user, 'Status', 'All statuses');

    await chooseOption(user, 'Topic', 'Containers & Docker');
    expect(visibleLessonLinks()).toEqual(['0002 Containers', '0003 Docker Compose']);
    await chooseOption(user, 'Topic', 'All topics');

    await chooseOption(user, 'Time budget', 'Up to 15 min');
    expect(visibleLessonLinks()).toEqual(['0001 Linux Permissions', '0002 Containers', '0003 Docker Compose']);
    await chooseOption(user, 'Sort by', 'Shortest first');
    expect(visibleLessonLinks()).toEqual(['0001 Linux Permissions', '0003 Docker Compose', '0002 Containers']);
    await chooseOption(user, 'Sort by', 'Longest first');
    expect(visibleLessonLinks()).toEqual(['0002 Containers', '0003 Docker Compose', '0001 Linux Permissions']);
    expect(screen.getByText('Unquizzed time remaining: 32 min')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('Showing 4 of 4 lessons')).toBeInTheDocument();
    expect(visibleLessonLinks()).toEqual([
      '0001 Linux Permissions',
      '0002 Containers',
      '0003 Docker Compose',
      '0004 GitHub Actions',
    ]);

    await user.type(screen.getByLabelText('Filter by keyword'), 'zzzz');
    expect(screen.getByRole('heading', { name: 'No lessons match these filters' })).toBeInTheDocument();
    expect(screen.queryAllByRole('link', { name: /^\d{4} / })).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(visibleLessonLinks()).toHaveLength(4);
  });
});

describe('today Stage 3 next-up lesson', () => {
  it('shows the next unquizzed lesson with a direct link when Stage 3 is available', async () => {
    server.use(
      http.get('*/v1/workspaces/road-to-devops/today', () =>
        HttpResponse.json(
          todayResponse({
            stage3: { status: 'unlocked', skippedAt: null, reason: null },
            allRequiredComplete: true,
            nextLesson: lessonSummary({
              id: '0012',
              number: 12,
              numberPadded: '0012',
              slug: 'css-basics',
              filename: '0012-css-basics.html',
              path: 'lessons/0012-css-basics.html',
              title: 'CSS Basics',
              topicTag: 'Web Foundations',
              estimatedMinutes: 5,
            }),
          }),
        ),
      ),
    );
    renderApp(TODAY_PATH);

    await screen.findByRole('heading', { level: 1, name: "Today's session" });
    expect(screen.getByText('Next up')).toBeInTheDocument();
    expect(screen.getByText('0012 · CSS Basics')).toBeInTheDocument();
    expect(screen.getByText('Web Foundations · About 5 min')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open lesson' })).toHaveAttribute(
      'href',
      '/w/road-to-devops/lessons/0012',
    );
    expect(screen.getByRole('link', { name: 'Continue to new material' })).toHaveAttribute(
      'href',
      '/w/road-to-devops/lessons',
    );
  });

  it('does not reveal next-up content while Stage 3 is locked and links to the lesson library after skipping', async () => {
    const user = userEvent.setup();
    let skipped = false;
    const nextLesson = lessonSummary({
      id: '0012',
      number: 12,
      numberPadded: '0012',
      slug: 'css-basics',
      filename: '0012-css-basics.html',
      path: 'lessons/0012-css-basics.html',
      title: 'CSS Basics',
      topicTag: 'Web Foundations',
    });
    const skippedResponse = todayResponse({
      stage3: { status: 'skipped', skippedAt: '2026-12-15T11:00:00.000Z', reason: 'Skipped for today.' },
      nextLesson,
    });
    server.use(
      http.get('*/v1/workspaces/road-to-devops/today', () =>
        HttpResponse.json(skipped ? skippedResponse : todayResponse({ nextLesson })),
      ),
      http.post('*/v1/workspaces/road-to-devops/today/skip-stage3', () => {
        skipped = true;
        return HttpResponse.json(skippedResponse);
      }),
    );
    renderApp(TODAY_PATH);

    await screen.findByRole('heading', { level: 1, name: "Today's session" });
    expect(screen.queryByText('Next up')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open lesson' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Skip to new material' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Skip recall and reviews?' });
    await user.click(within(dialog).getByRole('button', { name: 'Skip for today' }));

    await waitFor(() => expect(screen.getByText('Next up')).toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Open lesson' })).toHaveAttribute(
      'href',
      '/w/road-to-devops/lessons/0012',
    );
  });
});
