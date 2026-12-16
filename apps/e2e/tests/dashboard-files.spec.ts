import { expect, test, type Page } from '@playwright/test';
import {
  apiRequest,
  createWorkspaceOk,
  getDashboard,
  getFileContent,
  importFixture,
  saveFileContent,
} from '../support/api';
import { openWorkspaceRoute } from '../support/app';
import { readDates, setAiOffline, setForce } from '../support/paths';

test.afterEach(async () => {
  setAiOffline(false);
  setForce(null);
});

async function bodyText(page: Page): Promise<string> {
  return page.locator('body').innerText();
}

async function selectFile(page: Page, name: string): Promise<void> {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const treeButton = page.getByRole('button', { name: new RegExp(`^${escaped}$`) }).first();
  const treeVisible = await treeButton
    .waitFor({ state: 'visible', timeout: 5_000 })
    .then(() => true)
    .catch(() => false);
  if (treeVisible) {
    await treeButton.click();
    return;
  }
  // Narrow viewports use a File select instead of the tree.
  await page.getByLabel('File', { exact: true }).selectOption({ label: name });
}

async function editor(page: Page) {
  return page.getByLabel('Content', { exact: true });
}

async function saveButton(page: Page) {
  return page.getByRole('button', { name: /^Save( file)?$/ }).first();
}

test('dashboard shows streak, due metrics, mastery bars, timeline; due card opens Today; empty workspace shows guided empty state [S04_001, S04_005, S04_006, S04_007, S04_009]', async ({ page }) => {
  const dates = readDates();
  const ws = await importFixture('previous-day');

  await test.step('API dashboard matches fixture facts', async () => {
    const dashboard = await getDashboard(ws.id);
    expect(dashboard.isEmpty).toBe(false);
    expect(dashboard.localDate).toBe(dates.today);
    expect(dashboard.streak.currentDays).toBe(1); // session yesterday keeps the streak alive
    expect(dashboard.streak.longestDays).toBe(1);
    expect(dashboard.streak.lastActiveDate).toBe(dates.yesterday);
    expect(dashboard.dueReviewsCount).toBe(2);
    expect(dashboard.overdueReviewsCount).toBe(2);
    expect(dashboard.activeReviewsCount).toBe(3);
    expect(dashboard.retiredReviewsCount).toBe(1);
    expect(dashboard.dailyRecall.status).toBe('pending');
    expect(dashboard.dailyRecall.sourceSessionDate).toBe(dates.yesterday);
    expect(Array.isArray(dashboard.topicMastery)).toBe(true);
    expect(dashboard.topicMastery.length).toBeGreaterThan(0);
    for (const topic of dashboard.topicMastery) {
      expect(Number.isInteger(topic.masteryPercent)).toBe(true);
      expect(topic.masteryPercent).toBeGreaterThanOrEqual(0);
      expect(topic.masteryPercent).toBeLessThanOrEqual(100);
    }
    // Timeline is reverse-chronological and never contains NaN dates.
    const datesInOrder = dashboard.timeline.map((e: any) => e.date).filter((d: any) => typeof d === 'string');
    expect(datesInOrder).toEqual([...datesInOrder].sort().reverse());
    expect(JSON.stringify(dashboard.timeline)).not.toContain('NaN');
    expect(dashboard.timeline.some((e: any) => e.type === 'session')).toBe(true);
  });

  await test.step('UI renders metrics, mastery bars and timeline', async () => {
    await openWorkspaceRoute(page, ws.id, 'progress');
    await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
    await expect(page.getByText('Study streak').first()).toBeVisible();
    await expect(page.getByText('Due reviews').first()).toBeVisible();
    await expect(page.getByText('Daily recall').first()).toBeVisible();
    await expect(page.getByText('Retired items').first()).toBeVisible();
    await expect(page.getByText('2 due').first()).toBeVisible();
    await expect(page.getByText('Pending').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Mastery by topic' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Learning timeline' })).toBeVisible();
    await expect(page.getByText(/\d+%/).first()).toBeVisible(); // mastery bars show exact percentages
    await expect(page.getByText(dates.yesterday).first()).toBeVisible(); // timeline and last active
    await expect(page.getByText(/Session log/i).first()).toBeVisible();
    await expect(page.getByText('Containers & Docker').first()).toBeVisible();
  });

  await test.step('due reviews card navigates to Today with Stage 2 visible [S04_007]', async () => {
    await page.getByRole('link', { name: "Open Today's session to review 2 due items" }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/today/?$`));
    await expect(page.getByRole('heading', { level: 1, name: "Today's session" })).toBeVisible();
    await expect(page.getByRole('heading', { name: '2. Due spaced reviews' })).toBeVisible();
    await expect(page.getByText(/Walk through the RunInstances error chain/)).toBeVisible();
  });

  await test.step('pending recall card also navigates to Today', async () => {
    await openWorkspaceRoute(page, ws.id, 'progress');
    await page.getByRole('link', { name: "Open Today's session to run daily recall" }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/today/?$`));
    await expect(page.getByRole('heading', { name: '1. Daily recall' })).toBeVisible();
  });

  await test.step('new empty workspace renders guided empty state [S04_009]', async () => {
    const empty = await createWorkspaceOk({ name: `Empty Dashboard ${Date.now()}`, why: 'Check the empty dashboard state.' });
    const dashboard = await getDashboard(empty.id);
    expect(dashboard.isEmpty).toBe(true);
    await openWorkspaceRoute(page, empty.id, 'progress');
    await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
    await expect(page.getByText('No learning activity recorded yet')).toBeVisible();
    await expect(
      page.getByText(
        "Start Today's session or generate your first lesson to track streaks, reviews, and topic mastery.",
      ),
    ).toBeVisible();
    await expect(
      page
        .getByRole('button', { name: "Start Today's session", exact: true })
        .or(page.getByRole('link', { name: "Start Today's session", exact: true }))
        .first(),
    ).toBeVisible();
    await expect(
      page
        .getByRole('button', { name: 'Generate a lesson', exact: true })
        .or(page.getByRole('link', { name: 'Generate a lesson', exact: true }))
        .first(),
    ).toBeVisible();
  });
});

test('workspace files read and save, parse warning on malformed REVIEW.md, review tracker tables, manual retire reindexes dashboard, size and path guards [S01_020, S01_021, S01_023, S01_024, S04_010, S04_018]', async ({ page }) => {
  const dates = readDates();
  const ws = await importFixture('previous-day');
  const missionBefore = (await getFileContent(ws.id, 'MISSION.md')).content as string;
  const reviewBefore = (await getFileContent(ws.id, 'REVIEW.md')).content as string;
  const notesBefore = (await getFileContent(ws.id, 'NOTES.md')).content as string;

  await openWorkspaceRoute(page, ws.id, 'files');
  await expect(page.getByRole('heading', { level: 1, name: 'Workspace files' })).toBeVisible();

  await test.step('read MISSION.md in the editor', async () => {
    await selectFile(page, 'MISSION.md');
    const content = await editor(page);
    await expect(content).toHaveValue(missionBefore);
    expect(await content.inputValue()).toContain('Transition from Frontend Engineer');
  });

  await test.step('edit NOTES.md, save, toast confirms, disk updated [S01_020]', async () => {
    await selectFile(page, 'NOTES.md');
    const content = await editor(page);
    await expect(content).toHaveValue(notesBefore);
    const appended = `${notesBefore}\n- E2E note saved from the files editor.\n`;
    await content.fill(appended);
    await (await saveButton(page)).click();
    await expect(page.getByText('Saved NOTES.md and updated index.').first()).toBeVisible();
    const after = await getFileContent(ws.id, 'NOTES.md');
    expect(after.content).toContain('- E2E note saved from the files editor.');
  });

  await test.step('malformed REVIEW.md row saves with line-numbered parse warning [S01_021]', async () => {
    await selectFile(page, 'REVIEW.md');
    const content = await editor(page);
    await expect(content).toHaveValue(reviewBefore);
    const malformed = reviewBefore.replace(
      '## Retired items (nailed)',
      'Broken row missing pipes entirely\n\n## Retired items (nailed)',
    );
    expect(malformed).not.toBe(reviewBefore);
    await content.fill(malformed);
    await (await saveButton(page)).click();
    await expect(
      page.getByText(/File saved, but line \d+ in REVIEW\.md could not be parsed\. Fix the table row and save again\./),
    ).toBeVisible();
    const after = await getFileContent(ws.id, 'REVIEW.md');
    expect(after.content).toContain('Broken row missing pipes entirely');
    // Valid rows remain indexed despite the malformed line.
    const afterWarning = await getFileContent(ws.id, 'REVIEW.md');
    expect(afterWarning.content).toContain('Open port 22 via a security group at launch.');

    // Fix the row and save again so the warning clears.
    await content.fill(reviewBefore);
    await (await saveButton(page)).click();
    await expect(page.getByText('Saved REVIEW.md and updated index.').first()).toBeVisible();
    await expect(page.getByText(/could not be parsed/)).toHaveCount(0);
  });

  await test.step('Review tracker tab lists active and retired items', async () => {
    const tab = page
      .getByRole('tab', { name: 'Review tracker' })
      .or(page.getByRole('button', { name: 'Review tracker' }));
    await tab.first().click();
    await expect(page.getByText('Active items').first()).toBeVisible();
    await expect(page.getByText('Retired items (nailed)').first()).toBeVisible();
    const tracker = page.locator('main');
    await expect(tracker).toContainText('Walk through the RunInstances error chain');
    await expect(tracker).toContainText('top vs free vs df');
    await expect(tracker).toContainText('What is Terraform state');
    await expect(tracker).toContainText('Open port 22 via a security group at launch');
  });

  await test.step('editing REVIEW.md to retire item #1 re-indexes dashboard counts [S04_010]', async () => {
    const filesTab = page.getByRole('tab', { name: 'Files' }).or(page.getByRole('button', { name: 'Files', exact: true }));
    await filesTab.first().click();
    await selectFile(page, 'REVIEW.md');
    const content = await editor(page);
    const lines = reviewBefore.split('\n');
    const activeLineIndex = lines.findIndex((l) => /^\|\s*1\s*\|/.test(l) && l.includes('RunInstances'));
    expect(activeLineIndex).toBeGreaterThanOrEqual(0);
    lines.splice(activeLineIndex, 1);
    const retiredHeadingIndex = lines.findIndex((l) => /^##\s+Retired items/.test(l));
    expect(retiredHeadingIndex).toBeGreaterThanOrEqual(0);
    // Insert after the retired table separator row.
    const separatorIndex = lines.findIndex((l, i) => i > retiredHeadingIndex && /^\|\s*---/.test(l));
    expect(separatorIndex).toBeGreaterThan(retiredHeadingIndex);
    lines.splice(separatorIndex + 1, 0, `| 1 | RunInstances error chain retired manually. | ${dates.today} |`);
    await content.fill(lines.join('\n'));
    await (await saveButton(page)).click();
    await expect(page.getByText('Saved REVIEW.md and updated index.').first()).toBeVisible();

    const dashboard = await getDashboard(ws.id);
    expect(dashboard.dueReviewsCount).toBe(1);
    expect(dashboard.activeReviewsCount).toBe(2);
    expect(dashboard.retiredReviewsCount).toBe(2);

    await openWorkspaceRoute(page, ws.id, 'progress');
    await expect(page).toHaveURL(new RegExp(`/w/${ws.id}/progress/?$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
    await expect(page.getByText('1 due').first()).toBeVisible();
    await expect(page.getByText(/2 nailed|2 retired/).first()).toBeVisible();
  });

  await test.step('path traversal and absolute paths are rejected with 403 PATH_FORBIDDEN [S01_023]', async () => {
    const readTraversal = await apiRequest(
      'GET',
      `/workspaces/${ws.id}/files/content?path=${encodeURIComponent('../other-workspace/MISSION.md')}`,
    );
    expect(readTraversal.status).toBe(403);
    expect(readTraversal.body.error.code).toBe('PATH_FORBIDDEN');
    const readAbsolute = await apiRequest(
      'GET',
      `/workspaces/${ws.id}/files/content?path=${encodeURIComponent('/etc/passwd')}`,
    );
    expect(readAbsolute.status).toBe(403);
    expect(readAbsolute.body.error.code).toBe('PATH_FORBIDDEN');
    const writeTraversal = await saveFileContent(ws.id, '../other-workspace/MISSION.md', 'hacked');
    expect(writeTraversal.status).toBe(403);
    expect(writeTraversal.body.error.code).toBe('PATH_FORBIDDEN');
  });

  await test.step('saving content over 2 MB returns 413 and leaves NOTES.md unchanged [S01_024]', async () => {
    const before = (await getFileContent(ws.id, 'NOTES.md')).content as string;
    const oversized = `${before}\n${'x'.repeat(2_500_000)}`;
    const result = await saveFileContent(ws.id, 'NOTES.md', oversized);
    expect(result.status).toBe(413);
    expect(result.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(result.body.error.message).toBe('File exceeds the 2 MB limit. Shorten the file before saving.');
    const after = (await getFileContent(ws.id, 'NOTES.md')).content as string;
    expect(after).toBe(before);
  });
});
