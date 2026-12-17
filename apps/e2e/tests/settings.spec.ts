import { expect, test } from '@playwright/test';
import { getAiStatus } from '../support/api';
import { setAiOffline, setForce } from '../support/paths';

test.afterEach(async () => {
  setAiOffline(false);
  setForce(null);
});

test('AI settings shows Ollama active, unconfigured providers with env guidance, test connection success and offline failure [S04_012, S04_014, S04_015, S04_016, S04_017]', async ({ page }) => {
  await test.step('stub status is reachable and Ollama is the active provider', async () => {
    const status = await getAiStatus();
    expect(status.provider).toBe('ollama');
    expect(status.model).toBe('gemma4:12b-it-qat');
    expect(status.available).toBe(true);
    const anthropic = status.providers.find((p: any) => p.id === 'anthropic');
    const openai = status.providers.find((p: any) => p.id === 'openai-compatible');
    expect(anthropic.configured).toBe(false);
    expect(anthropic.envHint).toBe('Not configured. Set ANTHROPIC_API_KEY in your environment and restart Beez.');
    expect(openai.configured).toBe(false);
    expect(openai.envHint).toBe('Not configured. Set OPENAI_API_KEY in your environment and restart Beez.');
    // No secret values are exposed anywhere in the status payload.
    expect(JSON.stringify(status)).not.toMatch(/sk-[A-Za-z0-9]/);
  });

  await page.goto('/settings');

  await test.step('Ollama default card, base URL, and model are visible', async () => {
    await expect(page.getByRole('heading', { level: 1, name: 'AI & app settings' })).toBeVisible();
    await expect(page.getByText('Ollama (local default)').first()).toBeVisible();
    await expect(page.getByText('http://127.0.0.1:11435').first()).toBeVisible();
    await expect(page.getByText('gemma4:12b-it-qat').first()).toBeVisible();
    await expect(page.getByText('AI ready').first()).toBeVisible();
    await expect(page.getByText('How to configure a hosted API key').first()).toBeVisible();
    await page.getByText('How to configure a hosted API key').first().click();
    await expect(page.getByText('API keys stay in your environment. Beez never stores or displays them.')).toBeVisible();
  });

  await test.step('unconfigured hosted providers show env hints and cannot be activated, with no secret inputs [S04_014]', async () => {
    const anthropicCard = page.getByRole('article', { name: 'Anthropic (env)' });
    const openaiCard = page.getByRole('article', { name: 'OpenAI-compatible (env)' });
    await expect(anthropicCard).toBeVisible();
    await expect(openaiCard).toBeVisible();
    await expect(
      anthropicCard.getByText('Not configured. Set ANTHROPIC_API_KEY in your environment and restart Beez.').first(),
    ).toBeVisible();
    await expect(
      openaiCard.getByText('Not configured. Set OPENAI_API_KEY in your environment and restart Beez.').first(),
    ).toBeVisible();
    await expect(anthropicCard.getByRole('button', { name: 'Use this provider', exact: true })).toBeDisabled();
    await expect(openaiCard.getByRole('button', { name: 'Use this provider', exact: true })).toBeDisabled();
    // The configured Ollama provider is already active and shows no activate button.
    const ollamaCard = page.getByRole('article', { name: 'Ollama (local default)' });
    await expect(ollamaCard.getByRole('button', { name: 'Use this provider', exact: true })).toHaveCount(0);
    // No input collects a hosted API key.
    expect(await page.locator('input[type="password"]').count()).toBe(0);
    expect(await page.locator('input').count()).toBe(0);
  });

  await test.step('Test connection succeeds with model and latency [S04_015]', async () => {
    await page.getByRole('button', { name: 'Test connection', exact: true }).click();
    await expect(page.getByText(/Connected to .*gemma4:12b-it-qat\) in \d+ ms\./)).toBeVisible();
  });

  await test.step('with Ollama offline, pill shows AI offline and Test connection shows an actionable error [S04_016, S04_017]', async () => {
    setAiOffline(true);
    await page.reload();
    await expect(page.getByText('AI offline').first()).toBeVisible();
    await expect(page.getByText('AI ready')).toHaveCount(0);
    await page.getByRole('button', { name: 'Test connection', exact: true }).click();
    await expect(page.getByText(/Could not reach .*Fix the configuration and try again\./)).toBeVisible();
    const text = await page.locator('body').innerText();
    expect(text).toMatch(/Ollama is not running|Start Ollama|ollama pull|Ollama/i);
    expect(text).not.toMatch(/Connected to .*gemma4:12b-it-qat\) in \d+ ms\./);

    // Non-AI surfaces still load with the offline pill present.
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Workspaces' })).toBeVisible();
    await expect(page.getByText('AI offline').first()).toBeVisible();
  });
});

test('Test connection ignores repeated clicks while a check is in flight [S04_018]', async ({ page }) => {
  setForce({ tags_delay_ms: 1500 });
  await page.goto('/settings');
  const button = page.getByRole('button', { name: 'Test connection', exact: true });
  await expect(button).toBeEnabled({ timeout: 10_000 });

  await button.click();
  await expect(button).toBeDisabled();
  // A second click while disabled is ignored by the browser/UI.
  await button.click({ force: true, timeout: 500 }).catch(() => {});
  await expect(page.getByText(/Connected to .*gemma4:12b-it-qat\) in \d+ ms\./)).toBeVisible({ timeout: 10_000 });
  const successTexts = await page.getByText(/Connected to .*gemma4:12b-it-qat\) in \d+ ms\./).allTextContents();
  expect(successTexts).toHaveLength(1);
});
