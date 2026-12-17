import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, waitFor, within } from './render';
import { apiError, server } from './server';
import { aiStatus, offlineAiStatus, testConnectionSuccess } from './fixtures';

describe('AI and app settings', () => {
  it('shows provider cards, disables unconfigured providers with env guidance and has no secret inputs (S04_012, S04_014)', async () => {
    renderApp('/settings');

    expect(await screen.findByRole('heading', { level: 1, name: 'AI & app settings' })).toBeInTheDocument();
    expect(await screen.findByRole('article', { name: 'Ollama (local default)' })).toBeInTheDocument();
    expect(screen.getAllByText('Ollama (local default)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('http://127.0.0.1:11434').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('Not configured. Set ANTHROPIC_API_KEY in your environment and restart Beez.').length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('Not configured').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('/Users/me/Library/Application Support/Beez')).toBeInTheDocument();

    const useButtons = screen.getAllByRole('button', { name: 'Use this provider' });
    expect(useButtons).toHaveLength(2);
    for (const button of useButtons) {
      expect(button).toBeDisabled();
    }
    const main = screen.getByRole('main');
    expect(main.querySelector('input[type="password"]')).toBeNull();
    expect(main.querySelector('input[type="text"], input:not([type])')).toBeNull();
  });

  it('reports a successful connection test with provider, model and latency (S04_015)', async () => {
    const user = userEvent.setup();
    let testedProvider: unknown = null;
    server.use(
      http.post('*/v1/ai/test', async ({ request }) => {
        const body = (await request.json()) as { provider?: string };
        testedProvider = body.provider;
        return HttpResponse.json(testConnectionSuccess());
      }),
    );
    renderApp('/settings');

    await screen.findByRole('article', { name: 'Ollama (local default)' });
    await user.click(screen.getByRole('button', { name: 'Test connection' }));

    expect(await screen.findByText('Connected to ollama (gemma4:12b-it-qat) in 42 ms.')).toBeInTheDocument();
    await waitFor(() => expect(testedProvider).toBe('ollama'));
  });

  it('reports an actionable connection failure from a 503 (S04_016)', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('*/v1/ai/test', () =>
        apiError(503, 'AI_UNAVAILABLE', 'Ollama is not running. Start Ollama and try again.', {
          provider: 'ollama',
          model: 'gemma4:12b-it-qat',
          baseUrl: 'http://127.0.0.1:11434',
          reachable: false,
          modelAvailable: false,
          latencyMs: 0,
        }),
      ),
    );
    renderApp('/settings');

    await screen.findByRole('article', { name: 'Ollama (local default)' });
    await user.click(screen.getByRole('button', { name: 'Test connection' }));

    expect(
      await screen.findByText(
        'Could not reach ollama. Ollama is not running. Start Ollama and try again. Fix the configuration and try again.',
      ),
    ).toBeInTheDocument();
  });

  it('refreshes the active provider card and shell pill after a failed connection test (S04_016, S04_017)', async () => {
    const user = userEvent.setup();
    let available = true;
    let statusCalls = 0;
    server.use(
      http.get('*/v1/ai/status', () => {
        statusCalls += 1;
        return HttpResponse.json(available ? aiStatus() : offlineAiStatus());
      }),
      http.post('*/v1/ai/test', () => {
        available = false;
        return apiError(503, 'AI_UNAVAILABLE', 'Ollama is not running. Start Ollama and try again.', {
          provider: 'ollama',
          model: 'gemma4:12b-it-qat',
          baseUrl: 'http://127.0.0.1:11434',
          reachable: false,
          modelAvailable: false,
          latencyMs: 0,
        });
      }),
    );
    renderApp('/settings');

    await screen.findByRole('article', { name: 'Ollama (local default)' });
    expect(screen.getByText('Available')).toBeInTheDocument();
    expect((await screen.findAllByText('AI ready')).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Test connection' }));

    expect(
      await screen.findByText(
        'Could not reach ollama. Ollama is not running. Start Ollama and try again. Fix the configuration and try again.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByText('Unavailable')).toBeInTheDocument();
    expect(screen.queryByText('Available')).not.toBeInTheDocument();
    expect((await screen.findAllByText('AI offline')).length).toBeGreaterThan(0);
    expect(screen.queryByText('AI ready')).not.toBeInTheDocument();
    expect(statusCalls).toBeGreaterThanOrEqual(2);
  });

  it('activates a configured non-active provider through PATCH (S04_013)', async () => {
    const user = userEvent.setup();
    const base = aiStatus();
    const configuredProviders = base.providers.map((provider) =>
      provider.id === 'anthropic' ? { ...provider, configured: true, envHint: null } : provider,
    );
    let patched: unknown = null;
    let activeId = 'ollama';
    const statusFor = () => ({
      ...base,
      provider: activeId,
      model: activeId === 'anthropic' ? 'claude-sonnet-5-5' : 'gemma4:12b-it-qat',
      baseUrl: activeId === 'anthropic' ? 'https://api.anthropic.com' : 'http://127.0.0.1:11434',
      providers: configuredProviders.map((provider) => ({ ...provider, active: provider.id === activeId })),
    });
    server.use(
      http.get('*/v1/ai/status', () => HttpResponse.json(statusFor())),
      http.patch('*/v1/ai/provider', async ({ request }) => {
        patched = await request.json();
        activeId = 'anthropic';
        return HttpResponse.json(statusFor());
      }),
    );
    renderApp('/settings');

    const anthropicCard = await screen.findByRole('article', { name: 'Anthropic (env)' });
    await user.click(within(anthropicCard).getByRole('button', { name: 'Use this provider' }));

    await waitFor(() => expect(patched).toEqual({ provider: 'anthropic' }));
    expect(await screen.findByText('Active provider set to Anthropic (env).')).toBeInTheDocument();
    const updatedCard = screen.getByRole('article', { name: 'Anthropic (env)' });
    expect(within(updatedCard).getByText('Active')).toBeInTheDocument();
  });
});
