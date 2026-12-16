import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CourseRunResponse } from '@beez/contracts';
import { stopCourseRun } from '../api/lessons-api';
import { lessonsKeys } from './lessonsKeys';

interface StopCourseRunVariables {
  workspaceId: string;
}

export function useStopCourseRun(
  options?: Omit<UseMutationOptions<CourseRunResponse, Error, StopCourseRunVariables>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId }) => stopCourseRun(workspaceId),
    onSuccess: (...params) => {
      const { workspaceId } = params[1];
      queryClient.setQueryData(lessonsKeys.courseRun(workspaceId), { run: params[0].run });
      options?.onSuccess?.(...params);
    },
  });
}
