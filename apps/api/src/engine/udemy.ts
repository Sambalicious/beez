import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppError, diskWriteError, validationError } from '../errors';
import { atomicWriteFileSync, ensureDirSync } from '../fs-utils';
import { nowIso, type Services } from '../context';
import { withWorkspaceLock } from '../lock';
import {
  normalizeUdemyCourseUrl,
  parseUdemyCoursePage,
  type NormalizedUdemyCourseUrl,
  type UdemyCourseOutline,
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

export interface CourseLessonSelection {
  course: StoredUdemyCourse;
  section: UdemySection;
  sectionIndex: number;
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

function saveFetchedCourse(
  rootPath: string,
  outline: UdemyCourseOutline,
  fetchedAt: string,
): StoredUdemyCourse {
  const state = readCoursesState(rootPath);
  const previous = state.courses[outline.url];
  const sectionIds = new Set(outline.sections.map((section) => section.id));
  const progress: Record<string, UdemyCourseProgressEntry> = {};
  if (previous) {
    for (const [sectionId, entry] of Object.entries(previous.progress)) {
      if (sectionIds.has(sectionId)) progress[sectionId] = entry;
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

function markCourseSectionComplete(
  rootPath: string,
  courseUrl: string,
  sectionId: string,
  lessonId: string,
  completedAt: string,
): void {
  const state = readCoursesState(rootPath);
  const course = state.courses[courseUrl];
  if (!course) throw new Error('Udemy course state was not found.');
  const progress: Record<string, UdemyCourseProgressEntry> = {};
  for (const [key, entry] of Object.entries(course.progress)) {
    if (entry.lessonId !== lessonId) progress[key] = entry;
  }
  progress[sectionId] = { lessonId, completedAt };
  state.courses[courseUrl] = { ...course, progress, updatedAt: completedAt };
  writeCoursesState(rootPath, state);
}

export function clearCourseProgressForLesson(rootPath: string, lessonId: string): void {
  const state = readCoursesState(rootPath);
  let changed = false;
  for (const [url, course] of Object.entries(state.courses)) {
    const progress: Record<string, UdemyCourseProgressEntry> = {};
    for (const [sectionId, entry] of Object.entries(course.progress)) {
      if (entry.lessonId === lessonId) changed = true;
      else progress[sectionId] = entry;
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

export function findNextUnfinishedSection(
  course: StoredUdemyCourse,
  skippedSectionIds: ReadonlySet<string> = new Set(),
): { section: UdemySection; sectionIndex: number } | null {
  const sectionIndex = course.sections.findIndex(
    (section) => !course.progress[section.id] && !skippedSectionIds.has(section.id),
  );
  if (sectionIndex === -1) return null;
  return { section: course.sections[sectionIndex]!, sectionIndex };
}

export function courseCompleteError(course: Pick<UdemyCourseOutline, 'title' | 'url'>): AppError {
  return new AppError(
    409,
    'COURSE_COMPLETE',
    `All sections in "${course.title}" already have lessons. Clear a lesson or generate without the course link to continue another topic.`,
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
  sectionId?: string,
): Promise<CourseLessonSelection> {
  const normalized = parseCourseUrlOrThrow(rawUrl);
  await ensureStoredCourse(services, workspaceId, rootPath, normalized.url);
  const latest = getStoredCourse(rootPath, normalized.url);
  if (!latest) {
    throw new AppError(502, 'COURSE_FETCH_FAILED', COURSE_FETCH_FAILED_MESSAGE, {
      courseUrl: normalized.url,
    });
  }
  if (sectionId) {
    const sectionIndex = latest.sections.findIndex((section) => section.id === sectionId);
    if (sectionIndex === -1) {
      throw new AppError(502, 'COURSE_FETCH_FAILED', COURSE_FETCH_FAILED_MESSAGE, {
        courseUrl: normalized.url,
      });
    }
    return { course: latest, section: latest.sections[sectionIndex]!, sectionIndex };
  }
  const next = findNextUnfinishedSection(latest);
  if (!next) throw courseCompleteError(latest);
  return { course: latest, section: next.section, sectionIndex: next.sectionIndex };
}

export function recordCourseLessonProgress(
  rootPath: string,
  selection: CourseLessonSelection,
  lessonId: string,
  completedAt: string,
): void {
  markCourseSectionComplete(
    rootPath,
    selection.course.url,
    selection.section.id,
    lessonId,
    completedAt,
  );
}

function formatCourseForPrompt(selection: CourseLessonSelection): string {
  const { course, section, sectionIndex } = selection;
  const lines: string[] = [
    `Course title: ${course.title}`,
    `Course link: ${course.url}`,
  ];
  if (course.headline) lines.push(`Course summary: ${course.headline}`);
  if (course.outcomes.length > 0) {
    lines.push(`What the course covers:\n${course.outcomes.map((item) => `- ${item}`).join('\n')}`);
  }
  lines.push(`Section ${sectionIndex + 1} of ${course.sections.length}: ${section.title}`);
  if (section.description) lines.push(`Section description: ${section.description}`);
  if (section.lectures.length > 0) {
    lines.push(
      `Lectures in this section:\n${section.lectures
        .map((lecture, index) => `${index + 1}. ${lecture.title}${lecture.summary ? `: ${lecture.summary}` : ''}`)
        .join('\n')}`,
    );
  }
  return truncate(lines.join('\n'), 12000);
}

export function formatCoursePromptBlock(selection: CourseLessonSelection): string {
  return untrustedBlock('Udemy course section (public outline)', formatCourseForPrompt(selection));
}

export function courseSourceNote(selection: CourseLessonSelection): string {
  return truncate(
    `Udemy course outline · Section ${selection.sectionIndex + 1} of ${selection.course.sections.length}: ${selection.section.title}`,
    500,
  );
}
