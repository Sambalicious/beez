import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateWorkspaceRequest, CreateWorkspaceResponse } from '@beez/contracts';
import { createWorkspace } from '../api/workspaces-api';
import { workspaceKeys } from './workspaceKeys';

export function useCreateWorkspace(
  options?: Omit<UseMutationOptions<CreateWorkspaceResponse, Error, CreateWorkspaceRequest>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: createWorkspace,
    onSuccess: (...params) => {
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      options?.onSuccess?.(...params);
    },
  });
}
