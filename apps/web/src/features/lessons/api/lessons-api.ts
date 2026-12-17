import type {
  CourseRunResponse,
  DeleteLessonResponse,
  GenerateLessonRequest,
  GenerateLessonResponse,
  GetCourseRunResponse,
  GetLessonResponse,
  LessonQaNotesResponse,
  LessonQaRequest,
  LessonQaResponse,
  LessonQaThreadResponse,
  ListLessonsResponse,
  ResumeCourseRunRequest,
  StartCourseRunRequest,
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

export function getCourseRun(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<GetCourseRunResponse> {
  return apiFetch<GetCourseRunResponse>(`${base(workspaceId)}/course-run`, { signal });
}

export function startCourseRun(
  workspaceId: string,
  body: StartCourseRunRequest,
): Promise<CourseRunResponse> {
  return apiFetch<CourseRunResponse>(`${base(workspaceId)}/course-run/start`, {
    method: 'POST',
    body,
  });
}

export function resumeCourseRun(
  workspaceId: string,
  body: ResumeCourseRunRequest = {},
): Promise<CourseRunResponse> {
  return apiFetch<CourseRunResponse>(`${base(workspaceId)}/course-run/resume`, {
    method: 'POST',
    body,
  });
}

export function stopCourseRun(workspaceId: string): Promise<CourseRunResponse> {
  return apiFetch<CourseRunResponse>(`${base(workspaceId)}/course-run/stop`, {
    method: 'POST',
  });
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

export function getLessonQaThread(
  workspaceId: string,
  lessonId: string,
  signal?: AbortSignal,
): Promise<LessonQaThreadResponse> {
  return apiFetch<LessonQaThreadResponse>(`${base(workspaceId)}/${encodeURIComponent(lessonId)}/qa`, { signal });
}

export function appendQaAnswerToNotes(
  workspaceId: string,
  lessonId: string,
  messageId: string,
): Promise<LessonQaNotesResponse> {
  return apiFetch<LessonQaNotesResponse>(
    `${base(workspaceId)}/${encodeURIComponent(lessonId)}/qa/${encodeURIComponent(messageId)}/notes`,
    { method: 'POST' },
  );
}
