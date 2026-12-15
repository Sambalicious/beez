import type { DashboardResponse } from '@beez/contracts';
import { apiFetch } from '../../../shared/api/client';

export function getDashboard(workspaceId: string, signal?: AbortSignal): Promise<DashboardResponse> {
  return apiFetch<DashboardResponse>(`/workspaces/${encodeURIComponent(workspaceId)}/dashboard`, { signal });
}
