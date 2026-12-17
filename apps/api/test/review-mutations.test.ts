import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTestContext, importFixture, requestJson, workspaceDir } from './helpers';

describe('review tracker mutations', () => {
  it('creates, edits, retires, and resets review items atomically in REVIEW.md', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const root = workspaceDir(ctx, 'workspace');

      const created = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews', {
        method: 'POST',
        body: {
          prompt: 'Why do named volumes persist?',
          correction: 'Docker stores volume data outside the container layer.',
          sourceRef: 'lesson-0001',
        },
      });
      expect(created.status).toBe(201);
      expect(created.body.item).toMatchObject({
        itemNumber: 10,
        prompt: 'Why do named volumes persist?',
        correction: 'Docker stores volume data outside the container layer. (Ask: "Why do named volumes persist?")',
        sourceRef: 'lesson-0001',
        stage: '1d',
        nextReview: '2026-12-16',
        isDue: false,
        isOverdue: false,
        misses: 0,
        retiredOn: null,
      });

      const edited = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews/10', {
        method: 'PATCH',
        body: {
          prompt: 'Why do volumes outlive containers?',
          correction: 'Named volumes live in Docker storage | outside the container layer.',
          sourceRef: 'lesson-0002',
        },
      });
      expect(edited.status).toBe(200);
      expect(edited.body.item).toMatchObject({
        itemNumber: 10,
        prompt: 'Why do volumes outlive containers?',
        correction: 'Named volumes live in Docker storage | outside the container layer. (Ask: "Why do volumes outlive containers?")',
        sourceRef: 'lesson-0002',
      });
      expect(readFileSync(join(root, 'REVIEW.md'), 'utf8')).toContain('Docker storage \\| outside');

      const reset = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews/4/reset', {
        method: 'POST',
      });
      expect(reset.status).toBe(200);
      expect(reset.body.item).toMatchObject({
        itemNumber: 4,
        stage: '1d',
        nextReview: '2026-12-16',
        misses: 3,
        isDue: false,
      });

      const retired = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews/10/retire', {
        method: 'POST',
      });
      expect(retired.status).toBe(200);
      expect(retired.body.item).toMatchObject({
        itemNumber: 10,
        stage: 'retired',
        nextReview: 'retired',
        retiredOn: '2026-12-15',
      });
      const retiredAgain = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews/10/retire', {
        method: 'POST',
      });
      expect(retiredAgain.status).toBe(200);
      expect(retiredAgain.body.item.itemNumber).toBe(10);

      const list = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews');
      expect(list.status).toBe(200);
      expect(list.body.parseWarnings).toEqual([]);
      expect(list.body.active.some((item: any) => item.itemNumber === 10)).toBe(false);
      expect(list.body.retired.some((item: any) => item.itemNumber === 10)).toBe(true);
      expect(list.body.active.find((item: any) => item.itemNumber === 4)).toMatchObject({
        stage: '1d',
        nextReview: '2026-12-16',
      });
      const item2 = list.body.active.find((item: any) => item.itemNumber === 2);
      expect(item2.prompt).toBe('How do pipes work?');

      const resetRetired = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews/10/reset', {
        method: 'POST',
      });
      expect(resetRetired.status).toBe(404);
      expect(resetRetired.body.error.code).toBe('REVIEW_ITEM_NOT_FOUND');
      const missing = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews/999/reset', {
        method: 'POST',
      });
      expect(missing.status).toBe(404);
      expect(missing.status).toBe(404);
      const badId = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews/not-a-number/retire', {
        method: 'POST',
      });
      expect(badId.status).toBe(404);
      expect(badId.body.error.code).toBe('REVIEW_ITEM_NOT_FOUND');
    } finally {
      await ctx.cleanup();
    }
  });

  it('validates review item payloads', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      for (const body of [{ prompt: '   ' }, { prompt: 'Valid?', correction: 'x'.repeat(2001) }]) {
        const res = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews', {
          method: 'POST',
          body,
        });
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
      const editEmpty = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews/2', {
        method: 'PATCH',
        body: { prompt: '' },
      });
      expect(editEmpty.status).toBe(400);
    } finally {
      await ctx.cleanup();
    }
  });
});
