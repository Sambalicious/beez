import { describe, expect, it } from 'vitest';
import {
  chmodSync,
  existsSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { startServer } from '../src/server';
import {
  createTestContext,
  importFixture,
  requestJson,
  workspaceDir,
} from './helpers';

const FORBIDDEN_PATHS = [
  '../etc/passwd',
  'reference/../../secret.md',
  '/etc/passwd',
  'lessons/0001-alpha-lesson.html',
  '.beez/sessions.json',
  'MISSION.md/..',
  'reference\\shell commands.md',
  'reference/bad\u0000name.md',
  'reference/../MISSION.md',
  'learning-records/notes.txt',
  'README.md',
  'reference/.hidden',
  'learning-records/.secret.md',
];

describe('workspace file browser and editor (S01_020 - S01_024, S04_010)', () => {
  it('lists files grouped core, learning_records newest-first, reference ascending', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const res = await requestJson(ctx.app, '/v1/workspaces/workspace/files');
      expect(res.status).toBe(200);
      expect(
        res.body.files.map((file: any) => [file.path, file.group]),
      ).toEqual([
        ['MISSION.md', 'core'],
        ['NOTES.md', 'core'],
        ['RESOURCES.md', 'core'],
        ['REVIEW.md', 'core'],
        ['learning-records/0003-gap-record.md', 'learning_records'],
        ['learning-records/0001-prior-knowledge.md', 'learning_records'],
        ['reference/GLOSSARY.md', 'reference'],
        ['reference/shell commands.md', 'reference'],
      ]);
      for (const file of res.body.files) {
        expect(file.name).toBe(file.path.split('/').at(-1));
        expect(typeof file.sizeBytes).toBe('number');
        expect(typeof file.mtimeIso).toBe('string');
      }
    } finally {
      await ctx.cleanup();
    }
  });

  it('reads core, learning-records, and reference files including spaces in names', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const mission = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content?path=MISSION.md');
      expect(mission.status).toBe(200);
      expect(mission.body).toMatchObject({
        path: 'MISSION.md',
        name: 'MISSION.md',
        group: 'core',
      });
      expect(mission.body.content).toContain('Learn DevOps to ship reliable systems at work.');
      expect(mission.body.sizeBytes).toBeGreaterThan(0);
      const record = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/files/content?path=learning-records%2F0003-gap-record.md',
      );
      expect(record.status).toBe(200);
      expect(record.body.group).toBe('learning_records');
      expect(record.body.content).toContain('Containers share the host kernel');
      const reference = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/files/content?path=reference%2Fshell%20commands.md',
      );
      expect(reference.status).toBe(200);
      expect(reference.body).toMatchObject({
        path: 'reference/shell commands.md',
        name: 'shell commands.md',
        group: 'reference',
      });
      expect(reference.body.content).toContain('df -h');
    } finally {
      await ctx.cleanup();
    }
  });

  it('returns VALIDATION_ERROR when path query is missing or empty', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      for (const query of ['', '?path=']) {
        const res = await requestJson(ctx.app, `/v1/workspaces/workspace/files/content${query}`);
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
        expect(res.body.error.details.fieldErrors.path).toBeDefined();
      }
    } finally {
      await ctx.cleanup();
    }
  });

  it('rejects traversal, absolute, backslash, null-byte, non-allowlisted paths with 403 PATH_FORBIDDEN (S01_023)', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      for (const badPath of FORBIDDEN_PATHS) {
        const read = await requestJson(
          ctx.app,
          `/v1/workspaces/workspace/files/content?path=${encodeURIComponent(badPath)}`,
        );
        expect(read.status, `GET ${badPath}`).toBe(403);
        expect(read.body.error.code, `GET ${badPath}`).toBe('PATH_FORBIDDEN');
        const write = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
          method: 'PUT',
          body: { path: badPath, content: 'overwritten' },
        });
        expect(write.status, `PUT ${badPath}`).toBe(403);
        expect(write.body.error.code, `PUT ${badPath}`).toBe('PATH_FORBIDDEN');
      }
      const mission = readFileSync(join(workspaceDir(ctx, 'workspace'), 'MISSION.md'), 'utf8');
      expect(mission).toContain('Learn DevOps');
    } finally {
      await ctx.cleanup();
    }
  });

  it('rejects symlinks that resolve outside the workspace for read and write (S01_023)', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      symlinkSync('/etc/hosts', join(root, 'reference', 'escape-read.md'));
      const read = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/files/content?path=reference%2Fescape-read.md',
      );
      expect(read.status).toBe(403);
      expect(read.body.error.code).toBe('PATH_FORBIDDEN');

      const write = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: { path: 'reference/escape-read.md', content: 'pwned' },
      });
      expect(write.status).toBe(403);
      expect(write.body.error.code).toBe('PATH_FORBIDDEN');

      const outsideDir = join(ctx.dataDir, 'outside');
      writeFileSync(join(ctx.dataDir, 'sentinel'), 'x', 'utf8');
      symlinkSync(ctx.dataDir, join(root, 'reference', 'escape-dir'));
      const nestedWrite = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: { path: 'reference/escape-dir/new.md', content: 'new file' },
      });
      expect(nestedWrite.status).toBe(403);
      expect(nestedWrite.body.error.code).toBe('PATH_FORBIDDEN');
      expect(existsSync(outsideDir)).toBe(false);
      expect(existsSync(join(ctx.dataDir, 'new.md'))).toBe(false);
    } finally {
      await ctx.cleanup();
    }
  });

  it('returns FILE_NOT_FOUND for a valid allowlisted path that does not exist', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const res = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/files/content?path=reference%2Fmissing.md',
      );
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('FILE_NOT_FOUND');
    } finally {
      await ctx.cleanup();
    }
  });

  it('enforces the 2 MB read and write caps with 413 PAYLOAD_TOO_LARGE (S01_024)', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      writeFileSync(join(root, 'reference', 'big.txt'), Buffer.alloc(2 * 1024 * 1024 + 1, 'a'));
      const read = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/files/content?path=reference%2Fbig.txt',
      );
      expect(read.status).toBe(413);
      expect(read.body.error.code).toBe('PAYLOAD_TOO_LARGE');

      const original = readFileSync(join(root, 'MISSION.md'), 'utf8');
      const write = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: { path: 'MISSION.md', content: 'b'.repeat(2 * 1024 * 1024 + 1) },
      });
      expect(write.status).toBe(413);
      expect(write.body.error.code).toBe('PAYLOAD_TOO_LARGE');
      expect(readFileSync(join(root, 'MISSION.md'), 'utf8')).toBe(original);

      // Exactly 2 MB is allowed.
      const exact = 'c'.repeat(2 * 1024 * 1024);
      const ok = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: { path: 'reference/exact.md', content: exact },
      });
      expect(ok.status).toBe(200);
      expect(ok.body.sizeBytes).toBe(2 * 1024 * 1024);
    } finally {
      await ctx.cleanup();
    }
  });

  it('saves files offline atomically, reindexes, and allows creating new reference/learning-record files (S01_020)', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const newMission = '# Mission: Updated Offline\n\n## Why\nShip reliable systems.\n';
      const saved = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: { path: 'MISSION.md', content: newMission },
      });
      expect(saved.status).toBe(200);
      expect(saved.body).toMatchObject({
        path: 'MISSION.md',
        reindexed: true,
        parseWarnings: [],
        sizeBytes: Buffer.byteLength(newMission, 'utf8'),
      });
      expect(readFileSync(join(root, 'MISSION.md'), 'utf8')).toBe(newMission);
      const readBack = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/files/content?path=MISSION.md',
      );
      expect(readBack.body.content).toBe(newMission);

      const newRecord = '# LR-0004: Fresh record\n\n**Date:** 2026-12-15\n**Topic:** Docker networking\n\nBody.\n';
      const created = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: { path: 'learning-records/0004-fresh-record.md', content: newRecord },
      });
      expect(created.status).toBe(200);
      expect(existsSync(join(root, 'learning-records', '0004-fresh-record.md'))).toBe(true);
      const files = await requestJson(ctx.app, '/v1/workspaces/workspace/files');
      expect(files.body.files[4].path).toBe('learning-records/0004-fresh-record.md');
      const detail = await requestJson(ctx.app, '/v1/workspaces/workspace');
      expect(detail.body.workspace.counts.learningRecords).toBe(3);

      const newRef = 'note with spaces';
      await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: { path: `reference/${newRef}.md`, content: '# Note\n' },
      });
      const refRead = await requestJson(
        ctx.app,
        `/v1/workspaces/workspace/files/content?path=${encodeURIComponent(`reference/${newRef}.md`)}`,
      );
      expect(refRead.status).toBe(200);
      expect(refRead.body.content).toBe('# Note\n');
    } finally {
      await ctx.cleanup();
    }
  });

  it('validates PUT body shape with 400 VALIDATION_ERROR', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      for (const body of [{}, { path: 'MISSION.md' }, { content: 'x' }, { path: '', content: 'x' }]) {
        const res = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
          method: 'PUT',
          body,
        });
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
      const notString = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: { path: 'MISSION.md', content: 42 },
      });
      expect(notString.status).toBe(400);
      expect(notString.body.error.code).toBe('VALIDATION_ERROR');
    } finally {
      await ctx.cleanup();
    }
  });

  it('saves malformed REVIEW.md raw and returns parseWarnings while indexing valid rows (S01_021)', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const malformed = [
        '# Spaced Review Tracker',
        '',
        '## Active items',
        '',
        '| # | Correction (what to ask) | Source LR | Stage | Next review | Misses |',
        '| --- | --- | --- | --- | --- | --- |',
        '| 2 | Valid row about Terraform state. Ask: "What is state?" | LR-0004 | 1d | 2026-12-15 | 1 |',
        '26 | broken row missing leading pipe',
        '',
        '## Retired items (nailed)',
        '',
        '| # | Correction | Retired on |',
        '| --- | --- | --- |',
        '| 1 | Old item one. | 2026-07-15 |',
      ].join('\n');
      const saved = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: { path: 'REVIEW.md', content: malformed },
      });
      expect(saved.status).toBe(200);
      expect(saved.body.reindexed).toBe(true);
      expect(saved.body.parseWarnings).toEqual([
        {
          file: 'REVIEW.md',
          line: 8,
          message: 'Line 8 in REVIEW.md could not be parsed as a table row.',
        },
      ]);
      expect(readFileSync(join(root, 'REVIEW.md'), 'utf8')).toBe(malformed);
      const reviews = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews');
      expect(reviews.body.parseWarnings).toEqual(saved.body.parseWarnings);
      expect(reviews.body.active.map((item: any) => item.itemNumber)).toEqual([2]);
      expect(reviews.body.retired.map((item: any) => item.itemNumber)).toEqual([1]);
      const dashboard = await requestJson(ctx.app, '/v1/workspaces/workspace/dashboard');
      expect(dashboard.body.dueReviewsCount).toBe(1);
      expect(dashboard.body.activeReviewsCount).toBe(1);
      expect(dashboard.body.retiredReviewsCount).toBe(1);
    } finally {
      await ctx.cleanup();
    }
  });

  it('direct NOTES and REVIEW saves immediately update Today and Dashboard (S04_010)', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const before = await requestJson(ctx.app, '/v1/workspaces/workspace/today');
      expect(before.body.stage1.status).toBe('active');
      expect(before.body.stage2.status).toBe('active');
      expect(before.body.stage2.dueCount).toBe(4);

      const notes = readFileSync(join(root, 'NOTES.md'), 'utf8');
      await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: {
          path: 'NOTES.md',
          content: notes.replace(
            '### 2026-08-16',
            '### 2026-12-15\n- Studied Terraform state today.\n\n### 2026-08-16',
          ),
        },
      });
      const review = [
        '# Spaced Review Tracker',
        '',
        '## Active items',
        '',
        '| # | Correction (what to ask) | Source LR | Stage | Next review | Misses |',
        '| --- | --- | --- | --- | --- | --- |',
        '| 2 | Linux pipes connect stdout to stdin. Ask: "How do pipes work?" | LR-0006 | 1d | 2026-12-20 | 2 |',
        '',
        '## Retired items (nailed)',
        '',
        '| # | Correction | Retired on |',
        '| --- | --- | --- |',
        '| 1 | Type 2 hypervisor runs on top of a host OS. | 2026-07-15 |',
      ].join('\n');
      await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: { path: 'REVIEW.md', content: review },
      });
      const after = await requestJson(ctx.app, '/v1/workspaces/workspace/today');
      expect(after.body.stage1.status).toBe('skipped_same_day');
      expect(after.body.stage2).toEqual({
        status: 'empty',
        dueCount: 0,
        completedTodayCount: 0,
        activeQuizId: null,
        dueItems: [],
      });
      expect(after.body.stage3.status).toBe('unlocked');
      const dashboard = await requestJson(ctx.app, '/v1/workspaces/workspace/dashboard');
      expect(dashboard.body.dueReviewsCount).toBe(0);
      expect(dashboard.body.overdueReviewsCount).toBe(0);
      expect(dashboard.body.activeReviewsCount).toBe(1);
      expect(dashboard.body.retiredReviewsCount).toBe(1);
      expect(dashboard.body.dailyRecall).toEqual({
        status: 'skipped_same_day',
        sourceSessionDate: '2026-12-15',
      });
      expect(dashboard.body.streak).toMatchObject({ currentDays: 1 });
    } finally {
      await ctx.cleanup();
    }
  });

  it('keeps dashboard snapshots consistent during concurrent REVIEW.md save and dashboard fetches (S04_011, AC08_01)', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const reviewPath = join(workspaceDir(ctx, 'workspace'), 'REVIEW.md');
      const original = readFileSync(reviewPath, 'utf8');
      const lines = original.split('\n');
      const activeIndex = lines.findIndex(
        (line) => /^\|\s*4\s*\|/.test(line) && line.includes('Terraform state'),
      );
      expect(activeIndex).toBeGreaterThanOrEqual(0);
      lines.splice(activeIndex, 1);
      const retiredHeadingIndex = lines.findIndex((line) => /^##\s+Retired items/.test(line));
      expect(retiredHeadingIndex).toBeGreaterThanOrEqual(0);
      const separatorIndex = lines.findIndex(
        (line, index) => index > retiredHeadingIndex && /^\|\s*---/.test(line),
      );
      expect(separatorIndex).toBeGreaterThan(retiredHeadingIndex);
      lines.splice(
        separatorIndex + 1,
        0,
        '| 4   | Terraform state maps config to real resources. | 2026-12-15 |',
      );
      const retired = lines.join('\n');
      expect(retired).not.toBe(original);

      const preCounts = { active: 5, due: 4, overdue: 4, retired: 4 };
      const postCounts = { active: 4, due: 3, overdue: 3, retired: 5 };
      const summary = (dashboard: any) => ({
        active: dashboard.activeReviewsCount,
        due: dashboard.dueReviewsCount,
        overdue: dashboard.overdueReviewsCount,
        retired: dashboard.retiredReviewsCount,
      });
      const assertConsistent = (dashboard: any) => {
        const counts = summary(dashboard);
        expect([preCounts, postCounts]).toContainEqual(counts);
        // Internal invariants: one active item is not yet due, all due items are overdue,
        // and active + retired equals the nine distinct rows in REVIEW.md.
        expect(counts.due + 1).toBe(counts.active);
        expect(counts.overdue).toBe(counts.due);
        expect(counts.active + counts.retired).toBe(9);
        const masteryActive = dashboard.topicMastery.reduce(
          (total: number, topic: any) => total + topic.activeReviewsCount,
          0,
        );
        const masteryRetired = dashboard.topicMastery.reduce(
          (total: number, topic: any) => total + topic.retiredReviewsCount,
          0,
        );
        expect(masteryActive).toBe(counts.active);
        expect(masteryRetired).toBe(counts.retired);
        const retiredTimeline = dashboard.timeline.filter(
          (event: any) => event.type === 'retired_review',
        );
        expect(retiredTimeline).toHaveLength(counts.retired);
      };

      const initial = await requestJson(ctx.app, '/v1/workspaces/workspace/dashboard');
      expect(initial.status).toBe(200);
      expect(summary(initial.body)).toEqual(preCounts);
      assertConsistent(initial.body);

      // Odd round count alternates content and finishes on the retired version.
      const rounds = 9;
      for (let round = 0; round < rounds; round += 1) {
        const next = round % 2 === 0 ? retired : original;
        const savePromise = requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
          method: 'PUT',
          body: { path: 'REVIEW.md', content: next },
        });
        const dashboardPromises = [
          requestJson(ctx.app, '/v1/workspaces/workspace/dashboard'),
          requestJson(ctx.app, '/v1/workspaces/workspace/dashboard'),
          requestJson(ctx.app, '/v1/workspaces/workspace/dashboard'),
        ];
        const [save, dashboards] = await Promise.all([
          savePromise,
          Promise.all(dashboardPromises),
        ] as const);
        expect(save.status).toBe(200);
        expect(save.body).toMatchObject({
          path: 'REVIEW.md',
          reindexed: true,
          parseWarnings: [],
        });
        for (const dashboard of dashboards) {
          expect(dashboard.status).toBe(200);
          assertConsistent(dashboard.body);
        }
      }

      expect(readFileSync(reviewPath, 'utf8')).toBe(retired);

      const fresh = await requestJson(ctx.app, '/v1/workspaces/workspace/dashboard');
      expect(fresh.status).toBe(200);
      expect(summary(fresh.body)).toEqual(postCounts);
      assertConsistent(fresh.body);

      const reviews = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews');
      expect(reviews.status).toBe(200);
      expect(reviews.body.parseWarnings).toEqual([]);
      expect(reviews.body.active.map((item: any) => item.itemNumber)).toEqual([2, 6, 3, 5]);
      const retiredFour = reviews.body.retired.find((item: any) => item.itemNumber === 4);
      expect(retiredFour).toMatchObject({
        itemNumber: 4,
        stage: 'retired',
        nextReview: 'retired',
        retiredOn: '2026-12-15',
      });

      const db = new DatabaseSync(join(ctx.dataDir, 'beez.sqlite'));
      try {
        const rows = db
          .prepare(
            'SELECT item_number, stage, next_review, retired_on FROM review_items WHERE workspace_id = ? ORDER BY item_number',
          )
          .all('workspace') as Array<Record<string, unknown>>;
        expect(rows.filter((row) => row.stage !== 'retired')).toHaveLength(4);
        expect(rows.filter((row) => row.stage === 'retired')).toHaveLength(5);
        expect(rows.find((row) => Number(row.item_number) === 4)).toMatchObject({
          stage: 'retired',
          next_review: 'retired',
          retired_on: '2026-12-15',
        });
      } finally {
        db.close();
      }

      const reopened = await startServer({
        dataDir: ctx.dataDir,
        env: ctx.env,
        now: ctx.clock.now,
        port: 0,
      });
      try {
        const dashboardResponse = await fetch(
          `${reopened.url}/v1/workspaces/workspace/dashboard`,
        );
        expect(dashboardResponse.status).toBe(200);
        const reopenedDashboard = (await dashboardResponse.json()) as any;
        expect(summary(reopenedDashboard)).toEqual(postCounts);
        assertConsistent(reopenedDashboard);
        const reviewsResponse = await fetch(`${reopened.url}/v1/workspaces/workspace/reviews`);
        expect(reviewsResponse.status).toBe(200);
        const reopenedReviews = (await reviewsResponse.json()) as any;
        expect(
          reopenedReviews.retired.some(
            (item: any) => item.itemNumber === 4 && item.retiredOn === '2026-12-15',
          ),
        ).toBe(true);
      } finally {
        await reopened.close();
      }
    } finally {
      await ctx.cleanup();
    }
  });

  it('returns DISK_WRITE_FAILED and leaves the file untouched when atomic write fails (S01_022)', async () => {
    if (typeof process.getuid === 'function' && process.getuid() === 0) return;
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const original = readFileSync(join(root, 'MISSION.md'), 'utf8');
      chmodSync(root, 0o555);
      let res;
      try {
        res = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
          method: 'PUT',
          body: { path: 'MISSION.md', content: '# Changed\n' },
        });
      } finally {
        chmodSync(root, 0o755);
      }
      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('DISK_WRITE_FAILED');
      expect(readFileSync(join(root, 'MISSION.md'), 'utf8')).toBe(original);
      const readBack = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/files/content?path=MISSION.md',
      );
      expect(readBack.body.content).toBe(original);
    } finally {
      await ctx.cleanup();
    }
  });

  it('serializes concurrent saves without corrupting content (S01_022)', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const a = '# Notes A\n\n- Alpha\n';
      const b = '# Notes B\n\n- Beta\n';
      const [resA, resB] = await Promise.all([
        requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
          method: 'PUT',
          body: { path: 'NOTES.md', content: a },
        }),
        requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
          method: 'PUT',
          body: { path: 'NOTES.md', content: b },
        }),
      ]);
      expect(resA.status).toBe(200);
      expect(resB.status).toBe(200);
      const finalContent = readFileSync(
        join(workspaceDir(ctx, 'workspace'), 'NOTES.md'),
        'utf8',
      );
      expect([a, b]).toContain(finalContent);
      const readBack = await requestJson(
        ctx.app,
        '/v1/workspaces/workspace/files/content?path=NOTES.md',
      );
      expect(readBack.body.content).toBe(finalContent);
    } finally {
      await ctx.cleanup();
    }
  });

  it('returns review tracker lists with ordering, prompts, due flags, and topic tags', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const res = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews');
      expect(res.status).toBe(200);
      expect(res.body.localDate).toBe('2026-12-15');
      expect(res.body.parseWarnings).toEqual([]);
      expect(res.body.active.map((item: any) => item.itemNumber)).toEqual([2, 6, 3, 4, 5]);
      expect(res.body.retired.map((item: any) => item.itemNumber)).toEqual([8, 1, 9, 7]);
      const item2 = res.body.active[0];
      expect(item2).toMatchObject({
        itemNumber: 2,
        prompt: 'How do pipes work?',
        sourceRef: 'LR-0006',
        stage: '1d',
        nextReview: '2026-08-17',
        isDue: true,
        isOverdue: true,
        misses: 2,
        retiredOn: null,
        topicTag: 'Linux & Shell',
      });
      expect(item2.correction).toContain('SECRET_CORRECTION_ONE');
      const future = res.body.active.find((item: any) => item.itemNumber === 5);
      expect(future).toMatchObject({
        isDue: false,
        isOverdue: false,
        stage: '3d',
        nextReview: '2026-12-20',
      });
      const retired8 = res.body.retired[0];
      expect(retired8).toMatchObject({
        itemNumber: 8,
        prompt: 'SSH port 22?',
        stage: 'retired',
        nextReview: 'retired',
        isDue: false,
        isOverdue: false,
        retiredOn: '2026-07-20',
        sourceRef: 'LR-0011',
      });
      const inlineDone = res.body.retired.at(-1);
      expect(inlineDone).toMatchObject({ itemNumber: 7, retiredOn: null });
    } finally {
      await ctx.cleanup();
    }
  });
});
