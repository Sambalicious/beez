import type { UseQueryOptions } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import type { AiStatusResponse } from '@beez/contracts';
import { getAiStatus } from '../api/ai-api';
import { aiKeys } from './aiKeys';

export function useAiStatus(options?: Omit<UseQueryOptions<AiStatusResponse>, 'queryKey' | 'queryFn'>) {
  return useQuery({
    staleTime: 30_000,
    ...options,
    queryKey: aiKeys.status(),
    queryFn: ({ signal }) => getAiStatus(signal),
  });
}
