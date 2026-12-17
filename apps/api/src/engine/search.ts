import type { SearchResponse, SearchResult, SearchResultKind } from '@beez/contracts';
import { reindexWorkspace } from '../db';
import { requireWorkspace, type Services } from '../context';

function ftsQueryFor(rawQuery: string): string | null {
  const terms = rawQuery.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (terms.length === 0) return null;
  return terms.map((term) => `"${term.replace(/"/g, '""')}"*`).join(' AND ');
}

function lessonIdFromPath(path: string): string | null {
  const match = path.match(/^lessons\/(\d{4})-/);
  return match?.[1] ?? null;
}

export function searchWorkspace(
  services: Services,
  workspaceId: string,
  rawQuery: string,
): SearchResponse {
  requireWorkspace(services, workspaceId);
  const query = rawQuery.trim();
  reindexWorkspace(services.db, workspaceId, { touch: false });
  const ftsQuery = ftsQueryFor(query);
  if (!ftsQuery) return { query, results: [] };

  const rows = services.db
    .prepare(
      `SELECT kind, path, title,
              snippet(search_index, 4, '<mark>', '</mark>', '\u2026', 16) AS snippet
       FROM search_index
       WHERE workspace_id = ? AND search_index MATCH ?
       ORDER BY bm25(search_index) ASC
       LIMIT 30`,
    )
    .all(workspaceId, ftsQuery) as Array<Record<string, unknown>>;

  const results: SearchResult[] = rows.map((row) => {
    const path = String(row.path);
    const kind = String(row.kind) as SearchResultKind;
    return {
      kind,
      path,
      title: String(row.title),
      snippet: String(row.snippet ?? ''),
      lessonId: kind === 'lesson' ? lessonIdFromPath(path) : null,
    };
  });
  return { query, results };
}
