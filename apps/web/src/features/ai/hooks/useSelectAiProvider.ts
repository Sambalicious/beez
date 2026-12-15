import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AiProviderId, AiStatusResponse } from '@beez/contracts';
import { selectAiProvider } from '../api/ai-api';
import { aiKeys } from './aiKeys';

export function useSelectAiProvider(
  options?: Omit<UseMutationOptions<AiStatusResponse, Error, AiProviderId>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: selectAiProvider,
    onSuccess: (...params) => {
      queryClient.setQueryData(aiKeys.status(), params[0]);
      void queryClient.invalidateQueries({ queryKey: aiKeys.all });
      options?.onSuccess?.(...params);
    },
  });
}
