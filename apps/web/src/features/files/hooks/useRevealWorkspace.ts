import { useQueryClient } from '@tanstack/react-query';
import { getDesktopBridge } from '../../../shared/desktop/bridge';
import { getWorkspace } from '../../workspaces/api/workspaces-api';
import { workspaceKeys } from '../../workspaces/hooks/workspaceKeys';

export function useRevealWorkspace(workspaceId: string) {
  const queryClient = useQueryClient();
  const bridge = getDesktopBridge();

  const revealWorkspace = async () => {
    if (!bridge) return;
    try {
      const response = await queryClient.fetchQuery({
        queryKey: workspaceKeys.detail(workspaceId),
        queryFn: ({ signal }) => getWorkspace(workspaceId, signal),
      });
      await bridge.revealWorkspace(response.workspace.rootPath);
    } catch {
      // Missing folders surface through the workspace hub alert.
    }
  };

  return { canReveal: Boolean(bridge), revealWorkspace };
}
