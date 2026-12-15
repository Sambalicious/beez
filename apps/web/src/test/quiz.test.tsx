import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { renderApp, screen, waitFor, within } from './render';
import { apiError, server } from './server';
import { completeQuiz, mcqQuestion, quizAttempt, quizDetail } from './fixtures';

const QUIZ_PATH = '/w/road-to-devops/quiz/qz_test1234';

describe('graded quiz', () => {
  it('validates empty answers, preserves the draft on 503, retries and shows the completion summary (S02_014, S02_016, S02_023, S03_001)', async () => {
    const user = userEvent.setup();
    let submitCalls = 0;
    server.use(
      http.get('*/v1/workspaces/road-to-devops/quizzes/qz_test1234', () =>
        HttpResponse.json({ quiz: quizDetail(), completion: null }),
      ),
      http.post('*/v1/workspaces/road-to-devops/quizzes/qz_test1234/answers', async ({ request }) => {
        submitCalls += 1;
        const body = (await request.json()) as { questionId: string; answerText: string; selectedOptionIndex: number | null };
        expect(body.questionId).toBe('q_1');
        if (submitCalls === 1) {
          return apiError(503, 'AI_UNAVAILABLE', 'Ollama is not running. Start Ollama and try again.');
        }
        return HttpResponse.json({
          idempotent: false,
          quizId: 'qz_test1234',
          attempt: quizAttempt({ submittedAnswer: body.answerText }),
          answeredCount: 1,
          totalCount: 1,
          allAnswered: true,
        });
      }),
      http.post('*/v1/workspaces/road-to-devops/quizzes/qz_test1234/complete', () =>
        HttpResponse.json(completeQuiz()),
      ),
    );
    renderApp(QUIZ_PATH);

    expect(await screen.findByRole('heading', { level: 1, name: 'Spaced review' })).toBeInTheDocument();
    expect(screen.getByText('Question 1 of 1')).toBeInTheDocument();
    expect(screen.queryByText(/Clean recall of all three links/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(await screen.findByText('Enter an answer before submitting.')).toBeInTheDocument();
    expect(submitCalls).toBe(0);

    const textarea = screen.getByLabelText('Your answer');
    await user.type(textarea, 't3.micro, ENA-enabled AMI, exact SSM parameter path');
    await user.click(screen.getByRole('button', { name: 'Submit answer' }));

    expect(
      await screen.findByText(
        'Grading failed because the AI provider did not respond. Your answer is kept. Try again.',
      ),
    ).toBeInTheDocument();
    expect(textarea).toHaveValue('t3.micro, ENA-enabled AMI, exact SSM parameter path');

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Nailed. Next review: 3d on 2026-12-18.')).toBeInTheDocument();
    expect(screen.getByText(/session-2026-07-18/)).toBeInTheDocument();
    expect(screen.getByText(/Review item #24/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Finish quiz' }));

    expect(await screen.findByRole('heading', { name: 'Quiz complete' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Files updated on disk: REVIEW.md, learning-records/0019-docker-compose-networking.md, NOTES.md.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Back to Today's session" })).toBeInTheDocument();
  });

  it('renders equal-weight MCQ option cards without hints and shows the missed re-explanation after grading (S02_012, S02_021)', async () => {
    const user = userEvent.setup();
    let submitted: unknown = null;
    server.use(
      http.get('*/v1/workspaces/road-to-devops/quizzes/qz_test1234', () =>
        HttpResponse.json({
          quiz: quizDetail({ type: 'daily_recall', questions: [mcqQuestion()], totalCount: 1 }),
          completion: null,
        }),
      ),
      http.post('*/v1/workspaces/road-to-devops/quizzes/qz_test1234/answers', async ({ request }) => {
        submitted = await request.json();
        return HttpResponse.json({
          idempotent: false,
          quizId: 'qz_test1234',
          attempt: quizAttempt({
            questionId: 'q_2',
            submittedAnswer: null,
            selectedOptionIndex: 1,
            verdict: 'missed',
            feedback: 'Not the cache closest to the process.',
            reExplanation: 'An in-process hash map lives inside the application process itself.',
            sourceRef: 'LR-0018',
            reviewUpdate: {
              action: 'created',
              itemNumber: 26,
              previousStage: null,
              newStage: '1d',
              nextReview: '2026-12-16',
              misses: 1,
            },
          }),
          answeredCount: 1,
          totalCount: 1,
          allAnswered: true,
        });
      }),
    );
    renderApp(QUIZ_PATH);

    expect(await screen.findByRole('heading', { level: 1, name: 'Daily recall' })).toBeInTheDocument();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(4);
    expect(screen.getByText('Redis cache in memory')).toBeInTheDocument();
    expect(screen.queryByText(/correct answer|hint/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/An in-process hash map lives inside/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Local disk filesystem/ }));
    await user.click(screen.getByRole('button', { name: 'Submit answer' }));

    await waitFor(() => {
      expect(submitted).toEqual({ questionId: 'q_2', answerText: null, selectedOptionIndex: 1 });
    });
    expect(await screen.findByText('Missed/Shaky. Reset to 1d (due 2026-12-16).')).toBeInTheDocument();
    expect(screen.getByText('An in-process hash map lives inside the application process itself.')).toBeInTheDocument();
    expect(screen.getByText(/LR-0018/)).toBeInTheDocument();
    expect(screen.getByText(/Review item #26/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Finish quiz' })).toBeInTheDocument();
  });

  it('shows the stored completion summary on reload and renders warnings without hiding the score (S03_003, S03_004)', async () => {
    server.use(
      http.get('*/v1/workspaces/road-to-devops/quizzes/qz_test1234', () =>
        HttpResponse.json({
          quiz: quizDetail({ status: 'completed', answeredCount: 1, completedAt: '2026-12-15T10:20:00.000Z' }),
          completion: completeQuiz({
            learningRecord: null,
            noLearningRecordReason: 'No new learning record written (no criterion met).',
            filesWritten: ['REVIEW.md', 'NOTES.md'],
            warnings: [
              {
                code: 'LEARNING_RECORD_WRITE_FAILED',
                message: 'Could not write learning-records/0019-docker-compose-networking.md. Quiz score was saved.',
                path: 'learning-records/0019-docker-compose-networking.md',
              },
            ],
          }),
        }),
      ),
    );
    renderApp(QUIZ_PATH);

    expect(await screen.findByRole('heading', { name: 'Quiz complete' })).toBeInTheDocument();
    expect(screen.getByText('No new learning record written (no criterion met).')).toBeInTheDocument();
    expect(screen.getByText('Files updated on disk: REVIEW.md, NOTES.md.')).toBeInTheDocument();
    const warning = screen.getByText(
      'Could not write learning-records/0019-docker-compose-networking.md. Quiz score was saved.',
    );
    expect(warning).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'Quiz complete' });
    expect(within(summary).getByText('Nailed')).toBeInTheDocument();
  });
});
