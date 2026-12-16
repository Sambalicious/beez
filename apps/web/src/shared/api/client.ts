import { ApiError, type ApiErrorCode, type ApiErrorInit } from '../errors';

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

function apiBase(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/v1`;
  }
  return '/v1';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readErrorPayload(payload: unknown, status: number): ApiErrorInit {
  if (isRecord(payload) && isRecord(payload.error)) {
    const { code, message, details } = payload.error;
    return {
      code: typeof code === 'string' ? (code as ApiErrorCode) : 'INTERNAL_ERROR',
      message: typeof message === 'string' ? message : 'An unexpected local server error occurred. Try again.',
      status,
      details: isRecord(details) ? details : null,
    };
  }
  return {
    code: status === 0 ? 'NETWORK_ERROR' : 'INTERNAL_ERROR',
    message:
      status === 0
        ? 'Beez local API is not reachable. Make sure the Beez server is running and try again.'
        : 'An unexpected local server error occurred. Try again.',
    status,
    details: null,
  };
}

export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal } = options;
  let response: Response;
  try {
    response = await fetch(`${apiBase()}${path}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new ApiError(readErrorPayload(null, 0));
  }

  if (!response.ok) {
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    throw new ApiError(readErrorPayload(payload, response.status));
  }

  if (response.status === 204) {
    return undefined as T;
  }
  const data: unknown = await response.json();
  return data as T;
}
