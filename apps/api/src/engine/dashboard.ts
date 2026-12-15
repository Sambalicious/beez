import {
  type DashboardRecall,
  type DashboardResponse,
  type StreakMetrics,
  type TimelineEvent,
  type TopicMastery,
} from '@beez/contracts';
import {
  getLearningRecordDbRows,
  getLessonDbRows,
  getReviewDbRows,
  getSessionLogDbRows,
  getWorkspaceCounts,
  reindexWorkspace,
} from '../db';
import { addLocalDays, localDateFromIsoDateTime } from '../dates';
import { localDateNow, requireWorkspace, type Services } from '../context';
import { readSessions } from '../store';
import { newestSessionDateMerged } from './today';

export function computeStreak(dates: string[], localDate: string): StreakMetrics {
  const unique = [...new Set(dates.filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)))].sort();
  if (unique.length === 0) {
    return { currentDays: 0, longestDays: 0, lastActiveDate: null };
  }
  let longestDays = 1;
  let runLength = 1;
  for (let i = 1; i < unique.length; i += 1) {
    const previous = unique[i - 1] ?? '';
    const current = unique[i] ?? '';
    if (addLocalDays(previous, 1) === current) {
      runLength += 1;
    } else {
      runLength = 1;
    }
    longestDays = Math.max(longestDays, runLength);
  }
  const lastActiveDate = unique[unique.length - 1] ?? null;
  let currentDays = 0;
  if (lastActiveDate && (lastActiveDate === localDate || lastActiveDate === addLocalDays(localDate, -1))) {
    const dateSet = new Set(unique);
    let cursor = lastActiveDate;
    while (dateSet.has(cursor)) {
      currentDays += 1;
      cursor = addLocalDays(cursor, -1);
    }
  }
  return { currentDays, longestDays, lastActiveDate };
}

export interface MasteryCounts {
  learningRecordsCount: number;
  lessonsCount: number;
  retiredReviewsCount: number;
  activeReviewsCount: number;
}

export function computeMasteryPercent(counts: MasteryCounts): number {
  const recordPts = (Math.min(Math.max(counts.learningRecordsCount, 0), 3) / 3) * 30;
  const lessonPts = (Math.min(Math.max(counts.lessonsCount, 0), 2) / 2) * 20;
  const active = Math.max(counts.activeReviewsCount, 0);
  const retired = Math.max(counts.retiredReviewsCount, 0);
  const totalReviews = retired + active;
  const raw =
    totalReviews > 0
      ? recordPts + lessonPts + (retired / totalReviews) * 50
      : ((recordPts + lessonPts) / 50) * 100;
  return Math.round(Math.max(0, Math.min(100, raw)));
}

function rankMastery(topics: TopicMastery[]): TopicMastery[] {
  return topics.sort((a, b) => {
    if (b.masteryPercent !== a.masteryPercent) return b.masteryPercent - a.masteryPercent;
    const totalA =
      a.learningRecordsCount + a.lessonsCount + a.retiredReviewsCount + a.activeReviewsCount;
    const totalB =
      b.learningRecordsCount + b.lessonsCount + b.retiredReviewsCount + b.activeReviewsCount;
    if (totalB !== totalA) return totalB - totalA;
    return a.topic.localeCompare(b.topic);
  });
}

export function sortTimeline(events: TimelineEvent[]): TimelineEvent[] {
  return [...events].sort((a, b) => {
    if (a.date && b.date) {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      if (a.type !== b.type) return a.type.localeCompare(b.type);
      return a.id.localeCompare(b.id);
    }
    if (a.date && !b.date) return -1;
    if (!a.date && b.date) return 1;
    if (a.type !== b.type) return a.type.localeCompare(b.type);
    return a.id.localeCompare(b.id);
  });
}

function truncateText(value: string, max: number): string {
  const collapsed = value.replace(/\s+/g, ' ').trim();
  return collapsed.length > max ? `${collapsed.slice(0, max - 1)}\u2026` : collapsed;
}

export function getDashboard(services: Services, workspaceId: string): DashboardResponse {
  const workspace = requireWorkspace(services, workspaceId);
  reindexWorkspace(services.db, workspaceId, { touch: false });
  const localDate = localDateNow(services);
  const counts = getWorkspaceCounts(services.db, workspaceId, localDate);
  const reviewRows = getReviewDbRows(services.db, workspaceId);
  const overdueReviewsCount = reviewRows.filter(
    (row) => row.stage !== 'retired' && row.nextReview < localDate,
  ).length;

  const sessionRows = getSessionLogDbRows(services.db, workspaceId);
  const sessionDates = sessionRows.map((row) => String(row.date_iso));
  const streak = computeStreak(sessionDates, localDate);

  const newest = newestSessionDateMerged(workspace.rootPath);
  const todayEntry = readSessions(workspace.rootPath).find((entry) => entry.date === localDate);
  let dailyRecall: DashboardRecall;
  if (todayEntry?.recallStatus === 'completed') {
    const source =
      todayEntry.recallSourceDate && /^\d{4}-\d{2}-\d{2}$/.test(todayEntry.recallSourceDate)
        ? todayEntry.recallSourceDate
        : newest && newest < localDate
          ? newest
          : localDate;
    dailyRecall = { status: 'up_to_date', sourceSessionDate: source };
  } else if (!newest) {
    dailyRecall = { status: 'none', sourceSessionDate: null };
  } else if (newest === localDate) {
    dailyRecall = { status: 'skipped_same_day', sourceSessionDate: localDate };
  } else {
    dailyRecall = { status: 'pending', sourceSessionDate: newest };
  }

  const topicMap = new Map<string, MasteryCounts>();
  const bucket = (topic: string): MasteryCounts => {
    let existing = topicMap.get(topic);
    if (!existing) {
      existing = {
        learningRecordsCount: 0,
        lessonsCount: 0,
        retiredReviewsCount: 0,
        activeReviewsCount: 0,
      };
      topicMap.set(topic, existing);
    }
    return existing;
  };
  for (const row of getLearningRecordDbRows(services.db, workspaceId)) {
    bucket(String(row.topic_tag)).learningRecordsCount += 1;
  }
  for (const row of getLessonDbRows(services.db, workspaceId)) {
    bucket(String(row.topic_tag)).lessonsCount += 1;
  }
  for (const row of reviewRows) {
    const countsForTopic = bucket(row.topicTag);
    if (row.stage === 'retired') countsForTopic.retiredReviewsCount += 1;
    else countsForTopic.activeReviewsCount += 1;
  }
  const topicMastery = rankMastery(
    [...topicMap.entries()].map(([topic, countsForTopic]) => ({
      topic,
      masteryPercent: computeMasteryPercent(countsForTopic),
      ...countsForTopic,
    })),
  );

  const timeline: TimelineEvent[] = [];
  const sessionByDate = new Map<string, Record<string, unknown>>();
  for (const row of sessionRows) {
    const date = String(row.date_iso);
    const source = String(row.source);
    const existing = sessionByDate.get(date);
    if (!existing || (source === 'notes' && String(existing.source) !== 'notes')) {
      sessionByDate.set(date, row);
    }
  }
  for (const [date, row] of sessionByDate) {
    const summary = truncateText(String(row.summary_text ?? ''), 240);
    timeline.push({
      id: `session:${date}`,
      type: 'session',
      date,
      title: `Session log \u2014 ${date}`,
      subtitle: summary || null,
      targetPath: 'NOTES.md',
      lessonId: null,
    });
  }
  for (const row of getLessonDbRows(services.db, workspaceId)) {
    const mtime = String(row.mtime_iso);
    timeline.push({
      id: `lesson:${String(row.number_padded)}`,
      type: 'lesson',
      date: localDateFromIsoDateTime(mtime),
      title: String(row.title),
      subtitle: `Lesson ${String(row.number_padded)} \u00b7 ${String(row.topic_tag)}`,
      targetPath: String(row.path),
      lessonId: String(row.number_padded),
    });
  }
  for (const row of getLearningRecordDbRows(services.db, workspaceId)) {
    const dateIso = row.date_iso === null ? null : String(row.date_iso);
    timeline.push({
      id: `learning_record:${String(row.number_padded)}`,
      type: 'learning_record',
      date: dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso) ? dateIso : null,
      title: String(row.title),
      subtitle: `LR-${String(row.number_padded)} \u00b7 ${String(row.topic_tag)}`,
      targetPath: String(row.path),
      lessonId: null,
    });
  }
  for (const row of reviewRows) {
    if (row.stage !== 'retired') continue;
    timeline.push({
      id: `retired_review:${row.itemNumber}`,
      type: 'retired_review',
      date: row.retiredOn,
      title: `Retired review #${row.itemNumber}`,
      subtitle: truncateText(row.prompt, 200),
      targetPath: 'REVIEW.md',
      lessonId: null,
    });
  }

  const isEmpty =
    counts.sessionLogs === 0 &&
    counts.lessons === 0 &&
    counts.learningRecords === 0 &&
    counts.activeReviews === 0 &&
    counts.retiredReviews === 0;

  return {
    workspaceId,
    localDate,
    isEmpty,
    streak,
    dueReviewsCount: counts.dueReviews,
    overdueReviewsCount,
    activeReviewsCount: counts.activeReviews,
    retiredReviewsCount: counts.retiredReviews,
    dailyRecall,
    topicMastery,
    timeline: sortTimeline(timeline),
  };
}
