import type { ErrorCode } from '@beez/contracts';

export const DEFAULT_ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: 'Request validation failed.',
  INVALID_JSON: 'Request body must be valid JSON.',
  PAYLOAD_TOO_LARGE: 'File exceeds the 2 MB limit. Shorten the file before saving.',
  IMPORT_TOO_LARGE: 'Selected folder exceeds the 20 MB import limit.',
  PERMISSION_DENIED:
    'Beez cannot read that folder. Grant read permission in macOS settings or choose another folder.',
  PATH_FORBIDDEN: 'Access denied. File path must stay inside the managed workspace allowlist.',
  WORKSPACE_NOT_FOUND: 'Workspace was not found.',
  WORKSPACE_DIR_MISSING:
    'The managed folder for {name} is missing on disk. Remove this entry or import the workspace again.',
  FILE_NOT_FOUND: 'Requested workspace file was not found.',
  LESSON_NOT_FOUND:
    'Lesson {lessonId} was not found in this workspace. Return to Lessons to pick another file.',
  QUIZ_NOT_FOUND: 'Quiz session was not found.',
  QUESTION_NOT_FOUND: 'Question was not found in this quiz.',
  GENERATION_IN_PROGRESS: 'Lesson generation is already in progress for this workspace.',
  COURSE_FETCH_FAILED:
    'Could not read the public Udemy course outline. Check that the link points to a public Udemy course and try again.',
  COURSE_COMPLETE: 'All lessons in this Udemy course are already generated.',
  COURSE_RUN_NOT_FOUND: 'No whole-course run was found for this workspace.',
  COURSE_RUN_NOT_RESUMABLE: 'This whole-course run is already finished.',
  QUIZ_ALREADY_COMPLETED: 'This quiz has already been completed.',
  REVIEW_ITEM_NOT_FOUND: 'Review item #{itemNumber} was not found in REVIEW.md.',
  QA_MESSAGE_NOT_FOUND: 'That Q&A answer was not found in this lesson thread.',
  NO_TOPIC_MATERIAL: 'No lessons or review items were found for that topic.',
  INVALID_WORKSPACE:
    'No recognizable workspace files found in that folder. Choose a folder containing MISSION.md, REVIEW.md, lessons, or learning records.',
  NO_PRIOR_SESSION: 'No prior session to recall yet.',
  SAME_DAY_RECALL_BLOCKED: 'Daily recall runs on a later calendar day, never same-day.',
  NO_DUE_REVIEWS: 'No reviews due today.',
  PROVIDER_NOT_CONFIGURED: 'Not configured. Set {envVar} in your environment and restart Beez.',
  AI_UNAVAILABLE: 'Ollama is not running. Start Ollama and try again.',
  AI_RESPONSE_INVALID: 'The AI provider returned an invalid response after retry. Try again.',
  DISK_WRITE_FAILED: 'Could not write to the managed workspace on disk. Check permissions and try again.',
  INTERNAL_ERROR: 'An unexpected local server error occurred. Try again.',
};

export function defaultMessage(code: ErrorCode): string {
  return DEFAULT_ERROR_MESSAGES[code];
}

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: Record<string, unknown> | null;

  constructor(
    status: number,
    code: ErrorCode,
    message?: string,
    details: Record<string, unknown> | null = null,
  ) {
    super(message ?? defaultMessage(code));
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function errorBody(error: AppError) {
  return {
    error: {
      code: error.code,
      message: error.message,
      details: error.details,
    },
  };
}

export function validationError(
  fieldErrors: Record<string, string>,
  message = DEFAULT_ERROR_MESSAGES.VALIDATION_ERROR,
): AppError {
  return new AppError(400, 'VALIDATION_ERROR', message, { fieldErrors });
}

export function diskWriteError(cause?: unknown): AppError {
  const error = new AppError(500, 'DISK_WRITE_FAILED');
  if (cause instanceof Error) {
    Object.defineProperty(error, 'cause', { value: cause });
  }
  return error;
}

export function internalError(cause?: unknown): AppError {
  const error = new AppError(500, 'INTERNAL_ERROR');
  if (cause instanceof Error) {
    Object.defineProperty(error, 'cause', { value: cause });
  }
  return error;
}
