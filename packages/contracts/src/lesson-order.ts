import type { LessonSummary } from './lessons';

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
export function groupLessonsByCourse(
  lessons: readonly LessonSummary[],
): GroupedCourseLessons | null {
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

/** Flattens the grouped course layout for previous/next and next-up navigation. */
export function orderLessonsByCourse(lessons: readonly LessonSummary[]): LessonSummary[] {
  const grouped = groupLessonsByCourse(lessons);
  if (!grouped) return [...lessons].sort((a, b) => a.number - b.number);
  const ordered: LessonSummary[] = [];
  for (const section of grouped.sections) {
    if (section.overview) ordered.push(section.overview);
    ordered.push(...section.subsections);
  }
  ordered.push(...[...grouped.other].sort((a, b) => a.number - b.number));
  return ordered;
}
