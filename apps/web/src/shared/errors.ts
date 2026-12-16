import type { ErrorCode } from '@beez/contracts';

export type ApiErrorCode = ErrorCode | 'NETWORK_ERROR';

export interface ApiErrorInit {
  code: ApiErrorCode;
  message: string;
  status: number;
  details: Record<string, unknown> | null;
}

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly details: Record<string, unknown> | null;

  constructor(init: ApiErrorInit) {
    super(init.message);
    this.name = 'ApiError';
    this.code = init.code;
    this.status = init.status;
    this.details = init.details;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isApiError(error: unknown, code?: ApiErrorCode): error is ApiError {
  if (!(error instanceof ApiError)) return false;
  return code === undefined || error.code === code;
}

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const details = error.details;
  if (!details || !isRecord(details.fieldErrors)) return {};
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(details.fieldErrors)) {
    if (typeof value === 'string') result[key] = value;
  }
  return result;
}
