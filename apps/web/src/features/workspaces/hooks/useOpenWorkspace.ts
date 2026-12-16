import { useQueryClient } from '@tanstack/react-query';
import type { WorkspaceSummary } from '@beez/contracts';
import { errorMessage, isApiError } from '../../../shared/errors';
import { getWorkspace } from '../api/workspaces-api';
import { workspaceKeys } from './workspaceKeys';
import { setActiveWorkspaceId } from './useActiveWorkspace';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export function useOpenWorkspace() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [missingWorkspace, setMissingWorkspace] = useState<WorkspaceSummary | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const openWorkspace = async (workspace: WorkspaceSummary) => {
    setSwitchError(null);
    if (!workspace.directoryExists) {
      setMissingWorkspace(workspace);
      return;
    }
    try {
      await queryClient.fetchQuery({
        queryKey: workspaceKeys.detail(workspace.id),
        queryFn: ({ signal }) => getWorkspace(workspace.id, signal),
        staleTime: 0,
      });
      setActiveWorkspaceId(workspace.id);
      setMissingWorkspace(null);
      navigate(`/w/${workspace.id}/today`);
    } catch (error) {
      if (isApiError(error, 'WORKSPACE_DIR_MISSING')) {
        setMissingWorkspace(workspace);
        return;
      }
      setSwitchError(errorMessage(error, 'Could not open that workspace. Try again.'));
    }
  };

  return {
    openWorkspace,
    missingWorkspace,
    switchError,
    clearMissing: () => setMissingWorkspace(null),
  };
}
