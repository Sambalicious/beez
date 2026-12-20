import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, waitFor, within } from './render';
import { apiError, server } from './server';
import { courseRun, lessonDetail, lessonSummary, offlineAiStatus } from './fixtures';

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

  it('groups Udemy subsections under their section overviews in course order', async () => {
    const placement = (
      id: string,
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
    const lessons = [
      lessonSummary({
        id: '0001',
        number: 1,
        numberPadded: '0001',
        filename: '0001-section-1-overview.html',
        path: 'lessons/0001-section-1-overview.html',
        title: 'Section One Overview',
        course: placement('0001', 1, 'Introduction', 'overview', null, null),
      }),
      lessonSummary({
        id: '0002',
        number: 2,
        numberPadded: '0002',
        filename: '0002-section-2-overview.html',
        path: 'lessons/0002-section-2-overview.html',
        title: 'Section Two Overview',
        course: placement('0002', 2, 'Backend Patterns', 'overview', null, null),
      }),
      lessonSummary({
        id: '0009',
        number: 9,
        numberPadded: '0009',
        filename: '0009-welcome.html',
        path: 'lessons/0009-welcome.html',
        title: 'Getting Started',
        course: placement('0009', 1, 'Introduction', 'subsection', 1, 'Welcome'),
      }),
      lessonSummary({
        id: '0010',
        number: 10,
        numberPadded: '0010',
        filename: '0010-audience.html',
        path: 'lessons/0010-audience.html',
        title: 'Who This Is For',
        course: placement('0010', 1, 'Introduction', 'subsection', 2, 'Who is this course for?'),
      }),
      lessonSummary({
        id: '0014',
        number: 14,
        numberPadded: '0014',
        filename: '0014-patterns.html',
        path: 'lessons/0014-patterns.html',
        title: 'Patterns Intro',
        course: placement('0014', 2, 'Backend Patterns', 'subsection', 1, 'Backend Communication Design Patterns Intro'),
      }),
    ];
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons })),
    );
    renderApp(LESSONS_PATH);

    expect(await screen.findByRole('heading', { level: 3, name: 'Introduction' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Backend Patterns' })).toBeInTheDocument();
    const rowLinks = screen.getAllByRole('link', { name: /^00\d\d / });
    expect(rowLinks.map((link) => link.getAttribute('href'))).toEqual([
      '/w/road-to-devops/lessons/0001',
      '/w/road-to-devops/lessons/0009',
      '/w/road-to-devops/lessons/0010',
      '/w/road-to-devops/lessons/0002',
      '/w/road-to-devops/lessons/0014',
    ]);
    expect(screen.getByText('Section 1 overview')).toBeInTheDocument();
    expect(screen.getByText('Section 2 overview')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Welcome' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Who is this course for?' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Backend Communication Design Patterns Intro' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Udemy subsection 1.1')).toBeInTheDocument();
    expect(screen.getByText('Udemy subsection 1.2')).toBeInTheDocument();
    expect(screen.getByText('Udemy subsection 2.1')).toBeInTheDocument();
    expect(screen.getByText('Generated lesson: Getting Started')).toBeInTheDocument();
    expect(screen.getByText('Generated lesson: Patterns Intro')).toBeInTheDocument();
    expect(rowLinks.map((link) => link.getAttribute('aria-label'))).toEqual([
      '0001 Section One Overview',
      '0009 Welcome',
      '0010 Who is this course for?',
      '0002 Section Two Overview',
      '0014 Backend Communication Design Patterns Intro',
    ]);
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
      estimatedMinutes: 4,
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
    expect(screen.getByText('About 4 min')).toBeInTheDocument();
    expect(screen.getByText('About 6 min')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Topic focus (optional)'), 'GitHub Actions CI');
    await user.click(screen.getByRole('button', { name: 'Generate lesson' }));

    await waitFor(() => expect(generateBody).toEqual({ topicFocus: 'GitHub Actions CI' }));
    expect(await screen.findByText('Saved lessons/0011-github-actions-ci.html.')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: '0011 · GitHub Actions CI' }),
    ).toBeInTheDocument();
  });

  it('sends a public Udemy course link when generating a lesson', async () => {
    const user = userEvent.setup();
    let generateBody: unknown = null;
    const eleventh = lessonSummary({
      id: '0011',
      number: 11,
      numberPadded: '0011',
      slug: 'html-foundations',
      filename: '0011-html-foundations.html',
      path: 'lessons/0011-html-foundations.html',
      title: 'HTML Foundations',
    });
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons: [] })),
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
            slug: 'html-foundations',
            filename: '0011-html-foundations.html',
            path: 'lessons/0011-html-foundations.html',
            title: 'HTML Foundations',
          }),
        }),
      ),
    );
    renderApp(LESSONS_PATH);

    await screen.findByRole('heading', { name: 'No lessons in this workspace yet' });
    const courseField = screen.getByLabelText('Udemy course link (optional)');
    expect(courseField).toHaveAttribute('placeholder', 'https://www.udemy.com/course/...');
    await user.type(courseField, 'https://www.udemy.com/course/demo-web-course/');
    await user.click(screen.getByRole('button', { name: 'Generate first lesson' }));

    await waitFor(() =>
      expect(generateBody).toEqual({
        topicFocus: null,
        courseUrl: 'https://www.udemy.com/course/demo-web-course/',
      }),
    );
    expect(await screen.findByText('Saved lessons/0011-html-foundations.html.')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: '0011 · HTML Foundations' }),
    ).toBeInTheDocument();
  });

  it('shows the course outline error and keeps the generator usable when the Udemy page cannot be read', async () => {
    const user = userEvent.setup();
    const message =
      'Could not read the public Udemy course outline. Check that the link points to a public Udemy course and try again.';
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons: [lessonSummary()] })),
      http.post('*/v1/workspaces/road-to-devops/lessons/generate', () =>
        apiError(502, 'COURSE_FETCH_FAILED', message),
      ),
    );
    renderApp(LESSONS_PATH);

    await screen.findByRole('link', { name: /0010/ });
    await user.type(
      screen.getByLabelText('Udemy course link (optional)'),
      'https://www.udemy.com/course/demo-web-course/',
    );
    await user.click(screen.getByRole('button', { name: 'Generate lesson' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate lesson' })).toBeEnabled();
    expect(screen.getByRole('link', { name: /0010/ })).toBeInTheDocument();
  });

  it('starts a whole-course run from the Udemy link, shows progress, refreshes lessons, and shows completion', async () => {
    const user = userEvent.setup();
    let startBody: unknown = null;
    let started = false;
    let runGets = 0;
    const eleventh = lessonSummary({
      id: '0011',
      number: 11,
      numberPadded: '0011',
      slug: 'html-foundations',
      filename: '0011-html-foundations.html',
      path: 'lessons/0011-html-foundations.html',
      title: 'HTML Foundations',
    });
    const twelfth = lessonSummary({
      id: '0012',
      number: 12,
      numberPadded: '0012',
      slug: 'css-basics',
      filename: '0012-css-basics.html',
      path: 'lessons/0012-css-basics.html',
      title: 'CSS Basics',
    });
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () =>
        HttpResponse.json({ lessons: started ? [twelfth, eleventh] : [lessonSummary()] }),
      ),
      http.get('*/v1/workspaces/road-to-devops/lessons/course-run', () => {
        if (!started) return HttpResponse.json({ run: null });
        runGets += 1;
        if (runGets === 1) {
          return HttpResponse.json({
            run: courseRun({
              id: 'run-live',
              status: 'completed',
              completedLessons: 2,
              currentLesson: null,
            }),
          });
        }
        return HttpResponse.json({ run: null });
      }),
      http.post('*/v1/workspaces/road-to-devops/lessons/course-run/start', async ({ request }) => {
        startBody = await request.json();
        started = true;
        return HttpResponse.json({ run: courseRun({ id: 'run-live' }) }, { status: 202 });
      }),
    );
    renderApp(LESSONS_PATH);

    await screen.findByRole('link', { name: /0010/ });
    await user.type(
      screen.getByLabelText('Topic focus (optional)'),
      'Use a menu example',
    );
    await user.type(
      screen.getByLabelText('Udemy course link (optional)'),
      'https://www.udemy.com/course/demo-web-course/',
    );
    await user.click(screen.getByRole('button', { name: 'Generate whole course' }));

    await waitFor(() =>
      expect(startBody).toEqual({
        courseUrl: 'https://www.udemy.com/course/demo-web-course/',
        topicFocus: 'Use a menu example',
      }),
    );
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Demo Web Course' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(screen.getByText('0 of 2 lessons generated')).toBeInTheDocument();
    expect(screen.getByText('Lesson 1 of 2: HTML Foundations')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop run' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate whole course' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Generate lesson' })).toBeDisabled();
    expect(screen.getByRole('progressbar', { name: 'Whole-course progress' })).toHaveAttribute(
      'aria-valuenow',
      '0',
    );

    expect(
      await screen.findByText('All 2 lessons in this course are generated.', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 of 2 lessons generated')).toBeInTheDocument();
    expect(screen.getAllByText('Complete').length).toBeGreaterThan(0);
    expect(screen.getByRole('progressbar', { name: 'Whole-course progress' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    );
    expect(await screen.findByRole('link', { name: /0011 HTML Foundations/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /0012 CSS Basics/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop run' })).not.toBeInTheDocument();
  });

  it('pauses on failure, retries the section, then continues to the next section and reports skipped work', async () => {
    const user = userEvent.setup();
    const firstLesson = { id: 'sec-1::subsection-1', number: 1, title: 'HTML Foundations', sectionTitle: null };
    const failure = {
      code: 'AI_UNAVAILABLE',
      message: 'Ollama is not running. Start Ollama and try again.',
    };
    const pausedRun = () =>
      courseRun({
        id: 'run-paused',
        status: 'paused',
        completedLessons: 0,
        currentLesson: firstLesson,
        lastError: failure,
      });
    let phase: 'paused' | 'retryRunning' | 'pausedAgain' | 'continued' = 'paused';
    const resumeBodies: unknown[] = [];
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons: [lessonSummary()] })),
      http.get('*/v1/workspaces/road-to-devops/lessons/course-run', () => {
        if (phase === 'paused') return HttpResponse.json({ run: pausedRun() });
        if (phase === 'retryRunning') {
          phase = 'pausedAgain';
          return HttpResponse.json({ run: pausedRun() });
        }
        if (phase === 'pausedAgain') return HttpResponse.json({ run: pausedRun() });
        return HttpResponse.json({ run: null });
      }),
      http.post('*/v1/workspaces/road-to-devops/lessons/course-run/resume', async ({ request }) => {
        resumeBodies.push(await request.json());
        if (resumeBodies.length === 1) {
          phase = 'retryRunning';
          return HttpResponse.json(
            {
              run: courseRun({
                id: 'run-paused',
                status: 'running',
                completedLessons: 0,
                currentLesson: firstLesson,
                lastError: null,
              }),
            },
            { status: 202 },
          );
        }
        phase = 'continued';
        return HttpResponse.json(
          {
            run: courseRun({
              id: 'run-paused',
              status: 'completed',
              completedLessons: 1,
              skippedLessons: [firstLesson],
              currentLesson: null,
            }),
          },
          { status: 202 },
        );
      }),
    );
    renderApp(LESSONS_PATH);

    await screen.findByRole('link', { name: /0010/ });
    expect(await screen.findByText('Paused')).toBeInTheDocument();
    expect(screen.getByText('Paused at lesson 1 of 2: HTML Foundations')).toBeInTheDocument();
    expect(screen.getByText(failure.message)).toBeInTheDocument();
    const retryButton = screen.getByRole('button', { name: 'Retry lesson' });
    const continueButton = screen.getByRole('button', { name: 'Continue to next lesson' });
    expect(continueButton).toBeInTheDocument();

    await user.click(retryButton);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Retry lesson' })).toBeEnabled(),
    );
    expect(resumeBodies[0]).toEqual({ mode: 'retry' });

    await waitFor(
      () =>
        expect(screen.getByRole('button', { name: 'Continue to next lesson' })).toBeEnabled(),
      { timeout: 5000 },
    );
    await user.click(screen.getByRole('button', { name: 'Continue to next lesson' }));

    expect(await screen.findByText('1 of 2 lessons generated. 1 lesson skipped.')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 lessons generated, 1 lesson skipped')).toBeInTheDocument();
    expect(resumeBodies).toEqual([{ mode: 'retry' }, { mode: 'continue' }]);
    expect(screen.queryByRole('button', { name: 'Retry lesson' })).not.toBeInTheDocument();
  });

  it('offers Resume for an interrupted run, stops a running run, and offers Resume again', async () => {
    const user = userEvent.setup();
    const secondLesson = { id: 'sec-2::subsection-1', number: 2, title: 'CSS Basics', sectionTitle: null };
    const interrupted = courseRun({
      id: 'run-interrupted',
      status: 'interrupted',
      completedLessons: 1,
      currentLesson: secondLesson,
    });
    let currentRun = interrupted;
    let stopCalls = 0;
    let resumeBody: unknown = null;
    let getAfterStop = 0;
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons: [lessonSummary()] })),
      http.get('*/v1/workspaces/road-to-devops/lessons/course-run', () => {
        if (stopCalls > 0) {
          getAfterStop += 1;
          if (getAfterStop >= 1) {
            currentRun = courseRun({
              id: 'run-interrupted',
              status: 'stopped',
              completedLessons: 1,
              currentLesson: secondLesson,
            });
          }
        }
        return HttpResponse.json({ run: currentRun });
      }),
      http.post('*/v1/workspaces/road-to-devops/lessons/course-run/resume', async ({ request }) => {
        resumeBody = await request.json();
        currentRun = courseRun({
          id: 'run-interrupted',
          status: 'running',
          completedLessons: 1,
          currentLesson: secondLesson,
        });
        return HttpResponse.json({ run: currentRun }, { status: 202 });
      }),
      http.post('*/v1/workspaces/road-to-devops/lessons/course-run/stop', () => {
        stopCalls += 1;
        currentRun = courseRun({
          id: 'run-interrupted',
          status: 'running',
          completedLessons: 1,
          currentLesson: secondLesson,
          stopRequested: true,
        });
        return HttpResponse.json({ run: currentRun });
      }),
    );
    renderApp(LESSONS_PATH);

    await screen.findByRole('link', { name: /0010/ });
    expect(await screen.findByText('Interrupted')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Beez closed before this run finished. Resume to continue from lesson 2 of 2: CSS Basics.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Resume run' }));
    expect(await screen.findByText('Running')).toBeInTheDocument();
    expect(resumeBody).toEqual({ mode: 'retry' });
    const stopButton = screen.getByRole('button', { name: 'Stop run' });
    await user.click(stopButton);
    expect(stopCalls).toBe(1);
    expect(
      await screen.findByText('Stopping after the current lesson finishes...'),
    ).toBeInTheDocument();
    const stoppingButton = screen.getByRole('button', { name: 'Stopping...' });
    expect(stoppingButton).toBeDisabled();

    expect(
      await screen.findByText(
        'Run stopped. Resume to continue from lesson 2 of 2: CSS Basics.',
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Stopped')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume run' })).toBeEnabled();
  });

  it('shows a whole-course start error and keeps the generator usable', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons: [lessonSummary()] })),
      http.post('*/v1/workspaces/road-to-devops/lessons/course-run/start', () =>
        apiError(400, 'VALIDATION_ERROR', 'Enter a public Udemy course link.'),
      ),
    );
    renderApp(LESSONS_PATH);

    await screen.findByRole('link', { name: /0010/ });
    await user.type(
      screen.getByLabelText('Udemy course link (optional)'),
      'https://example.com/course/not-udemy',
    );
    await user.click(screen.getByRole('button', { name: 'Generate whole course' }));

    expect(await screen.findByText('Enter a public Udemy course link.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate whole course' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Generate lesson' })).toBeEnabled();
  });

  it('deletes a lesson after confirmation, keeps the dialog open on failure, and removes the card on success', async () => {
    const user = userEvent.setup();
    const lesson = lessonSummary();
    let lessons = [lesson];
    const deletes: string[] = [];
    server.use(
      http.get('*/v1/workspaces/road-to-devops/lessons', () => HttpResponse.json({ lessons })),
      http.delete('*/v1/workspaces/road-to-devops/lessons/:lessonId', ({ params }) => {
        deletes.push(String(params.lessonId));
        if (deletes.length === 1) {
          return apiError(500, 'DISK_WRITE_FAILED', 'Could not write to disk.');
        }
        lessons = lessons.filter((item) => item.id !== params.lessonId);
        return HttpResponse.json({ deleted: true, lessonId: '0010', filename: lesson.filename });
      }),
    );
    renderApp(LESSONS_PATH);

    expect(await screen.findByRole('link', { name: /^0010 / })).toBeInTheDocument();
    const deleteButtonName = 'Delete lesson 0010: Docker Compose Fundamentals';
    await user.click(screen.getByRole('button', { name: deleteButtonName }));
    let dialog = await screen.findByRole('alertdialog', { name: 'Delete lesson?' });
    expect(
      within(dialog).getByText(
        `This permanently deletes lessons/${lesson.filename} from this workspace's managed folder. It cannot be undone.`,
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(deletes).toEqual([]);

    await user.click(screen.getByRole('button', { name: deleteButtonName }));
    dialog = await screen.findByRole('alertdialog', { name: 'Delete lesson?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete lesson' }));
    expect(await within(dialog).findByText('Could not write to disk.')).toBeInTheDocument();
    expect(screen.getByRole('alertdialog', { name: 'Delete lesson?' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^0010 / })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Delete lesson' }));
    expect(await screen.findByText(`Deleted lessons/${lesson.filename}.`)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('link', { name: /^0010 / })).not.toBeInTheDocument());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'No lessons in this workspace yet' })).toBeInTheDocument();
    expect(deletes).toEqual(['0010', '0010']);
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
