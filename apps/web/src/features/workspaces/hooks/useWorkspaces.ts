import { useQuery } from '@tanstack/react-query';
import { getWorkspaces } from '../api/workspaces-api';
import { workspaceKeys } from './workspaceKeys';

export function useWorkspaces() {
  return useQuery({
    queryKey: workspaceKeys.list(),
    queryFn: ({ signal }) => getWorkspaces(signal),
  });
}
