import type { QuizType, ReviewUpdateResult } from '@beez/contracts';
import { copy, label } from '../../../shared/copy/copy';

const MODE_LABELS = {
  daily_recall: 'Daily recall',
  spaced_review: 'Spaced review',
  lesson_check: 'Lesson check',
  topic_drill: 'Topic drill',
} satisfies Record<QuizType, string>;

const ACTION_LABELS = {
  advanced: label('actionAdvanced'),
  retired: label('actionRetired'),
  reset: label('actionReset'),
  created: label('actionCreated'),
} satisfies Record<ReviewUpdateResult['action'], string>;

export function quizModeLabel(type: QuizType, topicTag: string | null = null): string {
  const modeLabel = type === 'topic_drill' && topicTag ? `Topic drill: ${topicTag}` : MODE_LABELS[type];
  return copy('quiz.header.title', { modeLabel });
}

export function nailedVerdictText(update: ReviewUpdateResult | null): string {
  if (!update) return 'Nailed.';
  if (update.newStage === 'retired') return 'Nailed. Retired.';
  return copy('quiz.verdict.nailed', { nextStage: update.newStage, nextDate: update.nextReview });
}

export function missedVerdictText(update: ReviewUpdateResult | null): string {
  return copy('quiz.verdict.missed', { nextDate: update?.nextReview ?? 'tomorrow' });
}

export function reviewUpdateText(update: ReviewUpdateResult): string {
  const stage = update.newStage === 'retired' ? 'retired' : label('newStageLabel', { stage: update.newStage });
  return [
    `${label('reviewItem', { itemNumber: update.itemNumber })}: ${ACTION_LABELS[update.action]}`,
    stage,
    label('dueLabel', { date: update.nextReview }),
    label('missesLabel', { count: update.misses }),
  ].join(' · ');
}
