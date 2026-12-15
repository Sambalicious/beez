import type { SkipStage3Response, TodaySessionResponse } from '@beez/contracts';
import { apiFetch } from '../../../shared/api/client';

const base = (workspaceId: string) => `/workspaces/${encodeURIComponent(workspaceId)}/today`;

export function getToday(workspaceId: string, signal?: AbortSignal): Promise<TodaySessionResponse> {
  return apiFetch<TodaySessionResponse>(base(workspaceId), { signal });
}

export function skipStage3(workspaceId: string): Promise<SkipStage3Response> {
  return apiFetch<SkipStage3Response>(`${base(workspaceId)}/skip-stage3`, {
    method: 'POST',
    body: { confirmed: true },
  });
}
