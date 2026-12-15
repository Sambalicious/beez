import { z } from 'zod';

export const AI_PROVIDER_IDS = ['ollama', 'anthropic', 'openai-compatible'] as const;

export const AiProviderIdSchema = z.enum(AI_PROVIDER_IDS);

export const AiProviderConfigSummarySchema = z.object({
  id: AiProviderIdSchema,
  label: z.string(),
  configured: z.boolean(),
  active: z.boolean(),
  baseUrl: z.string(),
  model: z.string(),
  envVar: z.string().nullable(),
  envHint: z.string().nullable(),
});

export const AiStatusResponseSchema = z.object({
  provider: AiProviderIdSchema,
  model: z.string(),
  baseUrl: z.string(),
  available: z.boolean(),
  detail: z.string(),
  envHint: z.string().nullable(),
  dataDir: z.string(),
  providers: z.array(AiProviderConfigSummarySchema),
});

export const SelectAiProviderRequestSchema = z
  .object({
    provider: AiProviderIdSchema,
  })
  .strict();

export const TestAiConnectionRequestSchema = z
  .object({
    provider: AiProviderIdSchema.optional(),
  })
  .strict();

export const TestAiConnectionResponseSchema = z.object({
  provider: AiProviderIdSchema,
  model: z.string(),
  baseUrl: z.string(),
  reachable: z.boolean(),
  modelAvailable: z.boolean(),
  latencyMs: z.number().nonnegative(),
  detail: z.string(),
});

export type AiProviderId = z.infer<typeof AiProviderIdSchema>;
export type AiProviderConfigSummary = z.infer<typeof AiProviderConfigSummarySchema>;
export type AiStatusResponse = z.infer<typeof AiStatusResponseSchema>;
export type SelectAiProviderRequest = z.infer<typeof SelectAiProviderRequestSchema>;
export type TestAiConnectionRequest = z.infer<typeof TestAiConnectionRequestSchema>;
export type TestAiConnectionResponse = z.infer<typeof TestAiConnectionResponseSchema>;
