import type { ErrorCode } from '@beez/contracts';
import { ApiError, errorMessage, type ApiErrorCode } from '../../../shared/api/client';
import { copy, type CopyKey } from '../../../shared/copy/copy';

const IMPORT_ERROR_COPY = {
  PERMISSION_DENIED: 'hub.import.permission',
  INVALID_WORKSPACE: 'hub.import.invalid',
} satisfies Partial<Record<ErrorCode, CopyKey>>;

export function importErrorCopy(error: unknown): string {
  if (error instanceof ApiError) {
    const code: ApiErrorCode = error.code;
    if (Object.hasOwn(IMPORT_ERROR_COPY, code)) {
      const key = IMPORT_ERROR_COPY[code as keyof typeof IMPORT_ERROR_COPY];
      return copy(key);
    }
    return error.message;
  }
  return errorMessage(error, 'Import failed. Try again.');
}
