import { existsSync, statSync } from 'node:fs';
import type { AiGateway } from './ai/gateway';
import type { EnvMap } from './ai/config';
import type { Db, WorkspaceRecord } from './db';
import { getWorkspaceRow } from './db';
import { formatLocalDate } from './dates';
import { AppError } from './errors';
import type { CoursePageFetcher } from './course-fetch';

export interface Services {
  dataDir: string;
  env: EnvMap;
  now: () => Date;
  db: Db;
  gateway: AiGateway;
  fetchCoursePage: CoursePageFetcher;
}

export function localDateNow(services: Services): string {
  return formatLocalDate(services.now());
}

export function nowIso(services: Services): string {
  return services.now().toISOString();
}

export function directoryExists(dirPath: string): boolean {
  try {
    return statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

export function requireWorkspace(services: Services, workspaceId: string): WorkspaceRecord {
  const row = getWorkspaceRow(services.db, workspaceId);
  if (!row) {
    throw new AppError(404, 'WORKSPACE_NOT_FOUND');
  }
  if (!existsSync(row.rootPath) || !directoryExists(row.rootPath)) {
    throw new AppError(
      404,
      'WORKSPACE_DIR_MISSING',
      `The managed folder for ${row.displayName} is missing on disk. Remove this entry or import the workspace again.`,
      { workspaceId: row.id, displayName: row.displayName },
    );
  }
  return row;
}

export function requireWorkspaceRecordOnly(services: Services, workspaceId: string): WorkspaceRecord {
  const row = getWorkspaceRow(services.db, workspaceId);
  if (!row) throw new AppError(404, 'WORKSPACE_NOT_FOUND');
  return row;
}
