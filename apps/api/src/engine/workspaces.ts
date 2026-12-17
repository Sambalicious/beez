import {
  accessSync,
  constants as fsConstants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import {
  LIMITS,
  type CreateWorkspaceRequest,
  type CreateWorkspaceResponse,
  type DeleteWorkspaceResponse,
  type GetWorkspaceResponse,
  type ImportWorkspaceResponse,
  type ListWorkspacesResponse,
  type OperationWarning,
  type RefineMissionRequest,
  type RefineMissionResponse,
  type WorkspaceDetail,
  type WorkspaceSummary,
} from '@beez/contracts';
import { AI_TIMEOUTS } from '../ai/timeouts';
import { AppError, diskWriteError, validationError } from '../errors';
import { ensureDirSync, randomToken } from '../fs-utils';
import { renderMission } from '../parsers/mission';
import { serializeReview } from '../parsers/review';
import { slugify } from '../parsers/topic';
import {
  deleteWorkspaceRows,
  getWorkspaceCounts,
  getWorkspaceRow,
  indexWorkspaceContent,
  insertWorkspaceRow,
  listWorkspaceRows,
  reindexWorkspace,
  withTransaction,
  type WorkspaceRecord,
} from '../db';
import {
  nowIso,
  localDateNow,
  requireWorkspaceRecordOnly,
  directoryExists,
  type Services,
} from '../context';
import { workspaceRootPath, workspacesDir } from '../store';
import { refineMissionResponseSchema, untrustedBlock } from '../ai/prompts';

const INITIAL_REVIEW = serializeReview({ preamble: '# Spaced Review Tracker\n\n', active: [], retired: [], parseWarnings: [] });
const INITIAL_NOTES = '# Working Notes\n\n## Session log\n';
const INITIAL_RESOURCES = '# Resources\n\nCurated sources for this workspace.\n';

function serializeSummary(workspace: WorkspaceRecord, services: Services): WorkspaceSummary {
  const localDate = localDateNow(services);
  return {
    id: workspace.id,
    slug: workspace.slug,
    displayName: workspace.displayName,
    rootPath: workspace.rootPath,
    importedFromPath: workspace.importedFromPath,
    directoryExists: directoryExists(workspace.rootPath),
    lastSessionDate: workspace.lastSessionDate,
    counts: getWorkspaceCounts(services.db, workspace.id, localDate),
    createdAt: workspace.createdAt,
    updatedAt: workspace.updatedAt,
  };
}

function serializeDetail(workspace: WorkspaceRecord, services: Services): WorkspaceDetail {
  return { ...serializeSummary(workspace, services), glossaryPath: workspace.glossaryPath };
}

function allocateSlug(services: Services, desired: string): string {
  const base = slugify(desired, 60) || 'workspace';
  for (let suffixNumber = 1; suffixNumber < 10000; suffixNumber += 1) {
    let candidate: string;
    if (suffixNumber === 1) {
      candidate = base;
    } else {
      const suffix = `-${suffixNumber}`;
      candidate = `${base.slice(0, Math.max(1, 64 - suffix.length)).replace(/-+$/g, '')}${suffix}`;
    }
    const existsInDb = getWorkspaceRow(services.db, candidate) !== null;
    const existsOnDisk = existsSync(workspaceRootPath(services.dataDir, candidate));
    if (!existsInDb && !existsOnDisk) return candidate;
  }
  return `${base}-${Date.now()}`;
}

function workspaceJson(record: WorkspaceRecord): string {
  return `${JSON.stringify(
    {
      id: record.id,
      slug: record.slug,
      displayName: record.displayName,
      createdAt: record.createdAt,
      importedFromPath: record.importedFromPath,
      glossaryPath: record.glossaryPath,
    },
    null,
    2,
  )}\n`;
}

export function listWorkspaces(services: Services): ListWorkspacesResponse {
  const rows = listWorkspaceRows(services.db);
  for (const row of rows) {
    if (existsSync(row.rootPath)) {
      try {
        reindexWorkspace(services.db, row.id, { touch: false });
      } catch {
        // keep the last good index if a workspace file is unreadable
      }
    }
  }
  const refreshed = listWorkspaceRows(services.db);
  return {
    workspaces: refreshed.map((row) => ({
      ...serializeSummary(row, services),
      directoryExists: directoryExists(row.rootPath),
    })),
  };
}

export function createWorkspace(
  services: Services,
  input: CreateWorkspaceRequest,
): CreateWorkspaceResponse {
  const slug = allocateSlug(services, input.name);
  const created = nowIso(services);
  const rootPath = workspaceRootPath(services.dataDir, slug);
  const stagingDir = join(workspacesDir(services.dataDir), `.staging-${randomToken()}`);
  const fields = {
    why: input.why,
    successCriteria: input.successCriteria,
    constraints: input.constraints,
    outOfScope: input.outOfScope,
  };

  try {
    mkdirSync(stagingDir, { recursive: true });
    ensureDirSync(join(stagingDir, 'lessons'));
    ensureDirSync(join(stagingDir, 'learning-records'));
    ensureDirSync(join(stagingDir, 'reference'));
    ensureDirSync(join(stagingDir, '.beez'));
    writeFileSync(join(stagingDir, 'MISSION.md'), renderMission(input.name, fields), 'utf8');
    writeFileSync(join(stagingDir, 'NOTES.md'), INITIAL_NOTES, 'utf8');
    writeFileSync(join(stagingDir, 'RESOURCES.md'), INITIAL_RESOURCES, 'utf8');
    writeFileSync(join(stagingDir, 'REVIEW.md'), INITIAL_REVIEW, 'utf8');
    const record: WorkspaceRecord = {
      id: slug,
      slug,
      displayName: input.name,
      rootPath,
      importedFromPath: null,
      glossaryPath: null,
      createdAt: created,
      updatedAt: created,
      lastSessionDate: null,
    };
    writeFileSync(join(stagingDir, '.beez', 'workspace.json'), workspaceJson(record), 'utf8');
    writeFileSync(join(stagingDir, '.beez', 'sessions.json'), '[]\n', 'utf8');
    ensureDirSync(workspacesDir(services.dataDir));
    renameSync(stagingDir, rootPath);
    try {
      withTransaction(services.db, () => {
        insertWorkspaceRow(services.db, record);
        indexWorkspaceContent(services.db, record.id, rootPath);
      });
    } catch (cause) {
      try {
        rmSync(rootPath, { recursive: true, force: true });
      } catch {
        // ignore cleanup failure
      }
      throw diskWriteError(cause);
    }
    const stored = getWorkspaceRow(services.db, slug) ?? record;
    return { workspace: serializeSummary(stored, services) };
  } catch (cause) {
    try {
      rmSync(stagingDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup failure
    }
    if (cause instanceof AppError) throw cause;
    throw diskWriteError(cause);
  }
}

export function getWorkspace(services: Services, workspaceId: string): GetWorkspaceResponse {
  const row = requireWorkspaceRecordOnly(services, workspaceId);
  if (!directoryExists(row.rootPath)) {
    throw new AppError(
      404,
      'WORKSPACE_DIR_MISSING',
      `The managed folder for ${row.displayName} is missing on disk. Remove this entry or import the workspace again.`,
      { workspaceId: row.id, displayName: row.displayName },
    );
  }
  const updated = reindexWorkspace(services.db, workspaceId, { touch: false }) ?? row;
  return { workspace: serializeDetail(updated, services) };
}

export function deleteWorkspace(services: Services, workspaceId: string): DeleteWorkspaceResponse {
  const row = requireWorkspaceRecordOnly(services, workspaceId);
  let removedManagedDir = false;
  if (existsSync(row.rootPath)) {
    try {
      rmSync(row.rootPath, { recursive: true, force: true });
      removedManagedDir = true;
    } catch (cause) {
      throw diskWriteError(cause);
    }
  }
  withTransaction(services.db, () => {
    deleteWorkspaceRows(services.db, workspaceId);
  });
  return { deleted: true, workspaceId, removedManagedDir };
}

interface ScannedImport {
  files: Array<{ src: string; rel: string }>;
  warnings: OperationWarning[];
  totalBytes: number;
}

function isPermissionError(cause: unknown): boolean {
  const code = (cause as NodeJS.ErrnoException | undefined)?.code;
  return code === 'EACCES' || code === 'EPERM';
}

function permissionDenied(): AppError {
  return new AppError(403, 'PERMISSION_DENIED');
}

function scanImportSource(sourcePath: string): ScannedImport {
  try {
    accessSync(sourcePath, fsConstants.R_OK);
  } catch (cause) {
    if (isPermissionError(cause)) throw permissionDenied();
    throw new AppError(404, 'FILE_NOT_FOUND');
  }
  let sourceStat;
  try {
    sourceStat = statSync(sourcePath);
  } catch (cause) {
    if (isPermissionError(cause)) throw permissionDenied();
    throw new AppError(404, 'FILE_NOT_FOUND');
  }
  if (!sourceStat.isDirectory()) throw new AppError(404, 'FILE_NOT_FOUND');
  try {
    readdirSync(sourcePath);
  } catch (cause) {
    if (isPermissionError(cause)) throw permissionDenied();
    throw new AppError(404, 'FILE_NOT_FOUND');
  }

  const hasMarker =
    ['MISSION.md', 'REVIEW.md', 'NOTES.md'].some((name) => existsSync(join(sourcePath, name))) ||
    (existsSync(join(sourcePath, 'lessons')) && directoryExists(join(sourcePath, 'lessons'))) ||
    (existsSync(join(sourcePath, 'learning-records')) &&
      directoryExists(join(sourcePath, 'learning-records')));
  if (!hasMarker) throw new AppError(422, 'INVALID_WORKSPACE');

  const files: Array<{ src: string; rel: string }> = [];
  const warnings: OperationWarning[] = [];
  let totalBytes = 0;

  const addFile = (src: string, rel: string) => {
    let stat;
    try {
      stat = lstatSync(src);
    } catch (cause) {
      if (isPermissionError(cause)) throw permissionDenied();
      return;
    }
    if (stat.isSymbolicLink()) {
      warnings.push({
        code: 'SYMLINK_SKIPPED',
        message: `Skipped symlink ${rel} during import.`,
        path: rel,
      });
      return;
    }
    if (!stat.isFile()) return;
    totalBytes += stat.size;
    if (totalBytes > LIMITS.MAX_IMPORT_BYTES) throw new AppError(413, 'IMPORT_TOO_LARGE');
    files.push({ src, rel });
  };

  for (const rootFile of ['MISSION.md', 'NOTES.md', 'RESOURCES.md', 'REVIEW.md', 'GLOSSARY.md']) {
    const src = join(sourcePath, rootFile);
    try {
      lstatSync(src);
    } catch {
      continue;
    }
    addFile(src, rootFile);
  }

  const walkDir = (srcDir: string, relDir: string, mode: 'html' | 'md' | 'any', recursive: boolean) => {
    let names: string[];
    try {
      names = readdirSync(srcDir).sort();
    } catch (cause) {
      if (isPermissionError(cause)) throw permissionDenied();
      return;
    }
    for (const name of names) {
      if (name.startsWith('.') || name === 'node_modules') continue;
      const src = join(srcDir, name);
      const rel = `${relDir}/${name}`;
      let stat;
      try {
        stat = lstatSync(src);
      } catch (cause) {
        if (isPermissionError(cause)) throw permissionDenied();
        continue;
      }
      if (stat.isSymbolicLink()) {
        warnings.push({
          code: 'SYMLINK_SKIPPED',
          message: `Skipped symlink ${rel} during import.`,
          path: rel,
        });
        continue;
      }
      if (stat.isDirectory()) {
        if (recursive) walkDir(src, rel, mode, recursive);
        continue;
      }
      if (!stat.isFile()) continue;
      if (mode === 'html' && !name.toLowerCase().endsWith('.html')) continue;
      if (mode === 'md' && !name.toLowerCase().endsWith('.md')) continue;
      totalBytes += stat.size;
      if (totalBytes > LIMITS.MAX_IMPORT_BYTES) throw new AppError(413, 'IMPORT_TOO_LARGE');
      files.push({ src, rel });
    }
  };

  for (const [dirName, mode, recursive] of [
    ['lessons', 'html', false],
    ['learning-records', 'md', false],
    ['reference', 'any', true],
  ] as const) {
    const dirSrc = join(sourcePath, dirName);
    let stat;
    try {
      stat = lstatSync(dirSrc);
    } catch (cause) {
      if (isPermissionError(cause)) throw permissionDenied();
      continue;
    }
    if (stat.isSymbolicLink()) {
      warnings.push({
        code: 'SYMLINK_SKIPPED',
        message: `Skipped symlink ${dirName} during import.`,
        path: dirName,
      });
      continue;
    }
    if (!stat.isDirectory()) continue;
    walkDir(dirSrc, dirName, mode, recursive);
  }

  return { files, warnings, totalBytes };
}

export function importWorkspace(services: Services, rawSourcePath: string): ImportWorkspaceResponse {
  const sourcePath = resolve(rawSourcePath);
  if (!isAbsolute(rawSourcePath) || rawSourcePath.includes('\0')) {
    throw validationError({ sourcePath: 'sourcePath must be an absolute path.' });
  }
  const scanned = scanImportSource(sourcePath);
  const displayName = basename(sourcePath) || 'workspace';
  const slug = allocateSlug(services, displayName);
  const created = nowIso(services);
  const rootPath = workspaceRootPath(services.dataDir, slug);
  const stagingDir = join(workspacesDir(services.dataDir), `.staging-${randomToken()}`);

  try {
    mkdirSync(stagingDir, { recursive: true });
    for (const file of scanned.files) {
      const destination = join(stagingDir, file.rel);
      ensureDirSync(dirname(destination));
      try {
        copyFileSync(file.src, destination);
      } catch (cause) {
        if (isPermissionError(cause)) throw permissionDenied();
        throw diskWriteError(cause);
      }
    }
    for (const dirName of ['lessons', 'learning-records', 'reference', '.beez']) {
      ensureDirSync(join(stagingDir, dirName));
    }
    for (const fileName of ['NOTES.md', 'RESOURCES.md', 'REVIEW.md']) {
      const destination = join(stagingDir, fileName);
      if (!existsSync(destination)) {
        try {
          writeFileSync(destination, '', 'utf8');
        } catch (cause) {
          throw diskWriteError(cause);
        }
      }
    }
    const record: WorkspaceRecord = {
      id: slug,
      slug,
      displayName,
      rootPath,
      importedFromPath: sourcePath,
      glossaryPath: null,
      createdAt: created,
      updatedAt: created,
      lastSessionDate: null,
    };
    writeFileSync(join(stagingDir, '.beez', 'workspace.json'), workspaceJson(record), 'utf8');
    writeFileSync(join(stagingDir, '.beez', 'sessions.json'), '[]\n', 'utf8');
    ensureDirSync(workspacesDir(services.dataDir));
    renameSync(stagingDir, rootPath);
    try {
      withTransaction(services.db, () => {
        insertWorkspaceRow(services.db, record);
        indexWorkspaceContent(services.db, record.id, rootPath);
      });
    } catch (cause) {
      try {
        rmSync(rootPath, { recursive: true, force: true });
      } catch {
        // ignore cleanup failure
      }
      throw diskWriteError(cause);
    }
    const stored = getWorkspaceRow(services.db, slug) ?? record;
    return {
      workspace: serializeSummary(stored, services),
      warnings: scanned.warnings,
    };
  } catch (cause) {
    try {
      rmSync(stagingDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup failure
    }
    if (cause instanceof AppError) throw cause;
    throw diskWriteError(cause);
  }
}

export async function refineMission(
  services: Services,
  input: RefineMissionRequest,
): Promise<RefineMissionResponse> {
  const system = [
    'Challenge vague mission fields with targeted follow-up questions and propose a concrete suggested mission.',
    'Return JSON with shape: {"questions": string[], "suggestedMission": {"why": string, "successCriteria": string[], "constraints": string[], "outOfScope": string[]}}.',
    'Make the suggested mission specific and measurable while staying true to the learner input.',
  ].join('\n');
  const user = [
    'Workspace mission input from the learner:',
    untrustedBlock(
      'learner mission form',
      [
        `Name: ${input.name}`,
        `Why: ${input.why}`,
        `Success criteria: ${input.successCriteria.join('; ') || '(none)'}`,
        `Constraints: ${input.constraints.join('; ') || '(none)'}`,
        `Out of scope: ${input.outOfScope.join('; ') || '(none)'}`,
      ].join('\n'),
    ),
  ].join('\n\n');
  const result = await services.gateway.generateStructured({
    task: 'refineMission',
    system,
    user,
    schema: refineMissionResponseSchema,
    timeoutMs: AI_TIMEOUTS.refineMission,
  });
  return result;
}
