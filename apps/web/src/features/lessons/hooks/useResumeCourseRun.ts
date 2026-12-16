import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  CourseRunResponse,
  ResumeCourseRunRequest,
} from '@beez/contracts';
import { resumeCourseRun } from '../api/lessons-api';
import { lessonsKeys } from './lessonsKeys';

interface ResumeCourseRunVariables {
  workspaceId: string;
  body?: ResumeCourseRunRequest;
}

export function useResumeCourseRun(
  options?: Omit<
    UseMutationOptions<CourseRunResponse, Error, ResumeCourseRunVariables>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, body }) => resumeCourseRun(workspaceId, body ?? {}),
    onSuccess: (...params) => {
      const { workspaceId } = params[1];
      queryClient.setQueryData(lessonsKeys.courseRun(workspaceId), { run: params[0].run });
      options?.onSuccess?.(...params);
    },
  });
}
