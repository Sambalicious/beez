import { describe, expect, it } from 'vitest';
import * as contracts from '@beez/contracts';

const EXPECTED_RUNTIME_EXPORTS: Record<string, string[]> = {
  common: [
    'API_CONTRACT_VERSION',
    'ERROR_CODES',
    'LIMITS',
    'IsoDateSchema',
    'IsoDateTimeSchema',
    'WorkspaceIdSchema',
    'QuizIdSchema',
    'QuestionIdSchema',
    'LessonIdSchema',
    'ErrorCodeSchema',
    'ApiErrorSchema',
    'OperationWarningSchema',
    'ParseWarningSchema',
    'HealthResponseSchema',
  ],
  workspaces: [
    'MissionFieldsSchema',
    'WorkspaceCountsSchema',
    'WorkspaceSummarySchema',
    'WorkspaceDetailSchema',
    'ListWorkspacesResponseSchema',
    'CreateWorkspaceRequestSchema',
    'CreateWorkspaceResponseSchema',
    'GetWorkspaceResponseSchema',
    'RefineMissionRequestSchema',
    'RefineMissionResponseSchema',
    'ImportWorkspaceRequestSchema',
    'ImportWorkspaceResponseSchema',
    'DeleteWorkspaceResponseSchema',
  ],
  today: [
    'DueReviewPreviewSchema',
    'Stage1StateSchema',
    'Stage2StateSchema',
    'Stage3StateSchema',
    'TodaySessionResponseSchema',
    'SkipStage3RequestSchema',
    'SkipStage3ResponseSchema',
  ],
  quizzes: [
    'QUIZ_TYPES',
    'QUIZ_STATUSES',
    'QUESTION_KINDS',
    'GRADING_VERDICTS',
    'REVIEW_STAGES',
    'LEARNING_RECORD_CRITERIA',
    'QuizTypeSchema',
    'QuizStatusSchema',
    'QuestionKindSchema',
    'GradingVerdictSchema',
    'ReviewStageSchema',
    'LearningRecordCriterionSchema',
    'ReviewUpdateActionSchema',
    'ReviewUpdateResultSchema',
    'QuizAttemptSchema',
    'QuizQuestionPublicSchema',
    'QuizDetailSchema',
    'CreateQuizRequestSchema',
    'CreateQuizResponseSchema',
    'GetQuizResponseSchema',
    'SubmitAnswerRequestSchema',
    'SubmitAnswerResponseSchema',
    'QuizScoreSchema',
    'CreatedLearningRecordSchema',
    'CompleteQuizResponseSchema',
  ],
  lessons: [
    'LESSON_STATUSES',
    'LessonStatusSchema',
    'LessonPrimarySourceSchema',
    'LessonRelatedLinkSchema',
    'LessonSummarySchema',
    'ListLessonsResponseSchema',
    'LessonDetailSchema',
    'GetLessonResponseSchema',
    'GenerateLessonRequestSchema',
    'GenerateLessonResponseSchema',
    'LessonQaRequestSchema',
    'LessonQaResponseSchema',
  ],
  files: [
    'WORKSPACE_FILE_GROUPS',
    'WorkspaceFileGroupSchema',
    'WorkspaceFileEntrySchema',
    'ListFilesResponseSchema',
    'FileContentQuerySchema',
    'ReadFileResponseSchema',
    'SaveFileRequestSchema',
    'SaveFileResponseSchema',
    'ReviewItemSchema',
    'ListReviewsResponseSchema',
  ],
  dashboard: [
    'TIMELINE_EVENT_TYPES',
    'DASHBOARD_RECALL_STATUSES',
    'StreakMetricsSchema',
    'DashboardRecallStatusSchema',
    'DashboardRecallSchema',
    'TopicMasterySchema',
    'TimelineEventTypeSchema',
    'TimelineEventSchema',
    'DashboardResponseSchema',
  ],
  ai: [
    'AI_PROVIDER_IDS',
    'AiProviderIdSchema',
    'AiProviderConfigSummarySchema',
    'AiStatusResponseSchema',
    'SelectAiProviderRequestSchema',
    'TestAiConnectionRequestSchema',
    'TestAiConnectionResponseSchema',
  ],
};

describe('@beez/contracts Section 5 exports and invariants', () => {
  it('exports every runtime symbol listed in Section 5', () => {
    const exports = contracts as Record<string, unknown>;
    for (const [moduleName, names] of Object.entries(EXPECTED_RUNTIME_EXPORTS)) {
      for (const name of names) {
        expect(exports[name], `${moduleName}.${name}`).toBeDefined();
      }
    }
  });

  it('matches contract version, limits, error codes, and provider ordering', () => {
    expect(contracts.API_CONTRACT_VERSION).toBe('1.0.0');
    expect(contracts.LIMITS).toEqual({
      MAX_FILE_BYTES: 2 * 1024 * 1024,
      MAX_IMPORT_BYTES: 20 * 1024 * 1024,
      MAX_AI_RESPONSE_BYTES: 256 * 1024,
      MAX_WORKSPACE_NAME_LEN: 120,
      MAX_MISSION_FIELD_LEN: 4000,
      MAX_MISSION_LIST_ITEMS: 20,
      MAX_MISSION_ITEM_LEN: 500,
      MAX_ANSWER_LEN: 10000,
      MAX_QA_QUESTION_LEN: 2000,
      MAX_TOPIC_FOCUS_LEN: 200,
      MCQ_LENGTH_TOLERANCE: 0.15,
    });
    expect(contracts.ERROR_CODES).toContain('VALIDATION_ERROR');
    expect(contracts.ERROR_CODES).toContain('INTERNAL_ERROR');
    expect(new Set(contracts.ERROR_CODES).size).toBe(contracts.ERROR_CODES.length);
    for (const code of contracts.ERROR_CODES) {
      expect(contracts.ErrorCodeSchema.safeParse(code).success).toBe(true);
    }
    expect(contracts.AI_PROVIDER_IDS).toEqual(['ollama', 'anthropic', 'openai-compatible']);
    expect(contracts.WORKSPACE_FILE_GROUPS).toEqual(['core', 'learning_records', 'reference']);
    expect(contracts.TIMELINE_EVENT_TYPES).toEqual([
      'session',
      'lesson',
      'learning_record',
      'retired_review',
    ]);
    expect(contracts.DASHBOARD_RECALL_STATUSES).toEqual([
      'pending',
      'up_to_date',
      'skipped_same_day',
      'none',
    ]);
  });

  it('validates workspace, today, quiz, lesson, file, and AI sample payloads', () => {
    expect(
      contracts.CreateWorkspaceRequestSchema.safeParse({
        name: 'Rust CLI',
        why: 'Ship a tool',
      }).success,
    ).toBe(true);
    expect(
      contracts.CreateWorkspaceRequestSchema.safeParse({ name: '   ', why: '' }).success,
    ).toBe(false);
    expect(
      contracts.TodaySessionResponseSchema.safeParse({
        workspaceId: 'road-to-devops',
        localDate: '2026-12-15',
        aiAvailable: false,
        stage1: {
          status: 'active',
          sourceSessionDate: '2026-08-16',
          activeQuizId: null,
          explanation: 'Cover topics from your 2026-08-16 session.',
        },
        stage2: {
          status: 'active',
          dueCount: 1,
          completedTodayCount: 0,
          activeQuizId: null,
          dueItems: [
            {
              itemNumber: 24,
              prompt: 'Walk through the RunInstances error chain.',
              stage: '1d',
              nextReview: '2026-08-17',
              isOverdue: true,
              misses: 4,
              sourceRef: 'session-2026-07-18',
            },
          ],
        },
        stage3: {
          status: 'locked',
          skippedAt: null,
          reason: 'Complete daily recall and due reviews before starting new material.',
        },
        allRequiredComplete: false,
      }).success,
    ).toBe(true);
    expect(
      contracts.SubmitAnswerRequestSchema.safeParse({ questionId: '', answerText: 'x' }).success,
    ).toBe(false);
    expect(
      contracts.SubmitAnswerRequestSchema.safeParse({
        questionId: 'q_2',
        selectedOptionIndex: 1,
      }).success,
    ).toBe(true);
    expect(
      contracts.SelectAiProviderRequestSchema.safeParse({
        provider: 'ollama',
        apiKey: 'nope',
      }).success,
    ).toBe(false);
    expect(
      contracts.TestAiConnectionRequestSchema.safeParse({}).success,
    ).toBe(true);
    expect(contracts.FileContentQuerySchema.safeParse({ path: 'MISSION.md' }).success).toBe(true);
    expect(contracts.FileContentQuerySchema.safeParse({ path: '' }).success).toBe(false);
    expect(contracts.IsoDateSchema.safeParse('2026-12-15').success).toBe(true);
    expect(contracts.IsoDateSchema.safeParse('2026-12-5').success).toBe(false);
    expect(contracts.IsoDateSchema.safeParse('not-a-date').success).toBe(false);
    expect(contracts.WorkspaceIdSchema.safeParse('road-to-devops').success).toBe(true);
    expect(contracts.WorkspaceIdSchema.safeParse('Road_To_DevOps').success).toBe(false);
    expect(contracts.QuizIdSchema.safeParse('qz_abcdef123456').success).toBe(true);
    expect(contracts.LessonIdSchema.safeParse('0010').success).toBe(true);
    expect(contracts.LessonIdSchema.safeParse('10').success).toBe(false);
  });
});
