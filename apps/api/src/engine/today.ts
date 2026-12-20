import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  orderLessonsByCourse,
  type DueReviewPreview,
  type Stage1State,
  type Stage2State,
  type Stage3State,
  type TodaySessionResponse,
} from '@beez/contracts';
import {
  getLessonDbRows,
  getReviewDbRows,
  isLoggedSessionEntry,
  reindexWorkspace,
  type WorkspaceRecord,
} from '../db';
import { localDateFromIsoDateTime } from '../dates';
import { requireWorkspace, localDateNow, nowIso, type Services } from '../context';
import { withWorkspaceLock } from '../lock';
import { parseNotesSessionLog } from '../parsers/notes';
import { lessonSummaryFromRow, withCoursePlacements } from './lessons';
import {
  findInProgressQuiz,
  listQuizzes,
  readSessions,
  upsertSessionEntry,
} from '../store';

export const STAGE1_EMPTY_EXPLANATION = 'No prior session to recall yet.';
export const STAGE1_SAME_DAY_EXPLANATION = 'Daily recall runs on a later calendar day, never same-day.';
export const STAGE3_LOCKED_REASON =
  'Complete daily recall and due reviews before starting new material.';
export const STAGE3_SKIPPED_REASON =
  'Stage 3 unlocked by skipping daily recall and due reviews for today.';

export function newestSessionDateMerged(rootPath: string): string | null {
  const dates: string[] = [];
  const notesPath = join(rootPath, 'NOTES.md');
  if (existsSync(notesPath)) {
    try {
      const notes = readFileSync(notesPath, 'utf8');
      for (const entry of parseNotesSessionLog(notes)) dates.push(entry.date);
    } catch {
      // ignore unreadable notes
    }
  }
  for (const entry of readSessions(rootPath)) {
    if (isLoggedSessionEntry(entry)) dates.push(entry.date);
  }
  if (dates.length === 0) return null;
  let newest: string | null = null;
  for (const date of dates) {
    if (!newest || date > newest) newest = date;
  }
  return newest;
}

function countCompletedReviewsToday(rootPath: string, localDate: string): number {
  let count = 0;
  for (const quiz of listQuizzes(rootPath)) {
    if (quiz.type !== 'spaced_review') continue;
    for (const attempt of quiz.attempts) {
      const gradedDate = localDateFromIsoDateTime(attempt.gradedAt);
      if (gradedDate === localDate) count += 1;
    }
  }
  return count;
}

export async function computeToday(
  services: Services,
  workspace: WorkspaceRecord,
  options: { skipReindex?: boolean } = {},
): Promise<TodaySessionResponse> {
  if (!options.skipReindex) {
    reindexWorkspace(services.db, workspace.id, { touch: false });
  }
  const localDate = localDateNow(services);
  const rootPath = workspace.rootPath;
  const sessions = readSessions(rootPath);
  const todayEntry = sessions.find((entry) => entry.date === localDate) ?? null;
  const newest = newestSessionDateMerged(rootPath);

  let stage1: Stage1State;
  if (todayEntry?.recallStatus === 'completed') {
    const sourceSessionDate =
      todayEntry.recallSourceDate && /^\d{4}-\d{2}-\d{2}$/.test(todayEntry.recallSourceDate)
        ? todayEntry.recallSourceDate
        : (newest && newest < localDate ? newest : localDate);
    stage1 = {
      status: 'completed',
      sourceSessionDate,
      activeQuizId: null,
      explanation: `Daily recall of ${sourceSessionDate} is complete.`,
    };
  } else if (!newest) {
    stage1 = {
      status: 'empty',
      sourceSessionDate: null,
      activeQuizId: null,
      explanation: STAGE1_EMPTY_EXPLANATION,
    };
  } else if (newest === localDate) {
    stage1 = {
      status: 'skipped_same_day',
      sourceSessionDate: localDate,
      activeQuizId: null,
      explanation: STAGE1_SAME_DAY_EXPLANATION,
    };
  } else {
    const inProgress = findInProgressQuiz(rootPath, {
      type: 'daily_recall',
      date: localDate,
      lessonId: null,
    });
    stage1 = {
      status: 'active',
      sourceSessionDate: newest,
      activeQuizId: inProgress?.id ?? null,
      explanation: `Cover topics from your ${newest} session.`,
    };
  }

  const allReviews = getReviewDbRows(services.db, workspace.id);
  const dueRows = allReviews
    .filter((row) => row.stage !== 'retired' && row.nextReview <= localDate)
    .sort((a, b) => a.nextReview.localeCompare(b.nextReview) || a.itemNumber - b.itemNumber);
  const completedTodayCount = countCompletedReviewsToday(rootPath, localDate);
  const dueItems: DueReviewPreview[] = dueRows.map((row) => ({
    itemNumber: row.itemNumber,
    prompt: row.prompt,
    stage: row.stage === '3d' || row.stage === '7d' ? row.stage : '1d',
    nextReview: row.nextReview,
    isOverdue: row.nextReview < localDate,
    misses: row.misses,
    sourceRef: row.sourceRef,
  }));

  let stage2: Stage2State;
  if (dueItems.length === 0) {
    if (completedTodayCount > 0) {
      stage2 = {
        status: 'completed',
        dueCount: 0,
        completedTodayCount,
        activeQuizId: null,
        dueItems: [],
      };
    } else {
      stage2 = {
        status: 'empty',
        dueCount: 0,
        completedTodayCount: 0,
        activeQuizId: null,
        dueItems: [],
      };
    }
  } else {
    const inProgress = findInProgressQuiz(rootPath, {
      type: 'spaced_review',
      date: localDate,
      lessonId: null,
    });
    stage2 = {
      status: 'active',
      dueCount: dueItems.length,
      completedTodayCount,
      activeQuizId: inProgress?.id ?? null,
      dueItems,
    };
  }

  let stage3: Stage3State;
  if (todayEntry?.stage3Skipped === true) {
    stage3 = {
      status: 'skipped',
      skippedAt: todayEntry.stage3SkippedAt ?? nowIso(services),
      reason: STAGE3_SKIPPED_REASON,
    };
  } else if (stage1.status === 'active' || stage2.status === 'active') {
    stage3 = {
      status: 'locked',
      skippedAt: null,
      reason: STAGE3_LOCKED_REASON,
    };
  } else {
    stage3 = { status: 'unlocked', skippedAt: null, reason: null };
  }

  const aiAvailable = await services.gateway.isAvailable(1500);
  const allRequiredComplete =
    stage1.status !== 'active' &&
    stage2.status !== 'active' &&
    (stage1.status === 'completed' || stage2.status === 'completed');
  const lessons = withCoursePlacements(
    workspace,
    getLessonDbRows(services.db, workspace.id).map(lessonSummaryFromRow),
  );
  const nextLesson =
    orderLessonsByCourse(lessons).find((lesson) => lesson.status !== 'quizzed') ?? null;

  return {
    workspaceId: workspace.id,
    localDate,
    aiAvailable,
    stage1,
    stage2,
    stage3,
    allRequiredComplete,
    nextLesson,
  };
}

export async function getToday(services: Services, workspaceId: string): Promise<TodaySessionResponse> {
  const workspace = requireWorkspace(services, workspaceId);
  return computeToday(services, workspace);
}

export async function skipStage3(services: Services, workspaceId: string): Promise<TodaySessionResponse> {
  await withWorkspaceLock(workspaceId, async () => {
    const workspace = requireWorkspace(services, workspaceId);
    const localDate = localDateNow(services);
    const existing = readSessions(workspace.rootPath).find((entry) => entry.date === localDate);
    if (existing?.stage3Skipped === true) return;
    upsertSessionEntry(workspace.rootPath, localDate, {
      stage3Skipped: true,
      stage3SkippedAt: nowIso(services),
    });
  });
  const workspace = requireWorkspace(services, workspaceId);
  return computeToday(services, workspace);
}
