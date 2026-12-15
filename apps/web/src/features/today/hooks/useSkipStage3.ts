import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SkipStage3Response } from '@beez/contracts';
import { skipStage3 } from '../api/today-api';
import { todayKeys } from './todayKeys';

export function useSkipStage3(
  workspaceId: string,
  options?: Omit<UseMutationOptions<SkipStage3Response, Error, void>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: () => skipStage3(workspaceId),
    onSuccess: (...params) => {
      queryClient.setQueryData(todayKeys.detail(workspaceId), params[0]);
      void queryClient.invalidateQueries({ queryKey: todayKeys.all(workspaceId) });
      options?.onSuccess?.(...params);
    },
  });
}
