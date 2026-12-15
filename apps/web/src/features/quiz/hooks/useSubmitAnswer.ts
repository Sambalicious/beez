import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SubmitAnswerRequest, SubmitAnswerResponse } from '@beez/contracts';
import { submitAnswer } from '../api/quiz-api';
import { todayKeys } from '../../today/hooks/todayKeys';
import { dashboardKeys } from '../../dashboard/hooks/dashboardKeys';
import { filesKeys } from '../../files/hooks/filesKeys';
import { workspaceKeys } from '../../workspaces/hooks/workspaceKeys';

interface SubmitAnswerVariables {
  workspaceId: string;
  quizId: string;
  body: SubmitAnswerRequest;
}

export function useSubmitAnswer(
  options?: Omit<UseMutationOptions<SubmitAnswerResponse, Error, SubmitAnswerVariables>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, quizId, body }) => submitAnswer(workspaceId, quizId, body),
    onSuccess: (...params) => {
      const { workspaceId } = params[1];
      void queryClient.invalidateQueries({ queryKey: todayKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: filesKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      options?.onSuccess?.(...params);
    },
  });
}
