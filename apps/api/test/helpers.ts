import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Hono } from 'hono';
import { createApp } from '../src/server';
import type { GradeAnswerAi, EvaluateLearningRecordAi, GenerateLessonAi } from '../src/ai/prompts';

const HERE = dirname(fileURLToPath(import.meta.url));
export const FIXTURE_WORKSPACE_DIR = join(HERE, 'fixtures', 'workspace');

export interface StubRequestRecord {
  method: string;
  url: string;
  body: any;
}

export type StubChatResult = string | { status: number; body?: unknown };

export class StubOllama {
  tags: string[];
  requests: StubRequestRecord[] = [];
  chatCount = 0;
  onChat: ((body: any, task: string, index: number) => StubChatResult | Promise<StubChatResult>) | null =
    null;
  grade: GradeAnswerAi = {
    verdict: 'nailed',
    feedback: 'Clean recall of the concept.',
    reExplanation: null,
    correctionSummary: null,
    retrievalPrompt: null,
  };
  evaluate: EvaluateLearningRecordAi = {
    shouldWrite: true,
    criterion: 'demonstrated_understanding',
    slug: 'docker-compose-networking',
    title: 'Docker Compose Networking',
    bodyMarkdown: 'Learned how Compose networks services together.',
  };
  lesson: GenerateLessonAi = {
    slug: 'github-actions-ci',
    title: 'GitHub Actions CI',
    subtitle: 'Automate build, test, and deploy with a workflow file.',
    kicker: 'Road to DevOps \u00b7 Lesson \u00b7 CI/CD',
    sections: [
      {
        heading: 'Why CI matters',
        bodyHtml:
          '<p>Continuous integration runs tests on every push.</p><p>When every change runs through the same automated pipeline, broken code fails before it reaches main. Fast feedback keeps reviews small, releases boring, and lets the team fix problems while the change is still fresh in mind.</p>',
      },
      {
        heading: 'Workflow basics',
        bodyHtml:
          '<p>Use <code>on</code>, <code>jobs</code>, and <code>steps</code>.</p><p>A workflow lives in <code>.github/workflows</code> and describes one or more jobs. Each job runs on a fresh runner, and each step either runs a shell command or calls a reusable action. Jobs run in parallel unless you declare <code>needs</code> so one waits for another.</p>',
      },
      {
        heading: 'Runners and secrets',
        bodyHtml:
          '<p>GitHub-hosted runners provide a clean virtual machine for every job, while self-hosted runners are useful when a job needs private network access or special hardware.</p><ul><li>Store tokens as encrypted repository secrets.</li><li>Reference secrets with <code>${{ secrets.NAME }}</code>.</li><li>Never print secrets in logs.</li></ul><p>Prefer short-lived credentials and scope each secret to the smallest set of workflows that need it.</p>',
      },
      {
        heading: 'A minimal first workflow',
        bodyHtml:
          '<p>Start with one job that checks out the code, installs dependencies, and runs tests. Add build and deploy jobs only after the test job is green on every push.</p><pre><code>name: ci\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm ci\n      - run: npm test</code></pre><p>Keep the workflow in version control and review changes to it like application code.</p>',
      },
      {
        heading: 'Debugging failed runs',
        bodyHtml:
          '<p>Read the first failing step before changing anything else. Reproduce the command locally, compare environment variables and dependency versions, then fix the workflow or the code and push again. Keep each workflow small enough to understand when a job turns red.</p>',
      },
    ],
    callout: 'Keep the pipeline fast and trustworthy.',
    relatedLinks: [{ label: 'Lesson 0001 \u2014 Alpha Lesson', href: './0001-alpha-lesson.html' }],
    primarySource: {
      title: 'GitHub Actions Docs',
      url: 'https://docs.github.com/actions',
      note: 'Official reference from RESOURCES.md',
    },
    followUpPrompt: 'Where does a GitHub Actions workflow run?',
  };
  private server: Server | null = null;
  url = '';

  constructor(options: { tags?: string[] } = {}) {
    this.tags = options.tags ?? ['qwen2.5:7b'];
  }

  async start(): Promise<string> {
    this.server = createServer((req, res) => {
      void this.handle(req, res);
    });
    await new Promise<void>((resolve) => {
      this.server?.listen(0, '127.0.0.1', () => resolve());
    });
    const address = this.server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    this.url = `http://127.0.0.1:${port}`;
    return this.url;
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    const server = this.server;
    this.server = null;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections?.();
    });
  }

  private async readBody(req: IncomingMessage): Promise<any> {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const text = Buffer.concat(chunks).toString('utf8');
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  private sendJson(res: ServerResponse, status: number, body: unknown): void {
    const text = JSON.stringify(body);
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(text);
  }

  private defaultTaskResponse(task: string): StubChatResult {
    if (task === 'refineMission') {
      return JSON.stringify({
        questions: [
          'What concrete production system will you ship in 90 days?',
          'Which cloud provider and stack will you anchor on first?',
        ],
        suggestedMission: {
          why: 'Transition into a DevOps role by shipping an AWS-hosted containerized service with CI/CD and Terraform.',
          successCriteria: [
            'Deploy a containerized app to AWS with automated GitHub Actions CI/CD',
            'Provision infrastructure declaratively with Terraform',
          ],
          constraints: ['10-15 hours/week alongside full-time work'],
          outOfScope: ['Multi-cloud setups before AWS fundamentals are solid'],
        },
      });
    }
    if (task === 'generateDailyRecallQuiz') {
      return JSON.stringify({
        questions: [
          {
            id: 'q1',
            kind: 'free_text',
            prompt: 'What does a container registry distribute?',
            expectedConcepts: ['images'],
            sourceRef: 'session-2026-08-16',
          },
          {
            id: 'q2',
            kind: 'mcq',
            prompt: 'Which command maps a host port to a container?',
            expectedConcepts: ['ports'],
            options: ['Install package now', 'Update system files', 'Remove broken links', 'Restart local host'],
            correctOptionIndex: 1,
            sourceRef: 'session-2026-08-16',
          },
          {
            id: 'q3',
            kind: 'free_text',
            prompt: 'Why use named volumes in Compose?',
            expectedConcepts: ['persistent state'],
            sourceRef: 'session-2026-08-16',
          },
        ],
      });
    }
    if (task === 'generateLessonCheckQuiz') {
      return JSON.stringify({
        questions: [
          {
            id: 'q1',
            kind: 'free_text',
            prompt: 'What is the purpose of the first lesson section?',
            expectedConcepts: ['primary source'],
            sourceRef: 'lesson-0001',
          },
          {
            id: 'q2',
            kind: 'mcq',
            prompt: 'Which link opens another lesson?',
            expectedConcepts: ['relative links'],
            options: ['Install package now', 'Update system files', 'Remove broken links', 'Restart local host'],
            correctOptionIndex: 2,
            sourceRef: 'lesson-0001',
          },
          {
            id: 'q3',
            kind: 'free_text',
            prompt: 'What should you review next?',
            expectedConcepts: ['glossary'],
            sourceRef: 'lesson-0001',
          },
        ],
      });
    }
    if (task === 'gradeAnswer') {
      return JSON.stringify(this.grade);
    }
    if (task === 'evaluateLearningRecord') {
      return JSON.stringify(this.evaluate);
    }
    if (task === 'generateLesson') {
      return JSON.stringify(this.lesson);
    }
    if (task === 'answerLessonQuestion') {
      return JSON.stringify({
        answerMarkdown: 'Use **named volumes** for persistent database state managed by Docker.',
        citedSources: [
          'lessons/0001-alpha-lesson.html',
          'MISSION.md',
          'learning-records/0003-gap-record.md',
        ],
      });
    }
    return JSON.stringify({});
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method ?? 'GET';
    const url = req.url ?? '/';
    if (method === 'GET' && url === '/api/tags') {
      this.requests.push({ method, url, body: null });
      this.sendJson(res, 200, { models: this.tags.map((name) => ({ name })) });
      return;
    }
    if (method === 'POST' && url === '/api/chat') {
      const body = await this.readBody(req);
      this.requests.push({ method, url, body });
      const system = String(body?.messages?.[0]?.content ?? '');
      const taskMatch = system.match(/TASK:\s*([A-Za-z]+)/);
      const task = taskMatch?.[1] ?? '';
      const index = this.chatCount;
      this.chatCount += 1;
      try {
        const result = this.onChat
          ? await this.onChat(body, task, index)
          : this.defaultTaskResponse(task);
        if (typeof result === 'string') {
          this.sendJson(res, 200, {
            model: body?.model ?? 'qwen2.5:7b',
            message: { role: 'assistant', content: result },
            done: true,
          });
        } else {
          this.sendJson(res, result.status, result.body ?? { error: 'stub failure' });
        }
      } catch {
        this.sendJson(res, 500, { error: 'stub threw' });
      }
      return;
    }
    this.requests.push({ method, url, body: null });
    this.sendJson(res, 404, { error: 'not found' });
  }
}

export interface MutableClock {
  now: () => Date;
  set: (date: Date) => void;
  current: () => Date;
}

export function createClock(initial: Date = new Date(2026, 11, 15, 10, 0, 0)): MutableClock {
  let current = new Date(initial.getTime());
  return {
    now: () => new Date(current.getTime()),
    set: (date: Date) => {
      current = new Date(date.getTime());
    },
    current: () => new Date(current.getTime()),
  };
}

export interface TestContext {
  app: Hono;
  dataDir: string;
  clock: MutableClock;
  stub: StubOllama | null;
  env: Record<string, string | undefined>;
  cleanup: () => Promise<void>;
}

export async function createTestContext(
  options: {
    withStub?: boolean;
    initialDate?: Date;
    env?: Record<string, string | undefined>;
    stubTags?: string[];
    webDistDir?: string;
  } = {},
): Promise<TestContext> {
  const dataDir = mkdtempSync(join(tmpdir(), 'beez-api-test-'));
  const clock = createClock(options.initialDate);
  const env: Record<string, string | undefined> = {
    NODE_ENV: 'test',
    ...(options.env ?? {}),
  };
  let stub: StubOllama | null = null;
  if (options.withStub) {
    stub = new StubOllama({ tags: options.stubTags });
    env.OLLAMA_BASE_URL = await stub.start();
    env.BEEZ_OLLAMA_MODEL = env.BEEZ_OLLAMA_MODEL ?? 'qwen2.5:7b';
  } else if (!env.OLLAMA_BASE_URL) {
    env.OLLAMA_BASE_URL = 'http://127.0.0.1:1';
  }
  const app = createApp({
    dataDir,
    env,
    now: clock.now,
    ...(options.webDistDir ? { webDistDir: options.webDistDir } : {}),
  });
  return {
    app,
    dataDir,
    clock,
    stub,
    env,
    cleanup: async () => {
      if (stub) await stub.stop();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

export interface JsonResponse<T = any> {
  status: number;
  body: T;
  headers: Headers;
}

export async function requestJson<T = any>(
  app: Hono,
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<JsonResponse<T>> {
  const method = options.method ?? 'GET';
  const init: RequestInit = { method };
  if (options.body !== undefined) {
    init.headers = { 'content-type': 'application/json' };
    init.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }
  const response = await app.request(path, init);
  let body: unknown;
  const text = await response.text();
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body: body as T, headers: response.headers };
}

export function copyFixtureToTemp(name = 'fixture-workspace'): string {
  const parent = mkdtempSync(join(tmpdir(), 'beez-fixture-'));
  const destination = join(parent, name);
  cpSync(FIXTURE_WORKSPACE_DIR, destination, { recursive: true });
  return destination;
}

export function workspaceDir(ctx: TestContext, workspaceId: string): string {
  return join(ctx.dataDir, 'workspaces', workspaceId);
}

export async function importFixture(
  ctx: TestContext,
  sourcePath: string = FIXTURE_WORKSPACE_DIR,
): Promise<JsonResponse> {
  return requestJson(ctx.app, '/v1/workspaces/import', {
    method: 'POST',
    body: { sourcePath },
  });
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
