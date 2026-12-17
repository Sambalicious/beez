import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import {
  createWorkspace,
  createWorkspaceOk,
  deleteWorkspace,
  getFileContent,
  getFiles,
  getReviews,
  importFixture,
  listLessons,
  listWorkspaces,
} from '../support/api';
import { clickNav, gotoHub, openCreateDialog, submitImportPath } from '../support/app';
import {
  listFilesRecursive,
  managedWorkspaceDir,
  setAiOffline,
  setForce,
  snapshotDirectory,
  workspaceFixturePath,
} from '../support/paths';

test.afterEach(async () => {
  setAiOffline(false);
  setForce(null);
});

async function workspaceIds(): Promise<Set<string>> {
  return new Set((await listWorkspaces()).map((w) => w.id));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function waitForNewWorkspace(knownIds: Set<string>, importedFromPath: string): Promise<any> {
  let found: any = null;
  await expect
    .poll(
      async () => {
        const list = await listWorkspaces();
        found = list.find((w) => !knownIds.has(w.id) && w.importedFromPath === importedFromPath) ?? null;
        return found ? found.id : null;
      },
      { timeout: 15_000 },
    )
    .not.toBeNull();
  return found;
}

test('first launch with zero workspaces shows guided empty state [S01_010]', async ({ page }) => {
  await test.step('clear workspaces so the data dir has none', async () => {
    for (const ws of await listWorkspaces()) {
      await deleteWorkspace(ws.id);
    }
    expect(await listWorkspaces()).toHaveLength(0);
  });

  await test.step('hub renders empty state with both actions', async () => {
    await gotoHub(page);
    await expect(page.getByRole('heading', { name: 'Start your first learning workspace' })).toBeVisible();
    await expect(
      page.getByText(
        'Create a workspace with a clear mission, or copy-import an existing workspace folder without modifying the original.',
      ),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create workspace', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Import existing workspace', exact: true })).toBeVisible();
  });

  await test.step('topbar/sidebar navigation and AI status are present', async () => {
    await expect(page.getByRole('link', { name: 'Workspaces', exact: true }).or(page.getByRole('button', { name: 'Workspaces', exact: true })).first()).toBeVisible();
    await expect(page.getByText('AI ready').first()).toBeVisible();
  });
});

test('switching workspaces from the hub updates Today, Lessons, Progress, and Files in both directions [S01_008]', async ({ page }) => {
  const populatedWhy = 'I have 7 years as a senior frontend engineer';
  const targetWhy = 'Ship a Rust CLI log parser for on-call triage.';
  let populated: any = null;
  let target: any = null;

  try {
    populated = await importFixture('previous-day');
    target = await createWorkspaceOk({
      name: `Rust CLI Switch ${Date.now()}`,
      why: targetWhy,
    });

    await test.step('activating the populated workspace shows its hub indicator and Today session', async () => {
      await gotoHub(page);
      await page.getByRole('button', { name: `Open ${populated.displayName}`, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/w/${populated.id}/today/?$`));
      await expect(
        page.getByRole('combobox', { name: 'Active workspace', exact: true }),
      ).toContainText(populated.displayName);
      await expect(page.getByText('2 due', { exact: true }).first()).toBeVisible();
      await expect(page.getByText(/Walk through the RunInstances error chain/)).toBeVisible();

      await page.getByRole('link', { name: 'Workspaces', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Workspaces' })).toBeVisible();
      await expect(
        page.getByRole('article', { name: populated.displayName }).getByText('Active', { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('article', { name: target.displayName }).getByText('Active', { exact: true }),
      ).toHaveCount(0);
    });

    await test.step('selecting the second workspace switches the indicator and Today session', async () => {
      await page.getByRole('button', { name: `Open ${target.displayName}`, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/w/${target.id}/today/?$`));
      await expect(
        page.getByRole('combobox', { name: 'Active workspace', exact: true }),
      ).toContainText(target.displayName);
      await expect(page.getByRole('heading', { level: 1, name: "Today's session" })).toBeVisible();
      await expect(page.getByText('No prior session to recall yet.')).toBeVisible();
      await expect(page.getByText('No reviews due today.')).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'Generate first lesson', exact: true }).or(page.getByRole('button', { name: 'Generate first lesson', exact: true })).first(),
      ).toBeVisible();
      await expect(page.getByText(/Walk through the RunInstances error chain/)).toHaveCount(0);
      await expect(page.getByText('2 due', { exact: true })).toHaveCount(0);
    });

    await test.step('Lesson library shows the empty state for the second workspace', async () => {
      await clickNav(page, 'Lessons');
      await expect(page).toHaveURL(new RegExp(`/w/${target.id}/lessons/?$`));
      await expect(page.getByRole('heading', { level: 1, name: 'Lessons' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'No lessons in this workspace yet' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Generate first lesson', exact: true })).toBeVisible();
      await expect(page.getByText('Docker Compose Fundamentals')).toHaveCount(0);
      await expect(page.getByText('Path to Production')).toHaveCount(0);
    });

    await test.step('Progress dashboard shows the guided empty state for the second workspace', async () => {
      await clickNav(page, 'Progress');
      await expect(page).toHaveURL(new RegExp(`/w/${target.id}/progress/?$`));
      await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
      await expect(page.getByText('No learning activity recorded yet')).toBeVisible();
      await expect(
        page.getByText(
          "Start Today's session or generate your first lesson to track streaks, reviews, and topic mastery.",
        ),
      ).toBeVisible();
      await expect(page.getByText('Containers & Docker')).toHaveCount(0);
      await expect(page.getByText('2 due', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Mastery by topic' })).toHaveCount(0);
    });

    await test.step('Workspace files shows the second workspace MISSION.md content', async () => {
      await clickNav(page, 'Workspace files');
      await expect(page).toHaveURL(new RegExp(`/w/${target.id}/files/?$`));
      await expect(page.getByRole('heading', { level: 1, name: 'Workspace files' })).toBeVisible();
      const editor = page.getByLabel('Content', { exact: true });
      await expect(editor).toHaveValue(new RegExp(escapeRegExp(targetWhy)));
      await expect(editor).not.toHaveValue(new RegExp(escapeRegExp(populatedWhy)));
    });

    await test.step('hub Active chip moves to the second workspace', async () => {
      await page.getByRole('link', { name: 'Workspaces', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Workspaces' })).toBeVisible();
      await expect(
        page.getByRole('article', { name: target.displayName }).getByText('Active', { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('article', { name: populated.displayName }).getByText('Active', { exact: true }),
      ).toHaveCount(0);
    });

    await test.step('switching back restores the populated workspace on every surface', async () => {
      await page.getByRole('button', { name: `Open ${populated.displayName}`, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/w/${populated.id}/today/?$`));
      await expect(
        page.getByRole('combobox', { name: 'Active workspace', exact: true }),
      ).toContainText(populated.displayName);
      await expect(page.getByText('2 due', { exact: true }).first()).toBeVisible();
      await expect(page.getByText(/Walk through the RunInstances error chain/)).toBeVisible();
      await expect(page.getByText('No prior session to recall yet.')).toHaveCount(0);
      await expect(page.getByText('No reviews due today.')).toHaveCount(0);

      await clickNav(page, 'Lessons');
      await expect(page).toHaveURL(new RegExp(`/w/${populated.id}/lessons/?$`));
      await expect(page.getByRole('heading', { name: 'No lessons in this workspace yet' })).toHaveCount(0);
      await expect(page.getByText('Docker Compose Fundamentals').first()).toBeVisible();
      await expect(page.getByText('Path to Production').first()).toBeVisible();

      await clickNav(page, 'Progress');
      await expect(page).toHaveURL(new RegExp(`/w/${populated.id}/progress/?$`));
      await expect(page.getByText('No learning activity recorded yet')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Mastery by topic' })).toBeVisible();
      await expect(page.getByText('2 due', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('Containers & Docker').first()).toBeVisible();

      await clickNav(page, 'Workspace files');
      await expect(page).toHaveURL(new RegExp(`/w/${populated.id}/files/?$`));
      const editor = page.getByLabel('Content', { exact: true });
      await expect(editor).toHaveValue(new RegExp(escapeRegExp(populatedWhy)));
      await expect(editor).not.toHaveValue(new RegExp(escapeRegExp(targetWhy)));
    });

    await test.step('sidebar workspace select switches with pointer and keyboard', async () => {
      const combo = page.getByRole('combobox', { name: 'Active workspace', exact: true });
      await combo.click();
      const listbox = page.getByRole('listbox');
      await expect(listbox).toBeVisible();
      await page.getByRole('option', { name: target.displayName, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/w/${target.id}/today/?$`));
      await expect(combo).toContainText(target.displayName);

      await combo.focus();
      await page.keyboard.press('ArrowDown');
      await expect(listbox).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(listbox).toBeHidden();
      await expect(combo).toBeFocused();

      await combo.click();
      await page.getByRole('option', { name: populated.displayName, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/w/${populated.id}/today/?$`));
      await expect(combo).toContainText(populated.displayName);
    });
  } finally {
    if (populated) await deleteWorkspace(populated.id);
    if (target) await deleteWorkspace(target.id);
  }
});

test('create workspace offline: validation, full mission, files initialized, lands on Today [S01_001, S01_002]', async ({ page }) => {
  for (const id of ['rust-cli', 'rust-cli-2', 'rust-cli-3']) {
    await deleteWorkspace(id);
  }

  await test.step('blank submission shows inline field errors', async () => {
    await openCreateDialog(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Save workspace', exact: true }).click();
    await expect(dialog.getByText('Name is required.')).toBeVisible();
    await expect(dialog.getByText('Why is required.')).toBeVisible();
    // No workspace was created on disk or in SQLite.
    expect((await listWorkspaces()).some((w) => w.id.startsWith('rust-cli'))).toBe(false);
  });

  await test.step('fill mission fields and save', async () => {
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name', { exact: true }).fill('Rust CLI');
    await dialog.getByLabel('Why', { exact: true }).fill('Ship a Rust CLI tool for log parsing at work');

    const success = dialog.getByRole('group', { name: 'Success looks like' });
    await success.getByRole('button', { name: 'Add item' }).click();
    await dialog.getByLabel('Success looks like 1', { exact: true }).fill('Parse 1GB logs under 2s');

    const constraints = dialog.getByRole('group', { name: 'Constraints' });
    await constraints.getByRole('button', { name: 'Add item' }).click();
    await dialog.getByLabel('Constraints 1', { exact: true }).fill('4 hrs/week');

    const outOfScope = dialog.getByRole('group', { name: 'Out of scope' });
    await outOfScope.getByRole('button', { name: 'Add item' }).click();
    await dialog.getByLabel('Out of scope 1', { exact: true }).fill('Async web servers');

    await dialog.getByRole('button', { name: 'Save workspace', exact: true }).click();
  });

  await test.step('toast appears and app lands on Today for the new workspace', async () => {
    await expect(page.getByText('Workspace created and ready on disk.').first()).toBeVisible();
    await expect(page).toHaveURL(/\/w\/rust-cli\/today\/?$/);
    await expect(page.getByRole('heading', { level: 1, name: "Today's session" })).toBeVisible();
    await expect(page.getByText('No prior session to recall yet.')).toBeVisible();
    await expect(page.getByText('No reviews due today.')).toBeVisible();
    await expect(page.getByText('Complete daily recall and due reviews before starting new material.')).toHaveCount(0);
  });

  await test.step('API confirms managed directory and mission section order', async () => {
    const list = await listWorkspaces();
    const ws = list.find((w) => w.id === 'rust-cli');
    expect(ws).toBeTruthy();
    expect(ws.displayName).toBe('Rust CLI');
    expect(ws.importedFromPath).toBeNull();
    expect(ws.counts).toMatchObject({
      lessons: 0,
      learningRecords: 0,
      activeReviews: 0,
      dueReviews: 0,
      retiredReviews: 0,
      sessionLogs: 0,
    });

    const files = await getFiles(ws.id);
    const paths = files.map((f) => f.path);
    expect(paths).toEqual(expect.arrayContaining(['MISSION.md', 'NOTES.md', 'RESOURCES.md', 'REVIEW.md']));

    const mission = await getFileContent(ws.id, 'MISSION.md');
    const text: string = mission.content;
    expect(text).toContain('Ship a Rust CLI tool for log parsing at work');
    expect(text).toContain('Parse 1GB logs under 2s');
    expect(text).toContain('4 hrs/week');
    expect(text).toContain('Async web servers');
    const order = ['## Why', '## Success looks like', '## Constraints', '## Out of scope'].map((h) => text.indexOf(h));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));

    const managed = managedWorkspaceDir(ws.id);
    for (const dir of ['lessons', 'learning-records', 'reference']) {
      expect(fs.existsSync(`${managed}/${dir}`)).toBe(true);
    }
  });
});

test('boundary workspace names, duplicate names, and over-limit mission fields [S01_003, S01_004, S01_005]', async ({ page }) => {
  const longName =
    'AWS & Linux: Production Debugging / SRE Prep (2026) — Deep Dive Track 01234567890123456789012345';

  for (const ws of await listWorkspaces()) {
    if (ws.id.startsWith('rust-cli') || ws.displayName === longName) await deleteWorkspace(ws.id);
  }

  await test.step('existing Rust CLI plus a second UI submission gets a distinct slug', async () => {
    const first = await createWorkspace({ name: 'Rust CLI', why: 'Original workspace that must stay untouched.' });
    expect(first.status).toBe(201);
    const originalId = first.body.workspace.id as string;
    const originalMissionBefore = await getFileContent(originalId, 'MISSION.md');

    await openCreateDialog(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name', { exact: true }).fill('Rust CLI');
    await dialog.getByLabel('Why', { exact: true }).fill('Second workspace with the same display name.');
    await dialog.getByRole('button', { name: 'Save workspace', exact: true }).click();

    await expect(page).toHaveURL(/\/w\/rust-cli-2\/today\/?$/);
    const list = await listWorkspaces();
    expect(list.some((w) => w.id === originalId)).toBe(true);
    expect(list.some((w) => w.id === 'rust-cli-2')).toBe(true);
    const originalMissionAfter = await getFileContent(originalId, 'MISSION.md');
    expect(originalMissionAfter.content).toBe(originalMissionBefore.content);
  });

  await test.step('100-character special-character name normalizes to a safe slug', async () => {
    await openCreateDialog(page);
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name', { exact: true }).fill(longName);
    await dialog.getByLabel('Why', { exact: true }).fill('Practice long workspace names and slug normalization.');
    await dialog.getByRole('button', { name: 'Save workspace', exact: true }).click();
    await expect(page).toHaveURL(/\/w\/[a-z0-9-]+\/today\/?$/);
    await expect(page.getByRole('heading', { level: 1, name: "Today's session" })).toBeVisible();

    const list = await listWorkspaces();
    const created = list.find((w) => w.displayName === longName);
    expect(created).toBeTruthy();
    expect(created.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(created.id.length).toBeLessThanOrEqual(64);
    expect(created.importedFromPath).toBeNull();
  });

  await test.step('Why over 4000 characters is rejected without creating a workspace [S01_005]', async () => {
    const before = await workspaceIds();
    const result = await createWorkspace({
      name: 'Overlong Why Workspace',
      why: 'x'.repeat(50_000),
    });
    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('VALIDATION_ERROR');
    expect(result.body.error.details?.fieldErrors?.why ?? '').toMatch(/4000|character|long/i);
    const after = await workspaceIds();
    expect([...after].filter((id) => !before.has(id))).toEqual([]);
  });
});

test('import rejects invalid folders, initializes minimal ones, and detects root GLOSSARY [S01_016, S01_017, S01_019]', async ({ page }) => {
  await test.step('folder with no workspace structure shows actionable error and creates nothing [S01_019]', async () => {
    const before = await workspaceIds();
    await submitImportPath(page, workspaceFixturePath('not-teach'));
    await expect(
      page.getByText(
        'No recognizable workspace files found in that folder. Choose a folder containing MISSION.md, REVIEW.md, lessons, or learning records.',
      ),
    ).toBeVisible();
    expect(await workspaceIds()).toEqual(before);
  });

  await test.step('minimal MISSION.md-only folder imports and initializes missing files [S01_017]', async () => {
    const before = await workspaceIds();
    const sourcePath = workspaceFixturePath('minimal');
    await submitImportPath(page, sourcePath);
    await expect(
      page.getByText(
        'Imported a safe copy: 0 lessons, 0 learning records, 0 active reviews (0 due), 0 retired, and 0 sessions. Source folder untouched.',
      ),
    ).toBeVisible();
    const ws = await waitForNewWorkspace(before, sourcePath);
    expect(ws.counts).toMatchObject({
      lessons: 0,
      learningRecords: 0,
      activeReviews: 0,
      retiredReviews: 0,
      sessionLogs: 0,
    });
    const files = (await getFiles(ws.id)).map((f) => f.path);
    expect(files).toEqual(expect.arrayContaining(['MISSION.md', 'NOTES.md', 'RESOURCES.md', 'REVIEW.md']));
    const managed = managedWorkspaceDir(ws.id);
    for (const dir of ['lessons', 'learning-records', 'reference']) {
      expect(fs.existsSync(`${managed}/${dir}`)).toBe(true);
    }
  });

  await test.step('root GLOSSARY.md is copied and indexed [S01_016]', async () => {
    const before = await workspaceIds();
    const sourcePath = workspaceFixturePath('root-glossary');
    await submitImportPath(page, sourcePath);
    await expect(page.getByText(/Imported a safe copy: 0 lessons/)).toBeVisible();
    const ws = await waitForNewWorkspace(before, sourcePath);
    const files = (await getFiles(ws.id)).map((f) => f.path);
    expect(files).toContain('GLOSSARY.md');
    const content = await getFileContent(ws.id, 'GLOSSARY.md');
    expect(content.content).toContain('Pipeline');
  });
});

test('import previous-day workspace copies safely with counts, skips symlinks, and leaves source untouched [S01_011, S01_012, S01_014, S01_015]', async ({ page }) => {
  const previousDayPath = workspaceFixturePath('previous-day');
  const sourceSnapshotBefore = snapshotDirectory(previousDayPath);

  let firstWorkspace: any;
  await test.step('import previous-day fixture through the hub dialog', async () => {
    const before = await workspaceIds();
    await submitImportPath(page, previousDayPath);
    await expect(
      page.getByText(
        'Imported a safe copy: 10 lessons, 2 learning records, 3 active reviews (2 due), 1 retired, and 2 sessions. Source folder untouched.',
      ),
    ).toBeVisible();
    firstWorkspace = await waitForNewWorkspace(before, previousDayPath);
    expect(firstWorkspace.id).toMatch(/^previous-day(?:-\d+)?$/);
    // Workspace appears in the hub card list.
    await expect(
      page.getByRole('button', { name: `Open ${firstWorkspace.displayName}` }).first(),
    ).toBeVisible();
  });

  await test.step('managed copy contains only allowlisted workspace files and correct counts', async () => {
    expect(await listLessons(firstWorkspace.id)).toHaveLength(10);
    const files = (await getFiles(firstWorkspace.id)).map((f) => f.path);
    expect(files.filter((p) => p.startsWith('lessons/'))).toHaveLength(0); // lessons are served via /lessons, not the editor list
    expect(files).toEqual(expect.arrayContaining(['MISSION.md', 'NOTES.md', 'RESOURCES.md', 'REVIEW.md']));
    const reviews = await getReviews(firstWorkspace.id);
    expect(reviews.active).toHaveLength(3);
    expect(reviews.retired).toHaveLength(1);

    const managedFiles = listFilesRecursive(managedWorkspaceDir(firstWorkspace.id));
    expect(managedFiles.some((f) => f.includes('.kilo') || f.includes('.DS_Store'))).toBe(false);
    expect(managedFiles).toContain('reference/glossary.md');
    expect(managedFiles.filter((f) => f.startsWith('learning-records/'))).toHaveLength(2);
  });

  await test.step('source folder is bit-for-bit untouched (content and mtimes)', async () => {
    expect(snapshotDirectory(previousDayPath)).toEqual(sourceSnapshotBefore);
  });

  await test.step('re-import creates a separate managed copy without touching the first [S01_014]', async () => {
    const firstManagedSnapshot = snapshotDirectory(managedWorkspaceDir(firstWorkspace.id));
    const before = await workspaceIds();
    await submitImportPath(page, previousDayPath);
    await expect(page.getByText(/Imported a safe copy: 10 lessons/)).toBeVisible();
    const second = await waitForNewWorkspace(before, previousDayPath);
    expect(second.id).not.toBe(firstWorkspace.id);
    expect(second.id).toMatch(/^previous-day-\d+$/);
    expect(snapshotDirectory(managedWorkspaceDir(firstWorkspace.id))).toEqual(firstManagedSnapshot);
    expect(snapshotDirectory(previousDayPath)).toEqual(sourceSnapshotBefore);
  });

  await test.step('symlink pointing outside the source is skipped with a warning [S01_012]', async () => {
    const before = await workspaceIds();
    const symlinkPath = workspaceFixturePath('with-symlink');
    await submitImportPath(page, symlinkPath);
    await expect(
      page.getByText(
        'Imported a safe copy: 1 lessons, 0 learning records, 0 active reviews (0 due), 0 retired, and 0 sessions. Source folder untouched.',
      ),
    ).toBeVisible();
    await expect(page.getByText(/Skipped symlink lessons\/escape\.html/)).toBeVisible();
    const ws = await waitForNewWorkspace(before, symlinkPath);
    const lessons = await listLessons(ws.id);
    expect(lessons.map((l) => l.filename)).toEqual(['0001-safe-lesson.html']);
    const managed = managedWorkspaceDir(ws.id);
    expect(fs.existsSync(`${managed}/lessons/escape.html`)).toBe(false);
  });
});

test('unreadable folder shows permission panel and creates no workspace [S01_018]', async ({ page }) => {
  const before = await workspaceIds();
  await submitImportPath(page, workspaceFixturePath('unreadable'));
  await expect(
    page.getByText(
      'Beez cannot read that folder. Grant read permission in macOS settings or choose another folder.',
    ),
  ).toBeVisible();
  expect(await workspaceIds()).toEqual(before);
});

test('switching to a workspace with a missing managed folder offers broken-entry removal [S01_009]', async ({ page }) => {
  const name = `Missing Folder ${Date.now()}`;
  const created = await createWorkspaceOk({ name, why: 'Temporary workspace for missing folder recovery.' });
  fs.rmSync(managedWorkspaceDir(created.id), { recursive: true, force: true });

  await gotoHub(page);
  await expect(page.getByRole('article', { name }).getByText('Folder missing', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: `Open ${name}`, exact: true }).click();
  await expect(
    page
      .getByText(`The managed folder for ${name} is missing on disk. Remove this entry or import the workspace again.`)
      .first(),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Remove broken entry', exact: true }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByRole('heading', { name: 'Remove workspace?' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove workspace', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: `Open ${name}`, exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Workspaces' })).toBeVisible();
  expect((await listWorkspaces()).some((w) => w.id === created.id)).toBe(false);
});

test('removing a workspace asks for confirmation and deletes only the managed copy', async ({ page }) => {
  const name = 'Remove Me Workspace';
  const created = await createWorkspace({ name, why: 'Temporary workspace for removal confirmation.' });
  expect(created.status).toBe(201);
  const ws = created.body.workspace;

  await gotoHub(page);
  const removeButton = page.getByRole('button', { name: `Remove ${name}`, exact: true });
  await removeButton.click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByRole('heading', { name: 'Remove workspace?' })).toBeVisible();
  await expect(dialog.getByText(/This deletes the managed copy of Remove Me Workspace/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove workspace', exact: true }).click();

  await expect(page.getByRole('button', { name: `Remove ${name}`, exact: true })).toHaveCount(0);
  expect((await listWorkspaces()).some((w) => w.id === ws.id)).toBe(false);
  expect(fs.existsSync(managedWorkspaceDir(ws.id))).toBe(false);
});
