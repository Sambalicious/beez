import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation } from '@tanstack/react-query';
import type { RefineMissionRequest, RefineMissionResponse } from '@beez/contracts';
import { refineMission } from '../api/workspaces-api';

export function useRefineMission(
  options?: Omit<UseMutationOptions<RefineMissionResponse, Error, RefineMissionRequest>, 'mutationFn'>,
) {
  return useMutation({
    ...options,
    mutationFn: refineMission,
  });
}
