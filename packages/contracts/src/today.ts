import { z } from 'zod';
import { IsoDateSchema, IsoDateTimeSchema } from './common';
import { LessonSummarySchema } from './lessons';

const ACTIVE_STAGES = ['1d', '3d', '7d'] as const;

export const DueReviewPreviewSchema = z.object({
  itemNumber: z.number().int().positive(),
  prompt: z.string(),
  stage: z.enum(ACTIVE_STAGES),
  nextReview: IsoDateSchema,
  isOverdue: z.boolean(),
  misses: z.number().int().nonnegative(),
  sourceRef: z.string().nullable(),
});

export const Stage1StateSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('empty'),
    sourceSessionDate: z.null(),
    activeQuizId: z.null(),
    explanation: z.string(),
  }),
  z.object({
    status: z.literal('skipped_same_day'),
    sourceSessionDate: IsoDateSchema,
    activeQuizId: z.null(),
    explanation: z.string(),
  }),
  z.object({
    status: z.literal('active'),
    sourceSessionDate: IsoDateSchema,
    activeQuizId: z.string().nullable(),
    explanation: z.string(),
  }),
  z.object({
    status: z.literal('completed'),
    sourceSessionDate: IsoDateSchema,
    activeQuizId: z.null(),
    explanation: z.string(),
  }),
]);

export const Stage2StateSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('empty'),
    dueCount: z.literal(0),
    completedTodayCount: z.literal(0),
    activeQuizId: z.null(),
    dueItems: z.array(DueReviewPreviewSchema).max(0),
  }),
  z.object({
    status: z.literal('completed'),
    dueCount: z.literal(0),
    completedTodayCount: z.number().int().nonnegative(),
    activeQuizId: z.null(),
    dueItems: z.array(DueReviewPreviewSchema).max(0),
  }),
  z.object({
    status: z.literal('active'),
    dueCount: z.number().int().positive(),
    completedTodayCount: z.number().int().nonnegative(),
    activeQuizId: z.string().nullable(),
    dueItems: z.array(DueReviewPreviewSchema),
  }),
]);

export const Stage3StateSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('locked'),
    skippedAt: z.null(),
    reason: z.string(),
  }),
  z.object({
    status: z.literal('unlocked'),
    skippedAt: z.null(),
    reason: z.null(),
  }),
  z.object({
    status: z.literal('skipped'),
    skippedAt: IsoDateTimeSchema,
    reason: z.string(),
  }),
]);

export const TodaySessionResponseSchema = z.object({
  workspaceId: z.string(),
  localDate: IsoDateSchema,
  aiAvailable: z.boolean(),
  stage1: Stage1StateSchema,
  stage2: Stage2StateSchema,
  stage3: Stage3StateSchema,
  allRequiredComplete: z.boolean(),
  nextLesson: LessonSummarySchema.nullable().optional(),
});

export const SkipStage3RequestSchema = z.object({
  confirmed: z.literal(true),
});

export const SkipStage3ResponseSchema = TodaySessionResponseSchema;

export type DueReviewPreview = z.infer<typeof DueReviewPreviewSchema>;
export type Stage1State = z.infer<typeof Stage1StateSchema>;
export type Stage2State = z.infer<typeof Stage2StateSchema>;
export type Stage3State = z.infer<typeof Stage3StateSchema>;
export type TodaySessionResponse = z.infer<typeof TodaySessionResponseSchema>;
export type SkipStage3Request = z.infer<typeof SkipStage3RequestSchema>;
export type SkipStage3Response = z.infer<typeof SkipStage3ResponseSchema>;
