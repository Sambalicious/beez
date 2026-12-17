import type {
  CreateReviewItemRequest,
  ListFilesResponse,
  ListReviewsResponse,
  ReadFileResponse,
  ReviewMutationResponse,
  SaveFileRequest,
  SaveFileResponse,
  UpdateReviewItemRequest,
} from '@beez/contracts';
import { apiFetch } from '../../../shared/api/client';

const base = (workspaceId: string) => `/workspaces/${encodeURIComponent(workspaceId)}`;

export function listFiles(workspaceId: string, signal?: AbortSignal): Promise<ListFilesResponse> {
  return apiFetch<ListFilesResponse>(`${base(workspaceId)}/files`, { signal });
}

export function readFile(workspaceId: string, path: string, signal?: AbortSignal): Promise<ReadFileResponse> {
  return apiFetch<ReadFileResponse>(
    `${base(workspaceId)}/files/content?path=${encodeURIComponent(path)}`,
    { signal },
  );
}

export function saveFile(workspaceId: string, body: SaveFileRequest): Promise<SaveFileResponse> {
  return apiFetch<SaveFileResponse>(`${base(workspaceId)}/files/content`, { method: 'PUT', body });
}

export function listReviews(workspaceId: string, signal?: AbortSignal): Promise<ListReviewsResponse> {
  return apiFetch<ListReviewsResponse>(`${base(workspaceId)}/reviews`, { signal });
}

export function createReviewItem(
  workspaceId: string,
  body: CreateReviewItemRequest,
): Promise<ReviewMutationResponse> {
  return apiFetch<ReviewMutationResponse>(`${base(workspaceId)}/reviews`, { method: 'POST', body });
}

export function updateReviewItem(
  workspaceId: string,
  itemNumber: number,
  body: UpdateReviewItemRequest,
): Promise<ReviewMutationResponse> {
  return apiFetch<ReviewMutationResponse>(`${base(workspaceId)}/reviews/${itemNumber}`, {
    method: 'PATCH',
    body,
  });
}

export function retireReviewItem(workspaceId: string, itemNumber: number): Promise<ReviewMutationResponse> {
  return apiFetch<ReviewMutationResponse>(`${base(workspaceId)}/reviews/${itemNumber}/retire`, {
    method: 'POST',
  });
}

export function resetReviewItem(workspaceId: string, itemNumber: number): Promise<ReviewMutationResponse> {
  return apiFetch<ReviewMutationResponse>(`${base(workspaceId)}/reviews/${itemNumber}/reset`, {
    method: 'POST',
  });
}
