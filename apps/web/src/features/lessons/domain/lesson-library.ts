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

export interface CourseLessonSectionGroup {
  key: string;
  courseUrl: string;
  courseTitle: string;
  sectionNumber: number;
  sectionTitle: string;
  overview: LessonSummary | null;
  subsections: LessonSummary[];
}

export interface GroupedCourseLessons {
  sections: CourseLessonSectionGroup[];
  other: LessonSummary[];
}

/**
 * Groups Udemy-linked lessons as they appear on the course page: each section overview followed
 * by its subsections in outline order. Returns null when no lesson carries course placement.
 */
export function groupLessonsByCourse(lessons: LessonSummary[]): GroupedCourseLessons | null {
  if (!lessons.some((lesson) => lesson.course)) return null;
  const groups = new Map<string, CourseLessonSectionGroup>();
  const other: LessonSummary[] = [];
  for (const lesson of lessons) {
    const course = lesson.course;
    if (!course) {
      other.push(lesson);
      continue;
    }
    const key = `${course.courseUrl}\u0000${course.sectionId}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        courseUrl: course.courseUrl,
        courseTitle: course.courseTitle,
        sectionNumber: course.sectionNumber,
        sectionTitle: course.sectionTitle,
        overview: null,
        subsections: [],
      };
      groups.set(key, group);
    }
    if (course.role === 'overview') {
      if (!group.overview) group.overview = lesson;
    } else {
      group.subsections.push(lesson);
    }
  }
  const sections = [...groups.values()]
    .map((group) => ({
      ...group,
      subsections: [...group.subsections].sort(
        (a, b) =>
          (a.course?.subsectionNumber ?? Number.MAX_SAFE_INTEGER) -
            (b.course?.subsectionNumber ?? Number.MAX_SAFE_INTEGER) || a.number - b.number,
      ),
    }))
    .sort(
      (a, b) =>
        a.courseTitle.localeCompare(b.courseTitle) || a.sectionNumber - b.sectionNumber,
    );
  return { sections, other };
}

export function unquizzedTimeSummary(lessons: LessonSummary[]): { minutes: number; count: number } {
  const unquizzed = lessons.filter((lesson) => lesson.status !== 'quizzed');
  return {
    minutes: unquizzed.reduce((total, lesson) => total + lesson.estimatedMinutes, 0),
    count: unquizzed.length,
  };
}
