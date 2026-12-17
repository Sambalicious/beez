import type { SearchResponse } from '@beez/contracts';
import { apiFetch } from '../../../shared/api/client';

const base = (workspaceId: string) => `/workspaces/${encodeURIComponent(workspaceId)}`;

export function searchWorkspace(
  workspaceId: string,
  query: string,
  signal?: AbortSignal,
): Promise<SearchResponse> {
  return apiFetch<SearchResponse>(`${base(workspaceId)}/search?q=${encodeURIComponent(query)}`, { signal });
}
