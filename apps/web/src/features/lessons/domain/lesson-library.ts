import type { LessonSummary } from '@beez/contracts';

export type LessonStatusFilter = 'all' | 'saved' | 'quizzed';
export type LessonSort = 'number' | 'shortest' | 'longest';

export interface LessonLibraryFilters {
  keyword: string;
  status: LessonStatusFilter;
  topic: string;
  budgetMinutes: number | null;
  sort: LessonSort;
}

export const DEFAULT_LESSON_FILTERS: LessonLibraryFilters = {
  keyword: '',
  status: 'all',
  topic: 'all',
  budgetMinutes: null,
  sort: 'number',
};

export function lessonTopics(lessons: LessonSummary[]): string[] {
  return [...new Set(lessons.map((lesson) => lesson.topicTag).filter((topic) => topic.length > 0))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export function filterAndSortLessons(
  lessons: LessonSummary[],
  filters: LessonLibraryFilters,
): LessonSummary[] {
  const keyword = filters.keyword.trim().toLowerCase();
  const filtered = lessons.filter((lesson) => {
    if (filters.status !== 'all' && lesson.status !== filters.status) return false;
    if (filters.topic !== 'all' && lesson.topicTag !== filters.topic) return false;
    if (filters.budgetMinutes !== null && lesson.estimatedMinutes > filters.budgetMinutes) return false;
    if (!keyword) return true;
    return [
      lesson.title,
      lesson.topicTag,
      lesson.filename,
      lesson.numberPadded,
      lesson.course?.sectionTitle ?? '',
      lesson.course?.subsectionTitle ?? '',
    ].some((value) => value.toLowerCase().includes(keyword));
  });
  if (filters.sort === 'shortest') {
    return filtered.sort((a, b) => a.estimatedMinutes - b.estimatedMinutes || a.number - b.number);
  }
  if (filters.sort === 'longest') {
    return filtered.sort((a, b) => b.estimatedMinutes - a.estimatedMinutes || a.number - b.number);
  }
  return filtered.sort((a, b) => a.number - b.number);
}

export function unquizzedTimeSummary(lessons: LessonSummary[]): { minutes: number; count: number } {
  const unquizzed = lessons.filter((lesson) => lesson.status !== 'quizzed');
  return {
    minutes: unquizzed.reduce((total, lesson) => total + lesson.estimatedMinutes, 0),
    count: unquizzed.length,
  };
}
