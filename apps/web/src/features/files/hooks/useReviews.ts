import { useQuery } from '@tanstack/react-query';
import { listReviews } from '../api/files-api';
import { filesKeys } from './filesKeys';

export function useReviews(workspaceId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: filesKeys.reviews(workspaceId ?? ''),
    queryFn: ({ signal }) => listReviews(workspaceId ?? '', signal),
    enabled: Boolean(workspaceId) && enabled,
  });
}
