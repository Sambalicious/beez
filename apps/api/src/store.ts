import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { CompleteQuizResponse, LessonQaMessage, ReviewUpdateResult } from '@beez/contracts';
import { atomicWriteFileSync, ensureDirSync } from './fs-utils';
import type { SessionEntry } from './db';

export type StoredQuizQuestionKind = 'free_text' | 'mcq';
export type StoredQuizType = 'daily_recall' | 'spaced_review' | 'lesson_check' | 'topic_drill';

export interface StoredQuizQuestion {
  id: string;
  index: number;
  kind: StoredQuizQuestionKind;
  prompt: string;
  options: string[] | null;
  correctOptionIndex: number | null;
  expectedConcepts: string[];
  correction: string | null;
  sourceRef: string | null;
  reviewItemNumber: number | null;
}

export interface StoredQuizAttempt {
  questionId: string;
  submittedAnswer: string | null;
  selectedOptionIndex: number | null;
  verdict: 'nailed' | 'missed';
  feedback: string;
  reExplanation: string | null;
  sourceRef: string | null;
  gradedAt: string;
  reviewUpdate: ReviewUpdateResult | null;
}

export interface StoredQuiz {
  id: string;
  workspaceId: string;
  type: StoredQuizType;
  date: string;
  status: 'in_progress' | 'completed';
  lessonId: string | null;
  topicTag: string | null;
  sourceSessionDate: string | null;
  questions: StoredQuizQuestion[];
  attempts: StoredQuizAttempt[];
  createdAt: string;
  completedAt: string | null;
  filesWritten: string[];
  completion?: CompleteQuizResponse | null;
}

export function workspacesDir(dataDir: string): string {
  return join(dataDir, 'workspaces');
}

export function workspaceRootPath(dataDir: string, slug: string): string {
  return join(dataDir, 'workspaces', slug);
}

export function readSessions(rootPath: string): SessionEntry[] {
  const filePath = join(rootPath, '.beez', 'sessions.json');
  if (!existsSync(filePath)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SessionEntry =>
        Boolean(item) && typeof item === 'object' && typeof (item as SessionEntry).date === 'string',
    );
  } catch {
    return [];
  }
}

export function writeSessions(rootPath: string, entries: SessionEntry[]): void {
  ensureDirSync(join(rootPath, '.beez'));
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  atomicWriteFileSync(join(rootPath, '.beez', 'sessions.json'), `${JSON.stringify(sorted, null, 2)}\n`);
}

export function getSessionEntry(rootPath: string, date: string): SessionEntry | null {
  return readSessions(rootPath).find((entry) => entry.date === date) ?? null;
}

export function upsertSessionEntry(
  rootPath: string,
  date: string,
  patch: Partial<SessionEntry>,
): SessionEntry {
  const entries = readSessions(rootPath);
  const existing = entries.find((entry) => entry.date === date);
  const updated: SessionEntry = {
    date,
    recallStatus: existing?.recallStatus ?? 'none',
    recallSourceDate: existing?.recallSourceDate ?? null,
    reviewsCompleted: existing?.reviewsCompleted ?? 0,
    stage3Skipped: existing?.stage3Skipped ?? false,
    stage3SkippedAt: existing?.stage3SkippedAt ?? null,
    completedAt: existing?.completedAt ?? null,
    ...patch,
  };
  const nextEntries = entries.filter((entry) => entry.date !== date);
  nextEntries.push(updated);
  writeSessions(rootPath, nextEntries);
  return updated;
}

function quizzesDir(rootPath: string): string {
  return join(rootPath, '.beez', 'quizzes');
}

export function writeQuiz(rootPath: string, quiz: StoredQuiz): void {
  ensureDirSync(quizzesDir(rootPath));
  atomicWriteFileSync(join(quizzesDir(rootPath), `${quiz.id}.json`), `${JSON.stringify(quiz, null, 2)}\n`);
}

export function readQuiz(rootPath: string, quizId: string): StoredQuiz | null {
  const filePath = join(quizzesDir(rootPath), `${quizId}.json`);
  if (!existsSync(filePath)) return null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    const candidate = parsed as Partial<StoredQuiz>;
    if (typeof candidate.id !== 'string' || !Array.isArray(candidate.questions)) return null;
    return {
      id: candidate.id,
      workspaceId: String(candidate.workspaceId ?? ''),
      type: (candidate.type ?? 'daily_recall') as StoredQuizType,
      date: String(candidate.date ?? ''),
      status: candidate.status === 'completed' ? 'completed' : 'in_progress',
      lessonId: candidate.lessonId ?? null,
      topicTag: typeof candidate.topicTag === 'string' ? candidate.topicTag : null,
      sourceSessionDate: candidate.sourceSessionDate ?? null,
      questions: candidate.questions,
      attempts: Array.isArray(candidate.attempts) ? candidate.attempts : [],
      createdAt: String(candidate.createdAt ?? ''),
      completedAt: candidate.completedAt ?? null,
      filesWritten: Array.isArray(candidate.filesWritten) ? candidate.filesWritten : [],
      completion: candidate.completion ?? null,
    };
  } catch {
    return null;
  }
}

export function listQuizzes(rootPath: string): StoredQuiz[] {
  const dir = quizzesDir(rootPath);
  if (!existsSync(dir)) return [];
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const quizzes: StoredQuiz[] = [];
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    const quiz = readQuiz(rootPath, name.slice(0, -5));
    if (quiz) quizzes.push(quiz);
  }
  return quizzes;
}

export function findInProgressQuiz(
  rootPath: string,
  criteria: { type: StoredQuizType; date: string; lessonId: string | null },
): StoredQuiz | null {
  for (const quiz of listQuizzes(rootPath)) {
    if (
      quiz.status === 'in_progress' &&
      quiz.type === criteria.type &&
      quiz.date === criteria.date &&
      (quiz.lessonId ?? null) === criteria.lessonId
    ) {
      return quiz;
    }
  }
  return null;
}

function qaThreadPath(rootPath: string, lessonId: string): string {
  return join(rootPath, '.beez', 'qa', `${lessonId}.json`);
}

export function readLessonQaMessages(rootPath: string, lessonId: string): LessonQaMessage[] {
  const filePath = qaThreadPath(rootPath, lessonId);
  if (!existsSync(filePath)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return [];
    const rawMessages = (parsed as { messages?: unknown }).messages;
    if (!Array.isArray(rawMessages)) return [];
    const messages: LessonQaMessage[] = [];
    for (const item of rawMessages) {
      if (!item || typeof item !== 'object') continue;
      const record = item as Record<string, unknown>;
      if (
        typeof record.id !== 'string' ||
        (record.role !== 'user' && record.role !== 'assistant') ||
        typeof record.text !== 'string' ||
        typeof record.createdAt !== 'string'
      ) {
        continue;
      }
      messages.push({
        id: record.id,
        role: record.role,
        text: record.text,
        citedSources: Array.isArray(record.citedSources)
          ? record.citedSources.filter((source): source is string => typeof source === 'string')
          : [],
        selectedExcerpt: typeof record.selectedExcerpt === 'string' ? record.selectedExcerpt : null,
        createdAt: record.createdAt,
      });
    }
    return messages;
  } catch {
    return [];
  }
}

export function writeLessonQaMessages(
  rootPath: string,
  lessonId: string,
  messages: LessonQaMessage[],
): void {
  ensureDirSync(join(rootPath, '.beez', 'qa'));
  atomicWriteFileSync(
    qaThreadPath(rootPath, lessonId),
    `${JSON.stringify({ lessonId, messages }, null, 2)}\n`,
  );
}

export function removeLessonQaThread(rootPath: string, lessonId: string): void {
  try {
    rmSync(qaThreadPath(rootPath, lessonId), { force: true });
  } catch {
    // A stale app-owned thread file is harmless; the lesson file is the source of truth.
  }
}

export function readTextFileIfExists(filePath: string): string {
  if (!existsSync(filePath)) return '';
  try {
    return readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}
