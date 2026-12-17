import type { AiProviderId } from '@beez/contracts';
import { LIMITS } from '@beez/contracts';
import type { EnvMap, ProviderConfig } from './config';
import { getProviderConfig } from './config';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  timeoutMs: number;
  jsonMode: boolean;
  jsonSchema?: Record<string, unknown>;
  temperature?: number;
}

export interface ProviderCheckResult {
  reachable: boolean;
  modelAvailable: boolean;
  latencyMs: number;
  detail: string;
  errorMessage: string;
}

export class AiUnavailableError extends Error {
  readonly provider: AiProviderId;

  constructor(provider: AiProviderId, message: string) {
    super(message);
    this.name = 'AiUnavailableError';
    this.provider = provider;
  }
}

export class AiInvalidEnvelopeError extends Error {
  readonly provider: AiProviderId;

  constructor(provider: AiProviderId, message = 'Provider returned an unexpected response shape.') {
    super(message);
    this.name = 'AiInvalidEnvelopeError';
    this.provider = provider;
  }
}

export interface AiProviderAdapter {
  readonly id: AiProviderId;
  readonly config: ProviderConfig;
  check(timeoutMs: number, forTest: boolean): Promise<ProviderCheckResult>;
  chat(messages: ChatMessage[], options: ChatOptions): Promise<string>;
}

async function readCappedText(response: Response): Promise<string> {
  const maxBytes = LIMITS.MAX_AI_RESPONSE_BYTES;
  const body = response.body;
  if (!body) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('AI response exceeds the maximum allowed size.');
    }
    return text;
  }
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // ignore cancel failure on an oversized response
        }
        throw new Error('AI response exceeds the maximum allowed size.');
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return text;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore release failure after cancellation
    }
  }
}

function unavailableDetail(id: AiProviderId): string {
  if (id === 'ollama') return 'Ollama is not running. Start Ollama and try again.';
  if (id === 'anthropic') {
    return 'Could not reach Anthropic. Check ANTHROPIC_API_KEY and network access, then try again.';
  }
  return 'Could not reach the OpenAI-compatible endpoint. Check OPENAI_BASE_URL, OPENAI_API_KEY, and network access.';
}

function ollamaChatErrorMessage(status: number, rawBody: string): string {
  let detail = '';
  try {
    const parsed = JSON.parse(rawBody) as { error?: unknown };
    if (typeof parsed.error === 'string') detail = parsed.error.trim();
  } catch {
    // Non-JSON error bodies still get a status-specific message.
  }
  if (/context length|too long|exceeds.*context/i.test(detail)) {
    return 'The prompt is too long for Ollama. Shorten the lesson or request and try again.';
  }
  if (detail) {
    const clipped = detail.length > 240 ? `${detail.slice(0, 240)}...` : detail;
    return `Ollama could not complete the request (HTTP ${status}): ${clipped}`;
  }
  return `Ollama could not complete the request (HTTP ${status}). Check the Ollama logs and try again.`;
}

async function timedCheck(
  id: AiProviderId,
  model: string,
  timeoutMs: number,
  run: () => Promise<{ reachable: boolean; modelAvailable: boolean; missingDetail: string }>,
  forTest: boolean,
): Promise<ProviderCheckResult> {
  const started = Date.now();
  try {
    const result = await run();
    const latencyMs = Date.now() - started;
    if (!result.reachable) {
      return {
        reachable: false,
        modelAvailable: false,
        latencyMs,
        detail: unavailableDetail(id),
        errorMessage: unavailableDetail(id),
      };
    }
    if (!result.modelAvailable) {
      return {
        reachable: true,
        modelAvailable: false,
        latencyMs,
        detail: result.missingDetail,
        errorMessage: result.missingDetail,
      };
    }
    return {
      reachable: true,
      modelAvailable: true,
      latencyMs,
      detail: forTest
        ? `Connected to ${id} (${model}) in ${latencyMs} ms.`
        : `${id} reachable with model ${model}.`,
      errorMessage: '',
    };
  } catch {
    return {
      reachable: false,
      modelAvailable: false,
      latencyMs: Date.now() - started,
      detail: unavailableDetail(id),
      errorMessage: unavailableDetail(id),
    };
  }
}

const OLLAMA_CONTEXT_WINDOW = 32768;

function modelNameMatches(available: string[], wanted: string): boolean {
  if (available.length === 0) return true;
  const base = wanted.replace(/:latest$/, '');
  return available.some((name) => {
    const clean = name.replace(/:latest$/, '');
    return name === wanted || clean === base;
  });
}

export function createProviderAdapter(id: AiProviderId, env: EnvMap): AiProviderAdapter {
  const config = getProviderConfig(id, env);
  if (id === 'ollama') {
    return {
      id,
      config,
      async check(timeoutMs, forTest) {
        const started = Date.now();
        try {
          const response = await fetch(`${config.baseUrl}/api/tags`, {
            method: 'GET',
            signal: AbortSignal.timeout(timeoutMs),
          });
          const latencyMs = Date.now() - started;
          if (!response.ok) {
            return {
              reachable: false,
              modelAvailable: false,
              latencyMs,
              detail: unavailableDetail('ollama'),
              errorMessage: unavailableDetail('ollama'),
            };
          }
          const body = (await response.json()) as { models?: Array<{ name?: string; model?: string }> };
          const names = (body.models ?? [])
            .map((model) => model.name ?? model.model ?? '')
            .filter((name) => name.length > 0);
          const modelAvailable = modelNameMatches(names, config.model);
          if (!modelAvailable) {
            const notFound = `Model ${config.model} not found. Run: ollama pull ${config.model}`;
            const missing = `Model ${config.model} is not installed. Run: ollama pull ${config.model}`;
            return {
              reachable: true,
              modelAvailable: false,
              latencyMs,
              detail: forTest ? missing : notFound,
              errorMessage: missing,
            };
          }
          return {
            reachable: true,
            modelAvailable: true,
            latencyMs,
            detail: forTest
              ? `Connected to ollama (${config.model}) in ${latencyMs} ms.`
              : `Ollama reachable with model ${config.model}.`,
            errorMessage: '',
          };
        } catch {
          return {
            reachable: false,
            modelAvailable: false,
            latencyMs: Date.now() - started,
            detail: unavailableDetail('ollama'),
            errorMessage: unavailableDetail('ollama'),
          };
        }
      },
      async chat(messages, options) {
        let response: Response;
        try {
          response = await fetch(`${config.baseUrl}/api/chat`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              model: config.model,
              messages: messages.map((message) => ({ role: message.role, content: message.content })),
              stream: false,
              format: options.jsonSchema ?? 'json',
              // Structured lesson calls need fast, bounded responses; thinking and huge default contexts make local generation time out.
              think: false,
              options: {
                num_ctx: OLLAMA_CONTEXT_WINDOW,
                ...(options.temperature === undefined ? {} : { temperature: options.temperature }),
              },
            }),
            signal: AbortSignal.timeout(options.timeoutMs),
          });
        } catch (error) {
          if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
            throw new AiUnavailableError(
              'ollama',
              'Ollama took too long to respond. Try again with a shorter request or a smaller model.',
            );
          }
          throw new AiUnavailableError('ollama', unavailableDetail('ollama'));
        }
        if (!response.ok) {
          let errorBody: string;
          try {
            errorBody = await readCappedText(response);
          } catch {
            errorBody = '';
          }
          throw new AiUnavailableError('ollama', ollamaChatErrorMessage(response.status, errorBody));
        }
        let body: { message?: { content?: unknown } };
        try {
          body = JSON.parse(await readCappedText(response)) as { message?: { content?: unknown } };
        } catch {
          throw new AiInvalidEnvelopeError('ollama');
        }
        if (typeof body.message?.content !== 'string') {
          throw new AiInvalidEnvelopeError('ollama');
        }
        return body.message.content;
      },
    };
  }

  if (id === 'anthropic') {
    const apiKey = (env.ANTHROPIC_API_KEY ?? '').trim();
    return {
      id,
      config,
      async check(timeoutMs, forTest) {
        if (!config.configured) {
          return {
            reachable: false,
            modelAvailable: false,
            latencyMs: 0,
            detail: config.envHint ?? unavailableDetail('anthropic'),
            errorMessage: config.envHint ?? unavailableDetail('anthropic'),
          };
        }
        return timedCheck(
          'anthropic',
          config.model,
          timeoutMs,
          async () => {
            const response = await fetch(`${config.baseUrl}/v1/models`, {
              headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
              signal: AbortSignal.timeout(timeoutMs),
            });
            if (!response.ok) return { reachable: false, modelAvailable: false, missingDetail: '' };
            let ids: string[];
            try {
              const body = (await response.json()) as { data?: Array<{ id?: string }> };
              ids = (body.data ?? []).map((item) => item.id ?? '').filter(Boolean);
            } catch {
              ids = [];
            }
            const modelAvailable = modelNameMatches(ids, config.model);
            return {
              reachable: true,
              modelAvailable,
              missingDetail: `Model ${config.model} is not available for anthropic.`,
            };
          },
          forTest,
        );
      },
      async chat(messages, options) {
        if (!config.configured) {
          throw new AiUnavailableError(
            'anthropic',
            config.envHint ?? unavailableDetail('anthropic'),
          );
        }
        const system = messages
          .filter((message) => message.role === 'system')
          .map((message) => message.content)
          .join('\n\n');
        const conversation = messages
          .filter((message) => message.role !== 'system')
          .map((message) => ({ role: message.role, content: message.content }));
        let response: Response;
        try {
          response = await fetch(`${config.baseUrl}/v1/messages`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-api-key': apiKey,
              'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
              model: config.model,
              max_tokens: 4096,
              system,
              messages: conversation,
            }),
            signal: AbortSignal.timeout(options.timeoutMs),
          });
        } catch {
          throw new AiUnavailableError('anthropic', unavailableDetail('anthropic'));
        }
        if (!response.ok) {
          throw new AiUnavailableError('anthropic', unavailableDetail('anthropic'));
        }
        let body: { content?: Array<{ type?: string; text?: string }> };
        try {
          body = JSON.parse(await readCappedText(response)) as typeof body;
        } catch {
          throw new AiInvalidEnvelopeError('anthropic');
        }
        const text = (body.content ?? [])
          .filter((part) => part.type === 'text' && typeof part.text === 'string')
          .map((part) => part.text ?? '')
          .join('');
        if (!text) throw new AiInvalidEnvelopeError('anthropic');
        return text;
      },
    };
  }

  const apiKey = (env.OPENAI_API_KEY ?? '').trim();
  return {
    id: 'openai-compatible',
    config,
    async check(timeoutMs, forTest) {
      if (!config.configured) {
        return {
          reachable: false,
          modelAvailable: false,
          latencyMs: 0,
          detail: config.envHint ?? unavailableDetail('openai-compatible'),
          errorMessage: config.envHint ?? unavailableDetail('openai-compatible'),
        };
      }
      return timedCheck(
        'openai-compatible',
        config.model,
        timeoutMs,
        async () => {
          const response = await fetch(`${config.baseUrl}/models`, {
            headers: { authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(timeoutMs),
          });
          if (response.status === 404) {
            return { reachable: true, modelAvailable: true, missingDetail: '' };
          }
          if (!response.ok) return { reachable: false, modelAvailable: false, missingDetail: '' };
          let ids: string[];
          try {
            const body = (await response.json()) as { data?: Array<{ id?: string }> };
            ids = (body.data ?? []).map((item) => item.id ?? '').filter(Boolean);
          } catch {
            ids = [];
          }
          return {
            reachable: true,
            modelAvailable: modelNameMatches(ids, config.model),
            missingDetail: `Model ${config.model} is not available from the OpenAI-compatible endpoint.`,
          };
        },
        forTest,
      );
    },
    async chat(messages, options) {
      if (!config.configured) {
        throw new AiUnavailableError(
          'openai-compatible',
          config.envHint ?? unavailableDetail('openai-compatible'),
        );
      }
      let response: Response;
      try {
        response = await fetch(`${config.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            messages: messages.map((message) => ({ role: message.role, content: message.content })),
            response_format: { type: 'json_object' },
          }),
          signal: AbortSignal.timeout(options.timeoutMs),
        });
      } catch {
        throw new AiUnavailableError('openai-compatible', unavailableDetail('openai-compatible'));
      }
      if (!response.ok) {
        throw new AiUnavailableError('openai-compatible', unavailableDetail('openai-compatible'));
      }
      let body: { choices?: Array<{ message?: { content?: unknown } }> };
      try {
        body = JSON.parse(await readCappedText(response)) as typeof body;
      } catch {
        throw new AiInvalidEnvelopeError('openai-compatible');
      }
      const content = body.choices?.[0]?.message?.content;
      if (typeof content !== 'string') throw new AiInvalidEnvelopeError('openai-compatible');
      return content;
    },
  };
}
