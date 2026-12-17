import { DatabaseSync } from 'node:sqlite';
import {
  chmodSync,
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';
import type { WorkspaceCounts } from '@beez/contracts';
import { ensureDirSync } from './fs-utils';
import { extractRetrievalPrompt, parseReview } from './parsers/review';
import { parseNotesSessionLog } from './parsers/notes';
import { estimateLessonMinutes, extractLessonText, extractLessonTitle } from './parsers/lessons';
import { parseLearningRecordFile } from './parsers/learning-records';
import { classifyTopic, lookupOverride, type TopicOverrides } from './parsers/topic';

export type Db = DatabaseSync;

export interface WorkspaceRecord {
  id: string;
  slug: string;
  displayName: string;
  rootPath: string;
  importedFromPath: string | null;
  glossaryPath: string | null;
  createdAt: string;
  updatedAt: string;
  lastSessionDate: string | null;
}

export interface SessionEntry {
  date: string;
  recallStatus?: string | null;
  recallSourceDate?: string | null;
  reviewsCompleted?: number;
  stage3Skipped?: boolean;
  stage3SkippedAt?: string | null;
  completedAt?: string | null;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  display_name TEXT NOT NULL,
  root_path TEXT NOT NULL,
  imported_from_path TEXT,
  glossary_path TEXT,
  last_session_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS review_items (
  workspace_id TEXT NOT NULL,
  item_number INTEGER NOT NULL,
  correction TEXT NOT NULL,
  prompt TEXT NOT NULL,
  source_ref TEXT,
  stage TEXT NOT NULL,
  next_review TEXT NOT NULL,
  misses INTEGER NOT NULL,
  retired_on TEXT,
  topic_tag TEXT NOT NULL,
  PRIMARY KEY (workspace_id, item_number)
);
CREATE TABLE IF NOT EXISTS lessons (
  workspace_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  number_padded TEXT NOT NULL,
  slug TEXT NOT NULL,
  filename TEXT NOT NULL,
  path TEXT NOT NULL,
  title TEXT NOT NULL,
  topic_tag TEXT NOT NULL,
  status TEXT NOT NULL,
  mtime_iso TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  estimated_minutes INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (workspace_id, number)
);
CREATE TABLE IF NOT EXISTS learning_records (
  workspace_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  number_padded TEXT NOT NULL,
  slug TEXT NOT NULL,
  filename TEXT NOT NULL,
  path TEXT NOT NULL,
  title TEXT NOT NULL,
  date_iso TEXT,
  topic_tag TEXT NOT NULL,
  status TEXT NOT NULL,
  PRIMARY KEY (workspace_id, number)
);
CREATE TABLE IF NOT EXISTS session_logs (
  workspace_id TEXT NOT NULL,
  date_iso TEXT NOT NULL,
  heading_raw TEXT NOT NULL,
  summary_text TEXT NOT NULL,
  source TEXT NOT NULL,
  PRIMARY KEY (workspace_id, date_iso, source)
);
CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(
  workspace_id UNINDEXED,
  kind UNINDEXED,
  path UNINDEXED,
  title UNINDEXED,
  body,
  tokenize = 'unicode61 remove_diacritics 2'
);
`;

export function openDatabase(dataDir: string): Db {
  ensureDirSync(dataDir);
  if (process.platform !== 'win32') {
    try {
      chmodSync(dataDir, 0o700);
    } catch {
      // best-effort for directories owned by another user
    }
  }
  const dbPath = join(dataDir, 'beez.sqlite');
  const db = new DatabaseSync(dbPath);
  if (process.platform !== 'win32') {
    try {
      chmodSync(dbPath, 0o600);
    } catch {
      // best-effort tightening of database file permissions
    }
  }
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA_SQL);
  const lessonColumns = db.prepare('PRAGMA table_info(lessons)').all() as Array<Record<string, unknown>>;
  if (!lessonColumns.some((column) => column.name === 'estimated_minutes')) {
    db.exec('ALTER TABLE lessons ADD COLUMN estimated_minutes INTEGER NOT NULL DEFAULT 1');
  }
  db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run('schema_version', '1');
  return db;
}

export function closeDatabase(db: Db): void {
  try {
    db.close();
  } catch {
    // already closed
  }
}

export function withTransaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (cause) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw cause;
  }
}

function mapWorkspaceRow(row: Record<string, unknown>): WorkspaceRecord {
  return {
    id: String(row.id),
    slug: String(row.slug),
    displayName: String(row.display_name),
    rootPath: String(row.root_path),
    importedFromPath: row.imported_from_path === null ? null : String(row.imported_from_path),
    glossaryPath: row.glossary_path === null ? null : String(row.glossary_path),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    lastSessionDate: row.last_session_date === null ? null : String(row.last_session_date),
  };
}

export function getWorkspaceRow(db: Db, workspaceId: string): WorkspaceRecord | null {
  const row = db
    .prepare(
      'SELECT id, slug, display_name, root_path, imported_from_path, glossary_path, last_session_date, created_at, updated_at FROM workspaces WHERE id = ?',
    )
    .get(workspaceId) as Record<string, unknown> | undefined;
  return row ? mapWorkspaceRow(row) : null;
}

export function listWorkspaceRows(db: Db): WorkspaceRecord[] {
  const rows = db
    .prepare(
      'SELECT id, slug, display_name, root_path, imported_from_path, glossary_path, last_session_date, created_at, updated_at FROM workspaces ORDER BY updated_at DESC, id ASC',
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapWorkspaceRow);
}

export interface WorkspaceIdentity {
  id: string;
  slug: string;
  displayName: string;
  importedFromPath: string | null;
}

export function insertWorkspaceRow(db: Db, workspace: WorkspaceRecord): void {
  db.prepare(
    `INSERT INTO workspaces (id, slug, display_name, root_path, imported_from_path, glossary_path, last_session_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    workspace.id,
    workspace.slug,
    workspace.displayName,
    workspace.rootPath,
    workspace.importedFromPath,
    workspace.glossaryPath,
    workspace.lastSessionDate,
    workspace.createdAt,
    workspace.updatedAt,
  );
}

export function touchWorkspace(db: Db, workspaceId: string, nowIso: string): void {
  db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').run(nowIso, workspaceId);
}

export function deleteWorkspaceRows(db: Db, workspaceId: string): void {
  for (const table of ['review_items', 'lessons', 'learning_records', 'session_logs', 'search_index']) {
    db.prepare(`DELETE FROM ${table} WHERE workspace_id = ?`).run(workspaceId);
  }
  db.prepare('DELETE FROM workspaces WHERE id = ?').run(workspaceId);
}

function markdownHeading(content: string): string | null {
  const match = content.match(/^#\s+(.+)$/m);
  const heading = match?.[1]?.replace(/\s+/g, ' ').trim();
  return heading || null;
}

export function detectGlossaryPath(rootPath: string): string | null {
  if (existsSync(join(rootPath, 'reference', 'GLOSSARY.md'))) return 'reference/GLOSSARY.md';
  if (existsSync(join(rootPath, 'GLOSSARY.md'))) return 'GLOSSARY.md';
  return null;
}

export function readSessionsFile(rootPath: string): SessionEntry[] {
  const filePath = join(rootPath, '.beez', 'sessions.json');
  if (!existsSync(filePath)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    const entries: SessionEntry[] = [];
    for (const item of parsed) {
      if (item && typeof item === 'object' && typeof (item as SessionEntry).date === 'string') {
        entries.push(item as SessionEntry);
      }
    }
    return entries;
  } catch {
    return [];
  }
}

export function isLoggedSessionEntry(entry: SessionEntry): boolean {
  return (
    entry.completedAt != null ||
    entry.recallStatus === 'completed' ||
    (entry.reviewsCompleted ?? 0) > 0
  );
}

export function readTopicsOverrides(rootPath: string): TopicOverrides | null {
  const filePath = join(rootPath, '.beez', 'topics.json');
  if (!existsSync(filePath)) return null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    if (parsed && typeof parsed === 'object') return parsed as TopicOverrides;
  } catch {
    // ignore malformed overrides
  }
  return null;
}

export function listCompletedLessonCheckIds(rootPath: string): Set<string> {
  const result = new Set<string>();
  const dir = join(rootPath, '.beez', 'quizzes');
  if (!existsSync(dir)) return result;
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return result;
  }
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    try {
      const raw = JSON.parse(readFileSync(join(dir, name), 'utf8')) as {
        type?: unknown;
        status?: unknown;
        lessonId?: unknown;
      };
      if (raw.type === 'lesson_check' && raw.status === 'completed' && typeof raw.lessonId === 'string') {
        result.add(raw.lessonId);
      }
    } catch {
      // ignore unreadable quiz file
    }
  }
  return result;
}

export interface IndexedWorkspaceSummary {
  glossaryPath: string | null;
  lastSessionDate: string | null;
}

export function indexWorkspaceContent(
  db: Db,
  workspaceId: string,
  rootPath: string,
): IndexedWorkspaceSummary {
  const topics = readTopicsOverrides(rootPath);
  const quizzedLessonIds = listCompletedLessonCheckIds(rootPath);

  db.prepare('DELETE FROM review_items WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM lessons WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM learning_records WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM session_logs WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM search_index WHERE workspace_id = ?').run(workspaceId);
  const insertSearch = db.prepare(
    'INSERT INTO search_index (workspace_id, kind, path, title, body) VALUES (?, ?, ?, ?, ?)',
  );

  // REVIEW.md
  const reviewPath = join(rootPath, 'REVIEW.md');
  if (existsSync(reviewPath)) {
    const parsed = parseReview(readFileSync(reviewPath, 'utf8'));
    const insertReview = db.prepare(
      `INSERT OR REPLACE INTO review_items (workspace_id, item_number, correction, prompt, source_ref, stage, next_review, misses, retired_on, topic_tag)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const row of [...parsed.active, ...parsed.retired]) {
      const prompt = extractRetrievalPrompt(row.correction);
      const topicTag = classifyTopic(`${prompt} ${row.correction}`);
      insertReview.run(
        workspaceId,
        row.itemNumber,
        row.correction,
        prompt,
        row.sourceRef,
        row.stage,
        row.nextReview,
        row.misses,
        row.retiredOn,
        topicTag,
      );
    }
  }

  // lessons/
  const lessonsDir = join(rootPath, 'lessons');
  if (existsSync(lessonsDir)) {
    const insertLesson = db.prepare(
      `INSERT OR REPLACE INTO lessons (workspace_id, number, number_padded, slug, filename, path, title, topic_tag, status, mtime_iso, size_bytes, estimated_minutes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    let names: string[];
    try {
      names = readdirSync(lessonsDir);
    } catch {
      names = [];
    }
    for (const name of names) {
      const match = name.match(/^(\d{4})-(.+)\.html$/);
      if (!match) continue;
      const filePath = join(lessonsDir, name);
      let stat;
      try {
        stat = lstatSync(filePath);
      } catch {
        continue;
      }
      if (!stat.isFile()) continue;
      let raw: string;
      try {
        raw = readFileSync(filePath, 'utf8');
      } catch {
        continue;
      }
      const number = Number.parseInt(match[1] ?? '0', 10);
      const slug = match[2] ?? '';
      const title = extractLessonTitle(raw, slug);
      const topicTag =
        lookupOverride(topics, 'lesson', [`lessons/${name}`, name, match[1] ?? '', String(number)]) ??
        classifyTopic(`${title} ${slug}`);
      const lessonId = match[1] ?? '';
      const status = quizzedLessonIds.has(lessonId) ? 'quizzed' : 'saved';
      insertLesson.run(
        workspaceId,
        number,
        match[1] ?? '',
        slug,
        name,
        `lessons/${name}`,
        title,
        topicTag,
        status,
        stat.mtime.toISOString(),
        stat.size,
        estimateLessonMinutes(raw),
      );
      insertSearch.run(workspaceId, 'lesson', `lessons/${name}`, title, extractLessonText(raw));
    }
  }

  // learning-records/
  const recordsDir = join(rootPath, 'learning-records');
  if (existsSync(recordsDir)) {
    const insertRecord = db.prepare(
      `INSERT OR REPLACE INTO learning_records (workspace_id, number, number_padded, slug, filename, path, title, date_iso, topic_tag, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    let names: string[];
    try {
      names = readdirSync(recordsDir);
    } catch {
      names = [];
    }
    for (const name of names) {
      if (!name.endsWith('.md')) continue;
      const filePath = join(recordsDir, name);
      try {
        if (!lstatSync(filePath).isFile()) continue;
      } catch {
        continue;
      }
      let content: string;
      try {
        content = readFileSync(filePath, 'utf8');
      } catch {
        continue;
      }
      const parsed = parseLearningRecordFile(name, content);
      if (!parsed) continue;
      const topicTag =
        lookupOverride(topics, 'record', [
          `learning-records/${name}`,
          name,
          parsed.numberPadded,
          parsed.slug,
        ]) ?? classifyTopic(`${parsed.title} ${parsed.topicText}`);
      insertRecord.run(
        workspaceId,
        parsed.number,
        parsed.numberPadded,
        parsed.slug,
        name,
        `learning-records/${name}`,
        parsed.title,
        parsed.dateIso,
        topicTag,
        'active',
      );
      insertSearch.run(workspaceId, 'learning_record', `learning-records/${name}`, parsed.title, content);
    }
  }

  // Searchable core and reference files.
  const indexSearchFile = (kind: 'core' | 'reference', relPath: string): void => {
    const absolute = join(rootPath, ...relPath.split('/'));
    let stat;
    try {
      stat = lstatSync(absolute);
    } catch {
      return;
    }
    if (!stat.isFile()) return;
    let content: string;
    try {
      content = readFileSync(absolute, 'utf8');
    } catch {
      return;
    }
    const title = markdownHeading(content) ?? relPath.split('/').at(-1) ?? relPath;
    insertSearch.run(workspaceId, kind, relPath, title, content);
  };
  for (const coreName of ['MISSION.md', 'NOTES.md', 'RESOURCES.md', 'REVIEW.md', 'GLOSSARY.md']) {
    indexSearchFile('core', coreName);
  }
  const referenceDir = join(rootPath, 'reference');
  if (existsSync(referenceDir)) {
    let names: string[];
    try {
      names = readdirSync(referenceDir).filter((name) => !name.startsWith('.'));
    } catch {
      names = [];
    }
    for (const name of names) indexSearchFile('reference', `reference/${name}`);
  }

  // session logs: NOTES.md + .beez/sessions.json
  const notesPath = join(rootPath, 'NOTES.md');
  const insertSession = db.prepare(
    `INSERT OR REPLACE INTO session_logs (workspace_id, date_iso, heading_raw, summary_text, source)
     VALUES (?, ?, ?, ?, ?)`,
  );
  if (existsSync(notesPath)) {
    try {
      const notes = readFileSync(notesPath, 'utf8');
      for (const entry of parseNotesSessionLog(notes)) {
        insertSession.run(workspaceId, entry.date, entry.headingRaw, entry.body, 'notes');
      }
    } catch {
      // ignore unreadable notes
    }
  }
  for (const entry of readSessionsFile(rootPath)) {
    if (!isLoggedSessionEntry(entry)) continue;
    const summary =
      entry.recallStatus === 'completed'
        ? `Daily recall of ${entry.recallSourceDate ?? 'prior session'} completed.`
        : entry.reviewsCompleted && entry.reviewsCompleted > 0
          ? `Spaced review session (${entry.reviewsCompleted} reviews).`
          : 'Session recorded.';
    insertSession.run(workspaceId, entry.date, `### ${entry.date}`, summary, 'beez');
  }

  const dates = db
    .prepare('SELECT DISTINCT date_iso FROM session_logs WHERE workspace_id = ? ORDER BY date_iso DESC')
    .all(workspaceId) as Array<Record<string, unknown>>;
  const lastSessionDate = dates.length > 0 ? String(dates[0]?.date_iso ?? '') : null;
  const glossaryPath = detectGlossaryPath(rootPath);
  db.prepare(
    'UPDATE workspaces SET glossary_path = ?, last_session_date = ? WHERE id = ?',
  ).run(glossaryPath, lastSessionDate, workspaceId);
  return { glossaryPath, lastSessionDate };
}

export function reindexWorkspace(
  db: Db,
  workspaceId: string,
  options: { touch?: boolean; nowIso?: string } = {},
): WorkspaceRecord | null {
  const existing = getWorkspaceRow(db, workspaceId);
  if (!existing) return null;
  if (!existsSync(existing.rootPath)) {
    return existing;
  }
  withTransaction(db, () => {
    indexWorkspaceContent(db, workspaceId, existing.rootPath);
    if (options.touch && options.nowIso) {
      touchWorkspace(db, workspaceId, options.nowIso);
    }
  });
  return getWorkspaceRow(db, workspaceId);
}

export function getWorkspaceCounts(db: Db, workspaceId: string, localDate: string): WorkspaceCounts {
  const lessons = db
    .prepare('SELECT COUNT(*) AS c FROM lessons WHERE workspace_id = ?')
    .get(workspaceId) as { c: number };
  const records = db
    .prepare('SELECT COUNT(*) AS c FROM learning_records WHERE workspace_id = ?')
    .get(workspaceId) as { c: number };
  const active = db
    .prepare("SELECT COUNT(*) AS c FROM review_items WHERE workspace_id = ? AND stage != 'retired'")
    .get(workspaceId) as { c: number };
  const due = db
    .prepare(
      "SELECT COUNT(*) AS c FROM review_items WHERE workspace_id = ? AND stage != 'retired' AND next_review <= ?",
    )
    .get(workspaceId, localDate) as { c: number };
  const retired = db
    .prepare("SELECT COUNT(*) AS c FROM review_items WHERE workspace_id = ? AND stage = 'retired'")
    .get(workspaceId) as { c: number };
  const sessions = db
    .prepare('SELECT COUNT(DISTINCT date_iso) AS c FROM session_logs WHERE workspace_id = ?')
    .get(workspaceId) as { c: number };
  return {
    lessons: Number(lessons.c),
    learningRecords: Number(records.c),
    activeReviews: Number(active.c),
    dueReviews: Number(due.c),
    retiredReviews: Number(retired.c),
    sessionLogs: Number(sessions.c),
  };
}

export interface ReviewDbRow {
  itemNumber: number;
  correction: string;
  prompt: string;
  sourceRef: string | null;
  stage: string;
  nextReview: string;
  misses: number;
  retiredOn: string | null;
  topicTag: string;
}

export function getReviewDbRows(db: Db, workspaceId: string): ReviewDbRow[] {
  const rows = db
    .prepare(
      `SELECT item_number, correction, prompt, source_ref, stage, next_review, misses, retired_on, topic_tag
       FROM review_items WHERE workspace_id = ? ORDER BY item_number ASC`,
    )
    .all(workspaceId) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    itemNumber: Number(row.item_number),
    correction: String(row.correction),
    prompt: String(row.prompt),
    sourceRef: row.source_ref === null ? null : String(row.source_ref),
    stage: String(row.stage),
    nextReview: String(row.next_review),
    misses: Number(row.misses),
    retiredOn: row.retired_on === null ? null : String(row.retired_on),
    topicTag: String(row.topic_tag),
  }));
}

export function getLessonDbRows(db: Db, workspaceId: string): Array<Record<string, unknown>> {
  return db
    .prepare('SELECT * FROM lessons WHERE workspace_id = ? ORDER BY number ASC, slug ASC')
    .all(workspaceId) as Array<Record<string, unknown>>;
}

export function getLearningRecordDbRows(db: Db, workspaceId: string): Array<Record<string, unknown>> {
  return db
    .prepare('SELECT * FROM learning_records WHERE workspace_id = ? ORDER BY number ASC')
    .all(workspaceId) as Array<Record<string, unknown>>;
}

export function getSessionLogDbRows(db: Db, workspaceId: string): Array<Record<string, unknown>> {
  return db
    .prepare('SELECT * FROM session_logs WHERE workspace_id = ? ORDER BY date_iso DESC, source ASC')
    .all(workspaceId) as Array<Record<string, unknown>>;
}

export function getLessonStatusMap(rootPath: string): Set<string> {
  return listCompletedLessonCheckIds(rootPath);
}

export function statIsDirectory(filePath: string): boolean {
  try {
    return statSync(filePath).isDirectory();
  } catch {
    return false;
  }
}
