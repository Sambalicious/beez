import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CourseRunResponse, StartCourseRunRequest } from '@beez/contracts';
import { startCourseRun } from '../api/lessons-api';
import { lessonsKeys } from './lessonsKeys';

interface StartCourseRunVariables {
  workspaceId: string;
  body: StartCourseRunRequest;
}

export function useStartCourseRun(
  options?: Omit<
    UseMutationOptions<CourseRunResponse, Error, StartCourseRunVariables>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, body }) => startCourseRun(workspaceId, body),
    onSuccess: (...params) => {
      const { workspaceId } = params[1];
      queryClient.setQueryData(lessonsKeys.courseRun(workspaceId), { run: params[0].run });
      options?.onSuccess?.(...params);
    },
  });
}
