import { useQuery } from '@tanstack/react-query';
import { listLessons } from '../api/lessons-api';
import { lessonsKeys } from './lessonsKeys';

export function useLessons(workspaceId: string | undefined) {
  return useQuery({
    queryKey: lessonsKeys.list(workspaceId ?? ''),
    queryFn: ({ signal }) => listLessons(workspaceId ?? '', signal),
    enabled: Boolean(workspaceId),
  });
}
