import { useQuery } from '@tanstack/react-query';
import { getLesson } from '../api/lessons-api';
import { lessonsKeys } from './lessonsKeys';

export function useLesson(workspaceId: string | undefined, lessonId: string | undefined) {
  return useQuery({
    queryKey: lessonsKeys.detail(workspaceId ?? '', lessonId ?? ''),
    queryFn: ({ signal }) => getLesson(workspaceId ?? '', lessonId ?? '', signal),
    enabled: Boolean(workspaceId && lessonId),
  });
}
