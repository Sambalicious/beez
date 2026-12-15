import type {
  CompleteQuizResponse,
  CreateQuizRequest,
  CreateQuizResponse,
  GetQuizResponse,
  SubmitAnswerRequest,
  SubmitAnswerResponse,
} from '@beez/contracts';
import { apiFetch } from '../../../shared/api/client';

const base = (workspaceId: string) => `/workspaces/${encodeURIComponent(workspaceId)}/quizzes`;

export function createQuiz(workspaceId: string, body: CreateQuizRequest): Promise<CreateQuizResponse> {
  return apiFetch<CreateQuizResponse>(base(workspaceId), { method: 'POST', body });
}

export function getQuiz(workspaceId: string, quizId: string, signal?: AbortSignal): Promise<GetQuizResponse> {
  return apiFetch<GetQuizResponse>(`${base(workspaceId)}/${encodeURIComponent(quizId)}`, { signal });
}

export function submitAnswer(
  workspaceId: string,
  quizId: string,
  body: SubmitAnswerRequest,
): Promise<SubmitAnswerResponse> {
  return apiFetch<SubmitAnswerResponse>(`${base(workspaceId)}/${encodeURIComponent(quizId)}/answers`, {
    method: 'POST',
    body,
  });
}

export function completeQuiz(workspaceId: string, quizId: string): Promise<CompleteQuizResponse> {
  return apiFetch<CompleteQuizResponse>(`${base(workspaceId)}/${encodeURIComponent(quizId)}/complete`, {
    method: 'POST',
    body: {},
  });
}
