import { expect } from '@playwright/test';
import { workspaceFixturePath } from './paths';

export const API_BASE = 'http://127.0.0.1:3141/v1';

export interface ApiResult<T = any> {
  status: number;
  body: T;
  text: string;
}

export async function apiRequest<T = any>(
  method: string,
  endpoint: string,
  options: { json?: unknown; rawBody?: string } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {};
  let body: string | undefined;
  if (options.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.json);
  } else if (options.rawBody !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = options.rawBody;
  }
  const res = await fetch(`${API_BASE}${endpoint}`, { method, headers, body });
  const text = await res.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  return { status: res.status, body: parsed as T, text };
}

export async function apiOk<T = any>(method: string, endpoint: string, options: { json?: unknown } = {}): Promise<T> {
  const result = await apiRequest<T>(method, endpoint, options);
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`API ${method} ${endpoint} failed with ${result.status}: ${result.text}`);
  }
  return result.body;
}

export async function listWorkspaces(): Promise<any[]> {
  const body = await apiOk<{ workspaces: any[] }>('GET', '/workspaces');
  return body.workspaces;
}

export async function deleteWorkspace(workspaceId: string): Promise<ApiResult> {
  return apiRequest('DELETE', `/workspaces/${encodeURIComponent(workspaceId)}`);
}

export async function deleteAllWorkspaces(): Promise<void> {
  for (const ws of await listWorkspaces()) {
    await deleteWorkspace(ws.id);
  }
}

export async function importWorkspace(sourcePath: string): Promise<ApiResult> {
  return apiRequest('POST', '/workspaces/import', { json: { sourcePath } });
}

export async function importFixture(name: string): Promise<any> {
  const result = await importWorkspace(workspaceFixturePath(name));
  expect(result.status, `import ${name}: ${result.text}`).toBe(201);
  return result.body.workspace;
}

export async function createWorkspace(payload: Record<string, unknown>): Promise<ApiResult> {
  return apiRequest('POST', '/workspaces', { json: payload });
}

export async function createWorkspaceOk(payload: Record<string, unknown>): Promise<any> {
  const result = await createWorkspace(payload);
  expect(result.status, `create workspace: ${result.text}`).toBe(201);
  return result.body.workspace;
}

export async function getToday(workspaceId: string): Promise<any> {
  return apiOk('GET', `/workspaces/${encodeURIComponent(workspaceId)}/today`);
}

export async function skipStage3(workspaceId: string): Promise<any> {
  return apiOk('POST', `/workspaces/${encodeURIComponent(workspaceId)}/today/skip-stage3`, {
    json: { confirmed: true },
  });
}

export async function getDashboard(workspaceId: string): Promise<any> {
  return apiOk('GET', `/workspaces/${encodeURIComponent(workspaceId)}/dashboard`);
}

export async function getFiles(workspaceId: string): Promise<any[]> {
  const body = await apiOk<{ files: any[] }>('GET', `/workspaces/${encodeURIComponent(workspaceId)}/files`);
  return body.files;
}

export async function getFileContent(workspaceId: string, filePath: string): Promise<any> {
  return apiOk(
    'GET',
    `/workspaces/${encodeURIComponent(workspaceId)}/files/content?path=${encodeURIComponent(filePath)}`,
  );
}

export async function saveFileContent(workspaceId: string, filePath: string, content: string): Promise<ApiResult> {
  return apiRequest('PUT', `/workspaces/${encodeURIComponent(workspaceId)}/files/content`, {
    json: { path: filePath, content },
  });
}

export async function getReviews(workspaceId: string): Promise<any> {
  return apiOk('GET', `/workspaces/${encodeURIComponent(workspaceId)}/reviews`);
}

export async function listLessons(workspaceId: string): Promise<any[]> {
  const body = await apiOk<{ lessons: any[] }>('GET', `/workspaces/${encodeURIComponent(workspaceId)}/lessons`);
  return body.lessons;
}

export async function getLesson(workspaceId: string, lessonId: string): Promise<any> {
  const body = await apiOk('GET', `/workspaces/${encodeURIComponent(workspaceId)}/lessons/${lessonId}`);
  return body.lesson;
}

export async function getAiStatus(): Promise<any> {
  return apiOk('GET', '/ai/status');
}

export async function createQuiz(workspaceId: string, type: string, lessonId: string | null = null): Promise<ApiResult> {
  return apiRequest('POST', `/workspaces/${encodeURIComponent(workspaceId)}/quizzes`, {
    json: { type, lessonId },
  });
}

export async function getQuiz(workspaceId: string, quizId: string): Promise<any> {
  return apiOk('GET', `/workspaces/${encodeURIComponent(workspaceId)}/quizzes/${quizId}`);
}
