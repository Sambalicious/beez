import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DeleteWorkspaceResponse } from '@beez/contracts';
import { deleteWorkspace } from '../api/workspaces-api';
import { workspaceKeys } from './workspaceKeys';

export function useDeleteWorkspace(
  options?: Omit<UseMutationOptions<DeleteWorkspaceResponse, Error, string>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: deleteWorkspace,
    onSuccess: (...params) => {
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      options?.onSuccess?.(...params);
    },
  });
}
