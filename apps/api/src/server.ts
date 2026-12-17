import { join, resolve as resolvePath } from 'node:path';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import type { Server } from 'node:http';
import { Hono, type Context } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { createAdaptorServer } from '@hono/node-server';
import { z } from 'zod';
import {
  API_CONTRACT_VERSION,
  CreateQuizRequestSchema,
  CreateReviewItemRequestSchema,
  CreateWorkspaceRequestSchema,
  GenerateLessonRequestSchema,
  ImportWorkspaceRequestSchema,
  LessonQaRequestSchema,
  RefineMissionRequestSchema,
  ResumeCourseRunRequestSchema,
  SaveFileRequestSchema,
  SearchQuerySchema,
  StartCourseRunRequestSchema,
  SelectAiProviderRequestSchema,
  SkipStage3RequestSchema,
  SubmitAnswerRequestSchema,
  TestAiConnectionRequestSchema,
  UpdateReviewItemRequestSchema,
  type HealthResponse,
} from '@beez/contracts';
import { AppError, errorBody, validationError } from './errors';
import { openDatabase, closeDatabase } from './db';
import { createAiGateway } from './ai/gateway';
import type { Services } from './context';
import {
  createWorkspace,
  deleteWorkspace,
  getWorkspace,
  importWorkspace,
  listWorkspaces,
  refineMission,
} from './engine/workspaces';
import { getToday, skipStage3 } from './engine/today';
import { completeQuiz, createQuiz, getQuiz, submitAnswer } from './engine/quizzes';
import {
  answerLessonQuestion,
  appendQaAnswerToNotes,
  deleteLesson,
  generateLesson,
  getLesson,
  getLessonQaThread,
  listLessons,
} from './engine/lessons';
import {
  getCourseRun,
  isCourseRunActive,
  resumeCourseRun,
  startCourseRun,
  stopCourseRun,
} from './engine/course-runs';
import {
  createReviewItem,
  listReviews,
  listWorkspaceFiles,
  readWorkspaceFile,
  resetReviewItem,
  retireReviewItem,
  saveWorkspaceFile,
  updateReviewItem,
} from './engine/files';
import { searchWorkspace } from './engine/search';
import { getDashboard } from './engine/dashboard';
import { BRIDGE_SCRIPT_HASH } from './parsers/lessons';
import { fetchCoursePageWithNode, type CoursePageFetcher } from './course-fetch';

export interface ApiOptions {
  dataDir?: string;
  env?: Record<string, string | undefined>;
  now?: () => Date;
  webDistDir?: string;
  /** Override how public Udemy course pages are fetched (the desktop app uses a hidden browser window). */
  fetchCoursePage?: CoursePageFetcher;
}

export interface StartServerOptions extends ApiOptions {
  hostname?: string;
  port?: number;
}

// srcdoc iframes inherit this policy; allow only the exact nonce-bridge script from the lesson sanitizer.
const STATIC_CSP = `default-src 'self'; script-src 'self' '${BRIDGE_SCRIPT_HASH}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`;

const MAX_REQUEST_BODY_BYTES = 4 * 1024 * 1024;
const ALLOWED_HOST_RE = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i;
const ALLOWED_ORIGIN_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

function isAllowedOriginHeader(origin: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  return ALLOWED_ORIGIN_HOSTS.has(parsed.hostname.toLowerCase());
}

async function readCappedRequestBody(c: Context): Promise<string> {
  const contentLength = c.req.header('content-length');
  if (contentLength !== undefined) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > MAX_REQUEST_BODY_BYTES) {
      try {
        await c.req.raw.body?.cancel();
      } catch {
        // ignore cancel failure on an oversized request
      }
      throw new AppError(413, 'PAYLOAD_TOO_LARGE');
    }
  }
  const body = c.req.raw.body;
  if (!body) return '';
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REQUEST_BODY_BYTES) {
        try {
          await reader.cancel();
        } catch {
          // ignore cancel failure on an oversized request
        }
        throw new AppError(413, 'PAYLOAD_TOO_LARGE');
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return text;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore release failure after cancellation
    }
  }
}

async function readRequestText(c: Context): Promise<string> {
  const text = await readCappedRequestBody(c);
  if (text.trim().length > 0) {
    const contentType = (c.req.header('content-type') ?? '').split(';')[0]?.trim().toLowerCase();
    if (contentType !== 'application/json') {
      throw new AppError(400, 'INVALID_JSON');
    }
  }
  return text;
}

function fieldErrorsFromZod(
  error: z.ZodError,
  friendly?: (path: string, code: string, message: string) => string | null,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.map(String).join('.') || 'body';
    const mapped = friendly ? friendly(path, issue.code, issue.message) : null;
    if (!fieldErrors[path]) fieldErrors[path] = mapped ?? issue.message;
  }
  return fieldErrors;
}

function workspaceFieldMessage(path: string, code: string, message: string): string | null {
  if (path === 'name') {
    if (code === 'too_big') return 'Name must be at most 120 characters.';
    if (code === 'too_small' || code === 'invalid_type') return 'Name is required.';
  }
  if (path === 'why') {
    if (code === 'too_big') return 'Why must be at most 4000 characters.';
    if (code === 'too_small' || code === 'invalid_type') return 'Why is required.';
  }
  if (['successCriteria', 'constraints', 'outOfScope'].some((field) => path === field)) {
    if (code === 'too_big') return `${path} must have at most 20 items.`;
    if (code === 'invalid_type') return `${path} must be an array of strings.`;
  }
  const itemMatch = path.match(/^(successCriteria|constraints|outOfScope)\.(\d+)$/);
  if (itemMatch) {
    if (code === 'too_big') return `${path} must be at most 500 characters.`;
    if (code === 'too_small' || code === 'invalid_type') return `${path} must not be empty.`;
  }
  return message;
}

async function readJson<T>(
  c: Context,
  schema: z.ZodType<T>,
  options: {
    allowEmpty?: boolean;
    friendly?: (path: string, code: string, message: string) => string | null;
  } = {},
): Promise<T> {
  const text = await readRequestText(c);
  let raw: unknown = {};
  if (text.trim().length === 0) {
    if (!options.allowEmpty) throw new AppError(400, 'INVALID_JSON');
  } else {
    try {
      raw = JSON.parse(text) as unknown;
    } catch {
      throw new AppError(400, 'INVALID_JSON');
    }
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw validationError(fieldErrorsFromZod(parsed.error, options.friendly));
  }
  return parsed.data;
}

function reviewItemNumberParam(c: Context): number {
  const raw = c.req.param('itemNumber') ?? '';
  const itemNumber = Number.parseInt(raw, 10);
  if (!/^\d+$/.test(raw) || !Number.isFinite(itemNumber) || itemNumber <= 0) {
    throw new AppError(
      404,
      'REVIEW_ITEM_NOT_FOUND',
      `Review item #${raw} was not found in REVIEW.md.`,
      { itemNumber: raw },
    );
  }
  return itemNumber;
}

interface BuiltApp {
  app: Hono;
  close: () => void;
}

function buildApp(options: ApiOptions): BuiltApp {
  const env = options.env ?? process.env;
  const dataDir = options.dataDir ?? env.BEEZ_DATA_DIR ?? join(homedir(), '.beez');
  const now = options.now ?? (() => new Date());
  const db = openDatabase(dataDir);
  const gateway = createAiGateway({ dataDir, env });
  const services: Services = {
    dataDir,
    env,
    now,
    db,
    gateway,
    fetchCoursePage: options.fetchCoursePage ?? fetchCoursePageWithNode,
  };

  const app = new Hono();

  app.use('*', async (c, next) => {
    const hostHeader = c.req.header('host');
    let host: string;
    if (hostHeader !== undefined) {
      host = hostHeader.trim();
    } else {
      try {
        host = new URL(c.req.url).host;
      } catch {
        host = '';
      }
    }
    if (!ALLOWED_HOST_RE.test(host)) {
      return c.json(
        errorBody(new AppError(403, 'PATH_FORBIDDEN', 'Request host is not allowed.')),
        403,
      );
    }
    const origin = c.req.header('origin');
    if (origin !== undefined && !isAllowedOriginHeader(origin)) {
      return c.json(
        errorBody(new AppError(403, 'PATH_FORBIDDEN', 'Request origin is not allowed.')),
        403,
      );
    }
    await next();
  });

  app.use('*', async (c, next) => {
    await next();
    if (!c.req.path.startsWith('/v1')) {
      c.header('X-Content-Type-Options', 'nosniff');
      c.header('Referrer-Policy', 'no-referrer');
      c.header('Content-Security-Policy', STATIC_CSP);
    }
    if (env.NODE_ENV !== 'test') {
      console.log(`${c.req.method} ${c.req.path} ${c.res.status}`);
    }
  });

  app.onError((err, c) => {
    let appError: AppError;
    if (err instanceof AppError) {
      appError = err;
    } else {
      appError = new AppError(500, 'INTERNAL_ERROR');
    }
    return c.json(errorBody(appError), appError.status as 400 | 403 | 404 | 409 | 413 | 422 | 500 | 502 | 503);
  });

  app.get('/v1/health', async (c) => {
    const aiAvailable = await gateway.isAvailable(1500);
    const response: HealthResponse = {
      ok: true,
      version: API_CONTRACT_VERSION,
      aiAvailable,
    };
    return c.json(response, 200);
  });

  // Workspaces
  app.get('/v1/workspaces', (c) => c.json(listWorkspaces(services), 200));

  app.post('/v1/workspaces', async (c) => {
    const input = await readJson(c, CreateWorkspaceRequestSchema, {
      friendly: workspaceFieldMessage,
    });
    const response = createWorkspace(services, input);
    return c.json(response, 201);
  });

  app.post('/v1/workspaces/refine-mission', async (c) => {
    const input = await readJson(c, RefineMissionRequestSchema, {
      friendly: workspaceFieldMessage,
    });
    const response = await refineMission(services, input);
    return c.json(response, 200);
  });

  app.post('/v1/workspaces/import', async (c) => {
    const input = await readJson(c, ImportWorkspaceRequestSchema);
    const response = importWorkspace(services, input.sourcePath);
    return c.json(response, 201);
  });

  app.get('/v1/workspaces/:workspaceId', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    return c.json(getWorkspace(services, workspaceId), 200);
  });

  app.delete('/v1/workspaces/:workspaceId', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    return c.json(deleteWorkspace(services, workspaceId), 200);
  });

  // Today
  app.get('/v1/workspaces/:workspaceId/today', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    return c.json(await getToday(services, workspaceId), 200);
  });

  app.post('/v1/workspaces/:workspaceId/today/skip-stage3', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    await readJson(c, SkipStage3RequestSchema);
    return c.json(await skipStage3(services, workspaceId), 200);
  });

  // Quizzes
  app.post('/v1/workspaces/:workspaceId/quizzes', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const input = await readJson(c, CreateQuizRequestSchema);
    const result = await createQuiz(services, workspaceId, input);
    return c.json(result.body, result.status);
  });

  app.get('/v1/workspaces/:workspaceId/quizzes/:quizId', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const quizId = c.req.param('quizId') ?? '';
    return c.json(getQuiz(services, workspaceId, quizId), 200);
  });

  app.post('/v1/workspaces/:workspaceId/quizzes/:quizId/answers', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const quizId = c.req.param('quizId') ?? '';
    const input = await readJson(c, SubmitAnswerRequestSchema);
    return c.json(await submitAnswer(services, workspaceId, quizId, input), 200);
  });

  app.post('/v1/workspaces/:workspaceId/quizzes/:quizId/complete', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const quizId = c.req.param('quizId') ?? '';
    const text = await readRequestText(c);
    if (text.trim().length > 0) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text) as unknown;
      } catch {
        throw new AppError(400, 'INVALID_JSON');
      }
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw validationError({ body: 'Request body must be a JSON object.' });
      }
    }
    return c.json(await completeQuiz(services, workspaceId, quizId), 200);
  });

  // Lessons
  app.get('/v1/workspaces/:workspaceId/lessons', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    return c.json(listLessons(services, workspaceId), 200);
  });

  app.post('/v1/workspaces/:workspaceId/lessons/generate', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    if (isCourseRunActive(services, workspaceId)) {
      throw new AppError(
        409,
        'GENERATION_IN_PROGRESS',
        'A whole-course run is in progress for this workspace.',
      );
    }
    const input = await readJson(c, GenerateLessonRequestSchema);
    return c.json(await generateLesson(services, workspaceId, input), 201);
  });

  app.get('/v1/workspaces/:workspaceId/lessons/course-run', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    return c.json(getCourseRun(services, workspaceId), 200);
  });

  app.post('/v1/workspaces/:workspaceId/lessons/course-run/start', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const input = await readJson(c, StartCourseRunRequestSchema, {
      friendly: (path, code) => {
        if (path === 'courseUrl') {
          if (code === 'too_small' || code === 'invalid_type') {
            return 'Enter a public Udemy course link.';
          }
          if (code === 'too_big') return 'Udemy course link must be at most 500 characters.';
        }
        if (path === 'topicFocus' && code === 'too_big') {
          return 'Topic focus must be at most 200 characters.';
        }
        return null;
      },
    });
    return c.json(await startCourseRun(services, workspaceId, input), 202);
  });

  app.post('/v1/workspaces/:workspaceId/lessons/course-run/resume', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const input = await readJson(c, ResumeCourseRunRequestSchema, { allowEmpty: true });
    return c.json(await resumeCourseRun(services, workspaceId, input), 202);
  });

  app.post('/v1/workspaces/:workspaceId/lessons/course-run/stop', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    return c.json(await stopCourseRun(services, workspaceId), 200);
  });

  app.get('/v1/workspaces/:workspaceId/lessons/:lessonId', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const lessonId = c.req.param('lessonId') ?? '';
    if (!/^\d{4}$/.test(lessonId)) {
      throw new AppError(
        404,
        'LESSON_NOT_FOUND',
        `Lesson ${lessonId} was not found in this workspace. Return to Lessons to pick another file.`,
        { lessonId },
      );
    }
    return c.json(getLesson(services, workspaceId, lessonId), 200);
  });

  app.delete('/v1/workspaces/:workspaceId/lessons/:lessonId', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const lessonId = c.req.param('lessonId') ?? '';
    if (!/^\d{4}$/.test(lessonId)) {
      throw new AppError(
        404,
        'LESSON_NOT_FOUND',
        `Lesson ${lessonId} was not found in this workspace. Return to Lessons to pick another file.`,
        { lessonId },
      );
    }
    return c.json(await deleteLesson(services, workspaceId, lessonId), 200);
  });

  app.get('/v1/workspaces/:workspaceId/lessons/:lessonId/qa', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const lessonId = c.req.param('lessonId') ?? '';
    if (!/^\d{4}$/.test(lessonId)) {
      throw new AppError(
        404,
        'LESSON_NOT_FOUND',
        `Lesson ${lessonId} was not found in this workspace. Return to Lessons to pick another file.`,
        { lessonId },
      );
    }
    return c.json(getLessonQaThread(services, workspaceId, lessonId), 200);
  });

  app.post('/v1/workspaces/:workspaceId/lessons/:lessonId/qa/:messageId/notes', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const lessonId = c.req.param('lessonId') ?? '';
    const messageId = c.req.param('messageId') ?? '';
    if (!/^\d{4}$/.test(lessonId)) {
      throw new AppError(
        404,
        'LESSON_NOT_FOUND',
        `Lesson ${lessonId} was not found in this workspace. Return to Lessons to pick another file.`,
        { lessonId },
      );
    }
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(messageId)) {
      throw new AppError(404, 'QA_MESSAGE_NOT_FOUND', undefined, { messageId });
    }
    return c.json(await appendQaAnswerToNotes(services, workspaceId, lessonId, messageId), 200);
  });

  app.post('/v1/workspaces/:workspaceId/lessons/:lessonId/qa', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const lessonId = c.req.param('lessonId') ?? '';
    const input = await readJson(c, LessonQaRequestSchema);
    if (!/^\d{4}$/.test(lessonId)) {
      throw new AppError(
        404,
        'LESSON_NOT_FOUND',
        `Lesson ${lessonId} was not found in this workspace. Return to Lessons to pick another file.`,
        { lessonId },
      );
    }
    return c.json(await answerLessonQuestion(services, workspaceId, lessonId, input), 200);
  });

  // Files and reviews
  app.get('/v1/workspaces/:workspaceId/files', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    return c.json(listWorkspaceFiles(services, workspaceId), 200);
  });

  app.get('/v1/workspaces/:workspaceId/files/content', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const pathParam = c.req.query('path');
    if (pathParam === undefined || pathParam.length === 0) {
      throw validationError({ path: 'path query parameter is required.' });
    }
    return c.json(readWorkspaceFile(services, workspaceId, pathParam), 200);
  });

  app.put('/v1/workspaces/:workspaceId/files/content', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const input = await readJson(c, SaveFileRequestSchema);
    return c.json(await saveWorkspaceFile(services, workspaceId, input), 200);
  });

  app.get('/v1/workspaces/:workspaceId/reviews', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    return c.json(listReviews(services, workspaceId), 200);
  });

  app.post('/v1/workspaces/:workspaceId/reviews', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const input = await readJson(c, CreateReviewItemRequestSchema);
    return c.json(await createReviewItem(services, workspaceId, input), 201);
  });

  app.patch('/v1/workspaces/:workspaceId/reviews/:itemNumber', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const itemNumber = reviewItemNumberParam(c);
    const input = await readJson(c, UpdateReviewItemRequestSchema);
    return c.json(await updateReviewItem(services, workspaceId, itemNumber, input), 200);
  });

  app.post('/v1/workspaces/:workspaceId/reviews/:itemNumber/retire', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const itemNumber = reviewItemNumberParam(c);
    return c.json(await retireReviewItem(services, workspaceId, itemNumber), 200);
  });

  app.post('/v1/workspaces/:workspaceId/reviews/:itemNumber/reset', async (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const itemNumber = reviewItemNumberParam(c);
    return c.json(await resetReviewItem(services, workspaceId, itemNumber), 200);
  });

  app.get('/v1/workspaces/:workspaceId/search', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    const parsed = SearchQuerySchema.safeParse({ q: c.req.query('q') ?? '' });
    if (!parsed.success) {
      throw validationError(
        { q: 'Enter a search term between 1 and 200 characters.' },
        'Enter a search term between 1 and 200 characters.',
      );
    }
    return c.json(searchWorkspace(services, workspaceId, parsed.data.q), 200);
  });

  // Dashboard
  app.get('/v1/workspaces/:workspaceId/dashboard', (c) => {
    const workspaceId = c.req.param('workspaceId') ?? '';
    return c.json(getDashboard(services, workspaceId), 200);
  });

  // AI
  app.get('/v1/ai/status', async (c) => {
    return c.json(await gateway.getStatus(5000), 200);
  });

  app.patch('/v1/ai/provider', async (c) => {
    const input = await readJson(c, SelectAiProviderRequestSchema);
    await gateway.selectProvider(input.provider);
    return c.json(await gateway.getStatus(5000), 200);
  });

  app.post('/v1/ai/test', async (c) => {
    const input = await readJson(c, TestAiConnectionRequestSchema, { allowEmpty: true });
    return c.json(await gateway.testConnection(input.provider), 200);
  });

  const apiNotFound = (c: Context) =>
    c.json(
      errorBody(new AppError(404, 'FILE_NOT_FOUND', 'Route not found.', { path: c.req.path })),
      404,
    );
  app.all('/v1', apiNotFound);
  app.all('/v1/', apiNotFound);
  app.all('/v1/*', apiNotFound);

  if (options.webDistDir) {
    const webDistDir = resolvePath(options.webDistDir);
    app.use(
      '*',
      serveStatic({
        root: webDistDir,
        rewriteRequestPath: (path) => (path === '/' ? '/index.html' : path),
      }),
    );
    app.get('*', (c) => {
      if (c.req.path === '/v1' || c.req.path.startsWith('/v1/')) return apiNotFound(c);
      try {
        const html = readFileSync(join(webDistDir, 'index.html'), 'utf8');
        return c.html(html, 200);
      } catch {
        return c.json(errorBody(new AppError(404, 'FILE_NOT_FOUND')), 404);
      }
    });
  }

  app.notFound((c) => {
    return c.json(
      errorBody(new AppError(404, 'FILE_NOT_FOUND', 'Route not found.', { path: c.req.path })),
      404,
    );
  });

  return { app, close: () => closeDatabase(db) };
}

export function createApp(options: ApiOptions = {}): Hono {
  return buildApp(options).app;
}

export async function startServer(
  options: StartServerOptions = {},
): Promise<{ server: Server; port: number; url: string; close: () => Promise<void> }> {
  const env = options.env ?? process.env;
  const built = buildApp(options);
  const requestedPort = Number(options.port ?? env.BEEZ_API_PORT ?? 3141);
  const port = Number.isFinite(requestedPort) && requestedPort >= 0 ? requestedPort : 3141;
  const server = createAdaptorServer({ fetch: built.app.fetch }) as Server;
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', () => resolve());
    });
  } catch (cause) {
    built.close();
    throw cause;
  }
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  const url = `http://127.0.0.1:${actualPort}`;
  const close = (): Promise<void> =>
    new Promise<void>((resolve) => {
      server.close(() => {
        built.close();
        resolve();
      });
    });
  return { server, port: actualPort, url, close };
}
