import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation } from '@tanstack/react-query';
import type { AiProviderId, TestAiConnectionResponse } from '@beez/contracts';
import { testAiConnection } from '../api/ai-api';

export function useTestAiConnection(
  options?: Omit<UseMutationOptions<TestAiConnectionResponse, Error, AiProviderId | undefined>, 'mutationFn'>,
) {
  return useMutation({
    ...options,
    mutationFn: (provider) => testAiConnection(provider),
  });
}
