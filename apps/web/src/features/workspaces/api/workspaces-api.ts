import type {
  CreateWorkspaceRequest,
  CreateWorkspaceResponse,
  DeleteWorkspaceResponse,
  GetWorkspaceResponse,
  ImportWorkspaceRequest,
  ImportWorkspaceResponse,
  ListWorkspacesResponse,
  RefineMissionRequest,
  RefineMissionResponse,
} from '@beez/contracts';
import { apiFetch } from '../../../shared/api/client';

export function getWorkspaces(signal?: AbortSignal): Promise<ListWorkspacesResponse> {
  return apiFetch<ListWorkspacesResponse>('/workspaces', { signal });
}

export function getWorkspace(workspaceId: string, signal?: AbortSignal): Promise<GetWorkspaceResponse> {
  return apiFetch<GetWorkspaceResponse>(`/workspaces/${encodeURIComponent(workspaceId)}`, { signal });
}

export function createWorkspace(body: CreateWorkspaceRequest): Promise<CreateWorkspaceResponse> {
  return apiFetch<CreateWorkspaceResponse>('/workspaces', { method: 'POST', body });
}

export function refineMission(body: RefineMissionRequest): Promise<RefineMissionResponse> {
  return apiFetch<RefineMissionResponse>('/workspaces/refine-mission', { method: 'POST', body });
}

export function importWorkspace(body: ImportWorkspaceRequest): Promise<ImportWorkspaceResponse> {
  return apiFetch<ImportWorkspaceResponse>('/workspaces/import', { method: 'POST', body });
}

export function deleteWorkspace(workspaceId: string): Promise<DeleteWorkspaceResponse> {
  return apiFetch<DeleteWorkspaceResponse>(`/workspaces/${encodeURIComponent(workspaceId)}`, { method: 'DELETE' });
}
