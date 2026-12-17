import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  CreateReviewItemRequest,
  ReviewMutationResponse,
  UpdateReviewItemRequest,
} from '@beez/contracts';
import {
  createReviewItem,
  resetReviewItem,
  retireReviewItem,
  updateReviewItem,
} from '../api/files-api';
import { dashboardKeys } from '../../dashboard/hooks/dashboardKeys';
import { searchKeys } from '../../search/hooks/searchKeys';
import { todayKeys } from '../../today/hooks/todayKeys';
import { workspaceKeys } from '../../workspaces/hooks/workspaceKeys';
import { filesKeys } from './filesKeys';

function useInvalidateReviewQueries() {
  const queryClient = useQueryClient();
  return (workspaceId: string) => {
    void queryClient.invalidateQueries({ queryKey: filesKeys.all(workspaceId) });
    void queryClient.invalidateQueries({ queryKey: dashboardKeys.all(workspaceId) });
    void queryClient.invalidateQueries({ queryKey: todayKeys.all(workspaceId) });
    void queryClient.invalidateQueries({ queryKey: searchKeys.all(workspaceId) });
    void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
  };
}

interface CreateReviewVariables {
  workspaceId: string;
  body: CreateReviewItemRequest;
}

interface UpdateReviewVariables {
  workspaceId: string;
  itemNumber: number;
  body: UpdateReviewItemRequest;
}

interface ReviewActionVariables {
  workspaceId: string;
  itemNumber: number;
}

export function useCreateReviewItem(
  options?: Omit<UseMutationOptions<ReviewMutationResponse, Error, CreateReviewVariables>, 'mutationFn'>,
) {
  const invalidate = useInvalidateReviewQueries();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, body }) => createReviewItem(workspaceId, body),
    onSuccess: (...params) => {
      invalidate(params[1].workspaceId);
      options?.onSuccess?.(...params);
    },
  });
}

export function useUpdateReviewItem(
  options?: Omit<UseMutationOptions<ReviewMutationResponse, Error, UpdateReviewVariables>, 'mutationFn'>,
) {
  const invalidate = useInvalidateReviewQueries();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, itemNumber, body }) => updateReviewItem(workspaceId, itemNumber, body),
    onSuccess: (...params) => {
      invalidate(params[1].workspaceId);
      options?.onSuccess?.(...params);
    },
  });
}

export function useRetireReviewItem(
  options?: Omit<UseMutationOptions<ReviewMutationResponse, Error, ReviewActionVariables>, 'mutationFn'>,
) {
  const invalidate = useInvalidateReviewQueries();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, itemNumber }) => retireReviewItem(workspaceId, itemNumber),
    onSuccess: (...params) => {
      invalidate(params[1].workspaceId);
      options?.onSuccess?.(...params);
    },
  });
}

export function useResetReviewItem(
  options?: Omit<UseMutationOptions<ReviewMutationResponse, Error, ReviewActionVariables>, 'mutationFn'>,
) {
  const invalidate = useInvalidateReviewQueries();
  return useMutation({
    ...options,
    mutationFn: ({ workspaceId, itemNumber }) => resetReviewItem(workspaceId, itemNumber),
    onSuccess: (...params) => {
      invalidate(params[1].workspaceId);
      options?.onSuccess?.(...params);
    },
  });
}
