import { expect, test, type Page } from '@playwright/test';
import {
  apiRequest,
  createQuiz,
  getDashboard,
  getFileContent,
  getReviews,
  getToday,
  importFixture,
} from '../support/api';
import { openWorkspaceRoute } from '../support/app';
import { countStubRequests, readDates, setAiOffline, setForce } from '../support/paths';

test.afterEach(async () => {
  setAiOffline(false);
  setForce(null);
});

async function startSpacedReview(page: Page, workspaceId: string): Promise<void> {
  await openWorkspaceRoute(page, workspaceId, 'today');
  await page.getByRole('button', { name: 'Start spaced review', exact: true }).click();
  await expect(page).toHaveURL(/\/w\/[^/]+\/quiz\/qz_[^/]+/);
  await expect(page.getByRole('heading', { name: 'Spaced review' })).toBeVisible();
}

async function submitText(page: Page, answer: string): Promise<void> {
  await page.getByLabel('Your answer', { exact: true }).fill(answer);
  await page.getByRole('button', { name: 'Submit answer', exact: true }).click();
}

async function advance(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^(Next question|Finish quiz)$/ }).click();
}

async function bodyText(page: Page): Promise<string> {
  return page.locator('body').innerText();
}

test('daily recall: empty-answer block, nailed and missed verdicts with re-explanation, REVIEW.md/NOTES.md summary, Today updated [S02_003, S02_004, S02_012, S02_014, S02_015, S02_020, S02_023, S02_026, S03_001, S03_005]', async ({ page }) => {
  const dates = readDates();
  const ws = await importFixture('previous-day');
  const notesBefore = (await getFileContent(ws.id, 'NOTES.md')).content as string;
  const reviewBefore = (await getFileContent(ws.id, 'REVIEW.md')).content as string;

  await test.step('start daily recall from Today', async () => {
    await openWorkspaceRoute(page, ws.id, 'today');
    await page.getByRole('button', { name: 'Start daily recall', exact: true }).click();
    await expect(page).toHaveURL(/\/w\/[^/]+\/quiz\/qz_[^/]+/);
    await expect(page.getByRole('heading', { name: 'Daily recall' })).toBeVisible();
    await expect(page.getByText(/Question 1 of 3/)).toBeVisible();
    await expect(
      page.getByText('How do services on the same Docker Compose network reach each other?'),
    ).toBeVisible();
    // No verdict or hints before submission.
    await expect(page.getByText(/Nailed\./)).toHaveCount(0);
    await expect(page.getByText(/Missed\/Shaky\./)).toHaveCount(0);
    await expect(page.getByText(/RE-EXPLANATION/)).toHaveCount(0);
  });

  await test.step('blank answer is blocked inline without an AI call [S02_023]', async () => {
    const gradeBefore = countStubRequests((r) => r.task === 'gradeAnswer');
    await page.getByRole('button', { name: 'Submit answer', exact: true }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Enter an answer before submitting.' }).first(),
    ).toBeVisible();
    await page.waitForTimeout(200);
    expect(countStubRequests((r) => r.task === 'gradeAnswer')).toBe(gradeBefore);
  });

  await test.step('Q1 answered correctly shows Nailed and unlocks Next question', async () => {
    await submitText(page, 'Services on the default network resolve each other by service name.');
    await expect(page.getByText(/Nailed\./).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next question', exact: true })).toBeEnabled();
    await advance(page);
  });

  await test.step('Q2 answered "not sure" shows Missed/Shaky and a re-explanation', async () => {
    await expect(page.getByText(/Question 2 of 3/)).toBeVisible();
    await expect(page.getByText('What is a container registry used for?')).toBeVisible();
    await submitText(page, 'not sure');
    await expect(
      page.getByText(`Missed/Shaky. Reset to 1d (due ${dates.tomorrow}).`).first(),
    ).toBeVisible();
    await expect(page.getByText(/RE-EXPLANATION/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Next question', exact: true }).click();
  });

  await test.step('Q3 answered correctly and quiz finishes with file summary', async () => {
    await expect(page.getByText(/Question 3 of 3/)).toBeVisible();
    await submitText(page, 'A trigger on, jobs, and steps that run on a runner.');
    await expect(page.getByRole('button', { name: 'Finish quiz', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Finish quiz', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Quiz complete' })).toBeVisible();
    const text = await bodyText(page);
    expect(text).toMatch(/2[\s\S]{0,80}1/); // score shows 2 nailed and 1 missed
    expect(text).toContain('REVIEW.md');
    expect(text).toContain('NOTES.md');
    expect(text).toContain('learning-records/0003-github-actions-ci.md');
  });

  await test.step('REVIEW.md gets new row #19 due tomorrow; preamble and other rows preserved [S02_026, S02_020]', async () => {
    const reviews = await getReviews(ws.id);
    const created = reviews.active.find((item: any) => item.itemNumber === 19);
    expect(created).toBeTruthy();
    expect(created.stage).toBe('1d');
    expect(created.nextReview).toBe(dates.tomorrow);
    expect(created.misses).toBe(1);
    expect(created.sourceRef).toBe(`session-${dates.yesterday}`);

    const reviewAfter = (await getFileContent(ws.id, 'REVIEW.md')).content as string;
    expect(reviewAfter).toContain('## How to run it');
    expect(reviewAfter).toMatch(/\|\s*19\s*\|/);
    // Untouched rows keep their text, stages, and misses.
    expect(reviewAfter).toMatch(/\|\s*18\s*\|.*7d/);
    expect(reviewAfter).toMatch(/\|\s*7\s*\|.*3d/);
    expect(reviewAfter).toMatch(/Open port 22 via a security group at launch/);
    // Existing content above and in the active rows is still present.
    expect(reviewAfter).toContain('RunInstances error chain');
    expect(reviewBefore).toContain('RunInstances error chain');
  });

  await test.step('NOTES.md gains a today heading; prior entry retained [S03_005], learning record 0003 written [S03_001]', async () => {
    const notesAfter = (await getFileContent(ws.id, 'NOTES.md')).content as string;
    expect(notesAfter).toContain(`### ${dates.today}`);
    expect(notesAfter).toContain(`### ${dates.yesterday}`);
    const priorBullet = '- Docker Compose networking: services on the same default network';
    expect(notesAfter).toContain(priorBullet);
    expect(notesBefore).toContain(priorBullet);
    // The prior entry text is unchanged.
    const priorStart = notesBefore.indexOf(`### ${dates.yesterday}`);
    const priorSlice = notesBefore.slice(priorStart, notesBefore.indexOf(`### ${dates.tenDaysAgo}`));
    expect(notesAfter).toContain(priorSlice.trim());

    const lr = await apiRequest('GET', `/workspaces/${ws.id}/files/content?path=${encodeURIComponent('learning-records/0003-github-actions-ci.md')}`);
    expect(lr.status).toBe(200);
    expect(lr.body.content).toContain('GitHub Actions CI');
  });

  await test.step('returning to Today reflects completed Stage 1 and leaves Stage 2 active', async () => {
    await page.getByRole('button', { name: "Back to Today's session", exact: true }).or(page.getByRole('link', { name: "Back to Today's session", exact: true })).click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/today/?$`));
    await expect(page.getByRole('heading', { level: 1, name: "Today's session" })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start daily recall', exact: true })).toHaveCount(0);
    await expect(page.getByText(/Walk through the RunInstances error chain/)).toBeVisible();

    const today = await getToday(ws.id);
    expect(today.stage1.status).toBe('completed');
    expect(today.stage2.status).toBe('active');
    expect(today.stage2.dueCount).toBe(2);
    expect(today.stage3.status).toBe('locked');

    // Re-opening Today on the same local date does not re-queue daily recall.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: "Today's session" })).toBeVisible();
    await expect(page.getByText(/Daily recall of .* is complete\./)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start daily recall', exact: true })).toHaveCount(0);
    const todayAgain = await getToday(ws.id);
    expect(todayAgain.stage1.status).toBe('completed');
    expect(todayAgain.stage1.activeQuizId).toBeNull();
  });
});

test('spaced review: no correction leak, nailed advances 3d to 7d, missed resets and increments, REVIEW.md preserved [S02_012, S02_014, S02_015, S02_020, S02_024, S02_027, S03_005]', async ({ page }) => {
  const dates = readDates();
  const ws = await importFixture('same-day');

  await test.step('due item #7 (two days ago) is shown first, prompts only', async () => {
    await startSpacedReview(page, ws.id);
    await expect(page.getByText(/Question 1 of 2/)).toBeVisible();
    await expect(page.getByText(/top vs free vs df/)).toBeVisible();
    // Due prompt for item #1 and all correction text stay hidden before submit.
    await expect(page.getByText(/Walk through the RunInstances error chain/)).toHaveCount(0);
    await expect(page.getByText(/CUE-CORRECTION/)).toHaveCount(0);
    await expect(page.getByText(/Terraform state maps configuration/)).toHaveCount(0);
  });

  await test.step('nailing item #7 at 3d advances it to 7d (+7 days) [S02_014 style advance]', async () => {
    await submitText(page, 'top shows CPU, free shows memory, and df shows disk space per filesystem.');
    await expect(page.getByText(`Nailed. Next review: 7d on ${dates.plus7}.`).first()).toBeVisible();
    await page.getByRole('button', { name: 'Next question', exact: true }).click();
  });

  await test.step('missing item #1 at 1d resets it to 1d due tomorrow and increments misses', async () => {
    await expect(page.getByText(/Question 2 of 2/)).toBeVisible();
    await expect(page.getByText(/Walk through the RunInstances error chain/)).toBeVisible();
    const gradeBefore = countStubRequests((r) => r.task === 'gradeAnswer');
    const submitButton = page.getByRole('button', { name: 'Submit answer', exact: true });
    await page.getByLabel('Your answer', { exact: true }).fill('wrong');
    await submitButton.dblclick();
    await expect(page.getByText(`Missed/Shaky. Reset to 1d (due ${dates.tomorrow}).`).first()).toBeVisible();
    await expect(page.getByText(/RE-EXPLANATION/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Finish quiz', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Quiz complete' })).toBeVisible();
    // Double-click submit sends only one grading request [S02_024].
    expect(countStubRequests((r) => r.task === 'gradeAnswer')).toBe(gradeBefore + 1);
  });

  await test.step('API and REVIEW.md confirm both transitions and preserved prose', async () => {
    const reviews = await getReviews(ws.id);
    const item7 = reviews.active.find((i: any) => i.itemNumber === 7);
    const item1 = reviews.active.find((i: any) => i.itemNumber === 1);
    expect(item7).toMatchObject({ stage: '7d', nextReview: dates.plus7, misses: 1 });
    expect(item1).toMatchObject({ stage: '1d', nextReview: dates.tomorrow, misses: 3 });
    expect(reviews.active.find((i: any) => i.itemNumber === 18)).toMatchObject({
      stage: '7d',
      nextReview: dates.tomorrow,
      misses: 0,
    });
    expect(reviews.retired.map((i: any) => i.itemNumber)).toEqual([2]);
    // Missing an existing item resets its row; no duplicate row is added.
    expect(reviews.active).toHaveLength(3);
    expect(reviews.active.find((i: any) => i.itemNumber === 19)).toBeUndefined();

    const reviewText = (await getFileContent(ws.id, 'REVIEW.md')).content as string;
    expect(reviewText).toContain('## How to run it');
    expect(reviewText).toContain('Spacing schedule');
    expect(reviewText).toMatch(/\|\s*7\s*\|.*7d/);
    expect(reviewText).toMatch(/\|\s*1\s*\|.*1d/);
    expect(reviewText).toContain('Open port 22 via a security group at launch.');
  });

  await test.step('Today records Stage 2 cleared today while Stage 1 stays pending', async () => {
    await page.getByRole('button', { name: "Back to Today's session", exact: true }).or(page.getByRole('link', { name: "Back to Today's session", exact: true })).click();
    await expect(page.getByRole('heading', { level: 1, name: "Today's session" })).toBeVisible();
    const today = await getToday(ws.id);
    expect(today.stage2.dueCount).toBe(0);
    expect(today.stage2.status).toBe('completed');
    expect(today.stage2.completedTodayCount).toBe(2);
    expect(today.stage1.status).toBe('skipped_same_day');
    expect(today.stage3.status).toBe('unlocked');
  });
});

test('grading failure preserves the typed answer and Try again succeeds [S02_016, S02_023]', async ({ page }) => {
  const dates = readDates();
  const ws = await importFixture('same-day');
  const reviewBefore = (await getFileContent(ws.id, 'REVIEW.md')).content as string;

  await startSpacedReview(page, ws.id);
  const answer = 't3.micro, an ENA-enabled AMI, and the exact SSM parameter path.';

  await test.step('force gradeAnswer 503 and submit', async () => {
    setForce({ gradeAnswer: '503' });
    const gradeBefore = countStubRequests((r) => r.task === 'gradeAnswer');
    await submitText(page, answer);
    await expect(
      page.getByText(
        'Grading failed because the AI provider did not respond. Your answer is kept. Try again.',
      ),
    ).toBeVisible();
    expect(countStubRequests((r) => r.task === 'gradeAnswer')).toBeGreaterThan(gradeBefore);
    // Typed answer stays in the textarea.
    await expect(page.getByLabel('Your answer', { exact: true })).toHaveValue(answer);
    // Disk was not modified on failure.
    const reviewAfterFail = (await getFileContent(ws.id, 'REVIEW.md')).content as string;
    expect(reviewAfterFail).toBe(reviewBefore);
  });

  await test.step('clearing the force lets Try again grade the preserved answer', async () => {
    setForce(null);
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.getByText(/Nailed\./).first()).toBeVisible();
    const reviews = await getReviews(ws.id);
    const item7 = reviews.active.find((i: any) => i.itemNumber === 7);
    expect(item7.stage).toBe('7d');
    expect(item7.nextReview).toBe(dates.plus7);
  });
});

test('multiple-choice length guard: valid MCQ renders radio cards; unequal options fall back to free text [S02_021, S02_022]', async ({ page }) => {
  await test.step('valid equal-length MCQ renders 4 radio options within +/-15% [S02_021]', async () => {
    const ws = await importFixture('previous-day');
    setForce({ generateDailyRecallQuiz: 'mcq' });
    await openWorkspaceRoute(page, ws.id, 'today');
    await page.getByRole('button', { name: 'Start daily recall', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Daily recall' })).toBeVisible();
    const radios = page.getByRole('radio');
    await expect(radios).toHaveCount(4);
    const optionTexts = await radios.evaluateAll((els) =>
      els.map((el) => {
        const label = el.closest('label');
        return (label?.textContent ?? el.getAttribute('aria-label') ?? '').trim();
      }),
    );
    const lengths = optionTexts.map((t) => t.length);
    const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    for (const len of lengths) {
      expect(len).toBeGreaterThanOrEqual(0.85 * mean);
      expect(len).toBeLessThanOrEqual(1.15 * mean);
    }
    for (const text of optionTexts) {
      expect(text).not.toMatch(/\*\*|__|^\s*\d+[.)]\s/);
    }
    await radios.first().check();
    await page.getByRole('button', { name: 'Submit answer', exact: true }).click();
    await expect(page.getByText(/Nailed/).first()).toBeVisible();
  });

  await test.step('unequal MCQ is repaired once and then converted to free-text [S02_022]', async () => {
    setForce(null);
    const ws = await importFixture('previous-day');
    setForce({ generateDailyRecallQuiz: 'unequal' });
    const quizGenBefore = countStubRequests((r) => r.task === 'generateDailyRecallQuiz');
    await openWorkspaceRoute(page, ws.id, 'today');
    await page.getByRole('button', { name: 'Start daily recall', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Daily recall' })).toBeVisible();
    await expect(page.getByLabel('Your answer', { exact: true })).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(0);
    expect(countStubRequests((r) => r.task === 'generateDailyRecallQuiz')).toBeGreaterThanOrEqual(
      quizGenBefore + 2,
    );
  });
});

test('concurrent answer submissions for one question persist a single grade [S02_025]', async ({ page: _page }) => {
  const dates = readDates();
  const ws = await importFixture('previous-day');
  const created = await createQuiz(ws.id, 'spaced_review', null);
  expect(created.status).toBe(201);
  const quiz = created.body.quiz;
  const question = quiz.questions[0];
  const reviewsBefore = await getReviews(ws.id);
  const itemBefore = reviewsBefore.active.find((i: any) => i.itemNumber === question.reviewItemNumber);
  expect(itemBefore).toBeTruthy();

  const gradeBefore = countStubRequests((r) => r.task === 'gradeAnswer');
  const payload = { questionId: question.id, answerText: 'not sure', selectedOptionIndex: null };
  const [a, b] = await Promise.all([
    apiRequest('POST', `/workspaces/${ws.id}/quizzes/${quiz.id}/answers`, { json: payload }),
    apiRequest('POST', `/workspaces/${ws.id}/quizzes/${quiz.id}/answers`, { json: payload }),
  ]);
  expect(a.status).toBe(200);
  expect(b.status).toBe(200);
  for (const res of [a, b]) {
    expect(res.body.attempt.verdict).toBe('missed');
    expect(res.body.attempt.reviewUpdate.newStage).toBe('1d');
  }
  // Exactly one AI grading call and one review update.
  expect(countStubRequests((r) => r.task === 'gradeAnswer')).toBe(gradeBefore + 1);
  const reviewsAfter = await getReviews(ws.id);
  const itemAfter = reviewsAfter.active.find((i: any) => i.itemNumber === question.reviewItemNumber);
  expect(itemAfter.misses).toBe(itemBefore.misses + 1);
  expect(itemAfter.stage).toBe('1d');
  expect(itemAfter.nextReview).toBe(dates.tomorrow);
});

test('spaced review nails 3d to 7d, retires 7d item, and advances 1d to 3d [S02_007, S02_014, S02_017, S02_018]', async ({ page }) => {
  const dates = readDates();
  const ws = await importFixture('retire-ready');
  const todayBefore = await getToday(ws.id);
  const dueOrder = todayBefore.stage2.dueItems.map((i: any) => i.itemNumber);
  expect(dueOrder).toEqual([7, 1, 18]);

  await startSpacedReview(page, ws.id);
  await expect(page.getByText(/Question 1 of 3/)).toBeVisible();

  await test.step('item #7 at 3d nailed advances to 7d on today+7 [S02_017]', async () => {
    await expect(page.getByText(/top vs free vs df/)).toBeVisible();
    await submitText(page, 'top shows CPU, free shows memory, df shows free disk space.');
    await expect(page.getByText(`Nailed. Next review: 7d on ${dates.plus7}.`).first()).toBeVisible();
    await advance(page);
  });

  await test.step('item #1 at 1d nailed advances to 3d on today+3 [S02_014]', async () => {
    await expect(page.getByText(/Question 2 of 3/)).toBeVisible();
    await expect(page.getByText(/Walk through the RunInstances error chain/)).toBeVisible();
    await submitText(page, 'Free Tier -> t3.micro -> ENA-enabled AMI -> exact SSM parameter path.');
    await expect(page.getByText(`Nailed. Next review: 3d on ${dates.plus3}.`).first()).toBeVisible();
    await advance(page);
  });

  await test.step('item #18 at 7d nailed retires the item [S02_018]', async () => {
    await expect(page.getByText(/Question 3 of 3/)).toBeVisible();
    await expect(page.getByText(/What is Terraform state/)).toBeVisible();
    await submitText(page, 'Terraform state maps config blocks to real cloud resources so plan knows what exists.');
    await expect(page.getByText('Nailed. Retired.').first()).toBeVisible();
    await page.getByRole('button', { name: 'Finish quiz', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Quiz complete' })).toBeVisible();
  });

  await test.step('API and REVIEW.md reflect advanced, retired, and reset rows', async () => {
    const reviews = await getReviews(ws.id);
    expect(reviews.active.find((i: any) => i.itemNumber === 7)).toMatchObject({
      stage: '7d',
      nextReview: dates.plus7,
    });
    expect(reviews.active.find((i: any) => i.itemNumber === 1)).toMatchObject({
      stage: '3d',
      nextReview: dates.plus3,
    });
    expect(reviews.active.find((i: any) => i.itemNumber === 18)).toBeUndefined();
    const retired18 = reviews.retired.find((i: any) => i.itemNumber === 18);
    expect(retired18).toBeTruthy();
    expect(retired18.stage).toBe('retired');
    expect(retired18.retiredOn).toBe(dates.today);
    expect(retired18.nextReview).toBe('retired');

    const reviewText = (await getFileContent(ws.id, 'REVIEW.md')).content as string;
    const retiredSection = reviewText.slice(reviewText.indexOf('## Retired items'));
    const activeSection = reviewText.slice(reviewText.indexOf('## Active items'), reviewText.indexOf('## Retired items'));
    expect(retiredSection).toMatch(/\|\s*18\s*\|/);
    expect(retiredSection).toMatch(/\|\s*2\s*\|/);
    expect(activeSection).not.toMatch(/\|\s*18\s*\|/);
    expect(reviewText).toContain('## How to run it');

    const dashboard = await getDashboard(ws.id);
    expect(dashboard.dueReviewsCount).toBe(0);
    expect(dashboard.retiredReviewsCount).toBe(2);
  });
});
