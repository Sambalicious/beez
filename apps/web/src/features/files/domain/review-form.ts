import type { CreateReviewItemRequest, ReviewItem } from '@beez/contracts';

export interface ReviewFormValues {
  prompt: string;
  correction: string;
  sourceRef: string;
}

export interface ReviewFilters {
  topic: string;
  keyword: string;
}

const ASK_SUFFIX = /\s*\(?Ask:\s*["\u201c][^"\u201d]*["\u201d]\)?\s*$/i;

/** Returns just the correction detail, without the generated Ask suffix stored in REVIEW.md. */
export function reviewDetailFromCorrection(correction: string): string {
  const stripped = correction.replace(ASK_SUFFIX, '').trim();
  return stripped === correction.trim() ? correction.trim() : stripped;
}

export function emptyReviewForm(): ReviewFormValues {
  return { prompt: '', correction: '', sourceRef: '' };
}

export function reviewFormFromItem(item: ReviewItem): ReviewFormValues {
  return {
    prompt: item.prompt,
    correction: reviewDetailFromCorrection(item.correction),
    sourceRef: item.sourceRef ?? '',
  };
}

export function reviewFormToRequest(values: ReviewFormValues): CreateReviewItemRequest {
  const correction = values.correction.trim();
  const sourceRef = values.sourceRef.trim();
  return {
    prompt: values.prompt.trim(),
    correction: correction.length > 0 ? correction : null,
    sourceRef: sourceRef.length > 0 ? sourceRef : null,
  };
}

export function reviewFormError(values: ReviewFormValues): string | null {
  const prompt = values.prompt.trim();
  if (!prompt) return 'Prompt is required.';
  if (prompt.length > 1000) return 'Prompt must be at most 1000 characters.';
  if (values.correction.trim().length > 2000) return 'Correction must be at most 2000 characters.';
  if (values.sourceRef.trim().length > 200) return 'Source must be at most 200 characters.';
  return null;
}

export function reviewTopics(items: ReviewItem[]): string[] {
  return [...new Set(items.map((item) => item.topicTag).filter((topic) => topic.length > 0))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export function filterReviewItems(items: ReviewItem[], filters: ReviewFilters): ReviewItem[] {
  const keyword = filters.keyword.trim().toLowerCase();
  return items.filter((item) => {
    if (filters.topic !== 'all' && item.topicTag !== filters.topic) return false;
    if (!keyword) return true;
    return [item.prompt, item.correction, item.sourceRef ?? '', item.topicTag].some((value) =>
      value.toLowerCase().includes(keyword),
    );
  });
}
