import type { SearchResult, SearchResultKind } from '@beez/contracts';

export const SEARCH_KIND_LABEL_KEYS = {
  lesson: 'search.kind.lesson',
  core: 'search.kind.core',
  learning_record: 'search.kind.learning_record',
  reference: 'search.kind.reference',
} as const satisfies Record<SearchResultKind, string>;

function encodePath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/** Maps a search result to the workspace route that opens it. */
export function searchResultHref(workspaceId: string, result: Pick<SearchResult, 'kind' | 'path' | 'lessonId'>): string {
  const base = `/w/${encodeURIComponent(workspaceId)}`;
  if (result.kind === 'lesson' && result.lessonId) {
    return `${base}/lessons/${result.lessonId}`;
  }
  if (result.kind === 'reference') {
    return `${base}/reference/${encodePath(result.path)}`;
  }
  return `${base}/files?path=${encodeURIComponent(result.path)}`;
}

export interface SnippetSegment {
  text: string;
  highlighted: boolean;
}

/** Splits an FTS snippet into safe text and highlighted runs without injecting HTML. */
export function splitSnippet(snippet: string): SnippetSegment[] {
  const segments: SnippetSegment[] = [];
  const pattern = /<mark>([\s\S]*?)<\/mark>/g;
  let cursor = 0;
  for (const match of snippet.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > cursor) segments.push({ text: snippet.slice(cursor, start), highlighted: false });
    segments.push({ text: match[1] ?? '', highlighted: true });
    cursor = start + match[0].length;
  }
  if (cursor < snippet.length) segments.push({ text: snippet.slice(cursor), highlighted: false });
  return segments;
}
