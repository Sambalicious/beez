import { useQuery } from '@tanstack/react-query';
import { readReferenceFile } from '../api/reference-api';

export function referenceKeys(workspaceId: string, relativePath: string) {
  return ['reference', workspaceId, relativePath] as const;
}

export function useReferenceFile(workspaceId: string | undefined, relativePath: string) {
  return useQuery({
    queryKey: referenceKeys(workspaceId ?? '', relativePath),
    queryFn: ({ signal }) => readReferenceFile(workspaceId ?? '', relativePath, signal),
    enabled: Boolean(workspaceId && relativePath),
  });
}
