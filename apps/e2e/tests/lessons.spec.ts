import { expect, test, type Page } from '@playwright/test';
import {
  createWorkspaceOk,
  getFileContent,
  getLesson,
  getReviews,
  importFixture,
  listLessons,
} from '../support/api';
import { clickLessonLink, openWorkspaceRoute } from '../support/app';
import {
  countStubRequests,
  managedWorkspaceDir,
  readDates,
  readStubRequests,
  setAiOffline,
  setForce,
  workspaceFixturePath,
} from '../support/paths';
import fs from 'node:fs';
import path from 'node:path';

test.afterEach(async () => {
  setAiOffline(false);
  setForce(null);
});

const LESSON_TITLES = [
  'Path to Production',
  'Virtual Machines',
  'Launch EC2 from CLI',
  'Bash for Engineers',
  'Git for DevOps',
  'Ansible for DevOps',
  'Terraform for DevOps',
  'CI/CD Tools and Jenkins',
  'Containers and Docker Fundamentals',
  'Docker Compose Fundamentals',
];

async function bodyText(page: Page): Promise<string> {
  return page.locator('body').innerText();
}

const DEMO_COURSE_URL = 'https://www.udemy.com/course/demo-web-course/';

function writeSavedDemoCourse(workspaceId: string): void {
  const beezDir = path.join(managedWorkspaceDir(workspaceId), '.beez');
  fs.mkdirSync(beezDir, { recursive: true });
  fs.writeFileSync(
    path.join(beezDir, 'udemy-courses.json'),
    JSON.stringify(
      {
        version: 1,
        courses: {
          [DEMO_COURSE_URL]: {
            url: DEMO_COURSE_URL,
            slug: 'demo-web-course',
            title: 'Demo Web Course',
            headline: 'Build a small site step by step with real pages.',
            outcomes: ['Structure pages with HTML', 'Style pages with CSS'],
            sections: [
              {
                id: 'sec-1',
                title: 'HTML Foundations',
                description: 'Learn how a page is structured with elements and attributes.',
                lectures: [
                  {
                    title: 'How HTML tags work',
                    summary: 'Tags mark up headings, paragraphs, and lists.',
                  },
                  {
                    title: 'Links and images',
                    summary: 'Connect pages with anchors and embed images with alt text.',
                  },
                ],
              },
              {
                id: 'sec-2',
                title: 'CSS Basics',
                description: null,
                lectures: [
                  {
                    title: 'Selectors and rules',
                    summary: 'Target elements and change their colour and spacing.',
                  },
                  {
                    title: 'The box model',
                    summary: 'Padding, borders, and margins sit around every element.',
                  },
                ],
              },
            ],
            progress: {},
            fetchedAt: '2026-12-15T10:00:00.000Z',
            updatedAt: '2026-12-15T10:00:00.000Z',
          },
        },
      },
      null,
      2,
    ),
  );
}

async function openLessonFromLibrary(page: Page, workspaceId: string, title: RegExp): Promise<void> {
  await openWorkspaceRoute(page, workspaceId, 'lessons');
  await expect(page.getByRole('heading', { level: 1, name: 'Lessons' })).toBeVisible();
  await page
    .getByRole('link', { name: title })
    .or(page.getByRole('button', { name: title }))
    .first()
    .click();
}

test('lesson library order, sandboxed reader, in-app links, blocked link, missing lesson, grounded Q&A [S03_008, S03_011, S03_012, S03_013, S03_014, S03_015, S03_016]', async ({ page }) => {
  const ws = await importFixture('previous-day');

  await test.step('lesson library lists all 10 lessons in ascending order with titles [S03_008]', async () => {
    const lessons = await listLessons(ws.id);
    expect(lessons.map((l) => l.id)).toEqual(['0001', '0002', '0003', '0004', '0005', '0006', '0007', '0008', '0009', '0010']);
    expect(lessons.map((l) => l.title)).toEqual(LESSON_TITLES);

    await openWorkspaceRoute(page, ws.id, 'lessons');
    await expect(page.getByRole('heading', { level: 1, name: 'Lessons' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Generate a new lesson' })).toBeVisible();
    // Wait for the asynchronously fetched list to render before reading body text.
    await expect(page.getByRole('link', { name: /0001 Path to Production/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /0010 Docker Compose Fundamentals/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /^\d{4} / })).toHaveCount(LESSON_TITLES.length);
    const text = await bodyText(page);
    const positions = LESSON_TITLES.map((t) => text.indexOf(t));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    // Numbers are shown too.
    for (const id of ['0001', '0005', '0010']) {
      expect(text).toContain(id);
    }
  });

  await test.step('reader renders lesson 0010 inside a sandboxed iframe without allow-same-origin [S03_011]', async () => {
    await page.getByRole('link', { name: /Docker Compose Fundamentals/ }).or(page.getByRole('button', { name: /Docker Compose Fundamentals/ })).first().click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/0010/?$`));
    const iframe = page.locator('iframe');
    await expect(iframe).toBeVisible();
    const sandbox = await iframe.getAttribute('sandbox');
    expect(sandbox).toBe('allow-scripts allow-modals');
    expect(sandbox).not.toContain('allow-same-origin');
    await expect(iframe).toHaveAttribute('srcdoc', /.+/);
    const frame = page.frameLocator('iframe');
    await expect(frame.getByRole('heading', { name: 'Docker Compose Fundamentals' })).toBeVisible();
  });

  await test.step('untrusted lesson script cannot touch the app origin [S03_012]', async () => {
    // The raw fixture script attempted parent DOM access and an API fetch; it must be stripped and isolated.
    await expect.poll(async () => page.evaluate(() => (window as any).__beezPwned)).toBeUndefined();
    await expect.poll(async () => page.evaluate(() => document.title)).not.toBe('pwned');
    const lesson = await getLesson(ws.id, '0010');
    expect(lesson.sanitizedHtml).not.toContain('__beezPwned');
    expect(lesson.sanitizedHtml).toContain('Content-Security-Policy');
    expect(lesson.sanitizedHtml).not.toContain('allow-same-origin');
  });

  await test.step('relative sibling lesson link navigates in-app [S03_013]', async () => {
    const frame = page.frameLocator('iframe');
    await clickLessonLink(frame.getByRole('link', { name: /Containers and Docker Fundamentals/ }), page);
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/0009/?$`));
    await expect(page.frameLocator('iframe').getByRole('heading', { name: 'Containers and Docker Fundamentals' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Containers and Docker Fundamentals/ }).first()).toBeVisible();
  });

  await test.step('relative reference link opens glossary in-app [S03_013]', async () => {
    const frame = page.frameLocator('iframe');
    await clickLessonLink(frame.getByRole('link', { name: 'Glossary', exact: true }), page);
    await expect.poll(async () => page.url()).toContain(`/w/${ws.id}/`);
    await expect(page.getByText(/Compose network|Glossary/).first()).toBeVisible();
    expect(page.url()).toMatch(/glossary/i);
  });

  await test.step('unsafe relative link is blocked with inline warning [S03_014]', async () => {
    await openWorkspaceRoute(page, ws.id, 'lessons/0010');
    const frame = page.frameLocator('iframe');
    await expect(frame.getByRole('heading', { name: 'Docker Compose Fundamentals' })).toBeVisible();
    await clickLessonLink(frame.getByRole('link', { name: /Blocked escape link/ }), page);
    await expect(
      page.getByText('Link blocked. Only sibling lessons, workspace references, and HTTPS links can open here.'),
    ).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/0010/?$`));
  });

  await test.step('Ask teacher Q&A returns a grounded answer, persists the thread under .beez/qa, and leaves lesson files untouched [S03_016]', async () => {
    const sourceLessonPath = path.join(
      workspaceFixturePath('previous-day'),
      'lessons',
      '0010-docker-compose-fundamentals.html',
    );
    const managedLessonPath = path.join(
      managedWorkspaceDir(ws.id),
      'lessons',
      '0010-docker-compose-fundamentals.html',
    );
    const sourceBefore = fs.readFileSync(sourceLessonPath, 'utf8');
    const managedBefore = fs.readFileSync(managedLessonPath, 'utf8');

    await page.getByRole('button', { name: 'Ask teacher', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Ask teacher' })).toBeVisible();
    await page.getByLabel('Your question').fill('When should I use named volumes vs bind mounts?');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.getByText(/named volumes/).first()).toBeVisible();
    await expect(page.getByText('Cited sources').first()).toBeVisible();
    const text = await bodyText(page);
    expect(text).toContain('lessons/0010-docker-compose-fundamentals.html');
    expect(text).toContain('MISSION.md');
    expect(text).toContain('learning-records/0002-containers-registries-and-compose.md');
    const qaRequests = readStubRequests().filter((r) => r.task === 'answerLessonQuestion');
    expect(qaRequests.length).toBeGreaterThanOrEqual(1);

    const qaPath = path.join(managedWorkspaceDir(ws.id), '.beez', 'qa', '0010.json');
    await expect.poll(() => fs.existsSync(qaPath)).toBe(true);
    const thread = JSON.parse(fs.readFileSync(qaPath, 'utf8'));
    expect(thread.lessonId).toBe('0010');
    expect(thread.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          role: 'user',
          text: 'When should I use named volumes vs bind mounts?',
        }),
        expect.objectContaining({
          role: 'assistant',
          text: expect.stringContaining('named volumes'),
        }),
      ]),
    );
    expect(fs.readFileSync(sourceLessonPath, 'utf8')).toBe(sourceBefore);
    expect(fs.readFileSync(managedLessonPath, 'utf8')).toBe(managedBefore);

    await page.reload();
    await expect(
      page.frameLocator('iframe').getByRole('heading', { name: 'Docker Compose Fundamentals' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Ask teacher', exact: true }).click();
    await expect(
      page.getByText('When should I use named volumes vs bind mounts?').first(),
    ).toBeVisible();
    await expect(page.getByText(/named volumes/).first()).toBeVisible();
  });

  await test.step('missing lesson id shows not-found panel with back link [S03_015]', async () => {
    await openWorkspaceRoute(page, ws.id, 'lessons/0099');
    await expect(
      page.getByText('Lesson 0099 was not found in this workspace. Return to Lessons to pick another file.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to Lessons', exact: true }).or(page.getByRole('button', { name: 'Back to Lessons', exact: true })).first()).toBeVisible();
  });
});

test('AI offline disables lesson generation and Q&A while lessons stay readable [S03_017, S03_023]', async ({ page }) => {
  const ws = await importFixture('previous-day');
  setAiOffline(true);
  await openWorkspaceRoute(page, ws.id, 'lessons');

  await test.step('offline note is shown and Generate lesson is disabled while lessons stay listed [S03_023]', async () => {
    await expect(
      page.getByText(
        'AI is offline. Start Ollama or check Settings to generate lessons. Existing lessons remain readable.',
      ),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Generate lesson', exact: true })).toBeDisabled();
    await expect(page.getByText(/Docker Compose Fundamentals/).first()).toBeVisible();
  });

  await test.step('reader and Q&A drawer degrade cleanly [S03_017]', async () => {
    await page.getByRole('link', { name: /Docker Compose Fundamentals/ }).or(page.getByRole('button', { name: /Docker Compose Fundamentals/ })).first().click();
    await expect(page.frameLocator('iframe').getByRole('heading', { name: 'Docker Compose Fundamentals' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Print or export lesson as PDF', exact: true })).toBeEnabled();

    await page.getByRole('button', { name: 'Ask teacher', exact: true }).click();
    await expect(
      page.getByText(
        'AI is offline. Start Ollama or check Settings to ask follow-up questions. You can keep reading and printing this lesson.',
      ),
    ).toBeVisible();
    const askButton = page.getByRole('button', { name: 'Ask', exact: true });
    if (await askButton.count()) {
      await expect(askButton).toBeDisabled();
    }
    await expect(page.getByRole('heading', { name: 'Ask teacher' })).toBeVisible();
  });
});

test('lesson generator validates a public Udemy course link before generating', async ({ page }) => {
  const ws = await importFixture('previous-day');
  await openWorkspaceRoute(page, ws.id, 'lessons');
  await expect(page.getByRole('link', { name: /0010 Docker Compose Fundamentals/ })).toBeVisible();

  const courseField = page.getByLabel('Udemy course link (optional)');
  await expect(courseField).toHaveAttribute('placeholder', 'https://www.udemy.com/course/...');
  await courseField.fill('https://example.com/course/not-udemy');
  await page.getByRole('button', { name: 'Generate lesson', exact: true }).click();

  await expect(
    page.getByText('Enter a public Udemy course link like https://www.udemy.com/course/your-course/.'),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/?$`));
  expect((await listLessons(ws.id)).map((l) => l.id)).toHaveLength(10);
});

test('generates every unfinished subsection of a saved public Udemy outline and shows completion', async ({ page }) => {
  const ws = await importFixture('previous-day');
  writeSavedDemoCourse(ws.id);
  await openWorkspaceRoute(page, ws.id, 'lessons');
  await expect(page.getByRole('link', { name: /0010 Docker Compose Fundamentals/ })).toBeVisible();

  await page.getByLabel('Topic focus (optional)').fill('Use a restaurant menu example');
  await page.getByLabel('Udemy course link (optional)').fill(`${DEMO_COURSE_URL}?utm_source=e2e`);
  const genBefore = countStubRequests((r) => r.task === 'generateLesson');
  await page.getByRole('button', { name: 'Generate whole course', exact: true }).click();

  await expect(page.getByRole('heading', { level: 2, name: 'Demo Web Course' })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Whole-course progress' })).toBeVisible();
  await expect(
    page.getByText('All 4 lessons in this course are generated.'),
  ).toBeVisible({ timeout: 30_000 });
  const udemyLessons = [
    ['0011', 'How HTML tags work'],
    ['0012', 'Links and images'],
    ['0013', 'Selectors and rules'],
    ['0014', 'The box model'],
  ] as const;
  for (const [id, title] of udemyLessons) {
    await expect(page.getByRole('link', { name: `${id} ${title}`, exact: true })).toBeVisible();
  }
  await expect(page.getByRole('heading', { level: 3, name: 'HTML Foundations' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'CSS Basics' })).toBeVisible();
  for (const [id, title] of udemyLessons) {
    await expect(page.getByRole('link', { name: `${id} ${title}`, exact: true })).toContainText(title);
  }
  await expect(page.getByText('Udemy subsection 1.1', { exact: true })).toBeVisible();
  await expect(page.getByText('Udemy subsection 1.2', { exact: true })).toBeVisible();
  await expect(page.getByText('Udemy subsection 2.1', { exact: true })).toBeVisible();
  await expect(page.getByText('Udemy subsection 2.2', { exact: true })).toBeVisible();
  const firstSubBox = await page.getByRole('link', { name: '0011 How HTML tags work', exact: true }).boundingBox();
  const secondSubBox = await page.getByRole('link', { name: '0012 Links and images', exact: true }).boundingBox();
  expect(firstSubBox).not.toBeNull();
  expect(secondSubBox).not.toBeNull();
  expect(secondSubBox!.y).toBeGreaterThan(firstSubBox!.y);
  expect(Math.abs(secondSubBox!.x - firstSubBox!.x)).toBeLessThan(2);

  const lessonIds = (await listLessons(ws.id)).map((lesson) => lesson.id);
  expect(lessonIds).toEqual(expect.arrayContaining(['0011', '0012', '0013', '0014']));
  const state = JSON.parse(
    fs.readFileSync(
      path.join(managedWorkspaceDir(ws.id), '.beez', 'udemy-courses.json'),
      'utf8',
    ),
  );
  const progress = state.courses[DEMO_COURSE_URL].progress;
  expect(progress['sec-1::subsection-1'].lessonId).toBe('0011');
  expect(progress['sec-1::subsection-2'].lessonId).toBe('0012');
  expect(progress['sec-2::subsection-1'].lessonId).toBe('0013');
  expect(progress['sec-2::subsection-2'].lessonId).toBe('0014');

  const plans = readStubRequests()
    .filter((request) => request.task === 'generateLesson')
    .slice(genBefore);
  expect(plans).toHaveLength(4);
  const userTexts = plans.map((request) => request.userText ?? '');
  const focuses = [
    ['1', 'How HTML tags work', 'Section 1 of 2: HTML Foundations'],
    ['2', 'Links and images', 'Section 1 of 2: HTML Foundations'],
    ['3', 'Selectors and rules', 'Section 2 of 2: CSS Basics'],
    ['4', 'The box model', 'Section 2 of 2: CSS Basics'],
  ];
  focuses.forEach(([number, title, parent], index) => {
    expect(userTexts[index]).toContain(`Lesson focus: subsection ${number} of 4`);
    expect(userTexts[index]).toContain(title);
    expect(userTexts[index]).toContain(parent);
  });
  expect(userTexts.every((text) => text.includes('Use a restaurant menu example'))).toBe(true);
});

test('whole-course run pauses on a failed lesson and retries from the lesson library', async ({ page }) => {
  const ws = await importFixture('previous-day');
  writeSavedDemoCourse(ws.id);
  setForce({ generateLesson: '503' });
  await openWorkspaceRoute(page, ws.id, 'lessons');
  await expect(page.getByRole('link', { name: /0010 Docker Compose Fundamentals/ })).toBeVisible();

  await page.getByLabel('Udemy course link (optional)').fill(DEMO_COURSE_URL);
  await page.getByRole('button', { name: 'Generate whole course', exact: true }).click();

  await expect(page.getByText('Paused', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Paused at lesson 1 of 4: How HTML tags work')).toBeVisible();
  await expect(
    page.getByText('Ollama could not complete the request (HTTP 503): forced 503 for generateLesson'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry lesson', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue to next lesson', exact: true })).toBeVisible();
  expect((await listLessons(ws.id)).map((lesson) => lesson.id)).not.toContain('0011');

  setForce(null);
  await page.getByRole('button', { name: 'Retry lesson', exact: true }).click();
  await expect(
    page.getByText('All 4 lessons in this course are generated.'),
  ).toBeVisible({ timeout: 30_000 });
  expect((await listLessons(ws.id)).map((lesson) => lesson.id)).toEqual(
    expect.arrayContaining(['0011', '0012', '0013', '0014']),
  );
});

test('new workspace shows lesson library empty state with Generate first lesson [S03_010]', async ({ page }) => {
  const name = `Empty Lessons ${Date.now()}`;
  const ws = await createWorkspaceOk({ name, why: 'Check the empty lesson library state.' });
  await openWorkspaceRoute(page, ws.id, 'lessons');
  await expect(page.getByText('No lessons in this workspace yet')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Generate first lesson', exact: true }).or(page.getByRole('link', { name: 'Generate first lesson', exact: true })).first(),
  ).toBeVisible();
});

test('delete lesson removes the file and card after confirmation, from the library and from the reader', async ({ page }) => {
  const ws = await importFixture('previous-day');

  await test.step('cancelling keeps the lesson in the library', async () => {
    await openWorkspaceRoute(page, ws.id, 'lessons');
    await expect(page.getByRole('link', { name: /0010 Docker Compose Fundamentals/ })).toBeVisible();
    await page.getByRole('button', { name: 'Delete lesson 0010: Docker Compose Fundamentals' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Delete lesson?' });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText(
        "This permanently deletes lessons/0010-docker-compose-fundamentals.html from this workspace's managed folder. It cannot be undone.",
      ),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('link', { name: /0010 Docker Compose Fundamentals/ })).toBeVisible();
    expect((await listLessons(ws.id)).map((l) => l.id)).toContain('0010');
  });

  await test.step('deleting from the library removes the card and file', async () => {
    await page.getByRole('button', { name: 'Delete lesson 0010: Docker Compose Fundamentals' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Delete lesson?' });
    const deleted = page.waitForResponse(
      (res) => res.request().method() === 'DELETE' && res.url().endsWith('/lessons/0010'),
    );
    await dialog.getByRole('button', { name: 'Delete lesson' }).click();
    expect((await deleted).status()).toBe(200);
    await expect(page.getByText('Deleted lessons/0010-docker-compose-fundamentals.html.').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /0010 Docker Compose Fundamentals/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^\d{4} / })).toHaveCount(9);
    expect((await listLessons(ws.id)).map((l) => l.id)).not.toContain('0010');
    expect(
      fs.existsSync(path.join(managedWorkspaceDir(ws.id), 'lessons', '0010-docker-compose-fundamentals.html')),
    ).toBe(false);
  });

  await test.step('deleting from the reader returns to the library', async () => {
    await openWorkspaceRoute(page, ws.id, 'lessons/0009');
    await expect(
      page.getByRole('heading', { level: 1, name: '0009 · Containers and Docker Fundamentals' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Delete lesson', exact: true }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Delete lesson?' });
    await dialog.getByRole('button', { name: 'Delete lesson' }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/?$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Lessons' })).toBeVisible();
    await expect(page.getByText('Deleted lessons/0009-containers-and-docker-fundamentals.html.').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /^\d{4} / })).toHaveCount(8);
    expect((await listLessons(ws.id)).map((l) => l.id)).not.toContain('0009');
    expect(
      fs.existsSync(path.join(managedWorkspaceDir(ws.id), 'lessons', '0009-containers-and-docker-fundamentals.html')),
    ).toBe(false);
  });
});

test('generate lesson from ZPD, take lesson check, write learning record 0003 and append under existing today session log [S03_001, S03_002, S03_005, S03_006, S03_019, S03_021]', async ({ page }) => {
  const dates = readDates();
  const ws = await importFixture('same-day');
  const notesBefore = (await getFileContent(ws.id, 'NOTES.md')).content as string;
  expect(notesBefore).toContain(`### ${dates.today}`);
  expect(notesBefore).not.toContain('learning-records/0003');

  await test.step('generate with blank topic focus (auto ZPD) navigates to 0011 reader with toast', async () => {
    await openWorkspaceRoute(page, ws.id, 'lessons');
    const genBefore = countStubRequests((r) => r.task === 'generateLesson');
    await page.getByRole('button', { name: 'Generate lesson', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/0011/?$`), { timeout: 20_000 });
    await expect(page.getByText('Saved lessons/0011-github-actions-ci.html.').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /GitHub Actions CI/ }).first()).toBeVisible();
    await expect(page.frameLocator('iframe').getByText(/Which step would you move into a reusable workflow first/)).toBeVisible();
    const frame = page.frameLocator('iframe');
    const darkArt = frame.locator('.lesson-art .lesson-art-dark');
    const lightArt = frame.locator('.lesson-art .lesson-art-light');
    await expect(darkArt).toBeVisible();
    await expect(lightArt).toBeHidden();
    await expect(darkArt).toHaveAttribute('width', '1200');
    await expect(darkArt).toHaveAttribute('height', '720');
    expect(await darkArt.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(await lightArt.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(await darkArt.getAttribute('src')).not.toBe(await lightArt.getAttribute('src'));
    await expect(frame.locator('.lesson-art figcaption')).toContainText(
      'A push starts the workflow on a fresh runner',
    );
    await page.getByRole('button', { name: 'Switch to light theme' }).first().click();
    await expect(lightArt).toBeVisible();
    await expect(darkArt).toBeHidden();
    await page.getByRole('button', { name: 'Switch to dark theme' }).first().click();
    await expect(darkArt).toBeVisible();
    await expect(lightArt).toBeHidden();
    expect(countStubRequests((r) => r.task === 'generateLesson')).toBe(genBefore + 1);

    const requests = readStubRequests().filter((r) => r.task === 'generateLesson');
    const last = requests[requests.length - 1];
    const combined = `${last?.systemText ?? ''}\n${last?.userText ?? ''}`;
    expect(combined).toContain('Transition from Frontend Engineer'); // MISSION.md content
    expect(combined).toContain('GitHub Actions Docs'); // RESOURCES.md content
    expect(combined).toMatch(/Containers, registries|LR-0002|0002-containers/); // learning records content
  });

  await test.step('generated file has printable CSS, primary source, related link, follow-up reminder [S03_021]', async () => {
    const lessons = await listLessons(ws.id);
    expect(lessons.map((l) => l.id)).toContain('0011');
    const generated = lessons.find((l) => l.id === '0011');
    expect(generated.slug).toBe('github-actions-ci');
    expect(generated.filename).toBe('0011-github-actions-ci.html');
    expect(generated.title).toMatch(/GitHub Actions CI/);

    const rawPath = path.join(managedWorkspaceDir(ws.id), 'lessons', '0011-github-actions-ci.html');
    expect(fs.existsSync(rawPath)).toBe(true);
    const raw = fs.readFileSync(rawPath, 'utf8');
    expect(raw).toContain('@media print');
    expect(raw).toContain('GitHub Actions Docs');
    expect(raw).toContain('https://docs.github.com/actions');
    expect(raw).toMatch(/Which step would you move into a reusable workflow first/);
    expect(raw).toContain('0008-cicd-tools-and-jenkins.html');
    expect(raw).toContain('Follow-up');
  });

  await test.step('Quiz this lesson creates a lesson check quiz; nail 2 of 3 and miss 1', async () => {
    await page.getByRole('button', { name: 'Quiz this lesson', exact: true }).click();
    await expect(page).toHaveURL(/\/w\/[^/]+\/quiz\/qz_[^/]+/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Lesson check' })).toBeVisible();
    await expect(page.getByText(/Question 1 of 3/)).toBeVisible();

    // Q1 nailed
    await expect(page.getByText(/What is the job of the `on` key/)).toBeVisible();
    await page.getByLabel('Your answer', { exact: true }).fill('The on key defines the trigger event that starts the workflow.');
    await page.getByRole('button', { name: 'Submit answer', exact: true }).click();
    await expect(page.getByText(/Nailed\./).first()).toBeVisible();
    await page.getByRole('button', { name: 'Next question', exact: true }).click();

    // Q2 missed
    await expect(page.getByText(/Question 2 of 3/)).toBeVisible();
    await expect(page.getByText(/What does a runner do/)).toBeVisible();
    await page.getByLabel('Your answer', { exact: true }).fill('not sure');
    await page.getByRole('button', { name: 'Submit answer', exact: true }).click();
    await expect(page.getByText(`Missed/Shaky. Reset to 1d (due ${dates.tomorrow}).`).first()).toBeVisible();
    await expect(page.getByText(/RE-EXPLANATION/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Next question', exact: true }).click();

    // Q3 nailed
    await expect(page.getByText(/Question 3 of 3/)).toBeVisible();
    await expect(page.getByText(/Why store pipeline secrets/)).toBeVisible();
    await page.getByLabel('Your answer', { exact: true }).fill('So secrets are not committed to plain YAML in source control.');
    await page.getByRole('button', { name: 'Submit answer', exact: true }).click();
    await expect(page.getByText(/Nailed\./).first()).toBeVisible();
    await page.getByRole('button', { name: 'Finish quiz', exact: true }).click();
  });

  await test.step('completion summary lists learning-record 0003 and NOTES.md; score is 2 nailed / 1 missed', async () => {
    await expect(page.getByRole('heading', { name: 'Quiz complete' })).toBeVisible();
    const text = await bodyText(page);
    expect(text).toContain('learning-records/0003-github-actions-ci.md');
    expect(text).toContain('NOTES.md');
    expect(text).toContain('REVIEW.md');
    const summary = await page.locator('section[aria-labelledby="quiz-summary-heading"]').innerText();
    expect(summary).toMatch(/Nailed\s+2/);
    expect(summary).toMatch(/Missed\/Shaky\s+1/);
    expect(summary).toMatch(/Total\s+3/);
  });

  await test.step('learning record 0003 exists; lesson 0011 is quizzed; missed concept queued in REVIEW.md', async () => {
    const lr = await getFileContent(ws.id, 'learning-records/0003-github-actions-ci.md');
    expect(lr.content).toContain('GitHub Actions CI');
    const lessons = await listLessons(ws.id);
    expect(lessons.find((l) => l.id === '0011').status).toBe('quizzed');

    const reviews = await getReviews(ws.id);
    const dueTomorrow = reviews.active.find((i: any) => i.nextReview === dates.tomorrow && i.stage === '1d' && i.misses === 1);
    expect(dueTomorrow).toBeTruthy();
  });

  await test.step('NOTES.md reuses the existing today heading and appends new bullets without touching earlier entries [S03_006, S03_005]', async () => {
    const notesAfter = (await getFileContent(ws.id, 'NOTES.md')).content as string;
    const headingMatches = notesAfter.match(new RegExp(`^### ${dates.today}\\b`, 'gm')) ?? [];
    expect(headingMatches).toHaveLength(1);
    expect(notesAfter.length).toBeGreaterThan(notesBefore.length);
    expect(notesAfter).toContain('- Docker Compose networking: services on the same default network');
    // The existing older session entry is preserved and no stale yesterday heading is invented.
    expect(notesAfter).toContain(`### ${dates.tenDaysAgo}`);
    expect(notesAfter).not.toContain(`### ${dates.yesterday}`);
    expect(notesAfter).toMatch(/GitHub Actions CI|0011-github-actions-ci|Lesson check/i);
    // Content above the session log stays intact.
    const aboveLog = notesBefore.slice(0, notesBefore.indexOf('## Session log'));
    expect(notesAfter.startsWith(aboveLog)).toBe(true);
  });
});

test('generate lesson with explicit topic focus sends the focus and saves 0011 [S03_018]', async ({ page }) => {
  const ws = await importFixture('previous-day');
  await openWorkspaceRoute(page, ws.id, 'lessons');
  await page.getByLabel('Topic focus (optional)').fill('GitHub Actions CI');
  const genBefore = countStubRequests((r) => r.task === 'generateLesson');
  await page.getByRole('button', { name: 'Generate lesson', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/0011/?$`), { timeout: 20_000 });
  await expect(page.getByText('Saved lessons/0011-github-actions-ci.html.').first()).toBeVisible();

  const requests = readStubRequests().filter((r) => r.task === 'generateLesson');
  expect(requests.length).toBe(genBefore + 1);
  const last = requests[requests.length - 1];
  expect(`${last?.systemText ?? ''}\n${last?.userText ?? ''}`).toContain('GitHub Actions CI');
  const lessons = await listLessons(ws.id);
  expect(lessons.map((l) => l.path)).toContain('lessons/0011-github-actions-ci.html');
  expect(fs.existsSync(path.join(managedWorkspaceDir(ws.id), 'lessons', '0011-github-actions-ci.html'))).toBe(true);
});

test('generation failure shows error panel, retries once, leaves no partial lesson file, and Try again recovers [S03_022]', async ({ page }) => {
  const ws = await importFixture('previous-day');
  setForce({ generateLesson: 'invalid' });
  await openWorkspaceRoute(page, ws.id, 'lessons');
  await page.getByLabel('Topic focus (optional)').fill('GitHub Actions CI');

  await test.step('invalid AI output surfaces the generation error panel', async () => {
    const genBefore = countStubRequests((r) => r.task === 'generateLesson');
    await page.getByRole('button', { name: 'Generate lesson', exact: true }).click();
    await expect(
      page.getByText(
        'Lesson generation failed. No partial file was written. Check your AI provider and try again.',
      ),
    ).toBeVisible({ timeout: 20_000 });
    // Initial attempt plus exactly one JSON-repair retry.
    expect(countStubRequests((r) => r.task === 'generateLesson')).toBe(genBefore + 2);
  });

  await test.step('no partial or temp lesson file exists and API count is unchanged', async () => {
    const lessons = await listLessons(ws.id);
    expect(lessons).toHaveLength(10);
    expect(lessons.some((l) => l.id === '0011')).toBe(false);
    const lessonsDir = path.join(managedWorkspaceDir(ws.id), 'lessons');
    const files = fs.readdirSync(lessonsDir);
    expect(files).toHaveLength(10);
    expect(files.filter((f) => f.includes('0011') || f.includes('tmp'))).toEqual([]);
  });

  await test.step('clearing the fault and clicking Try again succeeds', async () => {
    setForce(null);
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/0011/?$`), { timeout: 20_000 });
    await expect(page.getByText('Saved lessons/0011-github-actions-ci.html.').first()).toBeVisible();
    expect(fs.existsSync(path.join(managedWorkspaceDir(ws.id), 'lessons', '0011-github-actions-ci.html'))).toBe(true);
  });
});
