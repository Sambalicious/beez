import { useQuery } from '@tanstack/react-query';
import { readFile } from '../api/files-api';
import { filesKeys } from './filesKeys';

export function useFileContent(workspaceId: string | undefined, path: string | null) {
  return useQuery({
    queryKey: filesKeys.content(workspaceId ?? '', path ?? ''),
    queryFn: ({ signal }) => readFile(workspaceId ?? '', path ?? '', signal),
    enabled: Boolean(workspaceId && path),
  });
}
