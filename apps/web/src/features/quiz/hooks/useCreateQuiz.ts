import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateQuizRequest, CreateQuizResponse } from '@beez/contracts';
import { createQuiz } from '../api/quiz-api';
import { todayKeys } from '../../today/hooks/todayKeys';

interface CreateQuizVariables {
  workspaceId: string;
  body: CreateQuizRequest;
}

export function useCreateQuiz(
  options?: Omit<UseMutationOptions<CreateQuizResponse, Error, CreateQuizVariables>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, body }) => createQuiz(workspaceId, body),
    onSuccess: (...params) => {
      void queryClient.invalidateQueries({ queryKey: todayKeys.all(params[1].workspaceId) });
      options?.onSuccess?.(...params);
    },
  });
}
