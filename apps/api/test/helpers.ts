import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Hono } from 'hono';
import { createApp } from '../src/server';
import type { GradeAnswerAi, EvaluateLearningRecordAi, GenerateLessonPlanAi, LessonSectionRole } from '../src/ai/prompts';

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
  lesson: GenerateLessonPlanAi = {
    slug: 'github-actions-ci',
    title: 'GitHub Actions CI',
    subtitle: 'Automate build, test, and deploy with a workflow file.',
    kicker: 'Road to DevOps \u00b7 CI/CD',
    callout: 'Keep the pipeline fast and trustworthy.',
    scenario:
      'A small team merges a broken change on Friday afternoon, and the first test run happens on release day, when 3 failures appear at once. They want every push to run the same tests in under 2 minutes so a bad change stops at the pull request.',
    sections: [
      {
        role: 'problem',
        heading: 'Why CI matters',
        focus:
          'Open in the Friday release scenario: show how a broken merge sits unnoticed, what it costs to find it days later, and why asking reviewers to test manually does not scale. Use the 2-minute pipeline goal.',
      },
      {
        role: 'mechanism',
        heading: 'Workflow basics',
        focus:
          'Walk through a workflow triggered by on, split into jobs, with steps running on a fresh runner. Explain why each job starts clean and how needs makes one job wait for another.',
      },
      {
        role: 'workedExample',
        heading: 'A minimal first workflow',
        focus:
          'Trace the provided YAML for one test job: checkout, install dependencies, run tests. Show what happens on push and pull_request and what the runner does at each step.',
      },
      {
        role: 'tradeoffs',
        heading: 'Runners and secrets',
        focus:
          'Explain hosted versus self-hosted runners and how to store and scope secrets. Cover two failure modes: a token printed in logs and a long-lived credential reused across workflows, with a mitigation for each.',
      },
      {
        role: 'check',
        heading: 'Check yourself',
        focus:
          'Recap the workflow, runner, and secrets idea in the Friday release scenario. Ask one recall question, one question applying needs to a build job, and one trade-off question about hosted versus self-hosted runners.',
      },
    ],
    workedExample: {
      kind: 'code',
      outline:
        'A workflow file named ci.yml with on: [push, pull_request], one test job on ubuntu-latest that exits with status 0, and steps for actions/checkout@v4, npm ci, and npm test.',
    },
    relatedLinks: [{ label: 'Lesson 0001 \u2014 Alpha Lesson', href: './0001-alpha-lesson.html' }],
    primarySource: {
      title: 'GitHub Actions Docs',
      url: 'https://docs.github.com/actions',
      note: 'Official reference from RESOURCES.md',
    },
    followUpPrompt: 'Where does a GitHub Actions workflow run?',
  };

  lessonSection(role: LessonSectionRole): Record<string, unknown> {
    const heading = this.lesson.sections.find((section) => section.role === role)?.heading ?? 'Section';
    if (role === 'check') {
      return {
        heading,
        paragraphs: [
          'A workflow file turns the checks you already run locally into an automatic pipeline that runs on every push. Each job starts on a fresh runner, steps do one task each, and needs controls the order. Secrets should be short-lived and limited to the workflows that need them.',
        ],
        questions: [
          'What starts a GitHub Actions workflow, and what does a runner provide for each job?',
          'How would you add a build job that waits for the test job to pass?',
          'Why might a team choose GitHub-hosted runners over self-hosted runners even when a self-hosted machine is faster?',
        ],
      };
    }
    if (role === 'problem') {
      return {
        heading,
        paragraphs: [
          'Continuous integration runs tests on every push. When every change runs through the same automated pipeline, broken code fails before it reaches main. Fast feedback keeps reviews small, releases boring, and lets the team fix problems while the change is still fresh in mind. A team that tests only on release day discovers 3 failures at once and has to guess which merge caused them.',
          'Adding more reviewers does not fix the delay. Reviewers read the diff, but they rarely run every test and setup step by hand, so a broken dependency or missed migration still slips through. A shared automatic check runs the same commands for every change and turns that guesswork into a clear pass or fail before the merge.',
        ],
      };
    }
    if (role === 'mechanism') {
      return {
        heading,
        paragraphs: [
          'A workflow file lives in `.github/workflows` and starts with a trigger such as `on: [push, pull_request]`. The trigger tells GitHub when to create a run. Each run contains one or more jobs, and each job gets its own fresh runner, which is a clean virtual machine that starts from an empty workspace for every run.',
          'Jobs run in parallel by default, so a build job may start before the tests finish. The `needs` keyword makes one job wait for another; adding `needs: test` to a deploy job means deployment only starts after the test job passes. Each step inside a job is either a shell command or a reusable action that runs in that job workspace.',
        ],
      };
    }
    if (role === 'workedExample') {
      return {
        heading,
        paragraphs: [
          'Trace a push to the main branch. GitHub starts a run of `ci.yml`, checks out the repository at that commit, installs the locked dependencies, and runs the test command. If all three steps exit with status 0, the run is green; if any step exits non-zero, the job stops and the run turns red at that step.',
          'Before this workflow existed, the same push reached main and nobody knew whether it worked until release day. With the workflow, the same 2-minute run happens on every push, so a failure appears on the pull request within minutes and the author can fix it before anyone else builds on the broken change.',
        ],
        code: {
          language: 'yaml',
          source:
            'name: ci\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm ci\n      - run: npm test',
        },
      };
    }
    return {
      heading,
      paragraphs: [
        'GitHub-hosted runners give each job a clean machine, so there is no leftover state between runs and no server to patch. Self-hosted runners are worth considering when a job needs a private network, a larger machine, or special hardware. The trade-off is maintenance: you now own updates and isolation for that machine, and a busy runner can delay queued jobs.',
        'Secrets add a second trade-off between convenience and blast radius. Store tokens as encrypted repository secrets and pass them with `${{ secrets.NAME }}`, but never print them in logs. A long-lived token reused by every workflow is easy to set up yet costly if leaked, so prefer short-lived credentials and scope each secret to the smallest set of workflows that need it.',
      ],
    };
  }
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

  defaultTaskResponse(task: string, systemText = ''): StubChatResult {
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
    if (task === 'generateLessonSection') {
      const role = (systemText.match(/Role:\s*([A-Za-z]+)/)?.[1] ?? 'problem') as LessonSectionRole;
      return JSON.stringify(this.lessonSection(role));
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
          : this.defaultTaskResponse(task, system);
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
