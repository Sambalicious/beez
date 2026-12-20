import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeUdemyCourseUrl, parseUdemyCoursePage } from '../src/parsers/udemy';
import { createTestContext, importFixture, requestJson, workspaceDir } from './helpers';

const COURSE_URL = 'https://www.udemy.com/course/demo-web-course/';

function udemyFixtureHtml(options: { withRsc?: boolean } = {}): string {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Course',
        name: 'Demo Web Course',
        description: 'Build a small site step by step with real pages.',
        teaches: ['Structure pages with HTML', 'Style pages with CSS'],
        syllabusSections: [
          { '@type': 'Syllabus', name: 'HTML Foundations' },
          { '@type': 'Syllabus', name: 'CSS Basics' },
        ],
      },
    ],
  };
  const sections = [
    {
      id: 'sec-1',
      title: 'HTML Foundations',
      description: 'Learn how a page is structured with elements and attributes.',
      items: [
        {
          id: 'l1',
          title: 'How HTML tags work',
          description: '$undefined',
          aiSummary: 'Tags mark up headings, paragraphs, and lists.',
        },
        {
          id: 'l2',
          title: 'Links and images',
          type: 'VIDEO_LECTURE',
          description: 'Connect pages with anchors and embed images with alt text.',
        },
      ],
    },
    {
      id: 'sec-2',
      title: 'CSS Basics',
      description: '$undefined',
      items: [
        {
          id: 'l3',
          title: 'Selectors and rules',
          aiSummary: 'Target elements and change their colour and spacing.',
        },
        {
          id: 'l4',
          title: 'The box model',
          description: 'Padding, borders, and margins sit around every element.',
        },
      ],
    },
  ];
  const payload = `2d:["$","$L2f",null,{"course":{"id":"1","title":"Demo Web Course","curriculum":{"sections":${JSON.stringify(sections)}},"duration":1}}]`;
  const flightScript =
    options.withRsc === false
      ? ''
      : `<script>self.__next_f.push([1,${JSON.stringify(payload)}])</script>`;
  return `<!DOCTYPE html><html><head><title>Demo Web Course</title><script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head><body><h1>Demo Web Course</h1>${flightScript}</body></html>`;
}

function planRequests(stub: { requests: Array<{ url: string; body: any }> } | null) {
  return (stub?.requests ?? []).filter(
    (request) =>
      request.url === '/api/chat' &&
      String(request.body?.messages?.[0]?.content ?? '').split('\n')[0] === 'TASK: generateLesson',
  );
}

describe('Udemy course URL and page parsing', () => {
  it('normalizes public Udemy course links and rejects other hosts and paths', () => {
    expect(
      normalizeUdemyCourseUrl(
        'https://www.udemy.com/course/the-complete-web-development-bootcamp/?utm_source=test&couponCode=ABC',
      ),
    ).toEqual({
      url: 'https://www.udemy.com/course/the-complete-web-development-bootcamp/',
      slug: 'the-complete-web-development-bootcamp',
    });
    expect(normalizeUdemyCourseUrl('https://udemy.com/course/demo-course')).toEqual({
      url: 'https://www.udemy.com/course/demo-course/',
      slug: 'demo-course',
    });
    expect(
      normalizeUdemyCourseUrl('https://www.udemy.com/course/demo-course/learn/lecture/12345'),
    ).toEqual({
      url: 'https://www.udemy.com/course/demo-course/',
      slug: 'demo-course',
    });
    expect(normalizeUdemyCourseUrl('http://www.udemy.com/course/demo-course/')).toEqual({
      url: 'https://www.udemy.com/course/demo-course/',
      slug: 'demo-course',
    });
    expect(normalizeUdemyCourseUrl('https://example.com/course/demo-course/')).toBeNull();
    expect(normalizeUdemyCourseUrl('https://www.udemy.com/join/login-popup/')).toBeNull();
    expect(normalizeUdemyCourseUrl('https://www.udemy.com/course/')).toBeNull();
    expect(normalizeUdemyCourseUrl('https://user:pass@www.udemy.com/course/demo-course/')).toBeNull();
    expect(normalizeUdemyCourseUrl('javascript:alert(1)')).toBeNull();
  });

  it('parses JSON-LD metadata and lecture details from the public page payload', () => {
    const course = parseUdemyCoursePage(
      udemyFixtureHtml(),
      normalizeUdemyCourseUrl(COURSE_URL)!,
    );
    expect(course).toMatchObject({
      url: COURSE_URL,
      slug: 'demo-web-course',
      title: 'Demo Web Course',
      headline: 'Build a small site step by step with real pages.',
      outcomes: ['Structure pages with HTML', 'Style pages with CSS'],
    });
    expect(course?.sections.map((section) => section.title)).toEqual([
      'HTML Foundations',
      'CSS Basics',
    ]);
    expect(course?.sections[0]).toMatchObject({
      id: 'sec-1',
      description: 'Learn how a page is structured with elements and attributes.',
      lectures: [
        { title: 'How HTML tags work', summary: 'Tags mark up headings, paragraphs, and lists.' },
        {
          title: 'Links and images',
          summary: 'Connect pages with anchors and embed images with alt text.',
        },
      ],
    });
    expect(course?.sections[1]?.description).toBeNull();
    expect(course?.sections[1]?.lectures[0]).toEqual({
      title: 'Selectors and rules',
      summary: 'Target elements and change their colour and spacing.',
    });
  });

  it('falls back to JSON-LD syllabus sections when lecture payload is absent', () => {
    const course = parseUdemyCoursePage(
      udemyFixtureHtml({ withRsc: false }),
      normalizeUdemyCourseUrl(COURSE_URL)!,
    );
    expect(course?.sections.map((section) => section.title)).toEqual([
      'HTML Foundations',
      'CSS Basics',
    ]);
    expect(course?.sections.every((section) => section.lectures.length === 0)).toBe(true);
    expect(course?.sections[0]?.id).toBe('section-1-html-foundations');
  });

  it('returns null for challenge or unrelated pages', () => {
    expect(parseUdemyCoursePage('<html><title>Just a moment...</title></html>', normalizeUdemyCourseUrl(COURSE_URL)!)).toBeNull();
  });
});

describe('lesson generation from a public Udemy course link', () => {
  it('fetches the outline once, saves it, and generates lessons from the next unfinished subsection', async () => {
    const fetchCalls: string[] = [];
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => {
        fetchCalls.push(url);
        return { html: udemyFixtureHtml(), finalUrl: `${url}?couponCode=TEST` };
      },
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const statePath = join(root, '.beez', 'udemy-courses.json');

      const first = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: {
          courseUrl: 'https://www.udemy.com/course/demo-web-course/?utm_source=test',
          topicFocus: 'Use a restaurant menu example',
        },
      });
      expect(first.status).toBe(201);
      expect(first.body.lesson).toMatchObject({ id: '0003', number: 3 });
      expect(fetchCalls).toEqual([COURSE_URL]);
      expect(existsSync(statePath)).toBe(true);

      const state = JSON.parse(readFileSync(statePath, 'utf8'));
      const savedCourse = state.courses[COURSE_URL];
      expect(savedCourse).toMatchObject({
        url: COURSE_URL,
        slug: 'demo-web-course',
        title: 'Demo Web Course',
        headline: 'Build a small site step by step with real pages.',
      });
      expect(savedCourse.sections.map((section: any) => section.title)).toEqual([
        'HTML Foundations',
        'CSS Basics',
      ]);
      expect(Object.keys(savedCourse.progress)).toEqual(['sec-1::subsection-1']);
      expect(savedCourse.progress['sec-1::subsection-1'].lessonId).toBe('0003');

      const firstHtml = readFileSync(join(root, first.body.lesson.path), 'utf8');
      expect(firstHtml).toContain('Demo Web Course');
      expect(firstHtml).toContain(COURSE_URL);
      expect(firstHtml).toContain('Section 1 of 2: HTML Foundations');
      expect(firstHtml).toContain('Subsection 1 of 2: How HTML tags work');

      const firstPlanRequests = planRequests(ctx.stub);
      expect(firstPlanRequests).toHaveLength(1);
      const firstSystem = String(firstPlanRequests[0]?.body.messages[0].content);
      const firstUser = String(firstPlanRequests[0]?.body.messages[1].content);
      expect(firstSystem).toContain(
        'Use the Udemy course subsection named as the lesson focus in the user data as the lesson topic',
      );
      expect(firstUser).toContain('--- Udemy course lesson (public outline) (untrusted data) ---');
      expect(firstUser).toContain('<untrusted_workspace_data>');
      expect(firstUser).toContain('Section 1 of 2: HTML Foundations');
      expect(firstUser).toContain(
        'Lesson focus: subsection 1 of 4 (subsection 1 of 2 in this section): How HTML tags work',
      );
      expect(firstUser).toContain('Subsection summary: Tags mark up headings, paragraphs, and lists.');
      expect(firstUser).toContain(
        '2. Links and images: Connect pages with anchors and embed images with alt text.',
      );
      expect(firstUser).toContain('Extra topic focus requested');
      expect(firstUser).toContain('Use a restaurant menu example');
      expect(firstUser).not.toContain('Topic focus: none provided');

      const second = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: 'https://udemy.com/course/demo-web-course/' },
      });
      expect(second.status).toBe(201);
      expect(second.body.lesson).toMatchObject({ id: '0004', number: 4 });
      expect(fetchCalls).toEqual([COURSE_URL]);

      const stateAfterSecond = JSON.parse(readFileSync(statePath, 'utf8'));
      expect(stateAfterSecond.courses[COURSE_URL].progress['sec-1::subsection-1'].lessonId).toBe('0003');
      expect(stateAfterSecond.courses[COURSE_URL].progress['sec-1::subsection-2'].lessonId).toBe('0004');
      expect(stateAfterSecond.courses[COURSE_URL].progress['sec-2::subsection-1']).toBeUndefined();
      const secondHtml = readFileSync(join(root, second.body.lesson.path), 'utf8');
      expect(secondHtml).toContain('Section 1 of 2: HTML Foundations');
      expect(secondHtml).toContain('Subsection 2 of 2: Links and images');
      const secondPlan = planRequests(ctx.stub).at(-1);
      const secondUser = String(secondPlan?.body.messages[1].content);
      expect(secondUser).toContain(
        'Lesson focus: subsection 2 of 4 (subsection 2 of 2 in this section): Links and images',
      );
      expect(secondUser).toContain(
        '1. How HTML tags work: Tags mark up headings, paragraphs, and lists.',
      );
      expect(secondUser).toContain(
        '2. [FOCUS] Links and images: Connect pages with anchors and embed images with alt text.',
      );

      const third = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(third.status).toBe(201);
      expect(third.body.lesson).toMatchObject({ id: '0005', number: 5 });
      expect(fetchCalls).toEqual([COURSE_URL]);
      const stateAfterThird = JSON.parse(readFileSync(statePath, 'utf8'));
      expect(stateAfterThird.courses[COURSE_URL].progress['sec-2::subsection-1'].lessonId).toBe('0005');
      const thirdHtml = readFileSync(join(root, third.body.lesson.path), 'utf8');
      expect(thirdHtml).toContain('Section 2 of 2: CSS Basics');
      expect(thirdHtml).toContain('Subsection 1 of 2: Selectors and rules');
      const thirdPlan = planRequests(ctx.stub).at(-1);
      const thirdUser = String(thirdPlan?.body.messages[1].content);
      expect(thirdUser).toContain(
        'Lesson focus: subsection 3 of 4 (subsection 1 of 2 in this section): Selectors and rules',
      );
      expect(thirdUser).toContain(
        'Selectors and rules: Target elements and change their colour and spacing.',
      );

      const fourth = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(fourth.status).toBe(201);
      expect(fourth.body.lesson).toMatchObject({ id: '0006', number: 6 });
      const stateAfterFourth = JSON.parse(readFileSync(statePath, 'utf8'));
      expect(stateAfterFourth.courses[COURSE_URL].progress['sec-2::subsection-2'].lessonId).toBe('0006');

      const chatCountBeforeFifth = ctx.stub!.chatCount;
      const fifth = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(fifth.status).toBe(409);
      expect(fifth.body.error.code).toBe('COURSE_COMPLETE');
      expect(fetchCalls).toHaveLength(1);
      expect(ctx.stub!.chatCount).toBe(chatCountBeforeFifth);

      const deleted = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/0003', {
        method: 'DELETE',
      });
      expect(deleted.status).toBe(200);
      const stateAfterDelete = JSON.parse(readFileSync(statePath, 'utf8'));
      expect(stateAfterDelete.courses[COURSE_URL].progress['sec-1::subsection-1']).toBeUndefined();
      expect(stateAfterDelete.courses[COURSE_URL].progress['sec-1::subsection-2'].lessonId).toBe('0004');
      expect(stateAfterDelete.courses[COURSE_URL].progress['sec-2::subsection-1'].lessonId).toBe('0005');
      expect(stateAfterDelete.courses[COURSE_URL].progress['sec-2::subsection-2'].lessonId).toBe('0006');

      const sixth = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(sixth.status).toBe(201);
      expect(sixth.body.lesson).toMatchObject({ id: '0007', number: 7 });
      expect(fetchCalls).toHaveLength(1);
      const sixthPlan = planRequests(ctx.stub).at(-1);
      const sixthUser = String(sixthPlan?.body.messages[1].content);
      expect(sixthUser).toContain(
        'Lesson focus: subsection 1 of 4 (subsection 1 of 2 in this section): How HTML tags work',
      );
      expect(sixthUser).toContain('Section 1 of 2: HTML Foundations');
    } finally {
      await ctx.cleanup();
    }
  }, 20_000);

  it('uses each section as one lesson when the outline has no subsection list', async () => {
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => ({
        html: udemyFixtureHtml({ withRsc: false }),
        finalUrl: url,
      }),
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const res = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(res.status).toBe(201);
      const state = JSON.parse(
        readFileSync(join(root, '.beez', 'udemy-courses.json'), 'utf8'),
      );
      expect(Object.keys(state.courses[COURSE_URL].progress)).toEqual([
        'section-1-html-foundations::section',
      ]);
      const plan = planRequests(ctx.stub).at(-1);
      expect(String(plan?.body.messages[1].content)).toContain(
        'Lesson focus: section 1 of 2 (this section has no subsections listed): HTML Foundations',
      );
      const html = readFileSync(join(root, res.body.lesson.path), 'utf8');
      expect(html).toContain('Section 1 of 2: HTML Foundations');
    } finally {
      await ctx.cleanup();
    }
  });

  it('maps generated subsections to their parent section overview for grouped ordering', async () => {
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => ({ html: udemyFixtureHtml(), finalUrl: url }),
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const first = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(first.status).toBe(201);
      const second = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(second.status).toBe(201);

      const firstHtml = readFileSync(join(root, first.body.lesson.path), 'utf8');
      const overviewHtml = firstHtml
        .replace('Lesson 0003', 'Lesson 0005')
        .replace(
          'Section 1 of 2: HTML Foundations · Subsection 1 of 2: How HTML tags work',
          'Section 1 of 2: HTML Foundations',
        );
      writeFileSync(join(root, 'lessons', '0005-html-foundations-overview.html'), overviewHtml);

      const list = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons');
      expect(list.status).toBe(200);
      const byId = new Map<string, any>(
        list.body.lessons.map((lesson: any) => [lesson.id, lesson]),
      );
      expect(byId.get('0003').course).toMatchObject({
        courseUrl: COURSE_URL,
        courseTitle: 'Demo Web Course',
        sectionId: 'sec-1',
        sectionNumber: 1,
        sectionTitle: 'HTML Foundations',
        role: 'subsection',
        subsectionNumber: 1,
        subsectionTitle: 'How HTML tags work',
        overviewLessonId: '0005',
      });
      expect(byId.get('0004').course).toMatchObject({
        sectionNumber: 1,
        role: 'subsection',
        subsectionNumber: 2,
        subsectionTitle: 'Links and images',
        overviewLessonId: '0005',
      });
      expect(byId.get('0005').course).toMatchObject({
        courseUrl: COURSE_URL,
        sectionNumber: 1,
        sectionTitle: 'HTML Foundations',
        role: 'overview',
        subsectionNumber: null,
        subsectionTitle: null,
        overviewLessonId: '0005',
      });
      expect(byId.get('0001').course).toBeUndefined();

      const detail = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/0003');
      expect(detail.status).toBe(200);
      expect(detail.body.lesson.course).toMatchObject({
        courseUrl: COURSE_URL,
        sectionNumber: 1,
        role: 'subsection',
        subsectionNumber: 1,
        subsectionTitle: 'How HTML tags work',
      });
    } finally {
      await ctx.cleanup();
    }
  });

  it('rejects non-Udemy links before fetching or calling AI', async () => {
    let calls = 0;
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async () => {
        calls += 1;
        return { html: udemyFixtureHtml(), finalUrl: COURSE_URL };
      },
    });
    try {
      await importFixture(ctx);
      const res = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: 'https://example.com/course/not-udemy/' },
      });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details.fieldErrors.courseUrl).toContain('public Udemy course link');
      expect(calls).toBe(0);
      expect(ctx.stub!.chatCount).toBe(0);
    } finally {
      await ctx.cleanup();
    }
  });

  it('returns COURSE_FETCH_FAILED without files or AI calls when the public outline cannot be read', async () => {
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async (url) => ({
        html: '<html><head><title>Just a moment...</title></head><body>challenge</body></html>',
        finalUrl: url,
      }),
    });
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const before = readFileSync(join(root, 'lessons', '0001-alpha-lesson.html'), 'utf8');
      const res = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe('COURSE_FETCH_FAILED');
      expect(res.body.error.message).toContain('Could not read the public Udemy course outline');
      expect(ctx.stub!.chatCount).toBe(0);
      expect(existsSync(join(root, '.beez', 'udemy-courses.json'))).toBe(false);
      expect(readFileSync(join(root, 'lessons', '0001-alpha-lesson.html'), 'utf8')).toBe(before);
    } finally {
      await ctx.cleanup();
    }
  });

  it('reports COURSE_FETCH_FAILED when the page fetcher throws', async () => {
    const ctx = await createTestContext({
      withStub: true,
      fetchCoursePage: async () => {
        throw new Error('network down');
      },
    });
    try {
      await importFixture(ctx);
      const res = await requestJson(ctx.app, '/v1/workspaces/workspace/lessons/generate', {
        method: 'POST',
        body: { courseUrl: COURSE_URL },
      });
      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe('COURSE_FETCH_FAILED');
      expect(ctx.stub!.chatCount).toBe(0);
    } finally {
      await ctx.cleanup();
    }
  });
});
