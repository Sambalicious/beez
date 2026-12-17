import { z } from 'zod';
import { IsoDateSchema, IsoDateTimeSchema, LessonIdSchema, OperationWarningSchema } from './common';

export const QUIZ_TYPES = ['daily_recall', 'spaced_review', 'lesson_check', 'topic_drill'] as const;
export const QUIZ_STATUSES = ['in_progress', 'completed'] as const;
export const QUESTION_KINDS = ['free_text', 'mcq'] as const;
export const GRADING_VERDICTS = ['nailed', 'missed'] as const;
export const REVIEW_STAGES = ['1d', '3d', '7d', 'retired'] as const;
export const LEARNING_RECORD_CRITERIA = [
  'demonstrated_understanding',
  'disclosed_prior_knowledge',
  'corrected_misconception',
  'mission_shift',
] as const;

export const QuizTypeSchema = z.enum(QUIZ_TYPES);
export const QuizStatusSchema = z.enum(QUIZ_STATUSES);
export const QuestionKindSchema = z.enum(QUESTION_KINDS);
export const GradingVerdictSchema = z.enum(GRADING_VERDICTS);
export const ReviewStageSchema = z.enum(REVIEW_STAGES);
export const LearningRecordCriterionSchema = z.enum(LEARNING_RECORD_CRITERIA);
export const ReviewUpdateActionSchema = z.enum(['advanced', 'retired', 'reset', 'created']);

export const ReviewUpdateResultSchema = z.object({
  action: ReviewUpdateActionSchema,
  itemNumber: z.number().int().positive(),
  previousStage: z.enum(['1d', '3d', '7d']).nullable(),
  newStage: ReviewStageSchema,
  nextReview: z.string(),
  misses: z.number().int().nonnegative(),
});

export const QuizAttemptSchema = z.object({
  questionId: z.string(),
  submittedAnswer: z.string().nullable(),
  selectedOptionIndex: z.number().int().nonnegative().nullable(),
  verdict: GradingVerdictSchema,
  feedback: z.string(),
  reExplanation: z.string().nullable(),
  sourceRef: z.string().nullable(),
  gradedAt: IsoDateTimeSchema,
  reviewUpdate: ReviewUpdateResultSchema.nullable(),
});

export const QuizQuestionPublicSchema = z.object({
  id: z.string(),
  index: z.number().int().nonnegative(),
  kind: QuestionKindSchema,
  prompt: z.string(),
  options: z.array(z.string()).nullable(),
  reviewItemNumber: z.number().int().positive().nullable(),
  attempt: QuizAttemptSchema.nullable(),
});

export const QuizDetailSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  type: QuizTypeSchema,
  date: IsoDateSchema,
  status: QuizStatusSchema,
  lessonId: LessonIdSchema.nullable(),
  topicTag: z.string().nullable(),
  sourceSessionDate: IsoDateSchema.nullable(),
  questions: z.array(QuizQuestionPublicSchema),
  answeredCount: z.number().int().nonnegative(),
  totalCount: z.number().int().nonnegative(),
  createdAt: IsoDateTimeSchema,
  completedAt: IsoDateTimeSchema.nullable(),
});

export const QuizScoreSchema = z.object({
  nailedCount: z.number().int().nonnegative(),
  missedCount: z.number().int().nonnegative(),
  skippedCount: z.number().int().nonnegative(),
  totalCount: z.number().int().nonnegative(),
});

export const CreatedLearningRecordSchema = z.object({
  number: z.number().int().positive(),
  numberPadded: z.string(),
  slug: z.string(),
  path: z.string(),
  title: z.string(),
  criterion: LearningRecordCriterionSchema,
});

export const CompleteQuizResponseSchema = z.object({
  quizId: z.string(),
  type: QuizTypeSchema,
  completedAt: IsoDateTimeSchema,
  score: QuizScoreSchema,
  filesWritten: z.array(z.string()),
  learningRecord: CreatedLearningRecordSchema.nullable(),
  noLearningRecordReason: z.string().nullable(),
  sessionLogDate: IsoDateSchema,
  warnings: z.array(OperationWarningSchema),
});

export const CreateQuizRequestSchema = z
  .object({
    type: QuizTypeSchema,
    lessonId: LessonIdSchema.nullable().optional().default(null),
    topicTag: z.string().trim().min(1).max(120).nullable().optional().default(null),
  })
  .superRefine((value, ctx) => {
    if (value.type === 'lesson_check' && value.lessonId === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['lessonId'],
        message: 'lessonId is required for lesson_check quizzes.',
      });
    }
    if (value.type !== 'lesson_check' && value.lessonId !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['lessonId'],
        message: 'lessonId must be null for this quiz type.',
      });
    }
    if (value.type === 'topic_drill' && value.topicTag === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['topicTag'],
        message: 'topicTag is required for topic_drill quizzes.',
      });
    }
    if (value.type !== 'topic_drill' && value.topicTag !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['topicTag'],
        message: 'topicTag must be null for this quiz type.',
      });
    }
  });

export const CreateQuizResponseSchema = z.object({
  resumed: z.boolean(),
  quiz: QuizDetailSchema,
});

export const GetQuizResponseSchema = z.object({
  quiz: QuizDetailSchema,
  completion: CompleteQuizResponseSchema.nullable(),
});

export const SubmitAnswerRequestSchema = z.object({
  questionId: z.string().min(1),
  answerText: z.string().max(10000).nullable().optional(),
  selectedOptionIndex: z.number().int().nonnegative().nullable().optional(),
});

export const SubmitAnswerResponseSchema = z.object({
  idempotent: z.boolean(),
  quizId: z.string(),
  attempt: QuizAttemptSchema,
  answeredCount: z.number().int().nonnegative(),
  totalCount: z.number().int().nonnegative(),
  allAnswered: z.boolean(),
});

export type QuizType = z.infer<typeof QuizTypeSchema>;
export type QuizStatus = z.infer<typeof QuizStatusSchema>;
export type QuestionKind = z.infer<typeof QuestionKindSchema>;
export type GradingVerdict = z.infer<typeof GradingVerdictSchema>;
export type ReviewStage = z.infer<typeof ReviewStageSchema>;
export type LearningRecordCriterion = z.infer<typeof LearningRecordCriterionSchema>;
export type ReviewUpdateAction = z.infer<typeof ReviewUpdateActionSchema>;
export type ReviewUpdateResult = z.infer<typeof ReviewUpdateResultSchema>;
export type QuizAttempt = z.infer<typeof QuizAttemptSchema>;
export type QuizQuestionPublic = z.infer<typeof QuizQuestionPublicSchema>;
export type QuizDetail = z.infer<typeof QuizDetailSchema>;
export type CreateQuizRequest = z.infer<typeof CreateQuizRequestSchema>;
export type CreateQuizResponse = z.infer<typeof CreateQuizResponseSchema>;
export type GetQuizResponse = z.infer<typeof GetQuizResponseSchema>;
export type SubmitAnswerRequest = z.infer<typeof SubmitAnswerRequestSchema>;
export type SubmitAnswerResponse = z.infer<typeof SubmitAnswerResponseSchema>;
export type QuizScore = z.infer<typeof QuizScoreSchema>;
export type CreatedLearningRecord = z.infer<typeof CreatedLearningRecordSchema>;
export type CompleteQuizResponse = z.infer<typeof CompleteQuizResponseSchema>;
