import { z } from 'zod';
import { IsoDateSchema, IsoDateTimeSchema, ParseWarningSchema } from './common';
import { ReviewStageSchema } from './quizzes';

export const WORKSPACE_FILE_GROUPS = ['core', 'learning_records', 'reference'] as const;

export const WorkspaceFileGroupSchema = z.enum(WORKSPACE_FILE_GROUPS);

export const WorkspaceFileEntrySchema = z.object({
  path: z.string(),
  name: z.string(),
  group: WorkspaceFileGroupSchema,
  sizeBytes: z.number().int().nonnegative(),
  mtimeIso: IsoDateTimeSchema,
});

export const ListFilesResponseSchema = z.object({
  files: z.array(WorkspaceFileEntrySchema),
});

export const FileContentQuerySchema = z.object({
  path: z.string().min(1),
});

export const ReadFileResponseSchema = z.object({
  path: z.string(),
  name: z.string(),
  group: WorkspaceFileGroupSchema,
  content: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  mtimeIso: IsoDateTimeSchema,
});

export const SaveFileRequestSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
});

export const SaveFileResponseSchema = z.object({
  path: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  mtimeIso: IsoDateTimeSchema,
  reindexed: z.boolean(),
  parseWarnings: z.array(ParseWarningSchema),
});

export const ReviewItemSchema = z.object({
  itemNumber: z.number().int().positive(),
  correction: z.string(),
  prompt: z.string(),
  sourceRef: z.string().nullable(),
  stage: ReviewStageSchema,
  nextReview: z.string(),
  isDue: z.boolean(),
  isOverdue: z.boolean(),
  misses: z.number().int().nonnegative(),
  retiredOn: z.string().nullable(),
  topicTag: z.string(),
});

export const ListReviewsResponseSchema = z.object({
  localDate: IsoDateSchema,
  active: z.array(ReviewItemSchema),
  retired: z.array(ReviewItemSchema),
  parseWarnings: z.array(ParseWarningSchema),
});

export const CreateReviewItemRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(1000),
  correction: z.string().trim().max(2000).nullable().optional(),
  sourceRef: z.string().trim().max(200).nullable().optional(),
});

export const UpdateReviewItemRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(1000),
  correction: z.string().trim().max(2000).nullable().optional(),
  sourceRef: z.string().trim().max(200).nullable().optional(),
});

export const ReviewMutationResponseSchema = z.object({
  item: ReviewItemSchema,
});

export type WorkspaceFileGroup = z.infer<typeof WorkspaceFileGroupSchema>;
export type WorkspaceFileEntry = z.infer<typeof WorkspaceFileEntrySchema>;
export type ListFilesResponse = z.infer<typeof ListFilesResponseSchema>;
export type FileContentQuery = z.infer<typeof FileContentQuerySchema>;
export type ReadFileResponse = z.infer<typeof ReadFileResponseSchema>;
export type SaveFileRequest = z.infer<typeof SaveFileRequestSchema>;
export type SaveFileResponse = z.infer<typeof SaveFileResponseSchema>;
export type ReviewItem = z.infer<typeof ReviewItemSchema>;
export type ListReviewsResponse = z.infer<typeof ListReviewsResponseSchema>;
export type CreateReviewItemRequest = z.infer<typeof CreateReviewItemRequestSchema>;
export type UpdateReviewItemRequest = z.infer<typeof UpdateReviewItemRequestSchema>;
export type ReviewMutationResponse = z.infer<typeof ReviewMutationResponseSchema>;
