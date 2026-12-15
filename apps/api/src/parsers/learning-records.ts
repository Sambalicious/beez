export interface ParsedLearningRecord {
  number: number;
  numberPadded: string;
  slug: string;
  filename: string;
  title: string;
  dateIso: string | null;
  topicText: string;
}

export const LEARNING_RECORD_FILENAME_RE = /^(\d{4})-(.+)\.md$/;

export function parseLearningRecordFile(filename: string, content: string): ParsedLearningRecord | null {
  const match = filename.match(LEARNING_RECORD_FILENAME_RE);
  if (!match) return null;
  const number = Number.parseInt(match[1] ?? '0', 10);
  const slug = match[2] ?? '';
  const heading = content.match(/^#\s+(.+)$/m);
  const rawTitle = heading?.[1]?.trim() ?? '';
  const title = rawTitle.replace(/^LR-\d{4}\s*[:\-\u2014]\s*/i, '').trim() || slug;
  const dateMatch = content.match(/\*\*Date:\*\*\s*(\d{4}-\d{2}-\d{2})/i);
  const topicMatch = content.match(/\*\*Topic:\*\*\s*(.+)/i);
  return {
    number,
    numberPadded: match[1] ?? String(number).padStart(4, '0'),
    slug,
    filename,
    title,
    dateIso: dateMatch?.[1] ?? null,
    topicText: topicMatch?.[1]?.trim() ?? title,
  };
}
