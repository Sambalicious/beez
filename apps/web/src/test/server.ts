import { http, HttpResponse } from 'msw/http';
import { setupServer } from 'msw/node';
import type { ErrorCode } from '@beez/contracts';
import { aiStatus } from './fixtures';

export function apiError(
  status: number,
  code: ErrorCode,
  message: string,
  details: Record<string, unknown> | null = null,
) {
  return HttpResponse.json({ error: { code, message, details } }, { status });
}

export const defaultHandlers = [
  http.get('*/v1/ai/status', () => HttpResponse.json(aiStatus())),
  http.get('*/v1/workspaces', () => HttpResponse.json({ workspaces: [] })),
  http.get('*/v1/workspaces/:workspaceId/lessons/course-run', () => HttpResponse.json({ run: null })),
  http.get('*/v1/workspaces/:workspaceId/lessons/:lessonId/qa', ({ params }) =>
    HttpResponse.json({ lessonId: params.lessonId, messages: [] }),
  ),
];

export const server = setupServer(...defaultHandlers);
