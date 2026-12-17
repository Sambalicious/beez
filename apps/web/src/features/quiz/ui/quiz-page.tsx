import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { CompleteQuizResponse, QuizAttempt, QuizDetail, QuizQuestionPublic, SubmitAnswerRequest } from '@beez/contracts';
import { ArrowLeft } from 'lucide-react';
import { copy, LABEL, label } from '../../../shared/copy/copy';
import { errorMessage, isApiError } from '../../../shared/errors';
import { useDelayedFlag } from '../../../shared/hooks/useDelayedFlag';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog';
import { Skeleton } from '../../../shared/ui/skeleton';
import { ErrorPanel } from '../../../shared/ui/states';
import { renderQueryState } from '../../../shared/ui/render-query-state';
import { useQuiz } from '../hooks/useQuiz';
import { useSubmitAnswer } from '../hooks/useSubmitAnswer';
import { useCompleteQuiz } from '../hooks/useCompleteQuiz';
import { quizModeLabel } from './quiz-copy';
import { QuizAnswerForm } from './quiz-answer-form';
import { QuizFeedbackPanel } from './quiz-feedback-panel';
import { QuizSummaryPanel } from './quiz-summary-panel';

export function QuizPage() {
  const { workspaceId = '', quizId = '' } = useParams();
  return <QuizSession key={`${workspaceId}:${quizId}`} workspaceId={workspaceId} quizId={quizId} />;
}

function QuizSession({ workspaceId, quizId }: { workspaceId: string; quizId: string }) {
  const quizQuery = useQuiz(workspaceId, quizId);

  return renderQueryState(quizQuery, {
    LoadingStateView: (
      <div className="mx-auto flex w-full max-w-[740px] flex-col gap-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-3 w-full" />
        <div className="card flex flex-col gap-3 p-6">
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-9 w-36" />
        </div>
      </div>
    ),
    ErrorStateView: (error) => {
      const isMissingQuiz = isApiError(error, 'QUIZ_NOT_FOUND');
      const isMissingWorkspace = isApiError(error, 'WORKSPACE_NOT_FOUND') || isApiError(error, 'WORKSPACE_DIR_MISSING');
      return (
        <div className="mx-auto flex w-full max-w-[740px] flex-col gap-4">
          <h1 tabIndex={-1} className="type-h1 m-0">
            {LABEL.quizThisLesson}
          </h1>
          <ErrorPanel
            message={errorMessage(error, 'Could not load this quiz. Try again.')}
            onRetry={
              isMissingQuiz || isMissingWorkspace
                ? undefined
                : () => {
                    void quizQuery.refetch();
                  }
            }
            action={
              isMissingQuiz || isMissingWorkspace ? (
                isMissingWorkspace ? (
                  <Button variant="secondary" render={<Link to="/" />}>
                    {copy('shell.nav.workspaces')}
                  </Button>
                ) : (
                  <Button variant="secondary" render={<Link to={`/w/${workspaceId}/today`} />}>
                    {copy('quiz.action.back')}
                  </Button>
                )
              ) : undefined
            }
          />
        </div>
      );
    },
    SuccessStateView: ({ data }) => (
      <QuizContent
        workspaceId={workspaceId}
        quizId={quizId}
        quiz={data.quiz}
        initialCompletion={data.completion}
        onRefetchQuiz={() => {
          void quizQuery.refetch();
        }}
      />
    ),
  });
}

function QuizContent({
  workspaceId,
  quizId,
  quiz,
  initialCompletion,
  onRefetchQuiz,
}: {
  workspaceId: string;
  quizId: string;
  quiz: QuizDetail;
  initialCompletion: CompleteQuizResponse | null;
  onRefetchQuiz: () => void;
}) {
  const navigate = useNavigate();
  const submitMutation = useSubmitAnswer();
  const completeMutation = useCompleteQuiz();

  const [attempts, setAttempts] = useState<Record<string, QuizAttempt>>({});
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);

  const gradingLong = useDelayedFlag(submitMutation.isPending, 400);

  const answerFor = (question: QuizQuestionPublic): QuizAttempt | null =>
    attempts[question.id] ?? question.attempt ?? null;

  const completion: CompleteQuizResponse | null = completeMutation.data ?? initialCompletion;

  if (completion) {
    return (
      <div className="mx-auto w-full max-w-[740px]">
        <QuizSummaryPanel workspaceId={workspaceId} completion={completion} />
      </div>
    );
  }

  if (quiz.status === 'completed') {
    return (
      <div className="mx-auto flex w-full max-w-[740px] flex-col gap-4">
        <p className="type-body m-0">{copy('quiz.summary.heading')}</p>
        <Button className="self-start" render={<Link to={`/w/${workspaceId}/today`} />}>
          {LABEL.backToToday}
        </Button>
      </div>
    );
  }

  const questions = quiz.questions;
  const total = questions.length;
  const answeredCount = questions.filter((question) => answerFor(question) !== null).length;
  const firstUnanswered = questions.findIndex((question) => answerFor(question) === null);
  const resolvedIndex = currentIndex ?? (firstUnanswered === -1 ? Math.max(0, total - 1) : firstUnanswered);
  const activeIndex = Math.min(Math.max(0, resolvedIndex), Math.max(0, total - 1));
  const activeQuestion = questions[activeIndex];
  const activeAttempt = activeQuestion ? answerFor(activeQuestion) : null;

  if (!activeQuestion) {
    return (
      <div className="mx-auto flex w-full max-w-[740px] flex-col gap-4">
        <ErrorPanel message="This quiz has no questions.">
          <Button variant="secondary" className="mt-3" render={<Link to={`/w/${workspaceId}/today`} />}>
            {copy('quiz.action.back')}
          </Button>
        </ErrorPanel>
      </div>
    );
  }

  const modeLabel = quizModeLabel(quiz.type, quiz.topicTag);
  const progressPercent = total > 0 ? Math.round((answeredCount / total) * 100) : 0;

  const handleSubmit = () => {
    if (activeAttempt || submitMutation.isPending) return;
    setGradeError(null);
    const trimmed = answerText.trim();
    if (activeQuestion.kind === 'mcq') {
      if (selectedOption === null) {
        setValidationError(copy('quiz.error.empty'));
        return;
      }
    } else if (!trimmed) {
      setValidationError(copy('quiz.error.empty'));
      return;
    }
    setValidationError(null);
    const body: SubmitAnswerRequest =
      activeQuestion.kind === 'mcq'
        ? { questionId: activeQuestion.id, answerText: null, selectedOptionIndex: selectedOption }
        : { questionId: activeQuestion.id, answerText: trimmed, selectedOptionIndex: null };

    submitMutation.mutate(
      { workspaceId, quizId, body },
      {
        onSuccess: (response) => {
          setAttempts((current) => ({ ...current, [activeQuestion.id]: response.attempt }));
          setCurrentIndex(activeIndex);
        },
        onError: (error) => {
          if (isApiError(error, 'QUIZ_ALREADY_COMPLETED')) {
            onRefetchQuiz();
            return;
          }
          if (isApiError(error, 'AI_UNAVAILABLE') || isApiError(error, 'AI_RESPONSE_INVALID')) {
            setGradeError(copy('quiz.error.grade'));
            return;
          }
          setGradeError(errorMessage(error, copy('quiz.error.grade')));
        },
      },
    );
  };

  const runComplete = () => {
    setCompleteError(null);
    completeMutation.mutate(
      { workspaceId, quizId },
      {
        onError: (error) => setCompleteError(errorMessage(error, 'Could not finish this quiz. Try again.')),
      },
    );
  };

  const handleNext = () => {
    const nextUnanswered = questions.findIndex(
      (question, index) => index !== activeIndex && answerFor(question) === null,
    );
    if (nextUnanswered !== -1) {
      setCurrentIndex(nextUnanswered);
      setAnswerText('');
      setSelectedOption(null);
      setValidationError(null);
      setGradeError(null);
      return;
    }
    runComplete();
  };

  const hasMoreUnanswered = questions.some(
    (question, index) => index !== activeIndex && answerFor(question) === null,
  );

  return (
    <div className="mx-auto w-full max-w-[740px]">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <Button variant="link" onClick={() => setLeaveOpen(true)}>
          <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
          {copy('quiz.action.back')}
        </Button>
        <span className="type-mono inline-flex items-center rounded-full bg-fill px-3 py-1 text-muted">
          {label('questionCounter', { n: activeIndex + 1, m: total })}
        </span>
      </div>

      <h1 tabIndex={-1} className="type-display m-0 mb-4 break-words text-[28px]">
        {modeLabel}
      </h1>

      <div
        className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-fill"
        role="progressbar"
        aria-label={label('questionCounter', { n: activeIndex + 1, m: total })}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={answeredCount}
      >
        <div
          className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-300 ease-[var(--ease-out)]"
          style={{ transform: `scaleX(${progressPercent / 100})` }}
        />
      </div>

      <section className="card flex flex-col gap-5 p-5 md:p-7" aria-labelledby="quiz-question-prompt">
        <div className="flex flex-wrap items-center gap-2">
          <span className="type-label text-muted">{label('questionHeading', { n: activeIndex + 1 })}</span>
          {activeQuestion.reviewItemNumber !== null ? (
            <span className="type-mono rounded-full bg-fill px-2.5 py-0.5 text-muted">
              #{activeQuestion.reviewItemNumber}
            </span>
          ) : null}
        </div>

        <h2 id="quiz-question-prompt" className="type-h1 m-0 break-words text-[24px]">
          {activeQuestion.prompt}
        </h2>

        {activeAttempt ? (
          <div className="flex flex-col gap-4">
            <QuizFeedbackPanel attempt={activeAttempt} />
            {completeError ? (
              <AlertPanel
                tone="danger"
                action={
                  <Button variant="secondary" onClick={runComplete} disabled={completeMutation.isPending}>
                    {LABEL.tryAgain}
                  </Button>
                }
              >
                {completeError}
              </AlertPanel>
            ) : null}
            <div>
              <Button onClick={handleNext} loading={completeMutation.isPending}>
                {completeMutation.isPending
                  ? LABEL.finishing
                  : hasMoreUnanswered
                    ? copy('quiz.action.next')
                    : LABEL.finishQuiz}
              </Button>
            </div>
          </div>
        ) : (
          <QuizAnswerForm
            question={activeQuestion}
            answerText={answerText}
            onAnswerTextChange={(value) => {
              setAnswerText(value);
              if (validationError) setValidationError(null);
            }}
            selectedOption={selectedOption}
            onSelectOption={(index) => {
              setSelectedOption(index);
              if (validationError) setValidationError(null);
            }}
            validationError={validationError}
            gradeError={gradeError}
            pending={submitMutation.isPending}
            pendingLong={gradingLong}
            onSubmit={handleSubmit}
            onRetry={handleSubmit}
          />
        )}
      </section>

      <ConfirmDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        title={LABEL.leaveQuizTitle}
        body={LABEL.skipOrRemoveNote}
        confirmLabel={LABEL.leaveQuizConfirm}
        onConfirm={() => {
          setLeaveOpen(false);
          navigate(`/w/${workspaceId}/today`);
        }}
        onCancel={() => setLeaveOpen(false)}
      />
    </div>
  );
}
