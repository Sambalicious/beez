import { useQuery } from '@tanstack/react-query';
import { listFiles } from '../api/files-api';
import { filesKeys } from './filesKeys';

export function useFiles(workspaceId: string | undefined) {
  return useQuery({
    queryKey: filesKeys.list(workspaceId ?? ''),
    queryFn: ({ signal }) => listFiles(workspaceId ?? '', signal),
    enabled: Boolean(workspaceId),
  });
}
