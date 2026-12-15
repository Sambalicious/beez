import { useQuery } from '@tanstack/react-query';
import { getDashboard } from '../api/dashboard-api';
import { dashboardKeys } from './dashboardKeys';

export function useDashboard(workspaceId: string | undefined) {
  return useQuery({
    queryKey: dashboardKeys.all(workspaceId ?? ''),
    queryFn: ({ signal }) => getDashboard(workspaceId ?? '', signal),
    enabled: Boolean(workspaceId),
  });
}
