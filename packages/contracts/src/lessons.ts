import { z } from 'zod';
import { IsoDateTimeSchema, LessonIdSchema } from './common';

export const LESSON_STATUSES = ['saved', 'quizzed'] as const;

export const LessonStatusSchema = z.enum(LESSON_STATUSES);

export const LessonPrimarySourceSchema = z.object({
  title: z.string(),
  url: z.string().nullable(),
  note: z.string(),
});

export const LessonRelatedLinkSchema = z.object({
  label: z.string(),
  href: z.string(),
});

export const LESSON_COURSE_ROLES = ['overview', 'subsection'] as const;

/** Where a generated lesson sits in a saved public Udemy outline. */
export const LessonCoursePlacementSchema = z.object({
  courseUrl: z.string(),
  courseTitle: z.string(),
  sectionId: z.string(),
  sectionNumber: z.number().int().positive(),
  sectionTitle: z.string(),
  role: z.enum(LESSON_COURSE_ROLES),
  subsectionNumber: z.number().int().positive().nullable(),
  subsectionTitle: z.string().nullable(),
  overviewLessonId: z.string().nullable(),
});

export const LessonSummarySchema = z.object({
  id: LessonIdSchema,
  number: z.number().int().positive(),
  numberPadded: z.string(),
  slug: z.string(),
  filename: z.string(),
  path: z.string(),
  title: z.string(),
  topicTag: z.string(),
  status: LessonStatusSchema,
  mtimeIso: IsoDateTimeSchema,
  sizeBytes: z.number().int().nonnegative(),
  estimatedMinutes: z.number().int().positive(),
  course: LessonCoursePlacementSchema.nullable().optional(),
});

export const ListLessonsResponseSchema = z.object({
  lessons: z.array(LessonSummarySchema),
});

export const LessonDetailSchema = LessonSummarySchema.extend({
  primarySource: LessonPrimarySourceSchema.nullable(),
  relatedLinks: z.array(LessonRelatedLinkSchema),
  sanitizedHtml: z.string(),
});

export const GetLessonResponseSchema = z.object({
  lesson: LessonDetailSchema,
});

export const LESSON_DEPTHS = ['quick', 'standard', 'deep'] as const;

export const LessonDepthSchema = z.enum(LESSON_DEPTHS);

export const GenerateLessonRequestSchema = z.object({
  topicFocus: z.string().max(200).nullable().optional(),
  /** Public Udemy course link whose next unfinished subsection becomes the lesson source. */
  courseUrl: z.string().trim().max(500).nullable().optional(),
  /** Overwrite this existing lesson number in place instead of appending a new lesson. */
  replaceLessonId: z.string().regex(/^\d{4}$/).optional(),
  /** Optional steering for regenerating a lesson, such as simpler analogies or a new example. */
  refinementNote: z.string().trim().max(500).nullable().optional(),
  /** Optional target lesson length: quick (~5 min), standard (~10 min), or deep (~20 min). */
  depth: LessonDepthSchema.nullable().optional(),
});

export const GenerateLessonResponseSchema = z.object({
  lesson: LessonSummarySchema,
});

export const COURSE_RUN_STATUSES = [
  'running',
  'paused',
  'interrupted',
  'completed',
  'stopped',
] as const;

export const CourseRunStatusSchema = z.enum(COURSE_RUN_STATUSES);

export const CourseRunLessonSchema = z.object({
  id: z.string(),
  number: z.number().int().positive(),
  title: z.string(),
  /** Parent Udemy section title when the lesson comes from a subsection. */
  sectionTitle: z.string().nullable(),
});

export const CourseRunErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
});

export const CourseRunSchema = z.object({
  id: z.string(),
  courseUrl: z.string(),
  courseTitle: z.string(),
  status: CourseRunStatusSchema,
  totalLessons: z.number().int().nonnegative(),
  completedLessons: z.number().int().nonnegative(),
  skippedLessons: z.array(CourseRunLessonSchema),
  currentLesson: CourseRunLessonSchema.nullable(),
  stopRequested: z.boolean(),
  lastError: CourseRunErrorSchema.nullable(),
  startedAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});

export const StartCourseRunRequestSchema = z.object({
  courseUrl: z.string().trim().min(1).max(500),
  topicFocus: z.string().max(200).nullable().optional(),
});

export const ResumeCourseRunRequestSchema = z.object({
  /** Retry the failed lesson, or skip it for this run and continue with the next lesson. */
  mode: z.enum(['retry', 'continue']).optional(),
});

export const CourseRunResponseSchema = z.object({
  run: CourseRunSchema,
});

export const GetCourseRunResponseSchema = z.object({
  run: CourseRunSchema.nullable(),
});

export const DeleteLessonResponseSchema = z.object({
  deleted: z.boolean(),
  lessonId: z.string(),
  filename: z.string(),
});

export const LessonQaMessageSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  citedSources: z.array(z.string()).default([]),
  selectedExcerpt: z.string().nullable().default(null),
  createdAt: IsoDateTimeSchema,
});

export const LessonQaThreadResponseSchema = z.object({
  lessonId: LessonIdSchema,
  messages: z.array(LessonQaMessageSchema),
});

export const LessonQaRequestSchema = z.object({
  question: z.string().trim().min(1).max(2000),
  selectedExcerpt: z.string().trim().max(1200).nullable().optional(),
});

export const LessonQaResponseSchema = z.object({
  answerMarkdown: z.string(),
  citedSources: z.array(z.string()),
  userMessage: LessonQaMessageSchema,
  assistantMessage: LessonQaMessageSchema,
});

export const LessonQaNotesResponseSchema = z.object({
  path: z.literal('NOTES.md'),
  appended: z.literal(true),
});

export type LessonStatus = z.infer<typeof LessonStatusSchema>;
export type LessonCourseRole = z.infer<typeof LessonCoursePlacementSchema>['role'];
export type LessonCoursePlacement = z.infer<typeof LessonCoursePlacementSchema>;
export type LessonPrimarySource = z.infer<typeof LessonPrimarySourceSchema>;
export type LessonRelatedLink = z.infer<typeof LessonRelatedLinkSchema>;
export type LessonSummary = z.infer<typeof LessonSummarySchema>;
export type ListLessonsResponse = z.infer<typeof ListLessonsResponseSchema>;
export type LessonDetail = z.infer<typeof LessonDetailSchema>;
export type GetLessonResponse = z.infer<typeof GetLessonResponseSchema>;
export type LessonDepth = z.infer<typeof LessonDepthSchema>;
export type GenerateLessonRequest = z.infer<typeof GenerateLessonRequestSchema>;
export type GenerateLessonResponse = z.infer<typeof GenerateLessonResponseSchema>;
export type CourseRunStatus = z.infer<typeof CourseRunStatusSchema>;
export type CourseRunLesson = z.infer<typeof CourseRunLessonSchema>;
export type CourseRunError = z.infer<typeof CourseRunErrorSchema>;
export type CourseRun = z.infer<typeof CourseRunSchema>;
export type StartCourseRunRequest = z.infer<typeof StartCourseRunRequestSchema>;
export type ResumeCourseRunRequest = z.infer<typeof ResumeCourseRunRequestSchema>;
export type CourseRunResponse = z.infer<typeof CourseRunResponseSchema>;
export type GetCourseRunResponse = z.infer<typeof GetCourseRunResponseSchema>;
export type DeleteLessonResponse = z.infer<typeof DeleteLessonResponseSchema>;
export type LessonQaRequest = z.infer<typeof LessonQaRequestSchema>;
export type LessonQaMessage = z.infer<typeof LessonQaMessageSchema>;
export type LessonQaThreadResponse = z.infer<typeof LessonQaThreadResponseSchema>;
export type LessonQaResponse = z.infer<typeof LessonQaResponseSchema>;
export type LessonQaNotesResponse = z.infer<typeof LessonQaNotesResponseSchema>;
