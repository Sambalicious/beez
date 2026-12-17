import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import {
  LIMITS,
  type CreateReviewItemRequest,
  type ListFilesResponse,
  type ListReviewsResponse,
  type ReadFileResponse,
  type ReviewItem,
  type ReviewMutationResponse,
  type SaveFileResponse,
  type UpdateReviewItemRequest,
  type WorkspaceFileEntry,
  type WorkspaceFileGroup,
} from '@beez/contracts';
import { AppError, validationError } from '../errors';
import { atomicWriteFileSync } from '../fs-utils';
import { reindexWorkspace } from '../db';
import { localDateNow, nowIso, requireWorkspace, type Services } from '../context';
import { withWorkspaceLock } from '../lock';
import {
  extractRetrievalPrompt,
  nextReviewItemNumber,
  parseReview,
  serializeReview,
  type ReviewRow,
} from '../parsers/review';
import { addLocalDays } from '../dates';
import { classifyTopic } from '../parsers/topic';
import { readTextFileIfExists } from '../store';

const CORE_ORDER = ['MISSION.md', 'NOTES.md', 'RESOURCES.md', 'REVIEW.md', 'GLOSSARY.md'];

interface ValidatedPath {
  segments: string[];
  group: WorkspaceFileGroup;
}

export function validateWorkspaceRelPath(rawPath: string): ValidatedPath {
  if (
    typeof rawPath !== 'string' ||
    rawPath.length === 0 ||
    rawPath.includes('\0') ||
    rawPath.includes('\\') ||
    rawPath.startsWith('/')
  ) {
    throw new AppError(403, 'PATH_FORBIDDEN');
  }
  const segments = rawPath.split('/');
  if (segments.some((segment) => segment.length === 0 || segment === '.' || segment === '..')) {
    throw new AppError(403, 'PATH_FORBIDDEN');
  }
  if (segments.length === 1) {
    const name = segments[0] ?? '';
    if (CORE_ORDER.includes(name)) return { segments, group: 'core' };
    throw new AppError(403, 'PATH_FORBIDDEN');
  }
  if (segments[0] === 'learning-records') {
    if (segments.length !== 2) throw new AppError(403, 'PATH_FORBIDDEN');
    const name = segments[1] ?? '';
    if (name.startsWith('.') || !name.toLowerCase().endsWith('.md') || name.length <= 3) {
      throw new AppError(403, 'PATH_FORBIDDEN');
    }
    return { segments, group: 'learning_records' };
  }
  if (segments[0] === 'reference') {
    const rest = segments.slice(1);
    if (rest.some((segment) => segment.startsWith('.'))) {
      throw new AppError(403, 'PATH_FORBIDDEN');
    }
    return { segments, group: 'reference' };
  }
  throw new AppError(403, 'PATH_FORBIDDEN');
}

function isInsideRoot(realPath: string, rootReal: string): boolean {
  return realPath === rootReal || realPath.startsWith(`${rootReal}/`);
}

function resolveJailedPath(rootPath: string, validated: ValidatedPath, forWrite: boolean): string {
  const rootReal = realpathSync(rootPath);
  const absolute = join(rootPath, ...validated.segments);
  let targetExists: boolean;
  try {
    lstatSync(absolute);
    targetExists = true;
  } catch {
    targetExists = false;
  }
  if (targetExists) {
    let real: string;
    try {
      real = realpathSync(absolute);
    } catch {
      throw new AppError(403, 'PATH_FORBIDDEN');
    }
    if (!isInsideRoot(real, rootReal)) throw new AppError(403, 'PATH_FORBIDDEN');
  }
  if (forWrite) {
    let ancestor = dirname(absolute);
    for (;;) {
      if (existsSync(ancestor)) {
        let realAncestor: string;
        try {
          realAncestor = realpathSync(ancestor);
        } catch {
          throw new AppError(403, 'PATH_FORBIDDEN');
        }
        if (!isInsideRoot(realAncestor, rootReal)) throw new AppError(403, 'PATH_FORBIDDEN');
        break;
      }
      const parent = dirname(ancestor);
      if (parent === ancestor) throw new AppError(403, 'PATH_FORBIDDEN');
      ancestor = parent;
    }
  }
  return absolute;
}

function entryFor(
  rootPath: string,
  relPath: string,
  group: WorkspaceFileGroup,
): WorkspaceFileEntry | null {
  const absolute = join(rootPath, ...relPath.split('/'));
  let stat;
  try {
    stat = lstatSync(absolute);
  } catch {
    return null;
  }
  if (!stat.isFile()) return null;
  return {
    path: relPath,
    name: basename(relPath),
    group,
    sizeBytes: stat.size,
    mtimeIso: stat.mtime.toISOString(),
  };
}

function listDirEntries(
  rootPath: string,
  dirName: 'learning-records' | 'reference',
  group: WorkspaceFileGroup,
  filter: (name: string) => boolean,
): WorkspaceFileEntry[] {
  const dir = join(rootPath, dirName);
  if (!existsSync(dir)) return [];
  let names: string[];
  try {
    names = readdirSync(dir).filter((name) => !name.startsWith('.') && filter(name));
  } catch {
    return [];
  }
  const entries: WorkspaceFileEntry[] = [];
  for (const name of names) {
    const entry = entryFor(rootPath, `${dirName}/${name}`, group);
    if (entry) entries.push(entry);
  }
  return entries;
}

export function listWorkspaceFiles(services: Services, workspaceId: string): ListFilesResponse {
  const workspace = requireWorkspace(services, workspaceId);
  const rootPath = workspace.rootPath;
  const files: WorkspaceFileEntry[] = [];
  for (const coreName of CORE_ORDER) {
    const entry = entryFor(rootPath, coreName, 'core');
    if (entry) files.push(entry);
  }
  const records = listDirEntries(rootPath, 'learning-records', 'learning_records', (name) =>
    name.toLowerCase().endsWith('.md'),
  ).sort((a, b) => b.name.localeCompare(a.name));
  files.push(...records);
  const references = listDirEntries(rootPath, 'reference', 'reference', () => true).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  files.push(...references);
  return { files };
}

export function readWorkspaceFile(
  services: Services,
  workspaceId: string,
  rawPath: string,
): ReadFileResponse {
  const validated = validateWorkspaceRelPath(rawPath);
  const workspace = requireWorkspace(services, workspaceId);
  const absolute = resolveJailedPath(workspace.rootPath, validated, false);
  let stat;
  try {
    stat = statSync(absolute);
  } catch {
    throw new AppError(404, 'FILE_NOT_FOUND');
  }
  if (!stat.isFile()) throw new AppError(404, 'FILE_NOT_FOUND');
  if (stat.size > LIMITS.MAX_FILE_BYTES) throw new AppError(413, 'PAYLOAD_TOO_LARGE');
  let content: string;
  try {
    content = readFileSync(absolute, 'utf8');
  } catch {
    throw new AppError(404, 'FILE_NOT_FOUND');
  }
  return {
    path: rawPath,
    name: basename(rawPath),
    group: validated.group,
    content,
    sizeBytes: stat.size,
    mtimeIso: stat.mtime.toISOString(),
  };
}

export async function saveWorkspaceFile(
  services: Services,
  workspaceId: string,
  input: { path: string; content: string },
): Promise<SaveFileResponse> {
  if (typeof input.path !== 'string' || typeof input.content !== 'string') {
    throw validationError({
      path: typeof input.path === 'string' ? '' : 'path is required.',
      content: typeof input.content === 'string' ? '' : 'content is required.',
    });
  }
  const validated = validateWorkspaceRelPath(input.path);
  if (Buffer.byteLength(input.content, 'utf8') > LIMITS.MAX_FILE_BYTES) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE');
  }
  return withWorkspaceLock(workspaceId, () => {
    const workspace = requireWorkspace(services, workspaceId);
    const absolute = resolveJailedPath(workspace.rootPath, validated, true);
    atomicWriteFileSync(absolute, input.content);
    const now = nowIso(services);
    reindexWorkspace(services.db, workspaceId, { touch: true, nowIso: now });
    const stat = statSync(absolute);
    const parseWarnings =
      input.path === 'REVIEW.md' ? parseReview(input.content).parseWarnings : [];
    return {
      path: input.path,
      sizeBytes: stat.size,
      mtimeIso: stat.mtime.toISOString(),
      reindexed: true,
      parseWarnings,
    };
  });
}

function reviewItemFromRow(row: ReviewRow, localDate: string): ReviewItem {
  const prompt = extractRetrievalPrompt(row.correction);
  const isActive = row.stage !== 'retired';
  return {
    itemNumber: row.itemNumber,
    correction: row.correction,
    prompt,
    sourceRef: row.sourceRef,
    stage: row.stage,
    nextReview: row.nextReview,
    isDue: isActive && row.nextReview <= localDate,
    isOverdue: isActive && row.nextReview < localDate,
    misses: row.misses,
    retiredOn: row.retiredOn,
    topicTag: classifyTopic(`${prompt} ${row.correction}`),
  };
}

function reviewNotFound(itemNumber: number): AppError {
  return new AppError(
    404,
    'REVIEW_ITEM_NOT_FOUND',
    `Review item #${itemNumber} was not found in REVIEW.md.`,
    { itemNumber },
  );
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function composeReviewCorrection(prompt: string, detail: string | null | undefined): string {
  const normalizedPrompt = prompt.replace(/\s+/g, ' ').trim();
  const normalizedDetail = normalizeOptionalText(detail)?.replace(/\s+/g, ' ') ?? null;
  const ask = `Ask: "${normalizedPrompt.replace(/"/g, "'")}"`;
  return normalizedDetail ? `${normalizedDetail} (${ask})` : ask;
}

function persistReviewDoc(
  services: Services,
  workspaceId: string,
  rootPath: string,
  doc: ReturnType<typeof parseReview>,
): void {
  atomicWriteFileSync(join(rootPath, 'REVIEW.md'), serializeReview(doc));
  reindexWorkspace(services.db, workspaceId, { touch: true, nowIso: nowIso(services) });
}

export function listReviews(services: Services, workspaceId: string): ListReviewsResponse {
  const workspace = requireWorkspace(services, workspaceId);
  reindexWorkspace(services.db, workspaceId, { touch: false });
  const localDate = localDateNow(services);
  const content = readTextFileIfExists(join(workspace.rootPath, 'REVIEW.md'));
  const parsed = parseReview(content);
  const active = parsed.active
    .map((row) => reviewItemFromRow(row, localDate))
    .sort((a, b) => a.nextReview.localeCompare(b.nextReview) || a.itemNumber - b.itemNumber);
  const retired = parsed.retired
    .map((row) => reviewItemFromRow(row, localDate))
    .sort((a, b) => {
      if (a.retiredOn === b.retiredOn) return a.itemNumber - b.itemNumber;
      if (a.retiredOn === null) return 1;
      if (b.retiredOn === null) return -1;
      return b.retiredOn.localeCompare(a.retiredOn) || a.itemNumber - b.itemNumber;
    });
  return {
    localDate,
    active,
    retired,
    parseWarnings: parsed.parseWarnings,
  };
}

export async function createReviewItem(
  services: Services,
  workspaceId: string,
  input: CreateReviewItemRequest,
): Promise<ReviewMutationResponse> {
  return withWorkspaceLock(workspaceId, () => {
    const workspace = requireWorkspace(services, workspaceId);
    const localDate = localDateNow(services);
    const reviewPath = join(workspace.rootPath, 'REVIEW.md');
    const doc = parseReview(readTextFileIfExists(reviewPath));
    const row: ReviewRow = {
      itemNumber: nextReviewItemNumber(doc),
      correction: composeReviewCorrection(input.prompt, input.correction),
      sourceRef: normalizeOptionalText(input.sourceRef),
      stage: '1d',
      nextReview: addLocalDays(localDate, 1),
      misses: 0,
      retiredOn: null,
    };
    doc.active.push(row);
    persistReviewDoc(services, workspaceId, workspace.rootPath, doc);
    return { item: reviewItemFromRow(row, localDate) };
  });
}

export async function updateReviewItem(
  services: Services,
  workspaceId: string,
  itemNumber: number,
  input: UpdateReviewItemRequest,
): Promise<ReviewMutationResponse> {
  return withWorkspaceLock(workspaceId, () => {
    const workspace = requireWorkspace(services, workspaceId);
    const localDate = localDateNow(services);
    const reviewPath = join(workspace.rootPath, 'REVIEW.md');
    const doc = parseReview(readTextFileIfExists(reviewPath));
    const row =
      doc.active.find((item) => item.itemNumber === itemNumber) ??
      doc.retired.find((item) => item.itemNumber === itemNumber);
    if (!row) throw reviewNotFound(itemNumber);
    row.correction = composeReviewCorrection(input.prompt, input.correction);
    row.sourceRef = normalizeOptionalText(input.sourceRef);
    persistReviewDoc(services, workspaceId, workspace.rootPath, doc);
    return { item: reviewItemFromRow(row, localDate) };
  });
}

export async function retireReviewItem(
  services: Services,
  workspaceId: string,
  itemNumber: number,
): Promise<ReviewMutationResponse> {
  return withWorkspaceLock(workspaceId, () => {
    const workspace = requireWorkspace(services, workspaceId);
    const localDate = localDateNow(services);
    const reviewPath = join(workspace.rootPath, 'REVIEW.md');
    const doc = parseReview(readTextFileIfExists(reviewPath));
    let row = doc.active.find((item) => item.itemNumber === itemNumber);
    if (row) {
      doc.active = doc.active.filter((item) => item.itemNumber !== itemNumber);
      row.stage = 'retired';
      row.nextReview = 'retired';
      row.retiredOn = localDate;
      doc.retired = [...doc.retired.filter((item) => item.itemNumber !== itemNumber), row];
      persistReviewDoc(services, workspaceId, workspace.rootPath, doc);
      return { item: reviewItemFromRow(row, localDate) };
    }
    row = doc.retired.find((item) => item.itemNumber === itemNumber);
    if (!row) throw reviewNotFound(itemNumber);
    return { item: reviewItemFromRow(row, localDate) };
  });
}

export async function resetReviewItem(
  services: Services,
  workspaceId: string,
  itemNumber: number,
): Promise<ReviewMutationResponse> {
  return withWorkspaceLock(workspaceId, () => {
    const workspace = requireWorkspace(services, workspaceId);
    const localDate = localDateNow(services);
    const reviewPath = join(workspace.rootPath, 'REVIEW.md');
    const doc = parseReview(readTextFileIfExists(reviewPath));
    const row = doc.active.find((item) => item.itemNumber === itemNumber);
    if (!row) throw reviewNotFound(itemNumber);
    row.stage = '1d';
    row.nextReview = addLocalDays(localDate, 1);
    row.retiredOn = null;
    persistReviewDoc(services, workspaceId, workspace.rootPath, doc);
    return { item: reviewItemFromRow(row, localDate) };
  });
}
