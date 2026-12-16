import {
  chmodSync,
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { AppError, diskWriteError } from './errors';

export function ensureDirSync(dirPath: string): void {
  try {
    mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  } catch (cause) {
    throw diskWriteError(cause);
  }
  if (process.platform !== 'win32') {
    try {
      const mode = statSync(dirPath).mode & 0o777;
      // Keep an intentionally read-only directory read-only while stripping group/other bits.
      chmodSync(dirPath, (mode & 0o200) !== 0 ? 0o700 : 0o500);
    } catch {
      // best-effort for directories owned by another user or missing
    }
  }
}

export function atomicWriteFileSync(filePath: string, data: string | Buffer): void {
  const dir = dirname(filePath);
  const tempPath = join(
    dir,
    `.${basename(filePath)}.beez-tmp-${process.pid}-${randomBytes(6).toString('hex')}`,
  );
  let fd: number | null = null;
  try {
    fd = openSync(tempPath, 'w', 0o600);
    const buffer = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
    let offset = 0;
    while (offset < buffer.length) {
      offset += writeSync(fd, buffer, offset, buffer.length - offset);
    }
    fsyncSync(fd);
    closeSync(fd);
    fd = null;
    renameSync(tempPath, filePath);
  } catch (cause) {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // ignore close failure while cleaning up
      }
    }
    try {
      if (existsSync(tempPath)) unlinkSync(tempPath);
    } catch {
      // ignore cleanup failure
    }
    throw diskWriteError(cause);
  }
}

export function writeFileAtomicQuiet(filePath: string, data: string | Buffer): void {
  try {
    atomicWriteFileSync(filePath, data);
  } catch (cause) {
    if (cause instanceof AppError) throw cause;
    throw diskWriteError(cause);
  }
}

export function readFileInfo(filePath: string): { content: string; sizeBytes: number; mtimeIso: string } {
  const stat = statSync(filePath);
  const content = readFileSync(filePath, 'utf8');
  return { content, sizeBytes: stat.size, mtimeIso: stat.mtime.toISOString() };
}

export function fileMtimeIso(filePath: string): string {
  return statSync(filePath).mtime.toISOString();
}

export function pathExists(filePath: string): boolean {
  return existsSync(filePath);
}

export function randomToken(bytes = 8): string {
  return randomBytes(bytes).toString('hex');
}
