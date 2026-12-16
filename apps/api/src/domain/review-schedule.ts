import { addLocalDays } from './dates';

export type ActiveReviewStage = '1d' | '3d' | '7d';
export type ReviewStage = ActiveReviewStage | 'retired';

export interface ReviewRow {
  itemNumber: number;
  correction: string;
  sourceRef: string | null;
  stage: ReviewStage;
  nextReview: string;
  misses: number;
  retiredOn: string | null;
}

export interface ReviewTransitionResult {
  action: 'advanced' | 'retired' | 'reset' | 'created';
  itemNumber: number;
  previousStage: ActiveReviewStage | null;
  newStage: ReviewStage;
  nextReview: string;
  misses: number;
}

export function nextReviewItemNumber(rows: ReadonlyArray<Pick<ReviewRow, 'itemNumber'>>): number {
  let max = 0;
  for (const row of rows) max = Math.max(max, row.itemNumber);
  return max + 1;
}

export function resetRow(row: ReviewRow, localDate: string): ReviewTransitionResult {
  const previousStage: ActiveReviewStage = row.stage === 'retired' ? '1d' : row.stage;
  row.stage = '1d';
  row.nextReview = addLocalDays(localDate, 1);
  row.misses += 1;
  return {
    action: 'reset',
    itemNumber: row.itemNumber,
    previousStage,
    newStage: row.stage,
    nextReview: row.nextReview,
    misses: row.misses,
  };
}

export function advanceRow(row: ReviewRow, localDate: string): ReviewTransitionResult {
  const previousStage: ActiveReviewStage = row.stage === 'retired' ? '1d' : row.stage;
  if (previousStage === '1d') {
    row.stage = '3d';
    row.nextReview = addLocalDays(localDate, 3);
    return {
      action: 'advanced',
      itemNumber: row.itemNumber,
      previousStage,
      newStage: row.stage,
      nextReview: row.nextReview,
      misses: row.misses,
    };
  }
  if (previousStage === '3d') {
    row.stage = '7d';
    row.nextReview = addLocalDays(localDate, 7);
    return {
      action: 'advanced',
      itemNumber: row.itemNumber,
      previousStage,
      newStage: row.stage,
      nextReview: row.nextReview,
      misses: row.misses,
    };
  }
  row.stage = 'retired';
  row.nextReview = 'retired';
  row.retiredOn = localDate;
  return {
    action: 'retired',
    itemNumber: row.itemNumber,
    previousStage,
    newStage: 'retired',
    nextReview: 'retired',
    misses: row.misses,
  };
}
