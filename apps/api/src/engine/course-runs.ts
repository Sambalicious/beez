import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type {
  CourseRun,
  CourseRunError,
  CourseRunLesson,
  CourseRunStatus,
  CourseRunResponse,
  GetCourseRunResponse,
  ResumeCourseRunRequest,
  StartCourseRunRequest,
} from '@beez/contracts';
import { AppError, DEFAULT_ERROR_MESSAGES, diskWriteError } from '../errors';
import { atomicWriteFileSync, ensureDirSync } from '../fs-utils';
import { nowIso, requireWorkspace, type Services } from '../context';
import { withWorkspaceLock } from '../lock';
import {
  COURSE_FETCH_FAILED_MESSAGE,
  courseCompleteError,
  ensureStoredCourse,
  findNextUnfinishedLesson,
  getStoredCourse,
  listCourseUnits,
  parseCourseUrlOrThrow,
  type CourseLessonUnit,
  type StoredUdemyCourse,
} from './udemy';
import { generateLesson, isLessonGenerationInProgress } from './lessons';

type PersistedRunStatus = 'running' | 'paused' | 'completed' | 'stopped';

interface StoredCourseRun {
  id: string;
  courseUrl: string;
  courseTitle: string;
  topicFocus: string | null;
  status: PersistedRunStatus;
  currentLessonId: string | null;
  failedLessonId: string | null;
  lastError: CourseRunError | null;
  skippedLessonIds: string[];
  startedAt: string;
  updatedAt: string;
}

interface RunControl {
  stopRequested: boolean;
}

interface StoredRunFile {
  version: 1;
  run: StoredCourseRun;
}

const RUN_FILE = 'udemy-course-run.json';
const activeRuns = new WeakMap<Services, Map<string, RunControl>>();
const startingRuns = new WeakMap<Services, Set<string>>();
const PERSISTED_STATUSES: readonly PersistedRunStatus[] = ['running', 'paused', 'completed', 'stopped'];

function runFilePath(rootPath: string): string {
  return join(rootPath, '.beez', RUN_FILE);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPersistedStatus(value: unknown): value is PersistedRunStatus {
  return typeof value === 'string' && (PERSISTED_STATUSES as readonly string[]).includes(value);
}

function isStoredError(value: unknown): value is CourseRunError {
  return (
    isRecord(value) && typeof value['code'] === 'string' && typeof value['message'] === 'string'
  );
}

function fieldWithLegacy(
  record: Record<string, unknown>,
  key: string,
  legacyKey: string,
): unknown {
  return Object.hasOwn(record, key) ? record[key] : record[legacyKey];
}

function parseStoredRun(value: unknown): StoredCourseRun | null {
  if (!isRecord(value)) return null;
  if (
    typeof value['id'] !== 'string' ||
    typeof value['courseUrl'] !== 'string' ||
    typeof value['courseTitle'] !== 'string' ||
    typeof value['startedAt'] !== 'string' ||
    typeof value['updatedAt'] !== 'string'
  ) {
    return null;
  }
  if (value['topicFocus'] !== null && typeof value['topicFocus'] !== 'string') return null;
  if (!isPersistedStatus(value['status'])) return null;
  const currentLessonId = fieldWithLegacy(value, 'currentLessonId', 'currentSectionId');
  if (currentLessonId !== null && typeof currentLessonId !== 'string') return null;
  const failedLessonId = fieldWithLegacy(value, 'failedLessonId', 'failedSectionId');
  if (failedLessonId !== null && typeof failedLessonId !== 'string') return null;
  if (value['lastError'] !== null && !isStoredError(value['lastError'])) return null;
  const skippedLessonIds = fieldWithLegacy(value, 'skippedLessonIds', 'skippedSectionIds');
  if (
    !Array.isArray(skippedLessonIds) ||
    !skippedLessonIds.every((item) => typeof item === 'string')
  ) {
    return null;
  }
  return {
    id: value['id'],
    courseUrl: value['courseUrl'],
    courseTitle: value['courseTitle'],
    topicFocus: value['topicFocus'],
    status: value['status'],
    currentLessonId,
    failedLessonId,
    lastError: value['lastError'],
    skippedLessonIds: [...skippedLessonIds],
    startedAt: value['startedAt'],
    updatedAt: value['updatedAt'],
  };
}

function readStoredRun(rootPath: string): StoredCourseRun | null {
  const filePath = runFilePath(rootPath);
  if (!existsSync(filePath)) return null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!isRecord(parsed)) return null;
    return parseStoredRun(parsed['run']);
  } catch {
    return null;
  }
}

function writeStoredRun(rootPath: string, run: StoredCourseRun): void {
  const payload: StoredRunFile = { version: 1, run };
  try {
    ensureDirSync(join(rootPath, '.beez'));
    atomicWriteFileSync(runFilePath(rootPath), `${JSON.stringify(payload, null, 2)}\n`);
  } catch (cause) {
    throw diskWriteError(cause);
  }
}

function updateStoredRunLocked(
  rootPath: string,
  runId: string,
  updater: (run: StoredCourseRun) => StoredCourseRun,
): StoredCourseRun | null {
  const current = readStoredRun(rootPath);
  if (!current || current.id !== runId) return null;
  const next = updater(current);
  writeStoredRun(rootPath, next);
  return next;
}

function runControlMap(services: Services): Map<string, RunControl> {
  let map = activeRuns.get(services);
  if (!map) {
    map = new Map<string, RunControl>();
    activeRuns.set(services, map);
  }
  return map;
}

function startingSet(services: Services): Set<string> {
  let set = startingRuns.get(services);
  if (!set) {
    set = new Set<string>();
    startingRuns.set(services, set);
  }
  return set;
}

export function isCourseRunActive(services: Services, workspaceId: string): boolean {
  return (
    (activeRuns.get(services)?.has(workspaceId) ?? false) ||
    (startingRuns.get(services)?.has(workspaceId) ?? false)
  );
}

function lessonAt(unit: CourseLessonUnit): CourseRunLesson {
  return {
    id: unit.id,
    number: unit.number,
    title: unit.title,
    sectionTitle: unit.lecture ? unit.section.title : null,
  };
}

function findLesson(course: StoredUdemyCourse, lessonId: string | null): CourseLessonUnit | null {
  if (!lessonId) return null;
  return listCourseUnits(course).find((unit) => unit.id === lessonId) ?? null;
}

function buildRunResponse(
  rootPath: string,
  stored: StoredCourseRun,
  control: RunControl | undefined,
): CourseRunResponse {
  const course = getStoredCourse(rootPath, stored.courseUrl);
  let status: CourseRunStatus = stored.status;
  if (stored.status === 'running' && !control) status = 'interrupted';

  const units = course ? listCourseUnits(course) : [];
  const totalLessons = units.length;
  const completedLessons = course
    ? units.filter((unit) => Boolean(course.progress[unit.id])).length
    : 0;
  const skippedSet = new Set(stored.skippedLessonIds);
  const skippedLessons = units.filter((unit) => skippedSet.has(unit.id)).map(lessonAt);

  if (stored.status === 'completed' && course && findNextUnfinishedLesson(course, skippedSet)) {
    // The saved outline gained lessons (for example subsections after an earlier run) or a lesson
    // was deleted after this run finished. Treat it as stopped so the learner can resume.
    status = 'stopped';
  }

  let currentLesson: CourseRunLesson | null = null;
  if (status !== 'completed' && course) {
    const storedCurrent =
      findLesson(course, stored.failedLessonId) ?? findLesson(course, stored.currentLessonId);
    const next = findNextUnfinishedLesson(course, skippedSet);
    if (storedCurrent && status !== 'stopped' && status !== 'interrupted') {
      currentLesson = lessonAt(storedCurrent);
    } else if (next) {
      currentLesson = lessonAt(next);
    } else if (storedCurrent && status === 'paused') {
      currentLesson = lessonAt(storedCurrent);
    }
  }

  const run: CourseRun = {
    id: stored.id,
    courseUrl: stored.courseUrl,
    courseTitle: course?.title ?? stored.courseTitle,
    status,
    totalLessons,
    completedLessons,
    skippedLessons,
    currentLesson,
    stopRequested: status === 'running' && control?.stopRequested === true,
    lastError: status === 'paused' ? stored.lastError : null,
    startedAt: stored.startedAt,
    updatedAt: stored.updatedAt,
  };
  return { run };
}

function runError(cause: unknown): CourseRunError {
  if (cause instanceof AppError) return { code: cause.code, message: cause.message };
  return { code: 'INTERNAL_ERROR', message: DEFAULT_ERROR_MESSAGES.INTERNAL_ERROR };
}

async function markStopped(services: Services, workspaceId: string, runId: string): Promise<void> {
  const rootPath = requireWorkspace(services, workspaceId).rootPath;
  await withWorkspaceLock(workspaceId, () => {
    updateStoredRunLocked(rootPath, runId, (run) => ({
      ...run,
      status: 'stopped',
      currentLessonId: null,
      failedLessonId: null,
      lastError: null,
      updatedAt: nowIso(services),
    }));
  });
}

async function pauseRun(
  services: Services,
  workspaceId: string,
  runId: string,
  lessonId: string | null,
  error: CourseRunError,
): Promise<void> {
  const rootPath = requireWorkspace(services, workspaceId).rootPath;
  await withWorkspaceLock(workspaceId, () => {
    updateStoredRunLocked(rootPath, runId, (run) => ({
      ...run,
      status: 'paused',
      currentLessonId: lessonId ?? run.currentLessonId,
      failedLessonId: lessonId,
      lastError: error,
      updatedAt: nowIso(services),
    }));
  });
}

async function runCourseLoop(
  services: Services,
  workspaceId: string,
  control: RunControl,
  runId: string,
): Promise<void> {
  try {
    for (;;) {
      if (control.stopRequested) {
        await markStopped(services, workspaceId, runId);
        return;
      }
      const rootPath = requireWorkspace(services, workspaceId).rootPath;
      const current = readStoredRun(rootPath);
      if (!current || current.id !== runId || current.status !== 'running') return;
      const course = getStoredCourse(rootPath, current.courseUrl);
      if (!course) {
        await pauseRun(services, workspaceId, runId, null, {
          code: 'COURSE_FETCH_FAILED',
          message: COURSE_FETCH_FAILED_MESSAGE,
        });
        return;
      }
      const next = findNextUnfinishedLesson(course, new Set(current.skippedLessonIds));
      if (!next) {
        await withWorkspaceLock(workspaceId, () => {
          updateStoredRunLocked(rootPath, runId, (run) => ({
            ...run,
            status: 'completed',
            currentLessonId: null,
            failedLessonId: null,
            lastError: null,
            updatedAt: nowIso(services),
          }));
        });
        return;
      }

      const lessonId = next.id;
      await withWorkspaceLock(workspaceId, () => {
        updateStoredRunLocked(rootPath, runId, (run) => ({
          ...run,
          status: 'running',
          currentLessonId: lessonId,
          failedLessonId: null,
          lastError: null,
          updatedAt: nowIso(services),
        }));
      });

      if (control.stopRequested) {
        await markStopped(services, workspaceId, runId);
        return;
      }

      try {
        await generateLesson(
          services,
          workspaceId,
          {
            courseUrl: current.courseUrl,
            ...(current.topicFocus ? { topicFocus: current.topicFocus } : {}),
          },
          { unitId: lessonId },
        );
      } catch (cause) {
        await pauseRun(services, workspaceId, runId, lessonId, runError(cause));
        return;
      }

      if (control.stopRequested) {
        await markStopped(services, workspaceId, runId);
        return;
      }
    }
  } catch (cause) {
    try {
      await pauseRun(services, workspaceId, runId, null, runError(cause));
    } catch {
      // The workspace may have been removed while the run was active.
    }
  } finally {
    const map = activeRuns.get(services);
    if (map?.get(workspaceId) === control) map.delete(workspaceId);
  }
}

export function getCourseRun(services: Services, workspaceId: string): GetCourseRunResponse {
  const workspace = requireWorkspace(services, workspaceId);
  const stored = readStoredRun(workspace.rootPath);
  if (!stored) return { run: null };
  const control = activeRuns.get(services)?.get(workspaceId);
  return buildRunResponse(workspace.rootPath, stored, control);
}

export async function startCourseRun(
  services: Services,
  workspaceId: string,
  input: StartCourseRunRequest,
): Promise<CourseRunResponse> {
  const workspace = requireWorkspace(services, workspaceId);
  const normalized = parseCourseUrlOrThrow(input.courseUrl);
  if (isCourseRunActive(services, workspaceId)) {
    throw new AppError(
      409,
      'GENERATION_IN_PROGRESS',
      'A whole-course run is already in progress for this workspace.',
    );
  }
  if (isLessonGenerationInProgress(services, workspaceId)) {
    throw new AppError(
      409,
      'GENERATION_IN_PROGRESS',
      'Lesson generation is already in progress for this workspace.',
    );
  }

  const starting = startingSet(services);
  starting.add(workspaceId);
  let outcome: { control: RunControl; response: CourseRunResponse } | undefined;
  try {
    await ensureStoredCourse(services, workspaceId, workspace.rootPath, normalized.url);
    const focus = input.topicFocus?.trim() ? input.topicFocus.trim() : null;
    const startedAt = nowIso(services);
    const runId = randomUUID();
    const prepared = await withWorkspaceLock(workspaceId, () => {
      const rootPath = requireWorkspace(services, workspaceId).rootPath;
      const course = getStoredCourse(rootPath, normalized.url);
      if (!course) {
        throw new AppError(502, 'COURSE_FETCH_FAILED', COURSE_FETCH_FAILED_MESSAGE, {
          courseUrl: normalized.url,
        });
      }
      const next = findNextUnfinishedLesson(course);
      if (!next) throw courseCompleteError(course);
      const stored: StoredCourseRun = {
        id: runId,
        courseUrl: course.url,
        courseTitle: course.title,
        topicFocus: focus,
        status: 'running',
        currentLessonId: next.id,
        failedLessonId: null,
        lastError: null,
        skippedLessonIds: [],
        startedAt,
        updatedAt: startedAt,
      };
      writeStoredRun(rootPath, stored);
      return { rootPath, stored };
    });
    const control: RunControl = { stopRequested: false };
    runControlMap(services).set(workspaceId, control);
    outcome = {
      control,
      response: buildRunResponse(prepared.rootPath, prepared.stored, control),
    };
  } finally {
    starting.delete(workspaceId);
  }

  if (!outcome) throw new AppError(500, 'INTERNAL_ERROR');
  void runCourseLoop(services, workspaceId, outcome.control, outcome.response.run.id);
  return outcome.response;
}

export async function resumeCourseRun(
  services: Services,
  workspaceId: string,
  input: ResumeCourseRunRequest = {},
): Promise<CourseRunResponse> {
  const workspace = requireWorkspace(services, workspaceId);
  if (isCourseRunActive(services, workspaceId)) {
    throw new AppError(
      409,
      'GENERATION_IN_PROGRESS',
      'A whole-course run is already in progress for this workspace.',
    );
  }
  if (isLessonGenerationInProgress(services, workspaceId)) {
    throw new AppError(
      409,
      'GENERATION_IN_PROGRESS',
      'Lesson generation is already in progress for this workspace.',
    );
  }

  const starting = startingSet(services);
  starting.add(workspaceId);
  let outcome: { control: RunControl | null; response: CourseRunResponse } | undefined;
  try {
    const mode = input.mode ?? 'retry';
    const prepared = await withWorkspaceLock(workspaceId, () => {
      const rootPath = workspace.rootPath;
      const current = readStoredRun(rootPath);
      if (!current) throw new AppError(404, 'COURSE_RUN_NOT_FOUND');
      const course = getStoredCourse(rootPath, current.courseUrl);
      if (!course) throw new AppError(404, 'COURSE_RUN_NOT_FOUND');
      if (
        current.status === 'completed' &&
        !findNextUnfinishedLesson(course, new Set(current.skippedLessonIds))
      ) {
        throw new AppError(409, 'COURSE_RUN_NOT_RESUMABLE');
      }
      const skipped = [...current.skippedLessonIds];
      if (
        mode === 'continue' &&
        current.failedLessonId &&
        !skipped.includes(current.failedLessonId)
      ) {
        skipped.push(current.failedLessonId);
      }
      const next = findNextUnfinishedLesson(course, new Set(skipped));
      const updatedAt = nowIso(services);
      if (!next) {
        const completed: StoredCourseRun = {
          ...current,
          status: 'completed',
          currentLessonId: null,
          failedLessonId: null,
          lastError: null,
          skippedLessonIds: skipped,
          updatedAt,
        };
        writeStoredRun(rootPath, completed);
        return { rootPath, stored: completed, launch: false };
      }
      const stored: StoredCourseRun = {
        ...current,
        status: 'running',
        currentLessonId: next.id,
        failedLessonId: null,
        lastError: null,
        skippedLessonIds: skipped,
        updatedAt,
      };
      writeStoredRun(rootPath, stored);
      return { rootPath, stored, launch: true };
    });
    if (prepared.launch) {
      const control: RunControl = { stopRequested: false };
      runControlMap(services).set(workspaceId, control);
      outcome = {
        control,
        response: buildRunResponse(prepared.rootPath, prepared.stored, control),
      };
    } else {
      outcome = {
        control: null,
        response: buildRunResponse(prepared.rootPath, prepared.stored, undefined),
      };
    }
  } finally {
    starting.delete(workspaceId);
  }

  if (!outcome) throw new AppError(500, 'INTERNAL_ERROR');
  if (outcome.control) {
    void runCourseLoop(services, workspaceId, outcome.control, outcome.response.run.id);
  }
  return outcome.response;
}

export async function stopCourseRun(
  services: Services,
  workspaceId: string,
): Promise<CourseRunResponse> {
  const workspace = requireWorkspace(services, workspaceId);
  const control = activeRuns.get(services)?.get(workspaceId);
  if (control) {
    control.stopRequested = true;
    const stored = readStoredRun(workspace.rootPath);
    if (!stored) throw new AppError(404, 'COURSE_RUN_NOT_FOUND');
    return buildRunResponse(workspace.rootPath, stored, control);
  }

  return withWorkspaceLock(workspaceId, () => {
    const rootPath = requireWorkspace(services, workspaceId).rootPath;
    const stored = readStoredRun(rootPath);
    if (!stored) throw new AppError(404, 'COURSE_RUN_NOT_FOUND');
    if (stored.status !== 'running') {
      return buildRunResponse(rootPath, stored, undefined);
    }
    const stopped: StoredCourseRun = {
      ...stored,
      status: 'stopped',
      currentLessonId: null,
      failedLessonId: null,
      lastError: null,
      updatedAt: nowIso(services),
    };
    writeStoredRun(rootPath, stopped);
    return buildRunResponse(rootPath, stopped, undefined);
  });
}
