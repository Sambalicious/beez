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

export const GenerateLessonRequestSchema = z.object({
  topicFocus: z.string().max(200).nullable().optional(),
  /** Public Udemy course link whose next unfinished section becomes the lesson source. */
  courseUrl: z.string().trim().max(500).nullable().optional(),
  /** Overwrite this existing lesson number in place instead of appending a new lesson. */
  replaceLessonId: z.string().regex(/^\d{4}$/).optional(),
});

export const GenerateLessonResponseSchema = z.object({
  lesson: LessonSummarySchema,
});

export const DeleteLessonResponseSchema = z.object({
  deleted: z.boolean(),
  lessonId: z.string(),
  filename: z.string(),
});

export const LessonQaRequestSchema = z.object({
  question: z.string().trim().min(1).max(2000),
});

export const LessonQaResponseSchema = z.object({
  answerMarkdown: z.string(),
  citedSources: z.array(z.string()),
});

export type LessonStatus = z.infer<typeof LessonStatusSchema>;
export type LessonPrimarySource = z.infer<typeof LessonPrimarySourceSchema>;
export type LessonRelatedLink = z.infer<typeof LessonRelatedLinkSchema>;
export type LessonSummary = z.infer<typeof LessonSummarySchema>;
export type ListLessonsResponse = z.infer<typeof ListLessonsResponseSchema>;
export type LessonDetail = z.infer<typeof LessonDetailSchema>;
export type GetLessonResponse = z.infer<typeof GetLessonResponseSchema>;
export type GenerateLessonRequest = z.infer<typeof GenerateLessonRequestSchema>;
export type GenerateLessonResponse = z.infer<typeof GenerateLessonResponseSchema>;
export type DeleteLessonResponse = z.infer<typeof DeleteLessonResponseSchema>;
export type LessonQaRequest = z.infer<typeof LessonQaRequestSchema>;
export type LessonQaResponse = z.infer<typeof LessonQaResponseSchema>;
