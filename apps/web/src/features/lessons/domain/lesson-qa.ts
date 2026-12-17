import type { LessonQaMessage } from '@beez/contracts';

function truncateText(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 1)).trimEnd()}\u2026`;
}

export function normalizeExcerpt(value: string): string {
  return truncateText(value.replace(/\s+/g, ' ').trim(), 1200);
}

/** Builds a review prompt for a passage selected inside a lesson. */
export function selectionToReviewPrompt(selectedText: string): string {
  const excerpt = selectedText.replace(/\s+/g, ' ').trim();
  return truncateText(`Explain this passage: ${excerpt}`, 1000);
}

export function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_>#]+/g, ' ')
    .replace(/\|/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Builds a REVIEW.md correction from a teacher answer, bounded to the review contract. */
export function answerToReviewCorrection(answerMarkdown: string): string {
  return truncateText(markdownToPlainText(answerMarkdown), 2000);
}

export function selectionExcerptFromPrompt(prompt: string): string {
  const prefix = 'Explain this passage: ';
  return prompt.startsWith(prefix) ? prompt.slice(prefix.length) : prompt;
}

/** Finds the user question that preceded each assistant answer in a thread. */
export function pairedQuestionFor(messages: LessonQaMessage[], assistantId: string): LessonQaMessage | null {
  const index = messages.findIndex((message) => message.id === assistantId && message.role === 'assistant');
  if (index === -1) return null;
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const candidate = messages[cursor];
    if (candidate?.role === 'user') return candidate;
  }
  return null;
}
