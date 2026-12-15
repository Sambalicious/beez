import type { ReadFileResponse } from '@beez/contracts';
import { ApiError, apiFetch, isApiError } from '../../../shared/api/client';

function candidatePaths(relativePath: string): string[] {
  const clean = relativePath.replace(/^\/+/, '');
  if (clean.startsWith('reference/')) return [clean];
  if (clean === 'GLOSSARY.md') return ['reference/GLOSSARY.md', 'GLOSSARY.md'];
  return [`reference/${clean}`];
}

export async function readReferenceFile(
  workspaceId: string,
  relativePath: string,
  signal?: AbortSignal,
): Promise<ReadFileResponse> {
  let lastError: unknown = null;
  for (const candidate of candidatePaths(relativePath)) {
    try {
      return await apiFetch<ReadFileResponse>(
        `/workspaces/${encodeURIComponent(workspaceId)}/files/content?path=${encodeURIComponent(candidate)}`,
        { signal },
      );
    } catch (error) {
      lastError = error;
      if (!isApiError(error, 'FILE_NOT_FOUND')) throw error;
    }
  }
  throw lastError ??
    new ApiError({
      code: 'FILE_NOT_FOUND',
      message: 'Requested workspace file was not found.',
      status: 404,
      details: null,
    });
}
