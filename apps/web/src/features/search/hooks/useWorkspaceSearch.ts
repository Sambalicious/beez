import { useQuery } from '@tanstack/react-query';
import { searchWorkspace } from '../api/search-api';
import { searchKeys } from './searchKeys';

export function useWorkspaceSearch(workspaceId: string | undefined, query: string, enabled: boolean) {
  return useQuery({
    queryKey: searchKeys.query(workspaceId ?? '', query),
    queryFn: ({ signal }) => searchWorkspace(workspaceId ?? '', query, signal),
    enabled: Boolean(workspaceId) && enabled && query.length > 0,
  });
}
