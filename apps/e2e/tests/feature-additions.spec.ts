import { expect, test, type Page } from '@playwright/test';
import {
  apiOk,
  createQuiz,
  getDashboard,
  getFileContent,
  getLesson,
  getReviews,
  getToday,
  importFixture,
  listLessons,
} from '../support/api';
import { openWorkspaceRoute } from '../support/app';
import {
  managedWorkspaceDir,
  readDates,
  readStubRequests,
  setAiOffline,
  setForce,
} from '../support/paths';
import fs from 'node:fs';
import path from 'node:path';

test.afterEach(async () => {
  setAiOffline(false);
  setForce(null);
});

async function chooseOption(page: Page, label: string, option: string): Promise<void> {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

function visibleLessonLinks(page: Page) {
  return page.getByRole('link', { name: /^\d{4} / });
}

async function selectParagraphInFrame(page: Page): Promise<string> {
  const frame = page.frameLocator('iframe');
  const paragraph = frame.locator('article p, main p, p').filter({ hasText: /\S/ }).first();
  const text = await paragraph.evaluate((element) => {
    const paragraphText = (element.textContent ?? '').replace(/\s+/g, ' ').trim();
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    return paragraphText;
  });
  expect(text.length).toBeGreaterThan(10);
  return text;
}

test('lesson library filters, time budget, offline search palette, and Today next-up lesson', async ({ page }) => {
  const ws = await importFixture('previous-day');
  const lessons = await listLessons(ws.id);
  expect(lessons).toHaveLength(10);
  const unquizzed = lessons.filter((lesson) => lesson.status !== 'quizzed');
  const unquizzedMinutes = unquizzed.reduce((total, lesson) => total + lesson.estimatedMinutes, 0);

  await test.step('library shows unquizzed time remaining and filters by keyword, status, topic, budget, and sort', async () => {
    await openWorkspaceRoute(page, ws.id, 'lessons');
    await expect(page.getByRole('heading', { level: 1, name: 'Lessons' })).toBeVisible();
    await expect(page.getByRole('link', { name: /0010 Docker Compose Fundamentals/ })).toBeVisible();
    await expect(page.getByText(`Unquizzed time remaining: ${unquizzedMinutes} min`)).toBeVisible();
    await expect(page.getByText(`${unquizzed.length} lessons left to quiz`)).toBeVisible();
    await expect(page.getByText('Showing 10 of 10 lessons')).toBeVisible();
    await expect(visibleLessonLinks(page)).toHaveCount(10);

    const keywordInput = page.getByLabel('Filter by keyword');
    await keywordInput.fill('ansible');
    await expect(page.getByText('Showing 1 of 10 lessons')).toBeVisible();
    await expect(page.getByRole('link', { name: /0006 Ansible for DevOps/ })).toBeVisible();
    await expect(visibleLessonLinks(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
    await expect(page.getByText('Showing 10 of 10 lessons')).toBeVisible();

    await chooseOption(page, 'Status', 'Quizzed');
    await expect(page.getByRole('heading', { name: 'No lessons match these filters' })).toBeVisible();
    await expect(visibleLessonLinks(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
    await expect(visibleLessonLinks(page)).toHaveCount(10);

    const topicCounts = new Map<string, number>();
    for (const lesson of lessons) {
      if (lesson.topicTag) topicCounts.set(lesson.topicTag, (topicCounts.get(lesson.topicTag) ?? 0) + 1);
    }
    const narrowTopic = [...topicCounts.entries()].find(([, count]) => count > 0 && count < lessons.length)?.[0];
    if (narrowTopic) {
      const expectedIds = lessons
        .filter((lesson) => lesson.topicTag === narrowTopic)
        .map((lesson) => lesson.numberPadded)
        .sort();
      await chooseOption(page, 'Topic', narrowTopic);
      await expect(page.getByText(`Showing ${expectedIds.length} of 10 lessons`)).toBeVisible();
      await expect(visibleLessonLinks(page)).toHaveCount(expectedIds.length);
      for (const id of expectedIds) {
        await expect(page.getByRole('link', { name: new RegExp(`^${id} `) })).toBeVisible();
      }
      await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
    }

    const budgetCounts = [15, 30, 60].map((minutes) => ({
      minutes,
      count: lessons.filter((lesson) => lesson.estimatedMinutes <= minutes).length,
    }));
    const narrowBudget = budgetCounts.find((entry) => entry.count > 0 && entry.count < lessons.length) ?? budgetCounts[0]!;
    const budgetIds = lessons
      .filter((lesson) => lesson.estimatedMinutes <= narrowBudget.minutes)
      .map((lesson) => lesson.numberPadded)
      .sort();
    await chooseOption(page, 'Time budget', `Up to ${narrowBudget.minutes} min`);
    await expect(page.getByText(`Showing ${budgetIds.length} of 10 lessons`)).toBeVisible();
    await expect(visibleLessonLinks(page)).toHaveCount(budgetIds.length);
    for (const id of budgetIds) {
      await expect(page.getByRole('link', { name: new RegExp(`^${id} `) })).toBeVisible();
    }

    await chooseOption(page, 'Sort by', 'Longest first');
    const longestIds = lessons
      .filter((lesson) => lesson.estimatedMinutes <= narrowBudget.minutes)
      .sort((a, b) => b.estimatedMinutes - a.estimatedMinutes || a.number - b.number)
      .map((lesson) => lesson.numberPadded);
    await expect(visibleLessonLinks(page)).toHaveCount(longestIds.length);
    for (let index = 0; index < longestIds.length; index += 1) {
      await expect(visibleLessonLinks(page).nth(index)).toHaveAttribute(
        'aria-label',
        new RegExp(`^${longestIds[index]} `),
      );
    }
    await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
    await expect(page.getByText('Showing 10 of 10 lessons')).toBeVisible();
  });

  await test.step('Cmd/Ctrl+K opens offline workspace search over lesson prose and workspace files', async () => {
    const qaBefore = readStubRequests().filter((request) => request.task === 'answerLessonQuestion').length;
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog', { name: 'Search workspace' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/No AI needed/)).toBeVisible();
    const input = dialog.getByLabel('Search lessons, notes, and references');
    await input.fill('named volumes');
    const lessonResult = dialog.getByRole('link', { name: /Docker Compose Fundamentals/ });
    await expect(lessonResult).toBeVisible();
    await expect(lessonResult).toHaveAttribute('href', `/w/${ws.id}/lessons/0010`);
    await expect(lessonResult.locator('mark').first()).toBeVisible();

    await input.fill('Transition from Frontend Engineer');
    const missionResult = dialog.getByRole('link', { name: /MISSION\.md/ }).first();
    await expect(missionResult).toBeVisible();
    await expect(missionResult).toHaveAttribute('href', `/w/${ws.id}/files?path=MISSION.md`);

    await input.fill('zzzz-nothing-matches');
    await expect(dialog.getByText('No matches for "zzzz-nothing-matches". Try a different word or phrase.')).toBeVisible();

    await input.fill('named volumes');
    await dialog.getByRole('link', { name: /Docker Compose Fundamentals/ }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/0010/?$`));
    await expect(page.getByRole('heading', { level: 1, name: '0010 · Docker Compose Fundamentals' })).toBeVisible();
    expect(page.getByRole('dialog', { name: 'Search workspace' })).toBeHidden;
    expect(readStubRequests().filter((request) => request.task === 'answerLessonQuestion')).toHaveLength(qaBefore);
  });

  await test.step('Today Stage 3 shows the next unquizzed lesson with a direct link', async () => {
    const unlocked = await importFixture('same-day-clear');
    const today = await getToday(unlocked.id);
    expect(today.stage3.status).toBe('unlocked');
    expect(today.nextLesson).toBeTruthy();
    await openWorkspaceRoute(page, unlocked.id, 'today');
    await expect(page.getByRole('heading', { level: 1, name: "Today's session" })).toBeVisible();
    await expect(page.getByText('Next up', { exact: true })).toBeVisible();
    await expect(
      page.getByText(`${today.nextLesson.numberPadded} · ${today.nextLesson.title}`),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open lesson', exact: true })).toHaveAttribute(
      'href',
      `/w/${unlocked.id}/lessons/${today.nextLesson.id}`,
    );
  });
});

test('selection actions, persisted multi-turn Q&A, review and notes saves, and in-place regeneration', async ({ page }) => {
  const ws = await importFixture('previous-day');
  const managed = managedWorkspaceDir(ws.id);
  const lessonPath = path.join(managed, 'lessons', '0010-docker-compose-fundamentals.html');

  await openWorkspaceRoute(page, ws.id, 'lessons/0010');
  await expect(page.getByRole('heading', { level: 1, name: '0010 · Docker Compose Fundamentals' })).toBeVisible();
  await expect(page.frameLocator('iframe').getByRole('heading', { name: 'Docker Compose Fundamentals' })).toBeVisible();

  await test.step('previous and next lesson links navigate between neighbours and scroll position resumes', async () => {
    await expect(page.getByRole('link', { name: 'Previous lesson: 0009 Containers and Docker Fundamentals' })).toHaveAttribute(
      'href',
      `/w/${ws.id}/lessons/0009`,
    );
    await expect(page.getByRole('link', { name: /^Next lesson:/ })).toHaveCount(0);
    await page.getByRole('link', { name: 'Previous lesson: 0009 Containers and Docker Fundamentals' }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/0009/?$`));
    await expect(page.frameLocator('iframe').getByRole('heading', { name: 'Containers and Docker Fundamentals' })).toBeVisible();
    await page.getByRole('link', { name: 'Next lesson: 0010 Docker Compose Fundamentals' }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/0010/?$`));
    await expect(page.frameLocator('iframe').getByRole('heading', { name: 'Docker Compose Fundamentals' })).toBeVisible();

    const frame = page.frameLocator('iframe');
    await frame.getByRole('heading', { name: 'Docker Compose Fundamentals' }).scrollIntoViewIfNeeded();
    await frame.locator('p').last().scrollIntoViewIfNeeded();
    const scrollKey = `beez.lessonScroll.${ws.id}.0010`;
    await expect.poll(() => page.evaluate((key) => Number(window.localStorage.getItem(key) ?? '0'), scrollKey)).toBeGreaterThan(0);
    const savedY = await page.evaluate((key) => Number(window.localStorage.getItem(key) ?? '0'), scrollKey);
    await page.reload();
    await expect(frame.getByRole('heading', { name: 'Docker Compose Fundamentals' })).toBeVisible();
    await expect.poll(() => frame.locator('body').evaluate(() => window.scrollY)).toBeGreaterThan(Math.max(0, savedY - 80));
  });

  await test.step('selected lesson text can be added to REVIEW.md and asked about in the persistent Q&A thread', async () => {
    const selected = await selectParagraphInFrame(page);
    const selection = page.getByRole('region', { name: 'Selected text' });
    await expect(selection).toBeVisible();
    await expect(selection).toContainText(selected.slice(0, 30));
    await selection.getByRole('button', { name: 'Add to Review', exact: true }).click();
    await expect(page.getByText(/Added review item #\d+ to REVIEW\.md\./).first()).toBeVisible();
    await expect(selection).toBeHidden();
    const reviewAfterSelection = await getReviews(ws.id);
    const selectionItem = reviewAfterSelection.active.find((item: any) => item.prompt.startsWith('Explain this passage:'));
    expect(selectionItem).toBeTruthy();
    expect(selectionItem.sourceRef).toBe('lesson-0010');
    expect(selectionItem.stage).toBe('1d');

    await selectParagraphInFrame(page);
    await expect(selection).toBeVisible();
    await selection.getByRole('button', { name: 'Ask teacher', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Ask teacher' });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText('Asking about selected text')).toBeVisible();
    await expect(drawer.getByText('No questions yet. Ask something about this lesson.')).toBeVisible();
    await drawer.getByLabel('Your question').fill('Why does that matter?');
    await drawer.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(drawer.getByText(/Use named volumes for persistent state/)).toBeVisible();
    await expect(drawer.getByText('Cited sources')).toBeVisible();
    await expect(drawer.getByText('Asking about selected text')).toHaveCount(0);

    const qaPath = path.join(managed, '.beez', 'qa', '0010.json');
    await expect.poll(() => fs.existsSync(qaPath)).toBe(true);
    const thread = JSON.parse(fs.readFileSync(qaPath, 'utf8'));
    expect(thread.messages).toHaveLength(2);
    expect(thread.messages[0]).toMatchObject({ role: 'user', text: 'Why does that matter?' });
    expect(thread.messages[0].selectedExcerpt.length).toBeGreaterThan(10);
    expect(thread.messages[1]).toMatchObject({ role: 'assistant' });
    expect(thread.messages[1].text).toContain('named volumes');

    await drawer.getByRole('button', { name: 'Save to REVIEW.md', exact: true }).click();
    await expect(page.getByText(/Saved to REVIEW\.md as review item #\d+\./).first()).toBeVisible();
    const reviewAfterAnswer = await getReviews(ws.id);
    const answerItem = reviewAfterAnswer.active.find(
      (item: any) => item.prompt === 'Why does that matter?' && item.sourceRef === 'lesson-0010',
    );
    expect(answerItem).toBeTruthy();
    expect(answerItem.correction).toContain('named volumes');

    await drawer.getByRole('button', { name: 'Append to NOTES.md', exact: true }).click();
    await expect(page.getByText('Appended the answer to NOTES.md.').first()).toBeVisible();
    const notes = await getFileContent(ws.id, 'NOTES.md');
    expect(notes.content).toContain('Why does that matter?');
    expect(notes.content).toContain('named volumes');
  });

  await test.step('Q&A thread survives a reload and remains multi-turn', async () => {
    await page.reload();
    await expect(page.frameLocator('iframe').getByRole('heading', { name: 'Docker Compose Fundamentals' })).toBeVisible();
    await page.getByRole('button', { name: 'Ask teacher', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Ask teacher' });
    await expect(drawer.getByText('Why does that matter?')).toBeVisible();
    await expect(drawer.getByText(/Use named volumes for persistent state/)).toBeVisible();
    await drawer.getByLabel('Your question').fill('When would I choose a bind mount instead?');
    await drawer.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(
      drawer.locator('ol').getByText('When would I choose a bind mount instead?', { exact: true }),
    ).toBeVisible();
    await expect(drawer.getByRole('button', { name: 'Save to REVIEW.md', exact: true })).toHaveCount(2);
    const thread = JSON.parse(fs.readFileSync(path.join(managed, '.beez', 'qa', '0010.json'), 'utf8'));
    expect(thread.messages).toHaveLength(4);
    await drawer.getByRole('button', { name: 'Close Ask teacher drawer' }).click();
    await expect(drawer).toBeHidden();
  });

  await test.step('Regenerate lesson rewrites in place with depth and refinement note and clears saved Q&A', async () => {
    const generatedBefore = readStubRequests().filter((request) => request.task === 'generateLesson').length;
    await page.getByRole('button', { name: 'Regenerate lesson', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Regenerate lesson' });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText(
        'Beez overwrites lessons/0010-docker-compose-fundamentals.html in place using the same lesson topic. Saved Q&A for this lesson is cleared.',
      ),
    ).toBeVisible();
    await expect(dialog.getByRole('radio', { name: 'Standard (~10 min)' })).toBeChecked();
    await dialog.getByText('Deep (~20 min)', { exact: true }).click();
    await expect(dialog.getByRole('radio', { name: 'Deep (~20 min)' })).toBeChecked();
    await dialog.getByLabel('Refinement note (optional)').fill('Add more failure examples');
    await dialog.getByRole('button', { name: 'Regenerate lesson', exact: true }).click();

    await expect(page.getByText('Regenerated lessons/0010-github-actions-ci.html.').first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/lessons/0010/?$`));
    expect(fs.existsSync(path.join(managed, 'lessons', '0010-github-actions-ci.html'))).toBe(true);
    expect(fs.existsSync(lessonPath)).toBe(false);
    expect(fs.existsSync(path.join(managed, '.beez', 'qa', '0010.json'))).toBe(false);
    const regenerated = await getLesson(ws.id, '0010');
    expect(regenerated.title).toContain('GitHub Actions CI');
    expect(regenerated.estimatedMinutes).toBeGreaterThan(0);

    const requests = readStubRequests().filter((request) => request.task === 'generateLesson');
    expect(requests.length).toBe(generatedBefore + 1);
    const last = requests[requests.length - 1]!;
    const combined = `${last.systemText ?? ''}\n${last.userText ?? ''}`;
    expect(combined).toContain('Depth target: deep');
    expect(combined).toContain('Add more failure examples');
  });
});

test('editable review tracker and topic drills from ReviewTracker and Progress', async ({ page }) => {
  const dates = readDates();
  const ws = await importFixture('previous-day');
  const reviewBefore = (await getFileContent(ws.id, 'REVIEW.md')).content as string;

  await test.step('add, edit, reset, and retire review items in REVIEW.md', async () => {
    await openWorkspaceRoute(page, ws.id, 'files');
    await expect(page.getByRole('heading', { level: 1, name: 'Workspace files' })).toBeVisible();
    await page.getByRole('tab', { name: 'Review tracker' }).click();
    await expect(page.getByRole('heading', { name: 'Active items' })).toBeVisible();

    await page.getByRole('button', { name: 'Add review item', exact: true }).click();
    let dialog = page.getByRole('dialog', { name: 'Add review item' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Add review item', exact: true }).click();
    await expect(dialog.getByText('Prompt is required.')).toBeVisible();
    await dialog.getByLabel('Prompt', { exact: true }).fill('Why do named volumes persist across container rebuilds?');
    await dialog.getByLabel('Correction / answer detail (optional)').fill('Named volumes live outside the container writable layer.');
    await dialog.getByLabel('Source (optional)').fill('lesson-0010');
    await dialog.getByRole('button', { name: 'Add review item', exact: true }).click();

    await expect(page.getByText('Added review item #19 to REVIEW.md.').first()).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Why do named volumes persist across container rebuilds?')).toBeVisible();
    let reviews = await getReviews(ws.id);
    const created = reviews.active.find((item: any) => item.itemNumber === 19);
    expect(created).toMatchObject({
      prompt: 'Why do named volumes persist across container rebuilds?',
      sourceRef: 'lesson-0010',
      stage: '1d',
      nextReview: dates.tomorrow,
    });

    await page.getByRole('button', { name: 'Edit review item #19', exact: true }).click();
    dialog = page.getByRole('dialog', { name: 'Edit review item' });
    await expect(dialog.getByLabel('Prompt', { exact: true })).toHaveValue(
      'Why do named volumes persist across container rebuilds?',
    );
    await dialog.getByLabel('Prompt', { exact: true }).fill('Why do named volumes outlive containers?');
    await dialog.getByLabel('Correction / answer detail (optional)').fill('Named volumes persist independently of the container lifecycle.');
    await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(page.getByText('Updated review item #19 in REVIEW.md.').first()).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Why do named volumes outlive containers?')).toBeVisible();

    await page.getByRole('button', { name: 'Reset review item #7 to 1d', exact: true }).click();
    await expect(page.getByText('Reset review item #7 to 1d.').first()).toBeVisible();
    await expect.poll(async () => {
      const listed = await getReviews(ws.id);
      return listed.active.find((item: any) => item.itemNumber === 7);
    }).toMatchObject({ stage: '1d', nextReview: dates.tomorrow, isDue: false });

    await page.getByRole('button', { name: 'Retire review item #19', exact: true }).click();
    await expect(page.getByText('Retired review item #19.').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit review item #19', exact: true })).toHaveCount(0);
    reviews = await getReviews(ws.id);
    expect(reviews.active.some((item: any) => item.itemNumber === 19)).toBe(false);
    expect(reviews.retired.some((item: any) => item.itemNumber === 19)).toBe(true);

    const reviewAfter = (await getFileContent(ws.id, 'REVIEW.md')).content as string;
    expect(reviewAfter).toContain('Why do named volumes outlive containers?');
    expect(reviewAfter.startsWith(reviewBefore.slice(0, reviewBefore.indexOf('## Active items')))).toBe(true);
  });

  await test.step('filter review items by keyword and topic, then start a topic drill', async () => {
    const filterInput = page.getByLabel('Filter review items');
    await filterInput.fill('Terraform');
    await expect(page.getByText('What is Terraform state and what problem does it solve?')).toBeVisible();
    await expect(page.getByText('Walk through the RunInstances error chain', { exact: false })).toHaveCount(0);
    await expect(page.getByText('No review items match these filters.').first()).toBeVisible();
    await filterInput.fill('');

    await chooseOption(page, 'Topic', 'Linux & Shell');
    await expect(page.getByRole('button', { name: 'Practice this topic', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Practice this topic', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/quiz/qz_[^/]+$`), { timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Topic drill: Linux & Shell' })).toBeVisible();
    await expect(page.getByText(/Question 1 of 3/)).toBeVisible();
    const requests = readStubRequests().filter((request) => request.task === 'generateTopicDrillQuiz');
    expect(requests.length).toBeGreaterThanOrEqual(1);
    expect(requests[requests.length - 1]?.userText).toContain('Linux & Shell');
  });

  await test.step('Progress mastery cards can start a topic drill for that topic', async () => {
    const dashboard = await getDashboard(ws.id);
    expect(dashboard.topicMastery.length).toBeGreaterThan(0);
    const topic = dashboard.topicMastery[0].topic as string;
    await openWorkspaceRoute(page, ws.id, 'progress');
    await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Mastery by topic' })).toBeVisible();
    await page.getByRole('button', { name: `Practice this topic: ${topic}`, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/quiz/qz_[^/]+$`), { timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 1, name: `Topic drill: ${topic}` })).toBeVisible();
    await expect(page.getByText(/Question 1 of 3/)).toBeVisible();
  });
});

test('topic drill creation via API returns 3 questions and offline practice buttons are disabled', async ({ page }) => {
  const ws = await importFixture('previous-day');
  const created = await createQuiz(ws.id, 'topic_drill');
  expect(created.status).toBe(400);
  const drill = await apiOk('POST', `/workspaces/${ws.id}/quizzes`, {
    json: { type: 'topic_drill', lessonId: null, topicTag: 'Terraform & IaC' },
  });
  expect(drill.resumed).toBe(false);
  expect(drill.quiz.type).toBe('topic_drill');
  expect(drill.quiz.topicTag).toBe('Terraform & IaC');
  expect(drill.quiz.questions).toHaveLength(3);

  setAiOffline(true);
  await openWorkspaceRoute(page, ws.id, 'progress');
  await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
  const topic = (await getDashboard(ws.id)).topicMastery[0].topic as string;
  await expect(page.getByRole('button', { name: `Practice this topic: ${topic}`, exact: true })).toBeDisabled();

  await openWorkspaceRoute(page, ws.id, 'files');
  await page.getByRole('tab', { name: 'Review tracker' }).click();
  await expect(page.getByRole('heading', { name: 'Active items' })).toBeVisible();
  await chooseOption(page, 'Topic', 'Linux & Shell');
  await expect(page.getByRole('button', { name: 'Practice this topic', exact: true })).toBeDisabled();
  await expect(page.getByText('AI is offline. Start Ollama or check Settings to practice a topic.')).toBeVisible();
});
