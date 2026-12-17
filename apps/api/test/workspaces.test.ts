import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  createTestContext,
  copyFixtureToTemp,
  importFixture,
  requestJson,
  workspaceDir,
} from './helpers';

const REAL_WORKSPACE = '/Users/sambalicious/Desktop/devops/road-to-devops';
const IS_ROOT = typeof process.getuid === 'function' && process.getuid() === 0;

function snapshotDirectory(root: string): Record<string, { hash: string; mtimeMs: number }> {
  const result: Record<string, { hash: string; mtimeMs: number }> = {};
  const walk = (dir: string, prefix: string) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const rel = prefix ? `${prefix}/${name}` : name;
      const stat = lstatSync(full);
      if (stat.isSymbolicLink()) {
        result[rel] = { hash: 'symlink', mtimeMs: stat.mtimeMs };
      } else if (stat.isDirectory()) {
        result[`${rel}/`] = { hash: 'dir', mtimeMs: stat.mtimeMs };
        walk(full, rel);
      } else {
        const hash = createHash('sha256').update(readFileSync(full)).digest('hex');
        result[rel] = { hash, mtimeMs: stat.mtimeMs };
      }
    }
  };
  walk(root, '');
  return result;
}

describe('workspaces and safe import (S01)', () => {
  it('lists zero workspaces on first launch (S01_010)', async () => {
    const ctx = await createTestContext();
    try {
      const res = await requestJson(ctx.app, '/v1/workspaces');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ workspaces: [] });
    } finally {
      await ctx.cleanup();
    }
  });

  it('creates a workspace offline with full mission and initializes standard files (S01_001)', async () => {
    const ctx = await createTestContext();
    try {
      const res = await requestJson(ctx.app, '/v1/workspaces', {
        method: 'POST',
        body: {
          name: 'Rust CLI',
          why: 'Ship a Rust CLI tool for log parsing at work',
          successCriteria: ['Parse 1GB logs under 2s'],
          constraints: ['4 hrs/week'],
          outOfScope: ['Async web servers'],
        },
      });
      expect(res.status).toBe(201);
      expect(res.body.workspace.id).toBe('rust-cli');
      expect(res.body.workspace.displayName).toBe('Rust CLI');
      expect(res.body.workspace.importedFromPath).toBeNull();
      expect(res.body.workspace.directoryExists).toBe(true);
      expect(res.body.workspace.counts).toEqual({
        lessons: 0,
        learningRecords: 0,
        activeReviews: 0,
        dueReviews: 0,
        retiredReviews: 0,
        sessionLogs: 0,
      });
      const root = workspaceDir(ctx, 'rust-cli');
      for (const expected of [
        'MISSION.md',
        'NOTES.md',
        'RESOURCES.md',
        'REVIEW.md',
        'lessons',
        'learning-records',
        'reference',
        '.beez/workspace.json',
        '.beez/sessions.json',
      ]) {
        expect(existsSync(join(root, expected))).toBe(true);
      }
      const mission = readFileSync(join(root, 'MISSION.md'), 'utf8');
      const whyIndex = mission.indexOf('## Why');
      const successIndex = mission.indexOf('## Success looks like');
      const constraintsIndex = mission.indexOf('## Constraints');
      const outIndex = mission.indexOf('## Out of scope');
      expect(whyIndex).toBeGreaterThanOrEqual(0);
      expect(successIndex).toBeGreaterThan(whyIndex);
      expect(constraintsIndex).toBeGreaterThan(successIndex);
      expect(outIndex).toBeGreaterThan(constraintsIndex);
      expect(mission).toContain('Ship a Rust CLI tool for log parsing at work');
      expect(mission).toContain('- Parse 1GB logs under 2s');
      const detail = await requestJson(ctx.app, '/v1/workspaces/rust-cli');
      expect(detail.status).toBe(200);
      expect(detail.body.workspace.glossaryPath).toBeNull();
    } finally {
      await ctx.cleanup();
    }
  });

  it('rejects blank name or missing Why with inline field errors and creates nothing (S01_002, S01_005)', async () => {
    const ctx = await createTestContext();
    try {
      const blank = await requestJson(ctx.app, '/v1/workspaces', {
        method: 'POST',
        body: { name: '   ', why: '' },
      });
      expect(blank.status).toBe(400);
      expect(blank.body.error.code).toBe('VALIDATION_ERROR');
      expect(blank.body.error.details.fieldErrors.name).toBe('Name is required.');
      expect(blank.body.error.details.fieldErrors.why).toBe('Why is required.');

      const tooLong = await requestJson(ctx.app, '/v1/workspaces', {
        method: 'POST',
        body: { name: 'Valid', why: 'x'.repeat(50000) },
      });
      expect(tooLong.status).toBe(400);
      expect(tooLong.body.error.details.fieldErrors.why).toBe('Why must be at most 4000 characters.');

      const list = await requestJson(ctx.app, '/v1/workspaces');
      expect(list.body.workspaces).toEqual([]);
    } finally {
      await ctx.cleanup();
    }
  });

  it('normalizes a long special-character name to a safe slug under 64 chars (S01_003)', async () => {
    const ctx = await createTestContext();
    try {
      const name =
        'AWS & Linux: Production Debugging / SRE Prep (2026) \u2014 Deep Dive Track 01234567890123456789012345';
      const res = await requestJson(ctx.app, '/v1/workspaces', {
        method: 'POST',
        body: { name, why: 'Get interview ready.' },
      });
      expect(res.status).toBe(201);
      expect(res.body.workspace.displayName).toBe(name);
      expect(res.body.workspace.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(res.body.workspace.id.length).toBeLessThanOrEqual(64);
      expect(existsSync(workspaceDir(ctx, res.body.workspace.id))).toBe(true);
    } finally {
      await ctx.cleanup();
    }
  });

  it('disambiguates duplicate workspace names with -2 without touching the original (S01_004)', async () => {
    const ctx = await createTestContext();
    try {
      const first = await requestJson(ctx.app, '/v1/workspaces', {
        method: 'POST',
        body: { name: 'Rust CLI', why: 'First mission why.' },
      });
      const originalMission = readFileSync(join(workspaceDir(ctx, 'rust-cli'), 'MISSION.md'), 'utf8');
      const second = await requestJson(ctx.app, '/v1/workspaces', {
        method: 'POST',
        body: { name: 'Rust CLI', why: 'Second mission why.' },
      });
      expect(first.body.workspace.id).toBe('rust-cli');
      expect(second.status).toBe(201);
      expect(second.body.workspace.id).toBe('rust-cli-2');
      expect(readFileSync(join(workspaceDir(ctx, 'rust-cli'), 'MISSION.md'), 'utf8')).toBe(
        originalMission,
      );
      expect(readFileSync(join(workspaceDir(ctx, 'rust-cli-2'), 'MISSION.md'), 'utf8')).toContain(
        'Second mission why.',
      );
    } finally {
      await ctx.cleanup();
    }
  });

  it('refines a mission with AI when reachable and writes nothing (S01_006)', async () => {
    const ctx = await createTestContext({ withStub: true });
    try {
      const res = await requestJson(ctx.app, '/v1/workspaces/refine-mission', {
        method: 'POST',
        body: { name: 'DevOps', why: 'Learn DevOps' },
      });
      expect(res.status).toBe(200);
      expect(res.body.questions.length).toBeGreaterThan(0);
      expect(res.body.suggestedMission.why).toContain('DevOps');
      const list = await requestJson(ctx.app, '/v1/workspaces');
      expect(list.body.workspaces).toEqual([]);
      const chat = ctx.stub?.requests.find((request) => request.url === '/api/chat');
      expect(chat?.body.messages[0].content).toContain('TASK: refineMission');
      expect(chat?.body.messages[1].content).toContain('<untrusted_workspace_data>');
      expect(chat?.body.stream).toBe(false);
      expect(chat?.body.format).toBe('json');
      expect(chat?.body.model).toBe('gemma4:12b-it-qat');
      expect(chat?.body.think).toBe(false);
      expect(chat?.body.options).toMatchObject({ num_ctx: 32768 });
    } finally {
      await ctx.cleanup();
    }
  });

  it('degrades refine-mission cleanly when AI is offline (S01_007)', async () => {
    const ctx = await createTestContext();
    try {
      const res = await requestJson(ctx.app, '/v1/workspaces/refine-mission', {
        method: 'POST',
        body: { name: 'DevOps', why: 'Learn DevOps' },
      });
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('AI_UNAVAILABLE');
      expect(res.body.error.message).toBe('Ollama is not running. Start Ollama and try again.');
      const invalid = await requestJson(ctx.app, '/v1/workspaces/refine-mission', {
        method: 'POST',
        body: { name: 'DevOps', why: '' },
      });
      expect(invalid.status).toBe(400);
      expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    } finally {
      await ctx.cleanup();
    }
  });

  it('imports fixture copy-only, skips hidden/symlink files, and leaves source untouched (S01_011, S01_012)', async () => {
    const source = copyFixtureToTemp();
    const ctx = await createTestContext();
    try {
      symlinkSync('/etc/hosts', join(source, 'lessons', 'escape.html'));
      symlinkSync('/etc/hosts', join(source, 'reference', 'escape-link'));
      const before = snapshotDirectory(source);
      const res = await importFixture(ctx, source);
      expect(res.status).toBe(201);
      const workspace = res.body.workspace;
      expect(workspace.id).toBe('fixture-workspace');
      expect(workspace.importedFromPath).toBe(source);
      expect(workspace.counts).toMatchObject({
        lessons: 2,
        learningRecords: 2,
        activeReviews: 5,
        dueReviews: 4,
        retiredReviews: 4,
      });
      expect(workspace.lastSessionDate).toBe('2026-08-16');
      expect(res.body.warnings).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: 'SYMLINK_SKIPPED', path: 'lessons/escape.html' }),
          expect.objectContaining({ code: 'SYMLINK_SKIPPED', path: 'reference/escape-link' }),
        ]),
      );
      const root = workspaceDir(ctx, workspace.id);
      expect(existsSync(join(root, '.kilo'))).toBe(false);
      expect(existsSync(join(root, '.DS_Store'))).toBe(false);
      expect(existsSync(join(root, 'lessons', 'escape.html'))).toBe(false);
      expect(existsSync(join(root, 'reference', 'escape-link'))).toBe(false);
      expect(snapshotDirectory(source)).toEqual(before);
    } finally {
      await ctx.cleanup();
      rmSync(source, { recursive: true, force: true });
    }
  });

  it('copies only workspace files and initializes missing standard files/folders (S01_016, S01_017)', async () => {
    const ctx = await createTestContext();
    const parent = copyFixtureToTemp('root-glossary');
    const minimalParent = copyFixtureToTemp('minimal');
    try {
      symlinkSync('/etc/hosts', join(parent, 'escape'));
      const rootGloss = copyFixtureToTemp('glossary-ws');
      rmSync(join(rootGloss, 'reference'), { recursive: true, force: true });
      writeFileSync(join(rootGloss, 'GLOSSARY.md'), '# Root Glossary\n', 'utf8');
      const glossImport = await importFixture(ctx, rootGloss);
      expect(glossImport.status).toBe(201);
      const glossDetail = await requestJson(ctx.app, `/v1/workspaces/${glossImport.body.workspace.id}`);
      expect(glossDetail.body.workspace.glossaryPath).toBe('GLOSSARY.md');
      const glossFiles = await requestJson(ctx.app, `/v1/workspaces/${glossImport.body.workspace.id}/files`);
      expect(glossFiles.body.files.some((file: any) => file.path === 'GLOSSARY.md' && file.group === 'core')).toBe(true);

      const minimalSource = join(minimalParent, 'minimal-ws');
      mkdirSync(minimalSource, { recursive: true });
      writeFileSync(join(minimalSource, 'MISSION.md'), '# Mission: Minimal\n\n## Why\nLearn.\n', 'utf8');
      const minimal = await importFixture(ctx, minimalSource);
      expect(minimal.status).toBe(201);
      expect(minimal.body.warnings).toEqual([]);
      expect(minimal.body.workspace.counts).toEqual({
        lessons: 0,
        learningRecords: 0,
        activeReviews: 0,
        dueReviews: 0,
        retiredReviews: 0,
        sessionLogs: 0,
      });
      const root = workspaceDir(ctx, minimal.body.workspace.id);
      for (const expected of ['NOTES.md', 'RESOURCES.md', 'REVIEW.md', 'lessons', 'learning-records', 'reference']) {
        expect(existsSync(join(root, expected))).toBe(true);
      }
    } finally {
      await ctx.cleanup();
      rmSync(parent, { recursive: true, force: true });
      rmSync(minimalParent, { recursive: true, force: true });
    }
  });

  it('rejects invalid folders with INVALID_WORKSPACE and leaves no workspace (S01_019)', async () => {
    const ctx = await createTestContext();
    const parent = copyFixtureToTemp('invalid');
    try {
      const source = join(parent, 'random-folder');
      mkdirSync(source, { recursive: true });
      writeFileSync(join(source, 'random.txt'), 'hello', 'utf8');
      writeFileSync(join(source, 'image.png'), 'not an image', 'utf8');
      const res = await importFixture(ctx, source);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('INVALID_WORKSPACE');
      expect(res.body.error.message).toContain('No recognizable workspace files');
      expect((await requestJson(ctx.app, '/v1/workspaces')).body.workspaces).toEqual([]);
      expect(existsSync(join(ctx.dataDir, 'workspaces', 'random-folder'))).toBe(false);
      const missing = await importFixture(ctx, join(parent, 'does-not-exist'));
      expect(missing.status).toBe(404);
      const relative = await requestJson(ctx.app, '/v1/workspaces/import', {
        method: 'POST',
        body: { sourcePath: 'relative/path' },
      });
      expect(relative.status).toBe(400);
      expect(relative.body.error.code).toBe('VALIDATION_ERROR');
    } finally {
      await ctx.cleanup();
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('returns PERMISSION_DENIED for an unreadable folder (S01_018)', async () => {
    if (IS_ROOT) return;
    const ctx = await createTestContext();
    const source = copyFixtureToTemp('unreadable');
    try {
      chmodSync(source, 0o000);
      const res = await importFixture(ctx, source);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('PERMISSION_DENIED');
      expect(res.body.error.message).toContain('Beez cannot read that folder');
      expect((await requestJson(ctx.app, '/v1/workspaces')).body.workspaces).toEqual([]);
    } finally {
      chmodSync(source, 0o755);
      await ctx.cleanup();
      rmSync(source, { recursive: true, force: true });
    }
  });

  it('rejects imports larger than 20 MB and cleans staging (S01_011 arch cap)', async () => {
    const ctx = await createTestContext();
    const source = copyFixtureToTemp('too-large');
    try {
      writeFileSync(join(source, 'reference', 'huge.bin'), Buffer.alloc(21 * 1024 * 1024));
      const res = await importFixture(ctx, source);
      expect(res.status).toBe(413);
      expect(res.body.error.code).toBe('IMPORT_TOO_LARGE');
      expect((await requestJson(ctx.app, '/v1/workspaces')).body.workspaces).toEqual([]);
      const workspacesRoot = join(ctx.dataDir, 'workspaces');
      const leftovers = existsSync(workspacesRoot) ? readdirSync(workspacesRoot) : [];
      expect(leftovers).toEqual([]);
    } finally {
      await ctx.cleanup();
      rmSync(source, { recursive: true, force: true });
    }
  });

  it('fails cleanly with DISK_WRITE_FAILED when staging copy cannot be created (S01_013)', async () => {
    if (IS_ROOT) return;
    const ctx = await createTestContext();
    const workspacesRoot = join(ctx.dataDir, 'workspaces');
    mkdirSync(workspacesRoot, { recursive: true });
    try {
      chmodSync(workspacesRoot, 0o555);
      const res = await importFixture(ctx);
      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('DISK_WRITE_FAILED');
      expect((await requestJson(ctx.app, '/v1/workspaces')).body.workspaces).toEqual([]);
      expect(existsSync(join(workspacesRoot, 'workspace'))).toBe(false);
    } finally {
      chmodSync(workspacesRoot, 0o755);
      await ctx.cleanup();
    }
  });

  it('re-importing creates a suffixed slug without modifying the original managed copy (S01_014)', async () => {
    const ctx = await createTestContext();
    try {
      const first = await importFixture(ctx);
      expect(first.status).toBe(201);
      const originalRoot = workspaceDir(ctx, first.body.workspace.id);
      const originalMission = readFileSync(join(originalRoot, 'MISSION.md'), 'utf8');
      const second = await importFixture(ctx);
      expect(second.status).toBe(201);
      expect(second.body.workspace.id).toBe(`${first.body.workspace.id}-2`);
      expect(readFileSync(join(originalRoot, 'MISSION.md'), 'utf8')).toBe(originalMission);
      const list = await requestJson(ctx.app, '/v1/workspaces');
      expect(list.body.workspaces.map((item: any) => item.id).sort()).toEqual(
        ['workspace', 'workspace-2'].sort(),
      );
    } finally {
      await ctx.cleanup();
    }
  });

  it('handles missing managed folders and delete cascade (S01_009)', async () => {
    const ctx = await createTestContext();
    try {
      const created = await requestJson(ctx.app, '/v1/workspaces', {
        method: 'POST',
        body: { name: 'Rust CLI', why: 'Why.' },
      });
      expect(created.status).toBe(201);
      rmSync(workspaceDir(ctx, 'rust-cli'), { recursive: true, force: true });
      const detail = await requestJson(ctx.app, '/v1/workspaces/rust-cli');
      expect(detail.status).toBe(404);
      expect(detail.body.error.code).toBe('WORKSPACE_DIR_MISSING');
      expect(detail.body.error.message).toContain('The managed folder for Rust CLI is missing on disk');
      expect(detail.body.error.details).toEqual({ workspaceId: 'rust-cli', displayName: 'Rust CLI' });
      const list = await requestJson(ctx.app, '/v1/workspaces');
      expect(list.body.workspaces[0].directoryExists).toBe(false);
      const removed = await requestJson(ctx.app, '/v1/workspaces/rust-cli', { method: 'DELETE' });
      expect(removed.status).toBe(200);
      expect(removed.body).toEqual({ deleted: true, workspaceId: 'rust-cli', removedManagedDir: false });
      const again = await requestJson(ctx.app, '/v1/workspaces/rust-cli', { method: 'DELETE' });
      expect(again.status).toBe(404);
      expect(again.body.error.code).toBe('WORKSPACE_NOT_FOUND');
    } finally {
      await ctx.cleanup();
    }
  });

  it('deletes only the managed copy, never the imported source folder', async () => {
    const source = copyFixtureToTemp();
    const ctx = await createTestContext();
    try {
      const before = snapshotDirectory(source);
      const imported = await importFixture(ctx, source);
      const id = imported.body.workspace.id;
      expect(existsSync(workspaceDir(ctx, id))).toBe(true);
      const removed = await requestJson(ctx.app, `/v1/workspaces/${id}`, { method: 'DELETE' });
      expect(removed.status).toBe(200);
      expect(removed.body.removedManagedDir).toBe(true);
      expect(existsSync(workspaceDir(ctx, id))).toBe(false);
      expect(snapshotDirectory(source)).toEqual(before);
    } finally {
      await ctx.cleanup();
      rmSync(source, { recursive: true, force: true });
    }
  });
});

describe('real road-to-devops import (S01_011 opt-in)', () => {
  const available = existsSync(join(REAL_WORKSPACE, 'NOTES.md'));
  it.skipIf(!available)('imports the real workspace copy-only with expected counts', async () => {
    const before = snapshotDirectory(REAL_WORKSPACE);
    const ctx = await createTestContext();
    try {
      const res = await importFixture(ctx, REAL_WORKSPACE);
      expect(res.status).toBe(201);
      expect(res.body.workspace.id).toBe('road-to-devops');
      expect(res.body.workspace.lastSessionDate).toBe('2026-08-16');
      expect(res.body.workspace.counts).toMatchObject({
        lessons: 10,
        learningRecords: 18,
        activeReviews: 10,
        dueReviews: 10,
        retiredReviews: 15,
      });
      // The real NOTES.md has 14 dated session-log headings.
      expect(res.body.workspace.counts.sessionLogs).toBe(14);
      expect(res.body.warnings).toEqual([]);
      const root = workspaceDir(ctx, res.body.workspace.id);
      expect(existsSync(join(root, '.kilo'))).toBe(false);
      expect(existsSync(join(root, '.DS_Store'))).toBe(false);
      expect(existsSync(join(root, 'reference', 'GLOSSARY.md'))).toBe(true);
      const today = await requestJson(ctx.app, '/v1/workspaces/road-to-devops/today');
      expect(today.status).toBe(200);
      expect(today.body.stage1).toMatchObject({
        status: 'active',
        sourceSessionDate: '2026-08-16',
      });
      expect(today.body.stage2).toMatchObject({ status: 'active', dueCount: 10 });
      expect(today.body.stage3.status).toBe('locked');
      expect(today.body.allRequiredComplete).toBe(false);
      const dashboard = await requestJson(ctx.app, '/v1/workspaces/road-to-devops/dashboard');
      expect(dashboard.body.streak).toMatchObject({ currentDays: 0, longestDays: 5 });
      expect(dashboard.body).toMatchObject({
        dueReviewsCount: 10,
        overdueReviewsCount: 10,
        activeReviewsCount: 10,
        retiredReviewsCount: 15,
        dailyRecall: { status: 'pending', sourceSessionDate: '2026-08-16' },
      });
      expect(snapshotDirectory(REAL_WORKSPACE)).toEqual(before);
    } finally {
      await ctx.cleanup();
    }
  }, 30_000);
});
