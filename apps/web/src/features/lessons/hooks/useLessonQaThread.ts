import { useQuery } from '@tanstack/react-query';
import { getLessonQaThread } from '../api/lessons-api';
import { lessonsKeys } from './lessonsKeys';

export function useLessonQaThread(workspaceId: string, lessonId: string, enabled = true) {
  return useQuery({
    queryKey: lessonsKeys.qa(workspaceId, lessonId),
    queryFn: ({ signal }) => getLessonQaThread(workspaceId, lessonId, signal),
    enabled: Boolean(workspaceId && lessonId) && enabled,
  });
}
