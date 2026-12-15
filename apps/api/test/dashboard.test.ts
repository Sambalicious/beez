import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createTestContext,
  importFixture,
  requestJson,
  workspaceDir,
} from './helpers';

describe('progress dashboard (S04_001 - S04_009)', () => {
  it('returns the guided empty state for a fresh workspace (S04_009)', async () => {
    const ctx = await createTestContext();
    try {
      const created = await requestJson(ctx.app, '/v1/workspaces', {
        method: 'POST',
        body: { name: 'Fresh Workspace', why: 'Begin tracking progress.' },
      });
      expect(created.status).toBe(201);
      const res = await requestJson(ctx.app, '/v1/workspaces/fresh-workspace/dashboard');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        workspaceId: 'fresh-workspace',
        localDate: '2026-12-15',
        isEmpty: true,
        streak: { currentDays: 0, longestDays: 0, lastActiveDate: null },
        dueReviewsCount: 0,
        overdueReviewsCount: 0,
        activeReviewsCount: 0,
        retiredReviewsCount: 0,
        dailyRecall: { status: 'none', sourceSessionDate: null },
        topicMastery: [],
      });
      expect(res.body.timeline).toEqual([]);
    } finally {
      await ctx.cleanup();
    }
  });

  it('computes counts, streak, dailyRecall, topicMastery, and timeline for the imported fixture (S04_004 - S04_008)', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const res = await requestJson(ctx.app, '/v1/workspaces/workspace/dashboard');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        workspaceId: 'workspace',
        localDate: '2026-12-15',
        isEmpty: false,
        streak: {
          currentDays: 0,
          longestDays: 2,
          lastActiveDate: '2026-08-16',
        },
        dueReviewsCount: 4,
        overdueReviewsCount: 4,
        activeReviewsCount: 5,
        retiredReviewsCount: 4,
        dailyRecall: { status: 'pending', sourceSessionDate: '2026-08-16' },
      });

      const mastery = res.body.topicMastery as Array<Record<string, any>>;
      expect(mastery.length).toBeGreaterThan(0);
      for (let i = 1; i < mastery.length; i += 1) {
        const previous = mastery[i - 1] as Record<string, any>;
        const current = mastery[i] as Record<string, any>;
        expect(previous.masteryPercent).toBeGreaterThanOrEqual(current.masteryPercent);
        if (previous.masteryPercent === current.masteryPercent) {
          const previousTotal =
            previous.learningRecordsCount +
            previous.lessonsCount +
            previous.retiredReviewsCount +
            previous.activeReviewsCount;
          const currentTotal =
            current.learningRecordsCount +
            current.lessonsCount +
            current.retiredReviewsCount +
            current.activeReviewsCount;
          expect(previousTotal).toBeGreaterThanOrEqual(currentTotal);
          if (previousTotal === currentTotal) {
            expect(String(previous.topic).localeCompare(String(current.topic))).toBeLessThanOrEqual(0);
          }
        }
      }
      const linux = mastery.find((item) => item.topic === 'Linux & Shell');
      expect(linux).toEqual({
        topic: 'Linux & Shell',
        masteryPercent: 27,
        learningRecordsCount: 1,
        lessonsCount: 0,
        retiredReviewsCount: 1,
        activeReviewsCount: 2,
      });
      const docker = mastery.find((item) => item.topic === 'Containers & Docker');
      expect(docker).toEqual({
        topic: 'Containers & Docker',
        masteryPercent: 10,
        learningRecordsCount: 1,
        lessonsCount: 0,
        retiredReviewsCount: 0,
        activeReviewsCount: 1,
      });
      const terraform = mastery.find((item) => item.topic === 'Terraform & IaC');
      expect(terraform).toMatchObject({
        masteryPercent: 0,
        activeReviewsCount: 1,
        retiredReviewsCount: 0,
      });
      for (const item of mastery) {
        expect(Number.isInteger(item.masteryPercent)).toBe(true);
        expect(item.masteryPercent).toBeGreaterThanOrEqual(0);
        expect(item.masteryPercent).toBeLessThanOrEqual(100);
      }

      const timeline = res.body.timeline as Array<Record<string, any>>;
      const types = new Set(timeline.map((event) => event.type));
      expect(types).toEqual(new Set(['session', 'lesson', 'learning_record', 'retired_review']));
      expect(timeline.filter((event) => event.type === 'session')).toHaveLength(3);
      expect(timeline.filter((event) => event.type === 'retired_review')).toHaveLength(4);
      expect(timeline.filter((event) => event.type === 'learning_record')).toHaveLength(2);
      expect(timeline.filter((event) => event.type === 'lesson')).toHaveLength(2);
      // Dated events descending; undated events last sorted by type/id.
      let seenUndated = false;
      let previousDate: string | null = null;
      for (const event of timeline) {
        if (event.date === null) {
          seenUndated = true;
          continue;
        }
        expect(seenUndated, 'dated event after undated event').toBe(false);
        if (previousDate !== null) {
          expect(previousDate.localeCompare(event.date)).toBeGreaterThanOrEqual(0);
        }
        previousDate = event.date;
      }
      const sessionEvent = timeline.find((event) => event.id === 'session:2026-08-16');
      expect(sessionEvent).toMatchObject({
        type: 'session',
        date: '2026-08-16',
        title: 'Session log \u2014 2026-08-16',
        targetPath: 'NOTES.md',
        lessonId: null,
      });
      expect(sessionEvent?.subtitle).toContain('Docker containers and Compose basics.');
      const retiredUndated = timeline.find((event) => event.id === 'retired_review:7');
      expect(retiredUndated).toMatchObject({ date: null, type: 'retired_review' });
    } finally {
      await ctx.cleanup();
    }
  });

  it('reports dailyRecall up_to_date after completing daily recall (S04_004)', async () => {
    const ctx = await createTestContext({ withStub: true });
    try {
      await importFixture(ctx);
      const created = await requestJson(ctx.app, '/v1/workspaces/workspace/quizzes', {
        method: 'POST',
        body: { type: 'daily_recall' },
      });
      expect(created.status).toBe(201);
      const quizId = created.body.quiz.id;
      const answered = await requestJson(
        ctx.app,
        `/v1/workspaces/workspace/quizzes/${quizId}/answers`,
        {
          method: 'POST',
          body: { questionId: 'q_1', answerText: 'Docker images.' },
        },
      );
      expect(answered.status).toBe(200);
      const completed = await requestJson(
        ctx.app,
        `/v1/workspaces/workspace/quizzes/${quizId}/complete`,
        { method: 'POST' },
      );
      expect(completed.status).toBe(200);
      const dashboard = await requestJson(ctx.app, '/v1/workspaces/workspace/dashboard');
      expect(dashboard.body.dailyRecall).toEqual({
        status: 'up_to_date',
        sourceSessionDate: '2026-08-16',
      });
      expect(dashboard.body.streak.currentDays).toBe(1);
      expect(dashboard.body.streak.longestDays).toBe(2);
      expect(dashboard.body.streak.lastActiveDate).toBe('2026-12-15');
      expect(
        dashboard.body.timeline.some(
          (event: any) => event.id === 'learning_record:0004' && event.date === '2026-12-15',
        ),
      ).toBe(true);
    } finally {
      await ctx.cleanup();
    }
  });

  it('reflects sessions.json edits on the next read (SQLite rebuildable from disk, S04_010)', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');
      const notes = readFileSync(join(root, 'NOTES.md'), 'utf8');
      const withoutRecent = notes
        .replace(/### 2026-08-16[\s\S]*?(?=### 2026-08-15)/, '')
        .replace(/### 2026-08-15[\s\S]*?(?=### 2026-08-11)/, '');
      const { writeFileSync } = await import('node:fs');
      writeFileSync(join(root, 'NOTES.md'), withoutRecent, 'utf8');
      const res = await requestJson(ctx.app, '/v1/workspaces/workspace/dashboard');
      expect(res.body.streak).toEqual({
        currentDays: 0,
        longestDays: 1,
        lastActiveDate: '2026-08-11',
      });
      expect(res.body.dailyRecall).toEqual({
        status: 'pending',
        sourceSessionDate: '2026-08-11',
      });
      expect(res.body.timeline.filter((event: any) => event.type === 'session')).toHaveLength(1);
    } finally {
      await ctx.cleanup();
    }
  });

  it('returns 404 WORKSPACE_NOT_FOUND for unknown workspaces and DIR_MISSING when folder deleted', async () => {
    const ctx = await createTestContext();
    try {
      const unknown = await requestJson(ctx.app, '/v1/workspaces/nope/dashboard');
      expect(unknown.status).toBe(404);
      expect(unknown.body.error.code).toBe('WORKSPACE_NOT_FOUND');
      await requestJson(ctx.app, '/v1/workspaces', {
        method: 'POST',
        body: { name: 'Gone Soon', why: 'Temporary.' },
      });
      const { rmSync } = await import('node:fs');
      rmSync(workspaceDir(ctx, 'gone-soon'), { recursive: true, force: true });
      const missing = await requestJson(ctx.app, '/v1/workspaces/gone-soon/dashboard');
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe('WORKSPACE_DIR_MISSING');
    } finally {
      await ctx.cleanup();
    }
  });
});
