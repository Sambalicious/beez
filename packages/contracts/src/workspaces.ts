import { z } from 'zod';
import { IsoDateTimeSchema } from './common';

const MAX_NAME = 120;
const MAX_FIELD = 4000;
const MAX_LIST_ITEMS = 20;
const MAX_ITEM = 500;

const trimmedString = (min: number, max: number) => z.string().trim().min(min).max(max);

const missionItemList = z
  .array(trimmedString(1, MAX_ITEM))
  .max(MAX_LIST_ITEMS)
  .optional()
  .default([]);

export const MissionFieldsSchema = z.object({
  why: z.string(),
  successCriteria: z.array(z.string()),
  constraints: z.array(z.string()),
  outOfScope: z.array(z.string()),
});

export const WorkspaceCountsSchema = z.object({
  lessons: z.number().int().nonnegative(),
  learningRecords: z.number().int().nonnegative(),
  activeReviews: z.number().int().nonnegative(),
  dueReviews: z.number().int().nonnegative(),
  retiredReviews: z.number().int().nonnegative(),
  sessionLogs: z.number().int().nonnegative(),
});

export const WorkspaceSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  displayName: z.string(),
  rootPath: z.string(),
  importedFromPath: z.string().nullable(),
  directoryExists: z.boolean(),
  lastSessionDate: z.string().nullable(),
  counts: WorkspaceCountsSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});

export const WorkspaceDetailSchema = WorkspaceSummarySchema.extend({
  glossaryPath: z.string().nullable(),
});

export const ListWorkspacesResponseSchema = z.object({
  workspaces: z.array(WorkspaceSummarySchema),
});

export const CreateWorkspaceRequestSchema = z.object({
  name: trimmedString(1, MAX_NAME),
  why: trimmedString(1, MAX_FIELD),
  successCriteria: missionItemList,
  constraints: missionItemList,
  outOfScope: missionItemList,
});

export const CreateWorkspaceResponseSchema = z.object({
  workspace: WorkspaceSummarySchema,
});

export const GetWorkspaceResponseSchema = z.object({
  workspace: WorkspaceDetailSchema,
});

export const RefineMissionRequestSchema = z.object({
  name: z.string().trim().max(MAX_NAME).optional().default(''),
  why: trimmedString(1, MAX_FIELD),
  successCriteria: missionItemList,
  constraints: missionItemList,
  outOfScope: missionItemList,
});

export const RefineMissionResponseSchema = z.object({
  questions: z.array(z.string()),
  suggestedMission: MissionFieldsSchema,
});

export const ImportWorkspaceRequestSchema = z.object({
  sourcePath: z
    .string()
    .trim()
    .min(1)
    .max(4096)
    .refine((value) => !value.includes('\0'), 'Path must not contain null bytes.'),
});

export const ImportWorkspaceResponseSchema = z.object({
  workspace: WorkspaceSummarySchema,
  warnings: z.array(
    z.object({
      code: z.string(),
      message: z.string(),
      path: z.string().optional(),
    }),
  ),
});

export const DeleteWorkspaceResponseSchema = z.object({
  deleted: z.boolean(),
  workspaceId: z.string(),
  removedManagedDir: z.boolean(),
});

export type MissionFields = z.infer<typeof MissionFieldsSchema>;
export type WorkspaceCounts = z.infer<typeof WorkspaceCountsSchema>;
export type WorkspaceSummary = z.infer<typeof WorkspaceSummarySchema>;
export type WorkspaceDetail = z.infer<typeof WorkspaceDetailSchema>;
export type ListWorkspacesResponse = z.infer<typeof ListWorkspacesResponseSchema>;
export type CreateWorkspaceRequest = z.infer<typeof CreateWorkspaceRequestSchema>;
export type CreateWorkspaceResponse = z.infer<typeof CreateWorkspaceResponseSchema>;
export type GetWorkspaceResponse = z.infer<typeof GetWorkspaceResponseSchema>;
export type RefineMissionRequest = z.infer<typeof RefineMissionRequestSchema>;
export type RefineMissionResponse = z.infer<typeof RefineMissionResponseSchema>;
export type ImportWorkspaceRequest = z.infer<typeof ImportWorkspaceRequestSchema>;
export type ImportWorkspaceResponse = z.infer<typeof ImportWorkspaceResponseSchema>;
export type DeleteWorkspaceResponse = z.infer<typeof DeleteWorkspaceResponseSchema>;
