import { expect, test } from '@playwright/test';
import { createWorkspaceOk, getToday, importFixture } from '../support/api';
import { openWorkspaceRoute } from '../support/app';
import { readDates, setAiOffline, setForce } from '../support/paths';

test.afterEach(async () => {
  setAiOffline(false);
  setForce(null);
});

test('previous-day workspace: Stage 1 active, Stage 2 due previews without correction leaks, Stage 3 locked [S02_001, S02_007, S02_008, S02_009]', async ({ page }) => {
  const dates = readDates();
  const ws = await importFixture('previous-day');

  await test.step('API state matches contract before UI assertions', async () => {
    const today = await getToday(ws.id);
    expect(today.localDate).toBe(dates.today);
    expect(today.aiAvailable).toBe(true);
    expect(today.stage1.status).toBe('active');
    expect(today.stage1.sourceSessionDate).toBe(dates.yesterday);
    expect(today.stage2.status).toBe('active');
    expect(today.stage2.dueCount).toBe(2);
    expect(today.stage3.status).toBe('locked');
    const duePrompts: string[] = today.stage2.dueItems.map((i: any) => i.prompt);
    expect(duePrompts.join('\n')).not.toContain('CUE-CORRECTION');
    expect(duePrompts.join('\n')).not.toContain('t3.micro for the Free Tier');
    for (const item of today.stage2.dueItems) {
      expect(item).not.toHaveProperty('correction');
    }
  });

  await openWorkspaceRoute(page, ws.id, 'today');

  await test.step('ordered stage cards render', async () => {
    await expect(page.getByRole('heading', { level: 1, name: "Today's session" })).toBeVisible();
    const headings = await page.getByRole('heading', { level: 2 }).allTextContents();
    const joined = headings.join(' | ');
    const s1 = joined.indexOf('1. Daily recall');
    const s2 = joined.indexOf('2. Due spaced reviews');
    const s3 = joined.indexOf('3. New material');
    expect(s1).toBeGreaterThanOrEqual(0);
    expect(s2).toBeGreaterThan(s1);
    expect(s3).toBeGreaterThan(s2);
  });

  await test.step('Stage 1 is active with Start daily recall enabled', async () => {
    await expect(page.getByText(new RegExp(`Cover topics from your ${dates.yesterday} session\\.`))).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start daily recall', exact: true })).toBeEnabled();
  });

  await test.step('Stage 2 lists due prompts only, with overdue flags, no corrections or future items', async () => {
    await expect(page.getByRole('heading', { name: '2. Due spaced reviews' })).toBeVisible();
    await expect(page.getByText('2 due', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Walk through the RunInstances error chain/)).toBeVisible();
    await expect(page.getByText(/top vs free vs df/)).toBeVisible();
    await expect(page.getByText(`Overdue ${dates.yesterday}`)).toBeVisible();
    await expect(page.getByText(`Overdue ${dates.twoDaysAgo}`)).toBeVisible();
    // Correction answers, future items, and retired items must not leak into the due list.
    await expect(page.getByText(/CUE-CORRECTION/)).toHaveCount(0);
    await expect(page.getByText(/What is Terraform state/)).toHaveCount(0);
    await expect(page.getByText(/Open port 22/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Start spaced review', exact: true })).toBeVisible();
  });

  await test.step('Stage 3 is locked with the subordinate skip link', async () => {
    await expect(
      page.getByText('Complete daily recall and due reviews before starting new material.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Skip to new material', exact: true }).or(page.getByRole('link', { name: 'Skip to new material', exact: true }))).toBeVisible();
  });
});

test('brand-new workspace Today shows empty recall, no reviews due, and Generate first lesson [S02_002]', async ({ page }) => {
  const ws = await createWorkspaceOk({
    name: `Empty Today ${Date.now()}`,
    why: 'Check the brand-new workspace daily session state.',
  });
  const today = await getToday(ws.id);
  expect(today.stage1.status).toBe('empty');
  expect(today.stage1.explanation).toBe('No prior session to recall yet.');
  expect(today.stage2.status).toBe('empty');
  expect(today.stage2.dueCount).toBe(0);
  expect(today.stage3.status).toBe('unlocked');

  await openWorkspaceRoute(page, ws.id, 'today');
  await expect(page.getByText('No prior session to recall yet.')).toBeVisible();
  await expect(page.getByText('No reviews due today.')).toBeVisible();
  await expect(
    page
      .getByRole('button', { name: 'Generate first lesson', exact: true })
      .or(page.getByRole('link', { name: 'Generate first lesson', exact: true }))
      .first(),
  ).toBeVisible();
});

test('same-day session log skips Stage 1 and unlocks Stage 3 when no reviews are due [S02_005, S02_006]', async ({ page }) => {
  await test.step('same-day fixture with 2 due reviews: Stage 1 skipped, Stage 2 active [S02_005]', async () => {
    const ws = await importFixture('same-day');
    const today = await getToday(ws.id);
    expect(today.stage1.status).toBe('skipped_same_day');
    expect(today.stage1.explanation).toBe('Daily recall runs on a later calendar day, never same-day.');
    expect(today.stage2.status).toBe('active');
    expect(today.stage2.dueCount).toBe(2);
    expect(today.stage3.status).toBe('locked');

    await openWorkspaceRoute(page, ws.id, 'today');
    await expect(page.getByText('Daily recall runs on a later calendar day, never same-day.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start daily recall', exact: true })).toHaveCount(0);
    await expect(page.getByText(/Walk through the RunInstances error chain/)).toBeVisible();
    await expect(page.getByText(/top vs free vs df/)).toBeVisible();
    await expect(page.getByText('Complete daily recall and due reviews before starting new material.')).toBeVisible();
  });

  await test.step('same-day fixture with zero due reviews: Stage 3 unlocked [S02_006]', async () => {
    const ws = await importFixture('same-day-clear');
    const today = await getToday(ws.id);
    expect(today.stage1.status).toBe('skipped_same_day');
    expect(today.stage2.status).toBe('empty');
    expect(today.stage2.dueCount).toBe(0);
    expect(today.stage3.status).toBe('unlocked');

    await openWorkspaceRoute(page, ws.id, 'today');
    await expect(page.getByText('Daily recall runs on a later calendar day, never same-day.')).toBeVisible();
    await expect(page.getByText('No reviews due today.')).toBeVisible();
    await expect(page.getByText('Complete daily recall and due reviews before starting new material.')).toHaveCount(0);
    await expect(
      page
        .getByRole('button', { name: 'Continue to new material', exact: true })
        .or(page.getByRole('link', { name: 'Continue to new material', exact: true }))
        .or(page.getByRole('button', { name: 'Generate first lesson', exact: true }))
        .or(page.getByRole('link', { name: 'Generate first lesson', exact: true }))
        .first(),
    ).toBeVisible();
  });
});

test('skip to new material requires confirmation, unlocks Stage 3, and keeps due items queued [S02_010]', async ({ page }) => {
  const ws = await importFixture('previous-day');
  await openWorkspaceRoute(page, ws.id, 'today');

  await test.step('dialog explains the retention trade-off and can be cancelled', async () => {
    await page.getByRole('button', { name: 'Skip to new material', exact: true }).or(page.getByRole('link', { name: 'Skip to new material', exact: true })).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog.getByRole('heading', { name: 'Skip recall and reviews?' })).toBeVisible();
    await expect(
      dialog.getByText(
        'Skipping weakens long-term retention. Due review items will remain queued until you complete them.',
      ),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByText('Complete daily recall and due reviews before starting new material.'),
    ).toBeVisible();
  });

  await test.step('confirming the skip unlocks Stage 3 for today while Stage 1/2 stay pending', async () => {
    await page.getByRole('button', { name: 'Skip to new material', exact: true }).or(page.getByRole('link', { name: 'Skip to new material', exact: true })).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('button', { name: 'Skip for today', exact: true }).click();
    await expect(dialog).toBeHidden();

    await expect(
      page.getByText('Complete daily recall and due reviews before starting new material.'),
    ).toHaveCount(0);
    // Due items and recall stay queued.
    await expect(page.getByText(/Walk through the RunInstances error chain/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start daily recall', exact: true })).toBeEnabled();

    const today = await getToday(ws.id);
    expect(today.stage3.status).toBe('skipped');
    expect(today.stage3.skippedAt).toBeTruthy();
    expect(today.stage1.status).toBe('active');
    expect(today.stage2.status).toBe('active');
    expect(today.stage2.dueCount).toBe(2);

    await page.reload();
    await expect(
      page.getByText('Complete daily recall and due reviews before starting new material.'),
    ).toHaveCount(0);
    await expect(page.getByText(/Walk through the RunInstances error chain/)).toBeVisible();
  });
});

test('AI offline shows degraded banner and disables quiz actions while due reviews stay readable [S02_011, S04_017]', async ({ page }) => {
  const ws = await importFixture('previous-day');
  setAiOffline(true);

  await openWorkspaceRoute(page, ws.id, 'today');

  await test.step('offline banner and global pill are shown', async () => {
    await expect(
      page.getByText(
        'AI is offline. Start Ollama or check Settings to run quizzes. You can still view due reviews and open existing lessons.',
      ),
    ).toBeVisible();
    await expect(page.getByText('AI offline').first()).toBeVisible();
    await expect(page.getByText('AI ready')).toHaveCount(0);
  });

  await test.step('AI quiz start buttons are disabled while the due list remains readable', async () => {
    await expect(page.getByRole('button', { name: 'Start daily recall', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Start spaced review', exact: true })).toBeDisabled();
    await expect(page.getByText(/Walk through the RunInstances error chain/)).toBeVisible();
    await expect(page.getByText(/top vs free vs df/)).toBeVisible();
    await expect(page.getByText(/CUE-CORRECTION/)).toHaveCount(0);
  });

  await test.step('API reports aiAvailable false', async () => {
    const today = await getToday(ws.id);
    expect(today.aiAvailable).toBe(false);
    expect(today.stage2.dueCount).toBe(2);
  });
});
