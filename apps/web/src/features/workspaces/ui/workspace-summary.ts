import type { WorkspaceSummary } from '@beez/contracts';
import { pluralize } from '../../../shared/format';

export function workspaceCountLine(workspace: WorkspaceSummary): string {
  const { lessons, learningRecords, dueReviews, retiredReviews } = workspace.counts;
  return `${pluralize(lessons, 'lesson')} · ${pluralize(learningRecords, 'learning record')} · ${dueReviews} due · ${retiredReviews} retired`;
}
