import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const E2E_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TMP = path.join(E2E_ROOT, '.tmp');
export const WORKSPACES_DIR = path.join(TMP, 'workspaces');
export const DATA_DIR = path.join(TMP, 'data');
export const AI_OFFLINE_FILE = path.join(TMP, 'ai-offline');
export const FORCE_FILE = path.join(TMP, 'force');
export const STUB_LOG_FILE = path.join(TMP, 'stub-requests.log');
export const DATES_FILE = path.join(TMP, 'dates.json');

export interface Dates {
  today: string;
  yesterday: string;
  twoDaysAgo: string;
  tomorrow: string;
  plus3: string;
  plus7: string;
  tenDaysAgo: string;
}

export function readDates(): Dates {
  return JSON.parse(fs.readFileSync(DATES_FILE, 'utf8')) as Dates;
}

export function workspaceFixturePath(name: string): string {
  return path.join(WORKSPACES_DIR, name);
}

export function managedWorkspaceDir(workspaceId: string): string {
  return path.join(DATA_DIR, 'workspaces', workspaceId);
}

export function setAiOffline(offline: boolean): void {
  fs.mkdirSync(TMP, { recursive: true });
  if (offline) fs.writeFileSync(AI_OFFLINE_FILE, 'offline\n');
  else fs.rmSync(AI_OFFLINE_FILE, { force: true });
}

export function setForce(values: Record<string, string | number> | null): void {
  fs.mkdirSync(TMP, { recursive: true });
  if (!values) {
    fs.rmSync(FORCE_FILE, { force: true });
    return;
  }
  const lines = Object.entries(values).map(([k, v]) => `${k}=${v}`);
  fs.writeFileSync(FORCE_FILE, `${lines.join('\n')}\n`);
}

export interface StubRequest {
  ts: string;
  method?: string;
  url?: string;
  task?: string;
  model?: string;
  format?: string;
  stream?: boolean;
  force?: Record<string, string>;
  systemText?: string;
  userText?: string;
  error?: string;
}

export function readStubRequests(): StubRequest[] {
  if (!fs.existsSync(STUB_LOG_FILE)) return [];
  const raw = fs.readFileSync(STUB_LOG_FILE, 'utf8');
  const out: StubRequest[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      out.push(JSON.parse(trimmed) as StubRequest);
    } catch {
      // Ignore a partially-written trailing line.
    }
  }
  return out;
}

export function countStubRequests(predicate: (req: StubRequest) => boolean = () => true): number {
  return readStubRequests().filter(predicate).length;
}

export function listFilesRecursive(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFilesRecursive(full, base));
    else out.push(path.relative(base, full));
  }
  return out.sort();
}

export interface FileFingerprint {
  path: string;
  size: number;
  mtimeMs: number;
  sha256: string;
}

export function snapshotDirectory(dir: string): FileFingerprint[] {
  return listFilesRecursive(dir).map((rel) => {
    const full = path.join(dir, rel);
    const stat = fs.lstatSync(full);
    const hash = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
    return { path: rel, size: stat.size, mtimeMs: stat.mtimeMs, sha256: hash };
  });
}

export function tryDeleteFile(file: string): void {
  fs.rmSync(file, { force: true });
}
