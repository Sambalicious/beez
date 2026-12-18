import type {
  AiStatusResponse,
  CourseRun,
  CompleteQuizResponse,
  DashboardResponse,
  DueReviewPreview,
  LessonDetail,
  LessonSummary,
  ListFilesResponse,
  ListReviewsResponse,
  QuizAttempt,
  QuizDetail,
  QuizQuestionPublic,
  ReadFileResponse,
  SaveFileResponse,
  TestAiConnectionResponse,
  TodaySessionResponse,
  WorkspaceFileEntry,
  WorkspaceSummary,
} from '@beez/contracts';

export const WORKSPACE_ID = 'road-to-devops';

export function workspaceSummary(overrides: Partial<WorkspaceSummary> = {}): WorkspaceSummary {
  return {
    id: WORKSPACE_ID,
    slug: WORKSPACE_ID,
    displayName: 'road-to-devops',
    rootPath: `/Users/me/.beez/workspaces/${WORKSPACE_ID}`,
    importedFromPath: '/Users/me/devops/road-to-devops',
    directoryExists: true,
    lastSessionDate: '2026-08-16',
    counts: {
      lessons: 10,
      learningRecords: 18,
      activeReviews: 10,
      dueReviews: 10,
      retiredReviews: 15,
      sessionLogs: 13,
    },
    createdAt: '2026-12-15T10:00:00.000Z',
    updatedAt: '2026-12-15T10:00:00.000Z',
    ...overrides,
  };
}

export function aiStatus(overrides: Partial<AiStatusResponse> = {}): AiStatusResponse {
  return {
    provider: 'ollama',
    model: 'gemma4:12b-it-qat',
    baseUrl: 'http://127.0.0.1:11434',
    available: true,
    detail: 'Ollama reachable with model gemma4:12b-it-qat.',
    envHint: null,
    dataDir: '/Users/me/Library/Application Support/Beez',
    providers: [
      {
        id: 'ollama',
        label: 'Ollama (local default)',
        configured: true,
        active: true,
        baseUrl: 'http://127.0.0.1:11434',
        model: 'gemma4:12b-it-qat',
        envVar: null,
        envHint: null,
      },
      {
        id: 'anthropic',
        label: 'Anthropic (env)',
        configured: false,
        active: false,
        baseUrl: 'https://api.anthropic.com',
        model: 'claude-sonnet-5-5',
        envVar: 'ANTHROPIC_API_KEY',
        envHint: 'Not configured. Set ANTHROPIC_API_KEY in your environment and restart Beez.',
      },
      {
        id: 'openai-compatible',
        label: 'OpenAI-compatible (env)',
        configured: false,
        active: false,
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4.1-mini',
        envVar: 'OPENAI_API_KEY',
        envHint: 'Not configured. Set OPENAI_API_KEY in your environment and restart Beez.',
      },
    ],
    ...overrides,
  };
}

export function offlineAiStatus(): AiStatusResponse {
  return aiStatus({
    available: false,
    detail: 'Ollama is not running. Start Ollama and try again.',
  });
}

export function testConnectionSuccess(overrides: Partial<TestAiConnectionResponse> = {}): TestAiConnectionResponse {
  return {
    provider: 'ollama',
    model: 'gemma4:12b-it-qat',
    baseUrl: 'http://127.0.0.1:11434',
    reachable: true,
    modelAvailable: true,
    latencyMs: 42,
    detail: 'Connected to ollama (gemma4:12b-it-qat) in 42 ms.',
    ...overrides,
  };
}

export function dueItem(overrides: Partial<DueReviewPreview> = {}): DueReviewPreview {
  return {
    itemNumber: 24,
    prompt: 'Walk through the RunInstances error chain: Free Tier -> AMI -> SSM.',
    stage: '1d',
    nextReview: '2026-08-17',
    isOverdue: true,
    misses: 4,
    sourceRef: 'session-2026-07-18',
    ...overrides,
  };
}

export function todayResponse(overrides: Partial<TodaySessionResponse> = {}): TodaySessionResponse {
  return {
    workspaceId: WORKSPACE_ID,
    localDate: '2026-12-15',
    aiAvailable: true,
    stage1: {
      status: 'active',
      sourceSessionDate: '2026-08-16',
      activeQuizId: null,
      explanation: 'Cover topics from your 2026-08-16 session.',
    },
    stage2: {
      status: 'active',
      dueCount: 10,
      completedTodayCount: 0,
      activeQuizId: null,
      dueItems: [dueItem()],
    },
    stage3: {
      status: 'locked',
      skippedAt: null,
      reason: 'Complete daily recall and due reviews before starting new material.',
    },
    allRequiredComplete: false,
    nextLesson: null,
    ...overrides,
  };
}

export function freeTextQuestion(overrides: Partial<QuizQuestionPublic> = {}): QuizQuestionPublic {
  return {
    id: 'q_1',
    index: 0,
    kind: 'free_text',
    prompt: 'Walk through the RunInstances error chain: Free Tier -> AMI -> SSM.',
    options: null,
    reviewItemNumber: 24,
    attempt: null,
    ...overrides,
  };
}

export function mcqQuestion(overrides: Partial<QuizQuestionPublic> = {}): QuizQuestionPublic {
  return {
    id: 'q_2',
    index: 0,
    kind: 'mcq',
    prompt: 'Which layer caches database reads closest to the application process?',
    options: [
      'Redis cache in memory',
      'Local disk filesystem',
      'Static CDN edge nodes',
      'In-process hash maps',
    ],
    reviewItemNumber: null,
    attempt: null,
    ...overrides,
  };
}

export function quizDetail(overrides: Partial<QuizDetail> = {}): QuizDetail {
  return {
    id: 'qz_test1234',
    workspaceId: WORKSPACE_ID,
    type: 'spaced_review',
    date: '2026-12-15',
    status: 'in_progress',
    lessonId: null,
    topicTag: null,
    sourceSessionDate: null,
    questions: [freeTextQuestion()],
    answeredCount: 0,
    totalCount: 1,
    createdAt: '2026-12-15T10:15:00.000Z',
    completedAt: null,
    ...overrides,
  };
}

export function quizAttempt(overrides: Partial<QuizAttempt> = {}): QuizAttempt {
  return {
    questionId: 'q_1',
    submittedAnswer: 't3.micro for Free Tier, ENA-enabled AMI for Nitro, exact SSM parameter path.',
    selectedOptionIndex: null,
    verdict: 'nailed',
    feedback: 'Clean recall of all three links in the RunInstances chain.',
    reExplanation: null,
    sourceRef: 'session-2026-07-18',
    gradedAt: '2026-12-15T10:16:12.000Z',
    reviewUpdate: {
      action: 'advanced',
      itemNumber: 24,
      previousStage: '1d',
      newStage: '3d',
      nextReview: '2026-12-18',
      misses: 4,
    },
    ...overrides,
  };
}

export function completeQuiz(overrides: Partial<CompleteQuizResponse> = {}): CompleteQuizResponse {
  return {
    quizId: 'qz_test1234',
    type: 'spaced_review',
    completedAt: '2026-12-15T10:20:00.000Z',
    score: { nailedCount: 1, missedCount: 0, skippedCount: 0, totalCount: 1 },
    filesWritten: ['REVIEW.md', 'learning-records/0019-docker-compose-networking.md', 'NOTES.md'],
    learningRecord: {
      number: 19,
      numberPadded: '0019',
      slug: 'docker-compose-networking',
      path: 'learning-records/0019-docker-compose-networking.md',
      title: 'Docker Compose Networking',
      criterion: 'demonstrated_understanding',
    },
    noLearningRecordReason: null,
    sessionLogDate: '2026-12-15',
    warnings: [],
    ...overrides,
  };
}

export function lessonSummary(overrides: Partial<LessonSummary> = {}): LessonSummary {
  return {
    id: '0010',
    number: 10,
    numberPadded: '0010',
    slug: 'docker-compose-fundamentals',
    filename: '0010-docker-compose-fundamentals.html',
    path: 'lessons/0010-docker-compose-fundamentals.html',
    title: 'Docker Compose Fundamentals',
    topicTag: 'Containers & Docker',
    status: 'saved',
    mtimeIso: '2026-08-15T14:22:00.000Z',
    sizeBytes: 18432,
    estimatedMinutes: 6,
    ...overrides,
  };
}

export function lessonDetail(overrides: Partial<LessonDetail> = {}): LessonDetail {
  return {
    ...lessonSummary(),
    primarySource: {
      title: 'Docker Compose Overview',
      url: 'https://docs.docker.com/compose/',
      note: 'Official reference from RESOURCES.md',
    },
    relatedLinks: [
      {
        label: 'Lesson 0009 - Containers & Docker Fundamentals',
        href: './0009-containers-and-docker-fundamentals.html',
      },
    ],
    sanitizedHtml:
      '<!DOCTYPE html><html><head><title>Docker Compose Fundamentals</title></head><body><h1>Docker Compose Fundamentals</h1><p>Lesson body text.</p></body></html>',
    ...overrides,
  };
}

export function courseRun(overrides: Partial<CourseRun> = {}): CourseRun {
  return {
    id: 'run-1',
    courseUrl: 'https://www.udemy.com/course/demo-web-course/',
    courseTitle: 'Demo Web Course',
    status: 'running',
    totalLessons: 2,
    completedLessons: 0,
    skippedLessons: [],
    currentLesson: { id: 'sec-1::subsection-1', number: 1, title: 'HTML Foundations', sectionTitle: null },
    stopRequested: false,
    lastError: null,
    startedAt: '2026-12-15T10:00:00.000Z',
    updatedAt: '2026-12-15T10:00:00.000Z',
    ...overrides,
  };
}

export function dashboardResponse(overrides: Partial<DashboardResponse> = {}): DashboardResponse {
  return {
    workspaceId: WORKSPACE_ID,
    localDate: '2026-12-15',
    isEmpty: false,
    streak: { currentDays: 0, longestDays: 5, lastActiveDate: '2026-08-16' },
    dueReviewsCount: 10,
    overdueReviewsCount: 10,
    activeReviewsCount: 10,
    retiredReviewsCount: 15,
    dailyRecall: { status: 'pending', sourceSessionDate: '2026-08-16' },
    topicMastery: [
      {
        topic: 'Linux & Shell',
        masteryPercent: 78,
        learningRecordsCount: 2,
        lessonsCount: 1,
        retiredReviewsCount: 7,
        activeReviewsCount: 2,
      },
    ],
    timeline: [
      {
        id: 'session:2026-08-16',
        type: 'session',
        date: '2026-08-16',
        title: 'Session log 2026-08-16',
        subtitle: 'REVIEW (3 due): #9 nailed, #24 reset, #25 reset',
        targetPath: 'NOTES.md',
        lessonId: null,
      },
      {
        id: 'lesson:0010',
        type: 'lesson',
        date: '2026-08-15',
        title: 'Docker Compose Fundamentals',
        subtitle: 'Lesson 0010',
        targetPath: null,
        lessonId: '0010',
      },
    ],
    ...overrides,
  };
}

export const fileEntries: WorkspaceFileEntry[] = [
  { path: 'MISSION.md', name: 'MISSION.md', group: 'core', sizeBytes: 2140, mtimeIso: '2026-12-15T10:00:00.000Z' },
  { path: 'NOTES.md', name: 'NOTES.md', group: 'core', sizeBytes: 3210, mtimeIso: '2026-12-15T10:00:00.000Z' },
  { path: 'REVIEW.md', name: 'REVIEW.md', group: 'core', sizeBytes: 4820, mtimeIso: '2026-12-15T10:00:00.000Z' },
  {
    path: 'learning-records/0018-containers-fundamentals.md',
    name: '0018-containers-fundamentals.md',
    group: 'learning_records',
    sizeBytes: 4210,
    mtimeIso: '2026-08-12T18:00:00.000Z',
  },
  {
    path: 'reference/GLOSSARY.md',
    name: 'GLOSSARY.md',
    group: 'reference',
    sizeBytes: 1820,
    mtimeIso: '2026-07-10T12:00:00.000Z',
  },
];

export function filesResponse(): ListFilesResponse {
  return { files: fileEntries };
}

export function readFileResponse(path = 'MISSION.md', overrides: Partial<ReadFileResponse> = {}): ReadFileResponse {
  const entry = fileEntries.find((file) => file.path === path) ?? fileEntries[0]!;
  return {
    path: entry.path,
    name: entry.name,
    group: entry.group,
    content: `# ${entry.name}\n\nOriginal content.`,
    sizeBytes: entry.sizeBytes,
    mtimeIso: entry.mtimeIso,
    ...overrides,
  };
}

export function saveFileResponse(path = 'REVIEW.md', overrides: Partial<SaveFileResponse> = {}): SaveFileResponse {
  return {
    path,
    sizeBytes: 4820,
    mtimeIso: '2026-12-15T10:30:00.000Z',
    reindexed: true,
    parseWarnings: [],
    ...overrides,
  };
}

export function reviewsResponse(overrides: Partial<ListReviewsResponse> = {}): ListReviewsResponse {
  return {
    localDate: '2026-12-15',
    active: [
      {
        itemNumber: 24,
        correction: 'RunInstances error chain: non-free-tier instance type -> ENA-enabled AMI -> parameter path.',
        prompt: 'Walk through the RunInstances error chain: Free Tier -> AMI -> SSM.',
        sourceRef: 'session-2026-07-18',
        stage: '1d',
        nextReview: '2026-08-17',
        isDue: true,
        isOverdue: true,
        misses: 4,
        retiredOn: null,
        topicTag: 'AWS & Virtualization',
      },
    ],
    retired: [
      {
        itemNumber: 1,
        correction: 'Type 2 hypervisor runs on top of a host OS.',
        prompt: "What's the defining difference between a Type 1 and Type 2 hypervisor?",
        sourceRef: 'LR-0005',
        stage: 'retired',
        nextReview: 'retired',
        isDue: false,
        isOverdue: false,
        misses: 0,
        retiredOn: '2026-07-15',
        topicTag: 'AWS & Virtualization',
      },
    ],
    parseWarnings: [],
    ...overrides,
  };
}
