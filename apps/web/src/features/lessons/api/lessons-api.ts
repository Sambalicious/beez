import type {
  DeleteLessonResponse,
  GenerateLessonRequest,
  GenerateLessonResponse,
  GetLessonResponse,
  LessonQaRequest,
  LessonQaResponse,
  ListLessonsResponse,
} from '@beez/contracts';
import { apiFetch } from '../../../shared/api/client';

const base = (workspaceId: string) => `/workspaces/${encodeURIComponent(workspaceId)}/lessons`;

export function listLessons(workspaceId: string, signal?: AbortSignal): Promise<ListLessonsResponse> {
  return apiFetch<ListLessonsResponse>(base(workspaceId), { signal });
}

export function generateLesson(workspaceId: string, body: GenerateLessonRequest): Promise<GenerateLessonResponse> {
  return apiFetch<GenerateLessonResponse>(`${base(workspaceId)}/generate`, { method: 'POST', body });
}

export function getLesson(workspaceId: string, lessonId: string, signal?: AbortSignal): Promise<GetLessonResponse> {
  return apiFetch<GetLessonResponse>(`${base(workspaceId)}/${encodeURIComponent(lessonId)}`, { signal });
}

export function deleteLesson(workspaceId: string, lessonId: string): Promise<DeleteLessonResponse> {
  return apiFetch<DeleteLessonResponse>(`${base(workspaceId)}/${encodeURIComponent(lessonId)}`, { method: 'DELETE' });
}

export function askLessonQuestion(
  workspaceId: string,
  lessonId: string,
  body: LessonQaRequest,
): Promise<LessonQaResponse> {
  return apiFetch<LessonQaResponse>(`${base(workspaceId)}/${encodeURIComponent(lessonId)}/qa`, {
    method: 'POST',
    body,
  });
}
