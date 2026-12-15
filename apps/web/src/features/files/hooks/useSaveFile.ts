import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SaveFileRequest, SaveFileResponse } from '@beez/contracts';
import { saveFile } from '../api/files-api';
import { filesKeys } from './filesKeys';
import { todayKeys } from '../../today/hooks/todayKeys';
import { dashboardKeys } from '../../dashboard/hooks/dashboardKeys';
import { workspaceKeys } from '../../workspaces/hooks/workspaceKeys';

interface SaveFileVariables {
  workspaceId: string;
  body: SaveFileRequest;
}

export function useSaveFile(
  options?: Omit<UseMutationOptions<SaveFileResponse, Error, SaveFileVariables>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, body }) => saveFile(workspaceId, body),
    onSuccess: (...params) => {
      const { workspaceId } = params[1];
      void queryClient.invalidateQueries({ queryKey: filesKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: todayKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      options?.onSuccess?.(...params);
    },
  });
}
