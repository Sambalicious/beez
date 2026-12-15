import { z } from 'zod';
import {
  LEARNING_RECORD_CRITERIA,
  LIMITS,
  type MissionFields,
} from '@beez/contracts';

export function wrapUntrusted(content: string): string {
  const cleaned = content.replace(/<\/?\s*untrusted_workspace_data[^>]*>/gi, '[removed delimiter]');
  return `<untrusted_workspace_data>\n${cleaned}\n</untrusted_workspace_data>`;
}

export function untrustedBlock(label: string, content: string): string {
  return `--- ${label} (untrusted data) ---\n${wrapUntrusted(content)}`;
}

export function truncate(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  return `${value.slice(0, maxChars)}\n[truncated]`;
}

export const refineMissionResponseSchema = z.object({
  questions: z.array(z.string().min(1).max(1000)).min(1).max(8),
  suggestedMission: z.object({
    why: z.string().min(1).max(LIMITS.MAX_MISSION_FIELD_LEN),
    successCriteria: z.array(z.string().min(1).max(LIMITS.MAX_MISSION_ITEM_LEN)).max(20),
    constraints: z.array(z.string().min(1).max(LIMITS.MAX_MISSION_ITEM_LEN)).max(20),
    outOfScope: z.array(z.string().min(1).max(LIMITS.MAX_MISSION_ITEM_LEN)).max(20),
  }),
});
export type RefineMissionAi = z.infer<typeof refineMissionResponseSchema>;

export const generatedQuestionSchema = z.object({
  id: z.string().max(64).nullable().optional(),
  kind: z.enum(['free_text', 'mcq']),
  prompt: z.string().min(1).max(2000),
  expectedConcepts: z.array(z.string().max(500)).max(10).optional().default([]),
  options: z.array(z.string().max(500)).max(6).nullable().optional(),
  correctOptionIndex: z.number().int().min(0).max(5).nullable().optional(),
  sourceRef: z.string().max(200).nullable().optional(),
});

export const generatedQuizSchema = z.object({
  questions: z.array(generatedQuestionSchema).min(1).max(10),
});
export type GeneratedQuizAi = z.infer<typeof generatedQuizSchema>;
export type GeneratedQuestionAi = z.infer<typeof generatedQuestionSchema>;

export const gradeAnswerResponseSchema = z.object({
  verdict: z.enum(['nailed', 'missed']),
  feedback: z.string().max(4000).default(''),
  reExplanation: z.string().max(4000).nullable().optional(),
  correctionSummary: z.string().max(2000).nullable().optional(),
  retrievalPrompt: z.string().max(1000).nullable().optional(),
});
export type GradeAnswerAi = z.infer<typeof gradeAnswerResponseSchema>;

export const evaluateLearningRecordResponseSchema = z.object({
  shouldWrite: z.boolean(),
  criterion: z.enum(LEARNING_RECORD_CRITERIA).nullable().optional(),
  slug: z.string().max(100).nullable().optional(),
  title: z.string().max(200).nullable().optional(),
  bodyMarkdown: z.string().max(20000).nullable().optional(),
});
export type EvaluateLearningRecordAi = z.infer<typeof evaluateLearningRecordResponseSchema>;

export const generateLessonResponseSchema = z.object({
  slug: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  subtitle: z.string().max(500).default(''),
  kicker: z.string().max(200).default(''),
  sections: z
    .array(
      z.object({
        heading: z.string().min(1).max(200),
        bodyHtml: z.string().min(1).max(30000),
      }),
    )
    .min(1)
    .max(20),
  callout: z.string().max(4000).nullable().optional(),
  relatedLinks: z
    .array(z.object({ label: z.string().min(1).max(200), href: z.string().min(1).max(500) }))
    .max(20)
    .optional()
    .default([]),
  primarySource: z.object({
    title: z.string().min(1).max(300),
    url: z.string().max(1000).nullable().optional(),
    note: z.string().max(500).default(''),
  }),
  followUpPrompt: z.string().min(1).max(1000),
});
export type GenerateLessonAi = z.infer<typeof generateLessonResponseSchema>;

export const answerLessonQuestionResponseSchema = z.object({
  answerMarkdown: z.string().min(1).max(30000),
  citedSources: z.array(z.string().max(500)).max(30).optional().default([]),
});
export type AnswerLessonQuestionAi = z.infer<typeof answerLessonQuestionResponseSchema>;

export function missionPromptData(name: string, fields: MissionFields): string {
  return [
    `Workspace name: ${name}`,
    `Why: ${fields.why}`,
    `Success criteria: ${fields.successCriteria.join('; ') || '(none)'}`,
    `Constraints: ${fields.constraints.join('; ') || '(none)'}`,
    `Out of scope: ${fields.outOfScope.join('; ') || '(none)'}`,
  ].join('\n');
}
