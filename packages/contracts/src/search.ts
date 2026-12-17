import { z } from 'zod';
import { LessonIdSchema } from './common';

export const SEARCH_RESULT_KINDS = ['lesson', 'core', 'learning_record', 'reference'] as const;

export const SearchResultKindSchema = z.enum(SEARCH_RESULT_KINDS);

export const SearchResultSchema = z.object({
  kind: SearchResultKindSchema,
  path: z.string(),
  title: z.string(),
  snippet: z.string(),
  lessonId: LessonIdSchema.nullable(),
});

export const SearchResponseSchema = z.object({
  query: z.string(),
  results: z.array(SearchResultSchema),
});

export const SearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200),
});

export type SearchResultKind = z.infer<typeof SearchResultKindSchema>;
export type SearchResult = z.infer<typeof SearchResultSchema>;
export type SearchResponse = z.infer<typeof SearchResponseSchema>;
export type SearchQuery = z.infer<typeof SearchQuerySchema>;
