import type {
  ListFilesResponse,
  ListReviewsResponse,
  ReadFileResponse,
  SaveFileRequest,
  SaveFileResponse,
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
