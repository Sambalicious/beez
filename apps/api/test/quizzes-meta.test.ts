import { describe, expect, it } from 'vitest';
import { metaQuestionIssues, stripSessionBookkeeping } from '../src/engine/quizzes';

describe('daily recall bookkeeping filter', () => {
  it('rejects questions about quiz results', () => {
    const q = { kind: 'free_text' as const, prompt: 'What was the status of question #1 during the review session?', expectedConcepts: [], sourceRef: 's' };
    expect(metaQuestionIssues(q, 0)).toHaveLength(1);
    expect(metaQuestionIssues({ ...q, prompt: 'How does TCP handle missed packets?' }, 0)).toHaveLength(0);
  });
  it('strips score lines from session bodies', () => {
    const body = '- Daily recall of 2026-12-18: 1 of 3 nailed.\n- REVIEW (3 questions): #1 missed, #2 nailed.\n- Learned TCP handshakes.';
    expect(stripSessionBookkeeping(body)).toBe('- Learned TCP handshakes.');
  });
});
