import { z } from 'zod';

export const API_CONTRACT_VERSION = '1.0.0' as const;

export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'INVALID_JSON',
  'PAYLOAD_TOO_LARGE',
  'IMPORT_TOO_LARGE',
  'PERMISSION_DENIED',
  'PATH_FORBIDDEN',
  'WORKSPACE_NOT_FOUND',
  'WORKSPACE_DIR_MISSING',
  'FILE_NOT_FOUND',
  'LESSON_NOT_FOUND',
  'QUIZ_NOT_FOUND',
  'QUESTION_NOT_FOUND',
  'GENERATION_IN_PROGRESS',
  'COURSE_FETCH_FAILED',
  'COURSE_COMPLETE',
  'COURSE_RUN_NOT_FOUND',
  'COURSE_RUN_NOT_RESUMABLE',
  'QUIZ_ALREADY_COMPLETED',
  'REVIEW_ITEM_NOT_FOUND',
  'QA_MESSAGE_NOT_FOUND',
  'NO_TOPIC_MATERIAL',
  'INVALID_WORKSPACE',
  'NO_PRIOR_SESSION',
  'SAME_DAY_RECALL_BLOCKED',
  'NO_DUE_REVIEWS',
  'PROVIDER_NOT_CONFIGURED',
  'AI_UNAVAILABLE',
  'AI_RESPONSE_INVALID',
  'DISK_WRITE_FAILED',
  'INTERNAL_ERROR',
] as const;

export const LIMITS = {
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
} as const;

export const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD date.');
export const IsoDateTimeSchema = z.iso.datetime();

export const WorkspaceIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid workspace id.')
  .min(1)
  .max(64);
export const QuizIdSchema = z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/, 'Invalid quiz id.');
export const QuestionIdSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/, 'Invalid question id.');
export const LessonIdSchema = z.string().regex(/^\d{4}$/, 'Invalid lesson id.');

export const ErrorCodeSchema = z.enum(ERROR_CODES);

export const ApiErrorSchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
    details: z.record(z.string(), z.unknown()).nullable(),
  }),
});

export const OperationWarningSchema = z.object({
  code: z.string(),
  message: z.string(),
  path: z.string().optional(),
});

export const ParseWarningSchema = z.object({
  file: z.string(),
  line: z.number().int().positive(),
  message: z.string(),
});

export const HealthResponseSchema = z.object({
  ok: z.boolean(),
  version: z.string(),
  aiAvailable: z.boolean(),
});

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;
export type OperationWarning = z.infer<typeof OperationWarningSchema>;
export type ParseWarning = z.infer<typeof ParseWarningSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
