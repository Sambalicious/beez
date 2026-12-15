import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ImportWorkspaceRequest, ImportWorkspaceResponse } from '@beez/contracts';
import { importWorkspace } from '../api/workspaces-api';
import { workspaceKeys } from './workspaceKeys';

export function useImportWorkspace(
  options?: Omit<UseMutationOptions<ImportWorkspaceResponse, Error, ImportWorkspaceRequest>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: importWorkspace,
    onSuccess: (...params) => {
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      options?.onSuccess?.(...params);
    },
  });
}
