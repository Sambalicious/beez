import { z } from 'zod';
import { IsoDateSchema } from './common';

export const TIMELINE_EVENT_TYPES = ['session', 'lesson', 'learning_record', 'retired_review'] as const;
export const DASHBOARD_RECALL_STATUSES = ['pending', 'up_to_date', 'skipped_same_day', 'none'] as const;

export const StreakMetricsSchema = z.object({
  currentDays: z.number().int().nonnegative(),
  longestDays: z.number().int().nonnegative(),
  lastActiveDate: IsoDateSchema.nullable(),
});

export const DashboardRecallStatusSchema = z.enum(DASHBOARD_RECALL_STATUSES);

export const DashboardRecallSchema = z.object({
  status: DashboardRecallStatusSchema,
  sourceSessionDate: IsoDateSchema.nullable(),
});

export const TopicMasterySchema = z.object({
  topic: z.string(),
  masteryPercent: z.number().int().min(0).max(100),
  learningRecordsCount: z.number().int().nonnegative(),
  lessonsCount: z.number().int().nonnegative(),
  retiredReviewsCount: z.number().int().nonnegative(),
  activeReviewsCount: z.number().int().nonnegative(),
});

export const TimelineEventTypeSchema = z.enum(TIMELINE_EVENT_TYPES);

export const TimelineEventSchema = z.object({
  id: z.string(),
  type: TimelineEventTypeSchema,
  date: IsoDateSchema.nullable(),
  title: z.string(),
  subtitle: z.string().nullable(),
  targetPath: z.string().nullable(),
  lessonId: z.string().nullable(),
});

export const DashboardResponseSchema = z.object({
  workspaceId: z.string(),
  localDate: IsoDateSchema,
  isEmpty: z.boolean(),
  streak: StreakMetricsSchema,
  dueReviewsCount: z.number().int().nonnegative(),
  overdueReviewsCount: z.number().int().nonnegative(),
  activeReviewsCount: z.number().int().nonnegative(),
  retiredReviewsCount: z.number().int().nonnegative(),
  dailyRecall: DashboardRecallSchema,
  topicMastery: z.array(TopicMasterySchema),
  timeline: z.array(TimelineEventSchema),
});

export type StreakMetrics = z.infer<typeof StreakMetricsSchema>;
export type DashboardRecallStatus = z.infer<typeof DashboardRecallStatusSchema>;
export type DashboardRecall = z.infer<typeof DashboardRecallSchema>;
export type TopicMastery = z.infer<typeof TopicMasterySchema>;
export type TimelineEventType = z.infer<typeof TimelineEventTypeSchema>;
export type TimelineEvent = z.infer<typeof TimelineEventSchema>;
export type DashboardResponse = z.infer<typeof DashboardResponseSchema>;
