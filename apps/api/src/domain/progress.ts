import type { StreakMetrics } from '@beez/contracts';
import { addLocalDays } from './dates';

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
