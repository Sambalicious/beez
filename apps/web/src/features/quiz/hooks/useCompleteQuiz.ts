import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CompleteQuizResponse } from '@beez/contracts';
import { completeQuiz } from '../api/quiz-api';
import { todayKeys } from '../../today/hooks/todayKeys';
import { dashboardKeys } from '../../dashboard/hooks/dashboardKeys';
import { filesKeys } from '../../files/hooks/filesKeys';
import { lessonsKeys } from '../../lessons/hooks/lessonsKeys';
import { workspaceKeys } from '../../workspaces/hooks/workspaceKeys';

interface CompleteQuizVariables {
  workspaceId: string;
  quizId: string;
}

export function useCompleteQuiz(
  options?: Omit<UseMutationOptions<CompleteQuizResponse, Error, CompleteQuizVariables>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, quizId }) => completeQuiz(workspaceId, quizId),
    onSuccess: (...params) => {
      const { workspaceId } = params[1];
      void queryClient.invalidateQueries({ queryKey: todayKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: filesKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: lessonsKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      options?.onSuccess?.(...params);
    },
  });
}
