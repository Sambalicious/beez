import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LessonCoursePlacement } from '@beez/contracts';
import { AppError, diskWriteError, validationError } from '../errors';
import { atomicWriteFileSync, ensureDirSync } from '../fs-utils';
import { nowIso, type Services } from '../context';
import { withWorkspaceLock } from '../lock';
import {
  normalizeUdemyCourseUrl,
  parseUdemyCoursePage,
  type NormalizedUdemyCourseUrl,
  type UdemyCourseOutline,
  type UdemyLecture,
  type UdemySection,
} from '../parsers/udemy';
import { truncate, untrustedBlock } from '../ai/prompts';

export interface UdemyCourseProgressEntry {
  lessonId: string;
  completedAt: string;
}

export interface StoredUdemyCourse extends UdemyCourseOutline {
  progress: Record<string, UdemyCourseProgressEntry>;
  fetchedAt: string;
  updatedAt: string;
}

interface UdemyCoursesState {
  version: 1;
  courses: Record<string, StoredUdemyCourse>;
}

export interface CourseLessonUnit {
  id: string;
  number: number;
  title: string;
  summary: string | null;
  section: UdemySection;
  sectionIndex: number;
  lecture: UdemyLecture | null;
  lectureIndex: number | null;
}

export interface CourseLessonSelection {
  course: StoredUdemyCourse;
  unit: CourseLessonUnit;
}

const COURSES_FILE = 'udemy-courses.json';
const INVALID_COURSE_URL_MESSAGE =
  'Enter a public Udemy course link like https://www.udemy.com/course/your-course/.';
export const COURSE_FETCH_FAILED_MESSAGE =
  'Could not read the public Udemy course outline. Check that the link points to a public Udemy course and try again.';

function coursesFilePath(rootPath: string): string {
  return join(rootPath, '.beez', COURSES_FILE);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProgressEntry(value: unknown): value is UdemyCourseProgressEntry {
  return (
    isRecord(value) &&
    typeof value['lessonId'] === 'string' &&
    typeof value['completedAt'] === 'string'
  );
}

function isStoredSection(value: unknown): value is UdemySection {
  if (!isRecord(value)) return false;
  if (typeof value['id'] !== 'string' || typeof value['title'] !== 'string') return false;
  if (!Array.isArray(value['lectures'])) return false;
  return value['lectures'].every(
    (lecture) =>
      isRecord(lecture) &&
      typeof lecture['title'] === 'string' &&
      (lecture['summary'] === null || typeof lecture['summary'] === 'string'),
  );
}

function isStoredCourse(value: unknown): value is StoredUdemyCourse {
  if (!isRecord(value)) return false;
  if (
    typeof value['url'] !== 'string' ||
    typeof value['slug'] !== 'string' ||
    typeof value['title'] !== 'string' ||
    typeof value['fetchedAt'] !== 'string' ||
    typeof value['updatedAt'] !== 'string'
  ) {
    return false;
  }
  if (!Array.isArray(value['sections']) || value['sections'].length === 0) return false;
  if (!value['sections'].every(isStoredSection)) return false;
  if (!Array.isArray(value['outcomes']) || !value['outcomes'].every((item) => typeof item === 'string')) {
    return false;
  }
  if (value['headline'] !== null && typeof value['headline'] !== 'string') return false;
  if (!isRecord(value['progress'])) return false;
  return Object.values(value['progress']).every(isProgressEntry);
}

function readCoursesState(rootPath: string): UdemyCoursesState {
  const filePath = coursesFilePath(rootPath);
  if (!existsSync(filePath)) return { version: 1, courses: {} };
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!isRecord(parsed) || !isRecord(parsed['courses'])) return { version: 1, courses: {} };
    const courses: Record<string, StoredUdemyCourse> = {};
    for (const [key, value] of Object.entries(parsed['courses'])) {
      if (isStoredCourse(value)) courses[key] = value;
    }
    return { version: 1, courses };
  } catch {
    return { version: 1, courses: {} };
  }
}

function writeCoursesState(rootPath: string, state: UdemyCoursesState): void {
  ensureDirSync(join(rootPath, '.beez'));
  atomicWriteFileSync(coursesFilePath(rootPath), `${JSON.stringify(state, null, 2)}\n`);
}

function unitId(sectionId: string, lectureIndex: number | null): string {
  return lectureIndex === null ? `${sectionId}::section` : `${sectionId}::subsection-${lectureIndex + 1}`;
}

/**
 * Flattens the saved Udemy outline into lesson units. Every lecture/subsection becomes its own
 * unit in course order. A section without listed lectures (for example a JSON-LD-only outline)
 * stays one unit so the course still produces lessons.
 */
export function listCourseUnits(course: Pick<UdemyCourseOutline, 'sections'>): CourseLessonUnit[] {
  const units: CourseLessonUnit[] = [];
  for (const [sectionIndex, section] of course.sections.entries()) {
    if (section.lectures.length === 0) {
      units.push({
        id: unitId(section.id, null),
        number: units.length + 1,
        title: section.title,
        summary: section.description,
        section,
        sectionIndex,
        lecture: null,
        lectureIndex: null,
      });
      continue;
    }
    for (const [lectureIndex, lecture] of section.lectures.entries()) {
      units.push({
        id: unitId(section.id, lectureIndex),
        number: units.length + 1,
        title: lecture.title,
        summary: lecture.summary,
        section,
        sectionIndex,
        lecture,
        lectureIndex,
      });
    }
  }
  return units;
}

export interface LessonFileRef {
  lessonId: string;
  path: string;
}

/**
 * Maps saved lesson files to their position in a stored Udemy outline. Subsection lessons are
 * tracked through course progress. Older section-level lessons saved before subsection
 * generation are recognized by their Udemy primary-source note so they stay as section overviews.
 */
export function getCourseLessonPlacements(
  rootPath: string,
  lessons: readonly LessonFileRef[],
): Map<string, LessonCoursePlacement> {
  const placements = new Map<string, LessonCoursePlacement>();
  const state = readCoursesState(rootPath);
  if (lessons.length === 0 || Object.keys(state.courses).length === 0) return placements;
  const lessonIds = new Set(lessons.map((lesson) => lesson.lessonId));

  const overviewPlacement = (
    course: UdemyCourseOutline,
    section: UdemySection,
    sectionIndex: number,
    lessonId: string,
  ): LessonCoursePlacement => ({
    courseUrl: course.url,
    courseTitle: course.title,
    sectionId: section.id,
    sectionNumber: sectionIndex + 1,
    sectionTitle: section.title,
    role: 'overview',
    subsectionNumber: null,
    subsectionTitle: null,
    overviewLessonId: lessonId,
  });

  for (const course of Object.values(state.courses)) {
    const units = listCourseUnits(course);
    const mappedLessonIds = new Set<string>();
    const overviewBySection = new Map<number, string>();

    for (const unit of units) {
      const entry = course.progress[unit.id];
      if (!entry || !lessonIds.has(entry.lessonId)) continue;
      mappedLessonIds.add(entry.lessonId);
      if (unit.lecture && unit.lectureIndex !== null) {
        placements.set(entry.lessonId, {
          courseUrl: course.url,
          courseTitle: course.title,
          sectionId: unit.section.id,
          sectionNumber: unit.sectionIndex + 1,
          sectionTitle: unit.section.title,
          role: 'subsection',
          subsectionNumber: unit.lectureIndex + 1,
          subsectionTitle: unit.title,
          overviewLessonId: null,
        });
      } else {
        overviewBySection.set(unit.sectionIndex, entry.lessonId);
        placements.set(
          entry.lessonId,
          overviewPlacement(course, unit.section, unit.sectionIndex, entry.lessonId),
        );
      }
    }

    for (const lesson of lessons) {
      if (mappedLessonIds.has(lesson.lessonId) || placements.has(lesson.lessonId)) continue;
      let raw: string;
      try {
        raw = readFileSync(join(rootPath, lesson.path), 'utf8');
      } catch {
        continue;
      }
      const sourceBlock =
        raw.match(/<section class="source">([\s\S]*?)<\/section>/)?.[1] ?? '';
      if (!sourceBlock.includes(course.url) || sourceBlock.includes('· Subsection ')) continue;
      const match = sourceBlock.match(/Udemy course outline · Section (\d+) of (\d+):/);
      if (!match) continue;
      const sectionIndex = Number(match[1]) - 1;
      const section = course.sections[sectionIndex];
      if (!section) continue;
      overviewBySection.set(sectionIndex, lesson.lessonId);
      placements.set(
        lesson.lessonId,
        overviewPlacement(course, section, sectionIndex, lesson.lessonId),
      );
    }

    for (const unit of units) {
      if (!unit.lecture) continue;
      const entry = course.progress[unit.id];
      if (!entry) continue;
      const placement = placements.get(entry.lessonId);
      if (
        placement &&
        placement.role === 'subsection' &&
        placement.courseUrl === course.url
      ) {
        placement.overviewLessonId = overviewBySection.get(unit.sectionIndex) ?? null;
      }
    }
  }

  return placements;
}

function saveFetchedCourse(
  rootPath: string,
  outline: UdemyCourseOutline,
  fetchedAt: string,
): StoredUdemyCourse {
  const state = readCoursesState(rootPath);
  const previous = state.courses[outline.url];
  const unitIds = new Set(listCourseUnits(outline).map((unit) => unit.id));
  const progress: Record<string, UdemyCourseProgressEntry> = {};
  if (previous) {
    for (const [id, entry] of Object.entries(previous.progress)) {
      if (unitIds.has(id)) progress[id] = entry;
    }
  }
  const course: StoredUdemyCourse = {
    ...outline,
    progress,
    fetchedAt: previous?.fetchedAt ?? fetchedAt,
    updatedAt: fetchedAt,
  };
  state.courses[outline.url] = course;
  writeCoursesState(rootPath, state);
  return course;
}

function markCourseUnitComplete(
  rootPath: string,
  courseUrl: string,
  targetUnitId: string,
  lessonId: string,
  completedAt: string,
): void {
  const state = readCoursesState(rootPath);
  const course = state.courses[courseUrl];
  if (!course) throw new Error('Udemy course state was not found.');
  const validIds = new Set(listCourseUnits(course).map((unit) => unit.id));
  const progress: Record<string, UdemyCourseProgressEntry> = {};
  for (const [key, entry] of Object.entries(course.progress)) {
    if (!validIds.has(key)) continue;
    if (entry.lessonId !== lessonId) progress[key] = entry;
  }
  progress[targetUnitId] = { lessonId, completedAt };
  state.courses[courseUrl] = { ...course, progress, updatedAt: completedAt };
  writeCoursesState(rootPath, state);
}

export function clearCourseProgressForLesson(rootPath: string, lessonId: string): void {
  const state = readCoursesState(rootPath);
  let changed = false;
  for (const [url, course] of Object.entries(state.courses)) {
    const progress: Record<string, UdemyCourseProgressEntry> = {};
    for (const [id, entry] of Object.entries(course.progress)) {
      if (entry.lessonId === lessonId) changed = true;
      else progress[id] = entry;
    }
    if (Object.keys(progress).length !== Object.keys(course.progress).length) {
      state.courses[url] = { ...course, progress };
    }
  }
  if (changed) writeCoursesState(rootPath, state);
}

export function parseCourseUrlOrThrow(rawUrl: string): NormalizedUdemyCourseUrl {
  const normalized = normalizeUdemyCourseUrl(rawUrl);
  if (!normalized) {
    throw validationError({ courseUrl: INVALID_COURSE_URL_MESSAGE }, INVALID_COURSE_URL_MESSAGE);
  }
  return normalized;
}

export function getStoredCourse(rootPath: string, courseUrl: string): StoredUdemyCourse | null {
  return readCoursesState(rootPath).courses[courseUrl] ?? null;
}

export function findNextUnfinishedLesson(
  course: StoredUdemyCourse,
  skippedLessonIds: ReadonlySet<string> = new Set(),
): CourseLessonUnit | null {
  return (
    listCourseUnits(course).find(
      (unit) => !course.progress[unit.id] && !skippedLessonIds.has(unit.id),
    ) ?? null
  );
}

export function courseCompleteError(course: Pick<UdemyCourseOutline, 'title' | 'url'>): AppError {
  return new AppError(
    409,
    'COURSE_COMPLETE',
    `All lessons in "${course.title}" are already generated. Delete a lesson or generate without the course link to continue another topic.`,
    { courseUrl: course.url },
  );
}

export async function ensureStoredCourse(
  services: Services,
  workspaceId: string,
  rootPath: string,
  rawUrl: string,
): Promise<StoredUdemyCourse> {
  const normalized = parseCourseUrlOrThrow(rawUrl);
  const existing = readCoursesState(rootPath).courses[normalized.url];
  if (existing) return existing;

  let page;
  try {
    page = await services.fetchCoursePage(normalized.url);
  } catch {
    throw new AppError(502, 'COURSE_FETCH_FAILED', COURSE_FETCH_FAILED_MESSAGE, {
      courseUrl: normalized.url,
    });
  }
  const parsedFinalUrl = (() => {
    try {
      return new URL(page.finalUrl);
    } catch {
      return null;
    }
  })();
  const finalHost = parsedFinalUrl?.hostname.toLowerCase();
  if (finalHost && finalHost !== 'www.udemy.com' && finalHost !== 'udemy.com') {
    throw new AppError(502, 'COURSE_FETCH_FAILED', COURSE_FETCH_FAILED_MESSAGE, {
      courseUrl: normalized.url,
    });
  }
  const outline = parseUdemyCoursePage(page.html, normalized);
  if (!outline) {
    throw new AppError(502, 'COURSE_FETCH_FAILED', COURSE_FETCH_FAILED_MESSAGE, {
      courseUrl: normalized.url,
    });
  }
  const fetchedAt = nowIso(services);
  return withWorkspaceLock(workspaceId, () => {
    try {
      return saveFetchedCourse(rootPath, outline, fetchedAt);
    } catch (cause) {
      throw diskWriteError(cause);
    }
  });
}

export async function resolveCourseLessonSelection(
  services: Services,
  workspaceId: string,
  rootPath: string,
  rawUrl: string,
  requestedUnitId?: string,
): Promise<CourseLessonSelection> {
  const normalized = parseCourseUrlOrThrow(rawUrl);
  await ensureStoredCourse(services, workspaceId, rootPath, normalized.url);
  const latest = getStoredCourse(rootPath, normalized.url);
  if (!latest) {
    throw new AppError(502, 'COURSE_FETCH_FAILED', COURSE_FETCH_FAILED_MESSAGE, {
      courseUrl: normalized.url,
    });
  }
  if (requestedUnitId) {
    const unit = listCourseUnits(latest).find((candidate) => candidate.id === requestedUnitId);
    if (!unit) {
      throw new AppError(502, 'COURSE_FETCH_FAILED', COURSE_FETCH_FAILED_MESSAGE, {
        courseUrl: normalized.url,
      });
    }
    return { course: latest, unit };
  }
  const next = findNextUnfinishedLesson(latest);
  if (!next) throw courseCompleteError(latest);
  return { course: latest, unit: next };
}

export function recordCourseLessonProgress(
  rootPath: string,
  selection: CourseLessonSelection,
  lessonId: string,
  completedAt: string,
): void {
  markCourseUnitComplete(
    rootPath,
    selection.course.url,
    selection.unit.id,
    lessonId,
    completedAt,
  );
}

function formatCourseForPrompt(selection: CourseLessonSelection): string {
  const { course, unit } = selection;
  const { section } = unit;
  const totalUnits = listCourseUnits(course).length;
  const lines: string[] = [
    `Course title: ${course.title}`,
    `Course link: ${course.url}`,
  ];
  if (course.headline) lines.push(`Course summary: ${course.headline}`);
  if (course.outcomes.length > 0) {
    lines.push(`What the course covers:\n${course.outcomes.map((item) => `- ${item}`).join('\n')}`);
  }
  lines.push(`Section ${unit.sectionIndex + 1} of ${course.sections.length}: ${section.title}`);
  if (section.description) lines.push(`Section description: ${section.description}`);
  if (unit.lecture && unit.lectureIndex !== null) {
    lines.push(
      `Lesson focus: subsection ${unit.number} of ${totalUnits} (subsection ${unit.lectureIndex + 1} of ${section.lectures.length} in this section): ${unit.title}`,
    );
    if (unit.summary) lines.push(`Subsection summary: ${unit.summary}`);
    const siblings = section.lectures.map(
      (lecture, index) =>
        `${index + 1}. ${index === unit.lectureIndex ? '[FOCUS] ' : ''}${lecture.title}${lecture.summary ? `: ${lecture.summary}` : ''}`,
    );
    lines.push(
      `All subsections in this section (teach only the focused subsection; use the others as context):\n${siblings.join('\n')}`,
    );
  } else {
    lines.push(
      `Lesson focus: section ${unit.sectionIndex + 1} of ${course.sections.length} (this section has no subsections listed): ${unit.title}`,
    );
  }
  return truncate(lines.join('\n'), 12000);
}

export function formatCoursePromptBlock(selection: CourseLessonSelection): string {
  return untrustedBlock('Udemy course lesson (public outline)', formatCourseForPrompt(selection));
}

export function courseSourceNote(selection: CourseLessonSelection): string {
  const { course, unit } = selection;
  const sectionNote = `Udemy course outline · Section ${unit.sectionIndex + 1} of ${course.sections.length}: ${unit.section.title}`;
  const note =
    unit.lecture && unit.lectureIndex !== null
      ? `${sectionNote} · Subsection ${unit.lectureIndex + 1} of ${unit.section.lectures.length}: ${unit.title}`
      : sectionNote;
  return truncate(note, 500);
}
