import { describe, expect, it } from 'vitest';
import { createTestContext, importFixture, requestJson } from './helpers';

describe('offline workspace search', () => {
  it('searches lessons, review items, notes, references, and learning records without AI', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const kernel = await requestJson(ctx.app, '/v1/workspaces/workspace/search?q=kernel');
      expect(kernel.status).toBe(200);
      expect(kernel.body.query).toBe('kernel');
      expect(kernel.body.results).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            kind: 'learning_record',
            path: 'learning-records/0003-gap-record.md',
            lessonId: null,
          }),
          expect.objectContaining({
            kind: 'reference',
            path: 'reference/GLOSSARY.md',
            lessonId: null,
          }),
          expect.objectContaining({
            kind: 'core',
            path: 'REVIEW.md',
            lessonId: null,
          }),
        ]),
      );
      expect(kernel.body.results[0].snippet).toContain('<mark>');

      const alpha = await requestJson(ctx.app, '/v1/workspaces/workspace/search?q=alpha');
      expect(alpha.status).toBe(200);
      expect(alpha.body.results[0]).toMatchObject({
        kind: 'lesson',
        path: 'lessons/0001-alpha-lesson.html',
        title: 'Alpha Lesson',
        lessonId: '0001',
      });

      const scriptText = await requestJson(ctx.app, '/v1/workspaces/workspace/search?q=hacked');
      expect(scriptText.status).toBe(200);
      expect(scriptText.body.results).toEqual([]);
      const styleText = await requestJson(ctx.app, '/v1/workspaces/workspace/search?q=Georgia');
      expect(styleText.status).toBe(200);
      expect(styleText.body.results).toEqual([]);
    } finally {
      await ctx.cleanup();
    }
  });

  it('reindexes saved workspace files and treats query punctuation safely', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      const notes = '# Working Notes\n\n## Session log\n\n### 2026-12-15\n- Learned about quokka queues.\n';
      const saved = await requestJson(ctx.app, '/v1/workspaces/workspace/files/content', {
        method: 'PUT',
        body: { path: 'NOTES.md', content: notes },
      });
      expect(saved.status).toBe(200);
      const found = await requestJson(ctx.app, '/v1/workspaces/workspace/search?q=quokka');
      expect(found.status).toBe(200);
      expect(found.body.results).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'core', path: 'NOTES.md', title: 'Working Notes' }),
        ]),
      );

      const punct = await requestJson(
        ctx.app,
        `/v1/workspaces/workspace/search?q=${encodeURIComponent('quokka? "queues"! -')}`,
      );
      expect(punct.status).toBe(200);
      expect(punct.body.results.some((result: any) => result.path === 'NOTES.md')).toBe(true);

      const symbolOnly = await requestJson(
        ctx.app,
        `/v1/workspaces/workspace/search?q=${encodeURIComponent('***')}`,
      );
      expect(symbolOnly.status).toBe(200);
      expect(symbolOnly.body.results).toEqual([]);
    } finally {
      await ctx.cleanup();
    }
  });

  it('validates the query and workspace id', async () => {
    const ctx = await createTestContext();
    try {
      await importFixture(ctx);
      for (const path of [
        '/v1/workspaces/workspace/search',
        '/v1/workspaces/workspace/search?q=',
        '/v1/workspaces/workspace/search?q=%20%20',
        `/v1/workspaces/workspace/search?q=${'x'.repeat(201)}`,
      ]) {
        const res = await requestJson(ctx.app, path);
        expect(res.status, path).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
      const missing = await requestJson(ctx.app, '/v1/workspaces/missing/search?q=docker');
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe('WORKSPACE_NOT_FOUND');
    } finally {
      await ctx.cleanup();
    }
  });
});
