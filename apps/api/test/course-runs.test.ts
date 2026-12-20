import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CourseRun } from '@beez/contracts';
import { createTestContext, deferred, importFixture, requestJson, workspaceDir } from './helpers';

const COURSE_URL = 'https://www.udemy.com/course/demo-web-course/';

interface FixtureLecture {
  id: string;
  title: string;
  description: string;
}

interface FixtureSection {
  id: string;
  title: string;
  lectures?: FixtureLecture[];
}

const DEFAULT_SECTIONS: FixtureSection[] = [
  { id: 'sec-1', title: 'HTML Foundations' },
  { id: 'sec-2', title: 'CSS Basics' },
];

function courseFixtureHtml(
  sections: FixtureSection[] = DEFAULT_SECTIONS,
  title = 'Demo Web Course',
): string {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Course',
        name: title,
        description: 'Build a small site step by step with real pages.',
        teaches: ['Structure pages with HTML', 'Style pages with CSS'],
        syllabusSections: sections.map((section) => ({ '@type': 'Syllabus', name: section.title })),
      },
    ],
  };
  const rscSections = sections.map((section, index) => ({
    id: section.id,
    title: section.title,
    description: `Learn ${section.title.toLowerCase()} in a small project.`,
    items: section.lectures ?? [
      {
        id: `l${index + 1}`,
        title: `Start with ${section.title}`,
        description: `Practice ${section.title.toLowerCase()} with short exercises.`,
      },
    ],
  }));
  const payload = `2d:["$","$L2f",null,{"course":{"id":"1","title":${JSON.stringify(title)},"curriculum":{"sections":${JSON.stringify(rscSections)}},"duration":1}}]`;
  const flightScript = `<script>self.__next_f.push([1,${JSON.stringify(payload)}])</script>`;
  return `<!DOCTYPE html><html><head><title>${title}</title><script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head><body><h1>${title}</h1>${flightScript}</body></html>`;
}

function planRequests(stub: { requests: Array<{ url: string; body: any }> } | null) {
  return (stub?.requests ?? []).filter(
    (request) =>
      request.url === '/api/chat' &&
      String(request.body?.messages?.[0]?.content ?? '').split('\n')[0] === 'TASK: generateLesson',
  );
}

async function getRun(ctx: {
  app: any;
}): Promise<CourseRun | null> {
  const res = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run');
  expect(res.status).toBe(200);
  return res.body.run as CourseRun | null;
}

async function waitForRun(
  ctx: { app: any },
  predicate: (run: CourseRun) => boolean,
  timeoutMs = 4000,
): Promise<CourseRun> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const run = await getRun(ctx);
    if (run && predicate(run)) return run;
    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for course run: ${JSON.stringify(run)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function savedRunFile(root: string): any {
  return JSON.parse(readFileSync(join(root, '.beez', 'udemy-course-run.json'), 'utf8'));
}

describe('whole-course Udemy runs', () => {
  it('generates every unfinished section in order, reuses the saved outline, and rejects a completed course', async () => {
    const sections: FixtureSection[] = [
      { id: 'sec-1', title: 'HTML Foundations' },
      { id: 'sec-2', title: 'CSS Basics' },
      { id: 'sec-3', title: 'JavaScript Basics' },
    ];
    const fetchCalls: string[] = [];
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => {
        fetchCalls.push(url);
        return { html: courseFixtureHtml(sections), finalUrl: url };
      },
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const single = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(single.status).toBe(201);
      expect(single.body.lesson.id).toBe('0003');

      const started = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/start', {
        method: 'POST',
        body: {
          courseUrl: 'https://www.udemy.com/course/demo-web-course/?utm_source=test',
          topicFocus: 'Use a restaurant menu example',
        },
      });
      expect(started.status).toBe(202);
      expect(started.body.run).toMatchObject({
        courseUrl: COURSE_URL,
        courseTitle: 'Demo Web Course',
        status: 'running',
        totalLessons: 3,
        completedLessons: 1,
        skippedLessons: [],
        currentLesson: { id: 'sec-2::subsection-1', number: 2, title: 'Start with CSS Basics', sectionTitle: 'CSS Basics' },
        stopRequested: false,
        lastError: null,
      });

      const completed = await waitForRun(ctx, (run) => run.status === 'completed');
      expect(completed).toMatchObject({
        status: 'completed',
        totalLessons: 3,
        completedLessons: 3,
        skippedLessons: [],
        currentLesson: null,
        stopRequested: false,
        lastError: null,
      });
      expect(fetchCalls).toEqual([COURSE_URL]);

      const state = JSON.parse(readFileSync(join(root, '.beez', 'udemy-courses.json'), 'utf8'));
      const progress = state.courses[COURSE_URL].progress;
      expect(progress['sec-1::subsection-1'].lessonId).toBe('0003');
      expect(progress['sec-2::subsection-1'].lessonId).toBe('0004');
      expect(progress['sec-3::subsection-1'].lessonId).toBe('0005');
      expect(existsSync(join(root, 'lessons', '0003-github-actions-ci.html'))).toBe(true);
      expect(existsSync(join(root, 'lessons', '0004-github-actions-ci.html'))).toBe(true);
      expect(existsSync(join(root, 'lessons', '0005-github-actions-ci.html'))).toBe(true);

      const lastLessonHtml = readFileSync(join(root, 'lessons', '0005-github-actions-ci.html'), 'utf8');
      expect(lastLessonHtml).toContain('Section 3 of 3: JavaScript Basics');
      expect(lastLessonHtml).toContain(COURSE_URL);

      const runPlans = planRequests(ctx.stub).slice(1);
      expect(runPlans).toHaveLength(2);
      const runUserTexts = runPlans.map((request) =>
        String(request.body.messages[1].content),
      );
      expect(runUserTexts[0]).toContain('Section 2 of 3: CSS Basics');
      expect(runUserTexts[1]).toContain('Section 3 of 3: JavaScript Basics');
      expect(runUserTexts.every((text) => text.includes('Use a restaurant menu example'))).toBe(true);

      const today = await requestJson(ctx.app, '/v1/workspaces/workspace/today');
      expect(today.status).toBe(200);
      expect(today.body.nextLesson).toMatchObject({
        id: '0003',
        course: {
          sectionNumber: 1,
          role: 'subsection',
          subsectionNumber: 1,
          subsectionTitle: 'Start with HTML Foundations',
        },
      });

      const chatCount = ctx.stub!.chatCount;
      const again = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/start', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('COURSE_COMPLETE');
      expect(ctx.stub!.chatCount).toBe(chatCount);
      expect(fetchCalls).toHaveLength(1);
    } finally {
      await ctx.cleanup();
    }
  });

  it('pauses on a section failure, keeps progress, and retries the failed section', async () => {
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => ({ html: courseFixtureHtml(), finalUrl: url }),
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      ctx.stub!.onChat = (body, task) => {
        const system = String(body?.messages?.[0]?.content ?? '');
        const user = String(body?.messages?.[1]?.content ?? '');
        if (task === 'generateLesson' && user.includes('Section 2 of 2: CSS Basics')) {
          return { status: 503 };
        }
        return ctx.stub!.defaultTaskResponse(task, system);
      };

      const started = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/start', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(started.status).toBe(202);

      const paused = await waitForRun(ctx, (run) => run.status === 'paused');
      expect(paused).toMatchObject({
        status: 'paused',
        totalLessons: 2,
        completedLessons: 1,
        skippedLessons: [],
        currentLesson: { id: 'sec-2::subsection-1', number: 2, title: 'Start with CSS Basics', sectionTitle: 'CSS Basics' },
        stopRequested: false,
        lastError: {
          code: 'AI_UNAVAILABLE',
          message: 'Ollama could not complete the request (HTTP 503): stub failure',
        },
      });
      const statePaused = JSON.parse(
        readFileSync(join(root, '.beez', 'udemy-courses.json'), 'utf8'),
      );
      expect(statePaused.courses[COURSE_URL].progress['sec-1::subsection-1'].lessonId).toBe('0003');
      expect(statePaused.courses[COURSE_URL].progress['sec-2::subsection-1']).toBeUndefined();
      expect(existsSync(join(root, 'lessons', '0003-github-actions-ci.html'))).toBe(true);
      expect(existsSync(join(root, 'lessons', '0004-github-actions-ci.html'))).toBe(false);

      ctx.stub!.onChat = null;
      const resumed = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/resume', {
        method: 'POST',
        body: { mode: 'retry' },
      });
      expect(resumed.status).toBe(202);
      expect(resumed.body.run).toMatchObject({
        status: 'running',
        completedLessons: 1,
        currentLesson: { id: 'sec-2::subsection-1', number: 2, title: 'Start with CSS Basics', sectionTitle: 'CSS Basics' },
        lastError: null,
      });

      const completed = await waitForRun(ctx, (run) => run.status === 'completed');
      expect(completed).toMatchObject({
        status: 'completed',
        totalLessons: 2,
        completedLessons: 2,
        currentLesson: null,
        lastError: null,
      });
      const stateDone = JSON.parse(readFileSync(join(root, '.beez', 'udemy-courses.json'), 'utf8'));
      expect(stateDone.courses[COURSE_URL].progress['sec-1::subsection-1'].lessonId).toBe('0003');
      expect(stateDone.courses[COURSE_URL].progress['sec-2::subsection-1'].lessonId).toBe('0004');
      const sectionOnePlans = planRequests(ctx.stub).filter((request) =>
        String(request.body.messages[1].content).includes('Section 1 of 2: HTML Foundations'),
      );
      expect(sectionOnePlans).toHaveLength(1);
      expect(ctx.stub!.chatCount).toBeGreaterThan(6);
    } finally {
      await ctx.cleanup();
    }
  });

  it('skips the failed section on continue, finishes the run, and retries skipped sections on a new run', async () => {
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => ({ html: courseFixtureHtml(), finalUrl: url }),
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      let failFirstSection = true;
      ctx.stub!.onChat = (body, task) => {
        const system = String(body?.messages?.[0]?.content ?? '');
        const user = String(body?.messages?.[1]?.content ?? '');
        if (
          failFirstSection &&
          task === 'generateLesson' &&
          user.includes('Section 1 of 2: HTML Foundations')
        ) {
          return { status: 503 };
        }
        return ctx.stub!.defaultTaskResponse(task, system);
      };

      const started = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/start', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(started.status).toBe(202);
      const paused = await waitForRun(ctx, (run) => run.status === 'paused');
      expect(paused.currentLesson).toMatchObject({ id: 'sec-1::subsection-1', number: 1 });
      expect(paused.lastError?.code).toBe('AI_UNAVAILABLE');

      failFirstSection = false;
      const continued = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/resume', {
        method: 'POST',
        body: { mode: 'continue' },
      });
      expect(continued.status).toBe(202);
      expect(continued.body.run).toMatchObject({
        status: 'running',
        currentLesson: { id: 'sec-2::subsection-1', number: 2, title: 'Start with CSS Basics', sectionTitle: 'CSS Basics' },
        lastError: null,
      });
      const completed = await waitForRun(ctx, (run) => run.status === 'completed');
      expect(completed).toMatchObject({
        status: 'completed',
        totalLessons: 2,
        completedLessons: 1,
        skippedLessons: [{ id: 'sec-1::subsection-1', number: 1, title: 'Start with HTML Foundations', sectionTitle: 'HTML Foundations' }],
        currentLesson: null,
      });
      const stateAfterContinue = JSON.parse(
        readFileSync(join(root, '.beez', 'udemy-courses.json'), 'utf8'),
      );
      expect(stateAfterContinue.courses[COURSE_URL].progress['sec-1::subsection-1']).toBeUndefined();
      expect(stateAfterContinue.courses[COURSE_URL].progress['sec-2::subsection-1'].lessonId).toBe('0003');
      expect(existsSync(join(root, 'lessons', '0003-github-actions-ci.html'))).toBe(true);

      const restarted = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/start', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(restarted.status).toBe(202);
      expect(restarted.body.run).toMatchObject({
        status: 'running',
        completedLessons: 1,
        skippedLessons: [],
        currentLesson: { id: 'sec-1::subsection-1', number: 1, title: 'Start with HTML Foundations', sectionTitle: 'HTML Foundations' },
      });
      const completedAgain = await waitForRun(ctx, (run) => run.status === 'completed');
      expect(completedAgain).toMatchObject({
        status: 'completed',
        totalLessons: 2,
        completedLessons: 2,
        skippedLessons: [],
        currentLesson: null,
      });
      const stateDone = JSON.parse(readFileSync(join(root, '.beez', 'udemy-courses.json'), 'utf8'));
      expect(stateDone.courses[COURSE_URL].progress['sec-1::subsection-1'].lessonId).toBe('0004');
      expect(stateDone.courses[COURSE_URL].progress['sec-2::subsection-1'].lessonId).toBe('0003');
    } finally {
      await ctx.cleanup();
    }
  });

  it('reports a stale running run as interrupted, stops it, and resumes from the next unfinished section', async () => {
    const fetchCalls: string[] = [];
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => {
        fetchCalls.push(url);
        return { html: courseFixtureHtml(), finalUrl: url };
      },
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const first = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(first.status).toBe(201);
      expect(existsSync(join(root, '.beez', 'udemy-courses.json'))).toBe(true);

      const runFile = join(root, '.beez', 'udemy-course-run.json');
      writeFileSync(
        runFile,
        JSON.stringify({
          version: 1,
          run: {
            id: 'interrupted-run',
            courseUrl: COURSE_URL,
            courseTitle: 'Demo Web Course',
            topicFocus: null,
            status: 'running',
            currentLessonId: 'sec-2::subsection-1',
            failedLessonId: null,
            lastError: null,
            skippedLessonIds: [],
            startedAt: '2026-12-15T10:00:00.000Z',
            updatedAt: '2026-12-15T10:00:00.000Z',
          },
        }),
      );

      const interrupted = await getRun(ctx);
      expect(interrupted).toMatchObject({
        id: 'interrupted-run',
        status: 'interrupted',
        totalLessons: 2,
        completedLessons: 1,
        currentLesson: { id: 'sec-2::subsection-1', number: 2, title: 'Start with CSS Basics', sectionTitle: 'CSS Basics' },
        stopRequested: false,
        lastError: null,
      });

      const stopped = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/stop', {
        method: 'POST',
      });
      expect(stopped.status).toBe(200);
      expect(stopped.body.run).toMatchObject({
        status: 'stopped',
        completedLessons: 1,
        currentLesson: { id: 'sec-2::subsection-1', number: 2, title: 'Start with CSS Basics', sectionTitle: 'CSS Basics' },
      });
      expect(savedRunFile(root).run.status).toBe('stopped');

      const resumed = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/resume', {
        method: 'POST',
        body: {},
      });
      expect(resumed.status).toBe(202);
      expect(resumed.body.run.status).toBe('running');
      const completed = await waitForRun(ctx, (run) => run.status === 'completed');
      expect(completed.completedLessons).toBe(2);
      expect(fetchCalls).toEqual([COURSE_URL]);
      const state = JSON.parse(readFileSync(join(root, '.beez', 'udemy-courses.json'), 'utf8'));
      expect(state.courses[COURSE_URL].progress['sec-2::subsection-1'].lessonId).toBe('0004');

      const notResumable = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/resume', {
        method: 'POST',
        body: {},
      });
      expect(notResumable.status).toBe(409);
      expect(notResumable.body.error.code).toBe('COURSE_RUN_NOT_RESUMABLE');
    } finally {
      await ctx.cleanup();
    }
  });

  it('stops an active run after the current lesson, offers resume, and blocks concurrent generation', async () => {
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => ({ html: courseFixtureHtml(), finalUrl: url }),
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const entered = deferred<string>();
      const gate = deferred<void>();
      let held = false;
      ctx.stub!.onChat = async (body, task) => {
        const system = String(body?.messages?.[0]?.content ?? '');
        if (task === 'generateLesson' && !held) {
          held = true;
          entered.resolve(system);
          await gate.promise;
        }
        return ctx.stub!.defaultTaskResponse(task, system);
      };

      const started = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/start', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(started.status).toBe(202);
      await entered.promise;

      const duplicateStart = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/lessons/course-run/start',
        { method: 'POST', body: { courseUrl: COURSE_URL } },
      );
      expect(duplicateStart.status).toBe(409);
      expect(duplicateStart.body.error.code).toBe('GENERATION_IN_PROGRESS');
      expect(duplicateStart.body.error.message).toContain('whole-course run');

      const singleWhileRunning = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/lessons/generate',
        { method: 'POST', body: { topicFocus: 'Linux permissions' } },
      );
      expect(singleWhileRunning.status).toBe(409);
      expect(singleWhileRunning.body.error.code).toBe('GENERATION_IN_PROGRESS');
      expect(singleWhileRunning.body.error.message).toContain('whole-course run');

      const stopping = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/lessons/course-run/stop',
        { method: 'POST' },
      );
      expect(stopping.status).toBe(200);
      expect(stopping.body.run).toMatchObject({
        status: 'running',
        stopRequested: true,
        currentLesson: { id: 'sec-1::subsection-1', number: 1, title: 'Start with HTML Foundations', sectionTitle: 'HTML Foundations' },
      });

      gate.resolve();
      const stopped = await waitForRun(ctx, (run) => run.status === 'stopped');
      expect(stopped).toMatchObject({
        status: 'stopped',
        totalLessons: 2,
        completedLessons: 1,
        stopRequested: false,
        currentLesson: { id: 'sec-2::subsection-1', number: 2, title: 'Start with CSS Basics', sectionTitle: 'CSS Basics' },
      });
      const stateStopped = JSON.parse(
        readFileSync(join(root, '.beez', 'udemy-courses.json'), 'utf8'),
      );
      expect(stateStopped.courses[COURSE_URL].progress['sec-1::subsection-1'].lessonId).toBe('0003');
      expect(stateStopped.courses[COURSE_URL].progress['sec-2::subsection-1']).toBeUndefined();
      expect(existsSync(join(root, 'lessons', '0004-github-actions-ci.html'))).toBe(false);

      ctx.stub!.onChat = null;
      const resumed = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/resume', {
        method: 'POST',
        body: { mode: 'retry' },
      });
      expect(resumed.status).toBe(202);
      expect(resumed.body.run).toMatchObject({
        status: 'running',
        completedLessons: 1,
        currentLesson: { id: 'sec-2::subsection-1', number: 2, title: 'Start with CSS Basics', sectionTitle: 'CSS Basics' },
      });
      const completed = await waitForRun(ctx, (run) => run.status === 'completed');
      expect(completed.completedLessons).toBe(2);
      expect(existsSync(join(root, 'lessons', '0004-github-actions-ci.html'))).toBe(true);
    } finally {
      await ctx.cleanup();
    }
  });

  it('validates the course link, reports page fetch failures, and returns not found without a run', async () => {
    let fetchCalls = 0;
    let shouldFail = false;
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => {
        fetchCalls += 1;
        if (shouldFail) throw new Error('network down');
        return { html: courseFixtureHtml(), finalUrl: url };
      },
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');

      const empty = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/start', {
        method: 'POST',
        body: { courseUrl: '   ' },
      });
      expect(empty.status).toBe(400);
      expect(empty.body.error.code).toBe('VALIDATION_ERROR');
      expect(empty.body.error.details.fieldErrors.courseUrl).toBe('Enter a public Udemy course link.');

      const invalid = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/start', {
        method: 'POST',
        body: { courseUrl: 'https://example.com/course/not-udemy/' },
      });
      expect(invalid.status).toBe(400);
      expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
      expect(invalid.body.error.details.fieldErrors.courseUrl).toContain('public Udemy course link');
      expect(fetchCalls).toBe(0);
      expect(await getRun(ctx)).toBeNull();

      const missingResume = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/lessons/course-run/resume',
        { method: 'POST', body: {} },
      );
      expect(missingResume.status).toBe(404);
      expect(missingResume.body.error.code).toBe('COURSE_RUN_NOT_FOUND');
      const missingStop = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/lessons/course-run/stop',
        { method: 'POST' },
      );
      expect(missingStop.status).toBe(404);
      expect(missingStop.body.error.code).toBe('COURSE_RUN_NOT_FOUND');

      shouldFail = true;
      const failed = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/start', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(failed.status).toBe(502);
      expect(failed.body.error.code).toBe('COURSE_FETCH_FAILED');
      expect(fetchCalls).toBe(1);
      expect(ctx.stub!.chatCount).toBe(0);
      expect(await getRun(ctx)).toBeNull();
      expect(existsSync(join(root, '.beez', 'udemy-course-run.json'))).toBe(false);

      const missingCourseState = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/lessons/course-run/start',
        { method: 'POST', body: { courseUrl: COURSE_URL } },
      );
      expect(missingCourseState.status).toBe(502);
      expect(fetchCalls).toBe(2);
    } finally {
      await ctx.cleanup();
    }
  });

  it('generates one lesson per subsection in course order with parent section context', async () => {
    const sections: FixtureSection[] = [
      {
        id: 'sec-1',
        title: 'HTML Foundations',
        lectures: [
          { id: 'l1', title: 'How HTML tags work', description: 'Tags mark up headings, paragraphs, and lists.' },
          { id: 'l2', title: 'Links and images', description: 'Connect pages with anchors and embed images with alt text.' },
        ],
      },
      {
        id: 'sec-2',
        title: 'CSS Basics',
        lectures: [
          { id: 'l3', title: 'Selectors and rules', description: 'Target elements and change their colour and spacing.' },
          { id: 'l4', title: 'The box model', description: 'Padding, borders, and margins sit around every element.' },
        ],
      },
    ];
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => ({ html: courseFixtureHtml(sections), finalUrl: url }),
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const started = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/start', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(started.status).toBe(202);
      expect(started.body.run).toMatchObject({
        status: 'running',
        totalLessons: 4,
        completedLessons: 0,
        skippedLessons: [],
        currentLesson: {
          id: 'sec-1::subsection-1',
          number: 1,
          title: 'How HTML tags work',
          sectionTitle: 'HTML Foundations',
        },
      });

      const completed = await waitForRun(ctx, (run) => run.status === 'completed');
      expect(completed).toMatchObject({
        status: 'completed',
        totalLessons: 4,
        completedLessons: 4,
        skippedLessons: [],
        currentLesson: null,
      });

      const state = JSON.parse(readFileSync(join(root, '.beez', 'udemy-courses.json'), 'utf8'));
      const progress = state.courses[COURSE_URL].progress;
      expect(progress).toEqual({
        'sec-1::subsection-1': expect.objectContaining({ lessonId: '0003' }),
        'sec-1::subsection-2': expect.objectContaining({ lessonId: '0004' }),
        'sec-2::subsection-1': expect.objectContaining({ lessonId: '0005' }),
        'sec-2::subsection-2': expect.objectContaining({ lessonId: '0006' }),
      });

      const runPlans = planRequests(ctx.stub);
      expect(runPlans).toHaveLength(4);
      const runUserTexts = runPlans.map((request) => String(request.body.messages[1].content));
      const focuses = [
        ['1', '1', 'How HTML tags work', 'Section 1 of 2: HTML Foundations'],
        ['2', '2', 'Links and images', 'Section 1 of 2: HTML Foundations'],
        ['3', '1', 'Selectors and rules', 'Section 2 of 2: CSS Basics'],
        ['4', '2', 'The box model', 'Section 2 of 2: CSS Basics'],
      ];
      for (const [index, [number, position, title, parent]] of focuses.entries()) {
        expect(runUserTexts[index]).toContain(`Lesson focus: subsection ${number} of 4 (subsection ${position} of 2 in this section): ${title}`);
        expect(runUserTexts[index]).toContain(parent);
      }
      const lastLessonHtml = readFileSync(join(root, 'lessons', '0006-github-actions-ci.html'), 'utf8');
      expect(lastLessonHtml).toContain('Section 2 of 2: CSS Basics · Subsection 2 of 2: The box model');
      expect(lastLessonHtml).toContain(COURSE_URL);
    } finally {
      await ctx.cleanup();
    }
  }, 20_000);

  it('treats a legacy completed run with unfinished subsections as resumable instead of complete', async () => {
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => ({ html: courseFixtureHtml(), finalUrl: url }),
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const first = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(first.status).toBe(201);

      const runFile = join(root, '.beez', 'udemy-course-run.json');
      writeFileSync(
        runFile,
        JSON.stringify({
          version: 1,
          run: {
            id: 'legacy-completed-run',
            courseUrl: COURSE_URL,
            courseTitle: 'Demo Web Course',
            topicFocus: null,
            status: 'completed',
            currentSectionId: null,
            failedSectionId: null,
            lastError: null,
            skippedSectionIds: [],
            startedAt: '2026-12-15T10:00:00.000Z',
            updatedAt: '2026-12-15T10:00:00.000Z',
          },
        }),
      );

      const stale = await getRun(ctx);
      expect(stale).toMatchObject({
        id: 'legacy-completed-run',
        status: 'stopped',
        totalLessons: 2,
        completedLessons: 1,
        currentLesson: {
          id: 'sec-2::subsection-1',
          number: 2,
          title: 'Start with CSS Basics',
          sectionTitle: 'CSS Basics',
        },
      });

      const resumed = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/resume', {
        method: 'POST',
        body: {},
      });
      expect(resumed.status).toBe(202);
      expect(resumed.body.run.status).toBe('running');
      const completed = await waitForRun(ctx, (run) => run.status === 'completed');
      expect(completed).toMatchObject({
        status: 'completed',
        totalLessons: 2,
        completedLessons: 2,
        currentLesson: null,
      });
      const state = JSON.parse(readFileSync(join(root, '.beez', 'udemy-courses.json'), 'utf8'));
      expect(state.courses[COURSE_URL].progress['sec-1::subsection-1'].lessonId).toBe('0003');
      expect(state.courses[COURSE_URL].progress['sec-2::subsection-1'].lessonId).toBe('0004');

      const notResumable = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/course-run/resume', {
        method: 'POST',
        body: {},
      });
      expect(notResumable.status).toBe(409);
      expect(notResumable.body.error.code).toBe('COURSE_RUN_NOT_RESUMABLE');
    } finally {
      await ctx.cleanup();
    }
  });
});
