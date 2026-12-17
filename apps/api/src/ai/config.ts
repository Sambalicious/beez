import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AiProviderId } from '@beez/contracts';
import { atomicWriteFileSync } from '../fs-utils';

export type EnvMap = Record<string, string | undefined>;

export interface ProviderConfig {
  id: AiProviderId;
  label: string;
  baseUrl: string;
  model: string;
  configured: boolean;
  envVar: string | null;
  envHint: string | null;
}

export const PROVIDER_ORDER: AiProviderId[] = ['ollama', 'anthropic', 'openai-compatible'];

function trimmed(value: string | undefined): string {
  return (value ?? '').trim();
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

export function redactUrlCredentials(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return rawUrl;
  }
  if (!parsed.username && !parsed.password) return rawUrl;
  parsed.username = '';
  parsed.password = '';
  return parsed.toString();
}

export function getProviderConfig(id: AiProviderId, env: EnvMap): ProviderConfig {
  if (id === 'ollama') {
    return {
      id,
      label: 'Ollama (local default)',
      baseUrl: stripTrailingSlash(trimmed(env.OLLAMA_BASE_URL) || 'http://127.0.0.1:11434'),
      model: trimmed(env.BEEZ_OLLAMA_MODEL) || 'gemma4:12b-it-qat',
      configured: true,
      envVar: null,
      envHint: null,
    };
  }
  if (id === 'anthropic') {
    const configured = trimmed(env.ANTHROPIC_API_KEY).length > 0;
    return {
      id,
      label: 'Anthropic (env)',
      baseUrl: stripTrailingSlash(trimmed(env.ANTHROPIC_BASE_URL) || 'https://api.anthropic.com'),
      model: trimmed(env.BEEZ_ANTHROPIC_MODEL) || 'claude-sonnet-5-5',
      configured,
      envVar: 'ANTHROPIC_API_KEY',
      envHint: configured
        ? null
        : 'Not configured. Set ANTHROPIC_API_KEY in your environment and restart Beez.',
    };
  }
  const configured = trimmed(env.OPENAI_API_KEY).length > 0;
  return {
    id,
    label: 'OpenAI-compatible (env)',
    baseUrl: stripTrailingSlash(trimmed(env.OPENAI_BASE_URL) || 'https://api.openai.com/v1'),
    model: trimmed(env.BEEZ_OPENAI_MODEL) || 'gpt-4.1-mini',
    configured,
    envVar: 'OPENAI_API_KEY',
    envHint: configured
      ? null
      : 'Not configured. Set OPENAI_API_KEY in your environment and restart Beez.',
  };
}

export function getAllProviderConfigs(env: EnvMap): Record<AiProviderId, ProviderConfig> {
  return {
    ollama: getProviderConfig('ollama', env),
    anthropic: getProviderConfig('anthropic', env),
    'openai-compatible': getProviderConfig('openai-compatible', env),
  };
}

export function isProviderId(value: unknown): value is AiProviderId {
  return value === 'ollama' || value === 'anthropic' || value === 'openai-compatible';
}

export interface SettingsFile {
  activeProvider?: AiProviderId;
}

function settingsPath(dataDir: string): string {
  return join(dataDir, 'settings.json');
}

export function readSettings(dataDir: string): SettingsFile {
  const filePath = settingsPath(dataDir);
  if (!existsSync(filePath)) return {};
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return {};
    const raw = (parsed as { activeProvider?: unknown }).activeProvider;
    return isProviderId(raw) ? { activeProvider: raw } : {};
  } catch {
    return {};
  }
}

export function writeActiveProvider(dataDir: string, provider: AiProviderId): void {
  const existing = readSettings(dataDir);
  atomicWriteFileSync(settingsPath(dataDir), `${JSON.stringify({ ...existing, activeProvider: provider }, null, 2)}\n`);
}

export function resolveActiveProvider(dataDir: string, env: EnvMap): AiProviderId {
  const configs = getAllProviderConfigs(env);
  const fromEnv = trimmed(env.BEEZ_AI_PROVIDER);
  if (isProviderId(fromEnv) && configs[fromEnv].configured) return fromEnv;
  const fromSettings = readSettings(dataDir).activeProvider;
  if (fromSettings && configs[fromSettings].configured) return fromSettings;
  if (configs.anthropic.configured) return 'anthropic';
  if (configs['openai-compatible'].configured) return 'openai-compatible';
  return 'ollama';
}
