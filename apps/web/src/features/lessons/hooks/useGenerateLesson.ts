import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { GenerateLessonRequest, GenerateLessonResponse } from '@beez/contracts';
import { generateLesson } from '../api/lessons-api';
import { lessonsKeys } from './lessonsKeys';
import { dashboardKeys } from '../../dashboard/hooks/dashboardKeys';
import { workspaceKeys } from '../../workspaces/hooks/workspaceKeys';

interface GenerateLessonVariables {
  workspaceId: string;
  body: GenerateLessonRequest;
}

export function useGenerateLesson(
  options?: Omit<UseMutationOptions<GenerateLessonResponse, Error, GenerateLessonVariables>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, body }) => generateLesson(workspaceId, body),
    onSuccess: (...params) => {
      const { workspaceId } = params[1];
      void queryClient.invalidateQueries({ queryKey: lessonsKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: lessonsKeys.courseRun(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      options?.onSuccess?.(...params);
    },
  });
}
