import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function importSources(file: string): string[] {
  const text = fs.readFileSync(file, 'utf8');
  return [...text.matchAll(/(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)].map(
    (match) => match[1] ?? '',
  );
}

function featureDirs(): string[] {
  const featuresRoot = path.join(SRC_ROOT, 'features');
  return fs
    .readdirSync(featuresRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(featuresRoot, entry.name));
}

describe('web clean architecture boundaries', () => {
  it('keeps feature domain modules pure of React, UI, copy, and transport imports', () => {
    const violations: string[] = [];
    for (const feature of featureDirs()) {
      for (const file of sourceFiles(path.join(feature, 'domain'))) {
        for (const source of importSources(file)) {
          if (source === '@beez/contracts') continue;
          if (!source.startsWith('.')) {
            violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
            continue;
          }
          if (!source.startsWith('./') && !source.includes('/domain/')) {
            violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps transport adapters free of React, UI, copy, and application hooks', () => {
    const violations: string[] = [];
    for (const feature of featureDirs()) {
      for (const file of sourceFiles(path.join(feature, 'api'))) {
        for (const source of importSources(file)) {
          const bad =
            source === 'react' ||
            source === 'react-dom' ||
            source.startsWith('@tanstack/') ||
            source.startsWith('@ui-sdk/') ||
            source === 'lucide-react' ||
            source.includes('/hooks/') ||
            source.includes('/ui/') ||
            source.includes('shared/ui') ||
            source.includes('shared/copy');
          if (bad) violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps shared copy and errors free of features, UI, and transport', () => {
    const violations: string[] = [];
    for (const dir of ['copy', 'errors.ts']) {
      const target = path.join(SRC_ROOT, 'shared', dir);
      const files = dir.endsWith('.ts') ? [target] : sourceFiles(target);
      for (const file of files) {
        for (const source of importSources(file)) {
          const bad =
            source.includes('features/') ||
            source.includes('shared/ui') ||
            source.includes('shared/api') ||
            source.includes('/hooks/');
          if (bad) violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps UI modules off transport adapters', () => {
    const violations: string[] = [];
    for (const feature of featureDirs()) {
      for (const file of sourceFiles(path.join(feature, 'ui'))) {
        for (const source of importSources(file)) {
          if (source.startsWith('.') && (source.includes('/api/') || source.includes('shared/api'))) {
            violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps feature hooks off UI modules, and UI off hook adapters', () => {
    const violations: string[] = [];
    for (const feature of featureDirs()) {
      for (const file of sourceFiles(path.join(feature, 'hooks'))) {
        for (const source of importSources(file)) {
          if (source.includes('/ui/') || source.includes('shared/ui') || source.startsWith('@ui-sdk/')) {
            violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps shared primitives off features and shared hooks off UI and transport', () => {
    const violations: string[] = [];
    for (const file of sourceFiles(path.join(SRC_ROOT, 'shared', 'ui'))) {
      for (const source of importSources(file)) {
        if (source.includes('features/') || source.includes('shared/api')) {
          violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
        }
      }
    }
    for (const file of sourceFiles(path.join(SRC_ROOT, 'shared', 'hooks'))) {
      for (const source of importSources(file)) {
        if (source.includes('features/') || source.includes('shared/ui') || source.includes('shared/api')) {
          violations.push(`${path.relative(SRC_ROOT, file)} -> ${source}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
