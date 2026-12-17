import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTestContext, importFixture, requestJson, workspaceDir } from './helpers';

describe('on-demand topic drills', () => {
  it('creates a resumed topic drill from review items and lesson material, then completes it', async () => {
    const ctx = await createTestContext({ withStub: true });
    try {
      await importFixture(ctx);
      const reviews = await requestJson(ctx.app, '/v1/workspaces/workspace/reviews');
      const topicTag = reviews.body.active[0].topicTag as string;
      expect(topicTag).toBeTruthy();

      const created = await requestJson(ctx.app, '/v1/workspaces/workspace/quizzes', {
        method: 'POST',
        body: { type: 'topic_drill', topicTag },
      });
      expect(created.status).toBe(201);
      expect(created.body.resumed).toBe(false);
      const quiz = created.body.quiz;
      expect(quiz).toMatchObject({
        type: 'topic_drill',
        topicTag,
        lessonId: null,
        sourceSessionDate: null,
        status: 'in_progress',
      });
      expect(quiz.questions).toHaveLength(3);
      const chat = ctx.stub!.requests.filter((request) => request.url === '/api/chat').at(-1);
      expect(chat?.body.messages[0].content).toContain('TASK: generateTopicDrillQuiz');
      expect(chat?.body.messages[1].content).toContain(topicTag);
      expect(chat?.body.messages[1].content).toContain('review items for this topic');

      const resumed = await requestJson(ctx.app, '/v1/workspaces/workspace/quizzes', {
        method: 'POST',
        body: { type: 'topic_drill', topicTag },
      });
      expect(resumed.status).toBe(200);
      expect(resumed.body.resumed).toBe(true);
      expect(resumed.body.quiz.id).toBe(quiz.id);

      ctx.stub!.grade = { verdict: 'nailed', feedback: 'Good.', reExplanation: null };
      for (const question of quiz.questions as Array<{ id: string; kind: string }>) {
        const answer =
          question.kind === 'mcq'
            ? { questionId: question.id, selectedOptionIndex: 2 }
            : { questionId: question.id, answerText: 'A grounded answer from memory.' };
        const submitted = await requestJson(ctx.app, `/v1/workspaces/workspace/quizzes/${quiz.id}/answers`, {
          method: 'POST',
          body: answer,
        });
        expect(submitted.status).toBe(200);
        expect(submitted.body.attempt.verdict).toBe('nailed');
      }
      const completed = await requestJson(
        ctx.app,
        `/v1/workspaces/workspace/quizzes/${quiz.id}/complete`,
        { method: 'POST', body: {} },
      );
      expect(completed.status).toBe(200);
      expect(completed.body).toMatchObject({
        quizId: quiz.id,
        type: 'topic_drill',
        score: { nailedCount: 3, missedCount: 0, skippedCount: 0, totalCount: 3 },
      });
      expect(completed.body.filesWritten).toContain('NOTES.md');
      const notes = readFileSync(join(workspaceDir(ctx, 'workspace'), 'NOTES.md'), 'utf8');
      expect(notes).toContain(`Topic drill (${topicTag}): 3/3 nailed.`);
      const fetched = await requestJson(ctx.app, `/v1/workspaces/workspace/quizzes/${quiz.id}`);
      expect(fetched.body.quiz.topicTag).toBe(topicTag);
    } finally {
      await ctx.cleanup();
    }
  });

  it('validates topic drill requests and reports when a topic has no material', async () => {
    const ctx = await createTestContext({ withStub: true });
    try {
      await importFixture(ctx);
      const missingTopic = await requestJson(ctx.app, '/v1/workspaces/workspace/quizzes', {
        method: 'POST',
        body: { type: 'topic_drill' },
      });
      expect(missingTopic.status).toBe(400);
      expect(missingTopic.body.error.code).toBe('VALIDATION_ERROR');
      const lessonWithTopic = await requestJson(ctx.app, '/v1/workspaces/workspace/quizzes', {
        method: 'POST',
        body: { type: 'topic_drill', lessonId: '0001', topicTag: 'Linux & Shell' },
      });
      expect(lessonWithTopic.status).toBe(400);
      const studyWithTopic = await requestJson(ctx.app, '/v1/workspaces/workspace/quizzes', {
        method: 'POST',
        body: { type: 'lesson_check', lessonId: '0001', topicTag: 'Linux & Shell' },
      });
      expect(studyWithTopic.status).toBe(400);
      const noMaterial = await requestJson(ctx.app, '/v1/workspaces/workspace/quizzes', {
        method: 'POST',
        body: { type: 'topic_drill', topicTag: 'Underwater Basket Weaving' },
      });
      expect(noMaterial.status).toBe(422);
      expect(noMaterial.body.error.code).toBe('NO_TOPIC_MATERIAL');
    } finally {
      await ctx.cleanup();
    }
  });
});
