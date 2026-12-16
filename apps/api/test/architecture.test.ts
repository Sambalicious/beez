import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');

function sourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

function importSources(file: string): string[] {
  const text = fs.readFileSync(file, 'utf8');
  return [...text.matchAll(/(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)].map(
    (match) => match[1] ?? '',
  );
}

describe('api clean architecture boundaries', () => {
  it('keeps domain modules independent of Node, HTTP, validation libs, and outer layers', () => {
    const violations: string[] = [];
    for (const file of sourceFiles(path.join(SRC_ROOT, 'domain'))) {
      for (const source of importSources(file)) {
        const allowed = source === '@beez/contracts' || (source.startsWith('./') && !source.startsWith('../'));
        if (!allowed) violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps parsers independent of storage, AI, application services, and HTTP', () => {
    const forbidden = [
      '/engine/',
      '/workspaces',
      '/server',
      '/db',
      '/store',
      '/context',
      '/fs-utils',
      '/ai/',
      'hono',
    ];
    const violations: string[] = [];
    for (const file of sourceFiles(path.join(SRC_ROOT, 'parsers'))) {
      for (const source of importSources(file)) {
        if (source === 'node:fs' || source.startsWith('node:fs/') || forbidden.some((token) => source.includes(token))) {
          violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps application services off Hono and route modules, and AI adapters off storage/services', () => {
    const violations: string[] = [];
    for (const file of sourceFiles(path.join(SRC_ROOT, 'engine'))) {
      for (const source of importSources(file)) {
        if (source === 'hono' || source.startsWith('@hono/') || source.includes('/server')) {
          violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
        }
      }
    }
    for (const file of sourceFiles(path.join(SRC_ROOT, 'ai'))) {
      for (const source of importSources(file)) {
        if (['/engine/', '/server', '/db', '/store', '/context', '/workspaces'].some((token) => source.includes(token))) {
          violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps storage and transport adapters independent of use cases and routes', () => {
    const violations: string[] = [];
    const adapterFiles = [
      path.join(SRC_ROOT, 'context.ts'),
      path.join(SRC_ROOT, 'db.ts'),
      path.join(SRC_ROOT, 'store.ts'),
      path.join(SRC_ROOT, 'fs-utils.ts'),
      path.join(SRC_ROOT, 'lock.ts'),
      path.join(SRC_ROOT, 'course-fetch.ts'),
      ...sourceFiles(path.join(SRC_ROOT, 'ai')),
    ];
    for (const file of adapterFiles) {
      if (!fs.existsSync(file)) continue;
      for (const source of importSources(file)) {
        if (
          source.includes('/engine/') ||
          source === './engine' ||
          source.includes('/server') ||
          source === './server' ||
          source.includes('/workspaces')
        ) {
          violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps the API root limited to composition, delivery, and adapters', () => {
    const rootFiles = fs
      .readdirSync(SRC_ROOT, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name)
      .sort();
    expect(rootFiles).toEqual([
      'context.ts',
      'course-fetch.ts',
      'dates.ts',
      'db.ts',
      'errors.ts',
      'fs-utils.ts',
      'index.ts',
      'lock.ts',
      'server.ts',
      'store.ts',
    ]);
  });
});
