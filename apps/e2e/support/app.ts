import { expect, type Locator, type Page } from '@playwright/test';

/** Navigate to the Workspace hub and wait for its heading. */
export async function gotoHub(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Workspaces' })).toBeVisible();
}

/** Open a workspace-scoped route directly by workspace id. */
export async function openWorkspaceRoute(page: Page, workspaceId: string, sub: string): Promise<void> {
  await page.goto(`/w/${workspaceId}/${sub}`);
}

/** Click a primary sidebar navigation item by its visible label. */
export async function clickNav(page: Page, name: string): Promise<void> {
  const link = page.getByRole('link', { name, exact: true }).first();
  if (await link.count()) {
    await link.click();
  } else {
    await page.getByRole('button', { name, exact: true }).first().click();
  }
}

/** Open the Create workspace dialog from the hub. */
export async function openCreateDialog(page: Page): Promise<void> {
  await gotoHub(page);
  await page.getByRole('button', { name: 'Create workspace', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Create workspace' })).toBeVisible();
}

/** Open the Import dialog and submit a folder path through the visible path input. */
export async function submitImportPath(page: Page, folderPath: string): Promise<void> {
  await gotoHub(page);
  await page.getByRole('button', { name: 'Import existing workspace', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const input = dialog.getByRole('textbox').first();
  await input.fill(folderPath);
  await dialog.getByRole('button', { name: /import/i }).last().click();
}


/** Click a link inside the sandboxed lesson iframe after scrolling settles. */
export async function clickLessonLink(locator: Locator, page: Page): Promise<void> {
  await locator.scrollIntoViewIfNeeded();
  await page.waitForTimeout(80);
  await locator.click();
}
