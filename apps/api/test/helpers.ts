import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Hono } from 'hono';
import { createApp } from '../src/server';
import type { CoursePageFetcher } from '../src/course-fetch';
import type { GradeAnswerAi, EvaluateLearningRecordAi, GenerateLessonPlanAi, LessonConceptOutline } from '../src/ai/prompts';
import type { LessonSectionRole } from '../src/engine/lesson-authoring';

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
    subtitle: 'Automate build, test, and deploy with a workflow file on every push.',
    kicker: 'Road to DevOps \u00b7 CI/CD',
    callout:
      'Running the same checks on every push catches a broken change before release day instead of discovering the failures all at once.',
    scenario:
      'A small team merges a broken change on Friday afternoon, and nobody runs the tests until release day, when the failures surface all at once. They want every push to run the same checks so a bad change stops at the pull request instead of reaching main.',
    concepts: [
      {
        heading: 'Workflow triggers and jobs',
        brief:
          'Walk through a ci.yml workflow whose on trigger starts a run, splits work into jobs, and gives each job its own runner and ordered steps.',
      },
      {
        heading: 'Fresh runners and needs',
        brief:
          'Explain why each job starts on a clean runner and how needs makes a build or deploy job wait for the test job to finish.',
      },
      {
        heading: 'Hosted runners and secrets',
        brief:
          'Compare hosted and self-hosted runners and show how a workflow-scoped secret reaches a step without being printed in logs.',
      },
    ],
    workedExample: {
      kind: 'code',
      outline:
        'A workflow file named ci.yml with on: [push, pull_request], one test job on ubuntu-latest that exits successfully, and steps for actions/checkout@v4, npm ci, and npm test.',
    },
    relatedLinks: [],
    primarySource: {
      title: 'GitHub Actions Docs',
      url: 'https://docs.github.com/actions',
      note: 'Official reference from RESOURCES.md',
    },
    followUpPrompt: 'Where does a GitHub Actions workflow run?',
    illustration: {
      title: "One push at Ada's shop",
      subtitle: 'Workflow trigger · fresh runner · gated build',
      layout: 'flow',
      nodes: [
        { id: 'push', label: 'Push to main', detail: 'Starts the ci.yml workflow' },
        { id: 'runner', label: 'Fresh runner', detail: 'Checks out code and runs tests' },
        { id: 'build', label: 'Build job', detail: 'Waits for tests before packaging' },
      ],
      edges: [
        { from: 'push', to: 'runner', label: 'on: push' },
        { from: 'runner', to: 'build', label: 'needs: test' },
      ],
      caption:
        'A push starts the workflow on a fresh runner, and the build job waits until the tests pass before it starts.',
    },
  };

  lessonOutline(index: number): LessonConceptOutline {
    const outlines: LessonConceptOutline[] = [
      {
        steps: [
          'A push to main starts the ci.yml workflow because its on trigger lists push.',
          'GitHub creates a run for that commit and schedules the test job on a fresh ubuntu-latest runner.',
          'The runner checks out the repository, installs the locked dependencies with npm ci, and runs npm test.',
          'The job exits successfully when every test passes, and the run turns green for that commit.',
        ],
        terms: [
          { term: 'Workflow trigger', meaning: 'The on block that decides which events start a workflow run' },
          { term: 'Job', meaning: 'A group of steps that runs together on one runner' },
          { term: 'Step', meaning: 'One shell command or reusable action inside a job' },
        ],
      },
      {
        steps: [
          'The test job and a build job start in parallel on separate fresh runners because neither names the other in needs.',
          'Each runner begins as a clean virtual machine, so files left by an earlier run cannot leak into this one.',
          'Adding needs: test to the build job makes it wait until the test job succeeds before its steps start.',
          'Once the tests pass, the build job installs dependencies and runs its own steps on its own runner.',
        ],
        terms: [
          { term: 'Runner', meaning: 'The clean virtual machine that executes the steps of one job' },
          { term: 'needs', meaning: 'The job key that makes one job wait for another job to succeed' },
        ],
      },
      {
        steps: [
          'Repository secrets are stored encrypted, and a workflow passes one to a step through the env block.',
          'The step reads the secret from its environment only when it needs to push an image or deploy.',
          'A long-lived token reused by every workflow has a wider blast radius if one job prints it in logs.',
          'A short-lived token scoped to one workflow limits what an exposed value can reach.',
        ],
        terms: [
          { term: 'Repository secret', meaning: 'An encrypted value stored by GitHub and injected into selected steps' },
          { term: 'Self-hosted runner', meaning: 'A machine the team maintains and registers to run workflow jobs' },
        ],
      },
    ];
    return outlines[index] ?? outlines[0]!;
  }

  lessonSection(role: LessonSectionRole, heading: string, conceptIndex = 0): Record<string, unknown> {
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
          'A workflow file turns the checks the team already runs locally into an automatic pipeline that starts on every push. When every change runs through the same steps, a broken change fails before it reaches main. Without that shared check, a team that tests only on release day discovers every failure at once and has to guess which merge caused them.',
          'Adding more reviewers does not fix the delay. Reviewers read the diff, but they rarely run every test and setup step by hand, so a broken dependency or missed migration still slips through. A shared automatic check runs the same commands for every change and turns that guesswork into a clear pass or fail before the merge.',
        ],
      };
    }
    if (role === 'concept') {
      const conceptParagraphs: Array<[string, string]> = [
        [
          'A push to the main branch matches the on trigger in the workflow file, so GitHub creates a run for that commit. The run schedules the test job on a runner, and the job runs its steps in order: checkout the repository, install the locked dependencies, and run the test command.',
          'Each job is a separate unit with its own steps, so the workflow can add a build job without turning the test job into one longer shell script. GitHub starts jobs in parallel unless needs names a prerequisite, which lets the test and build work run side by side while the workflow still waits where order matters.',
        ],
        [
          'The test job and a build job start on separate runners, and each runner begins as a clean virtual machine with an empty workspace. Nothing left behind by an earlier run can leak into this one, so the job must check out the code and install its dependencies before it runs any tests.',
          'Jobs run in parallel by default, so a build job may start before the tests finish. The needs key makes one job wait for another; adding needs: test to a deploy job means deployment only starts after the test job passes. Each runner is discarded after the job finishes.',
        ],
        [
          'GitHub-hosted runners give each job a clean machine, so there is no leftover state between runs and no server for the team to patch. A self-hosted runner is worth considering when a job needs a private network, a larger machine, or special hardware, because that job runs on hardware the team controls.',
          'Secrets add a trade-off between convenience and blast radius. Store tokens as encrypted repository secrets and pass them to a step through the environment, but never print them in logs. A long-lived token reused by every workflow is easy to set up yet costly if leaked, so prefer short-lived credentials and scope each secret to the fewest workflows that need it.',
        ],
      ];
      const [first, second] = conceptParagraphs[conceptIndex] ?? conceptParagraphs[0]!;
      return { heading, paragraphs: [first, second] };
    }
    if (role === 'workedExample') {
      return {
        heading,
        paragraphs: [
          'Trace a push to the main branch. GitHub starts a run of `ci.yml`, checks out the repository at that commit, installs the locked dependencies, and runs the test command. If every step exits successfully, the run is green; if any step fails, the job stops and the run turns red at that step.',
          'Before this workflow existed, the same push reached main and nobody knew whether it worked until release day. With the workflow, the same run happens on every push, so a failure appears on the pull request within minutes and the author can fix it before anyone else builds on the broken change.',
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
    this.tags = options.tags ?? ['gemma4:12b-it-qat'];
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
    if (task === 'generateLessonCheckQuiz' || task === 'generateTopicDrillQuiz') {
      const sourceRef = task === 'generateTopicDrillQuiz' ? 'topic-practice' : 'lesson-0001';
      return JSON.stringify({
        questions: [
          {
            id: 'q1',
            kind: 'free_text',
            prompt: 'What is the purpose of the first lesson section?',
            expectedConcepts: ['primary source'],
            sourceRef,
          },
          {
            id: 'q2',
            kind: 'mcq',
            prompt: 'Which link opens another lesson?',
            expectedConcepts: ['relative links'],
            options: ['Install package now', 'Update system files', 'Remove broken links', 'Restart local host'],
            correctOptionIndex: 2,
            sourceRef,
          },
          {
            id: 'q3',
            kind: 'free_text',
            prompt: 'What should you review next?',
            expectedConcepts: ['glossary'],
            sourceRef,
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
    if (task === 'generateLessonOutline') {
      const heading = systemText.match(/Concept\s+\d+ heading:\s*(.+)/)?.[1]?.trim() ?? '';
      const index = this.lesson.concepts.findIndex((concept) => concept.heading === heading);
      return JSON.stringify(this.lessonOutline(index >= 0 ? index : 0));
    }
    if (task === 'generateLessonSection') {
      const role = (systemText.match(/Section role:\s*([A-Za-z]+)/)?.[1] ?? 'problem') as LessonSectionRole;
      const heading = systemText.match(/Section heading:\s*(.+)/)?.[1]?.trim() ?? 'Section';
      const conceptIndex = this.lesson.concepts.findIndex((concept) => concept.heading === heading);
      return JSON.stringify(this.lessonSection(role, heading, conceptIndex >= 0 ? conceptIndex : 0));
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
            model: body?.model ?? 'gemma4:12b-it-qat',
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
    fetchCoursePage?: CoursePageFetcher;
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
    env.BEEZ_OLLAMA_MODEL = env.BEEZ_OLLAMA_MODEL ?? 'gemma4:12b-it-qat';
  } else if (!env.OLLAMA_BASE_URL) {
    env.OLLAMA_BASE_URL = 'http://127.0.0.1:1';
  }
  const app = createApp({
    dataDir,
    env,
    now: clock.now,
    ...(options.webDistDir ? { webDistDir: options.webDistDir } : {}),
    ...(options.fetchCoursePage ? { fetchCoursePage: options.fetchCoursePage } : {}),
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
