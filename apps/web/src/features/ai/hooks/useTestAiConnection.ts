import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AiProviderId, TestAiConnectionResponse } from '@beez/contracts';
import { testAiConnection } from '../api/ai-api';
import { aiKeys } from './aiKeys';

export function useTestAiConnection(
  options?: Omit<UseMutationOptions<TestAiConnectionResponse, Error, AiProviderId | undefined>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: (provider) => testAiConnection(provider),
    onSettled: (...params) => {
      void queryClient.invalidateQueries({ queryKey: aiKeys.status() });
      options?.onSettled?.(...params);
    },
  });
}
