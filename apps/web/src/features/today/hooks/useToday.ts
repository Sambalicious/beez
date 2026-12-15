import { useQuery } from '@tanstack/react-query';
import { getToday } from '../api/today-api';
import { todayKeys } from './todayKeys';

export function useToday(workspaceId: string | undefined) {
  return useQuery({
    queryKey: todayKeys.detail(workspaceId ?? ''),
    queryFn: ({ signal }) => getToday(workspaceId ?? '', signal),
    enabled: Boolean(workspaceId),
  });
}
