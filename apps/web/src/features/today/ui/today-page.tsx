import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { CreateQuizRequest, DueReviewPreview, TodaySessionResponse } from '@beez/contracts';
import {
  CalendarDays,
  CheckCircle2,
  CircleDot,
  Clock,
  Info,
  TriangleAlert,
} from 'lucide-react';
import { copy, LABEL, label } from '../../../shared/copy/copy';
import { errorMessage, isApiError } from '../../../shared/errors';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog';
import { Skeleton } from '../../../shared/ui/skeleton';
import { ErrorPanel, PageHeading } from '../../../shared/ui/states';
import { renderQueryState } from '../../../shared/ui/render-query-state';
import { useAiStatus } from '../../ai/hooks/useAiStatus';
import { useCreateQuiz } from '../../quiz/hooks/useCreateQuiz';
import { useToday } from '../hooks/useToday';
import { useSkipStage3 } from '../hooks/useSkipStage3';
import { StageCard } from './stage-card';

const DEFAULT_STAGE3_LOCKED = copy('today.stage3.locked');

export function TodayPage() {
  const { workspaceId = '' } = useParams();
  const todayQuery = useToday(workspaceId);

  return renderQueryState(todayQuery, {
    LoadingStateView: (
      <div className="mx-auto w-full max-w-[740px]">
        <Skeleton className="mb-6 h-7 w-56" />
        <div className="flex flex-col gap-4">
          <div className="card p-6">
            <Skeleton className="mb-3 h-5 w-40" />
            <Skeleton className="h-4 w-3/4" />
          </div>
          <div className="card p-6">
            <Skeleton className="mb-3 h-5 w-48" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <div className="card p-6">
            <Skeleton className="mb-3 h-5 w-36" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      </div>
    ),
    ErrorStateView: (error) => {
      const missingWorkspace = isApiError(error, 'WORKSPACE_NOT_FOUND') || isApiError(error, 'WORKSPACE_DIR_MISSING');
      return (
        <div className="mx-auto w-full max-w-[740px]">
          <PageHeading>{copy('today.header.title')}</PageHeading>
          <ErrorPanel
            message={copy('today.alert.error')}
            onRetry={
              missingWorkspace
                ? undefined
                : () => {
                    void todayQuery.refetch();
                  }
            }
            action={
              missingWorkspace ? (
                <Button variant="secondary" render={<Link to="/" />}>
                  {copy('shell.nav.workspaces')}
                </Button>
              ) : undefined
            }
          >
            {missingWorkspace ? <p className="mb-0 mt-2 type-label">{errorMessage(error, '')}</p> : null}
          </ErrorPanel>
        </div>
      );
    },
    SuccessStateView: ({ data }) => (
      <TodayContent
        workspaceId={workspaceId}
        data={data}
        onRefresh={() => {
          void todayQuery.refetch();
        }}
      />
    ),
  });
}

function TodayContent({
  workspaceId,
  data,
  onRefresh,
}: {
  workspaceId: string;
  data: TodaySessionResponse;
  onRefresh: () => void;
}) {
  const navigate = useNavigate();
  const aiStatus = useAiStatus();
  const skipMutation = useSkipStage3(workspaceId);
  const createQuizMutation = useCreateQuiz();

  const [skipOpen, setSkipOpen] = useState(false);
  const [skipError, setSkipError] = useState<string | null>(null);
  const [quizError, setQuizError] = useState<string | null>(null);

  const aiAvailable = data.aiAvailable && aiStatus.data?.available !== false;
  const offline = !aiAvailable;
  const { stage1, stage2, stage3 } = data;

  const pendingQuizType = createQuizMutation.isPending ? createQuizMutation.variables?.body.type : undefined;

  const startQuiz = (type: CreateQuizRequest['type'], activeQuizId: string | null) => {
    setQuizError(null);
    if (activeQuizId) {
      navigate(`/w/${workspaceId}/quiz/${activeQuizId}`);
      return;
    }
    createQuizMutation.mutate(
      { workspaceId, body: { type, lessonId: null, topicTag: null } },
      {
        onSuccess: (response) => navigate(`/w/${workspaceId}/quiz/${response.quiz.id}`),
        onError: (error) => {
          if (
            isApiError(error, 'SAME_DAY_RECALL_BLOCKED') ||
            isApiError(error, 'NO_PRIOR_SESSION') ||
            isApiError(error, 'NO_DUE_REVIEWS') ||
            isApiError(error, 'QUIZ_ALREADY_COMPLETED')
          ) {
            onRefresh();
          }
          setQuizError(errorMessage(error, copy('today.alert.error')));
        },
      },
    );
  };

  const confirmSkip = () => {
    setSkipError(null);
    skipMutation.mutate(undefined, {
      onSuccess: () => setSkipOpen(false),
      onError: (error) => setSkipError(errorMessage(error, copy('today.alert.error'))),
    });
  };

  const stage1Explanation =
    stage1.status === 'empty'
      ? copy('today.stage1.empty')
      : stage1.status === 'skipped_same_day'
        ? copy('today.stage1.sameday')
        : stage1.explanation;

  const stage1Chip =
    stage1.status === 'active'
      ? { tone: 'info' as const, icon: CircleDot, label: LABEL.inProgress }
      : stage1.status === 'completed'
        ? { tone: 'success' as const, icon: CheckCircle2, label: LABEL.completed }
        : stage1.status === 'skipped_same_day'
          ? { tone: 'neutral' as const, icon: Info, label: LABEL.skipped }
          : { tone: 'neutral' as const, icon: Info, label: LABEL.notStarted };

  const stage2Chip =
    stage2.status === 'active'
      ? { tone: 'warning' as const, icon: Clock, label: label('dueCount', { count: stage2.dueCount }), strong: true }
      : stage2.status === 'completed'
        ? { tone: 'success' as const, icon: CheckCircle2, label: LABEL.completed }
        : { tone: 'neutral' as const, icon: Info, label: LABEL.noReviewsDue };

  const stage3Chip =
    stage3.status === 'locked'
      ? { tone: 'neutral' as const, icon: Info, label: LABEL.locked }
      : stage3.status === 'skipped'
        ? { tone: 'warning' as const, icon: TriangleAlert, label: LABEL.skipped, strong: true }
        : { tone: 'success' as const, icon: CheckCircle2, label: LABEL.unlocked };

  const brandNew = stage1.status === 'empty' && stage2.status === 'empty';
  const stage1BlocksStage2 = stage1.status === 'active';

  return (
    <div className="mx-auto w-full max-w-[740px]">
      <PageHeading
        meta={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-fill px-3 py-1 type-mono text-muted">
            <CalendarDays size={14} strokeWidth={2} aria-hidden="true" />
            {data.localDate}
          </span>
        }
      >
        {copy('today.header.title')}
      </PageHeading>

      <div className="flex flex-col gap-5">
        {offline ? (
          <div id="today-offline-banner">
            <AlertPanel
              tone="warning"
              icon={TriangleAlert}
              action={
                <Button variant="link" render={<Link to="/settings" />}>
                  {LABEL.openAiSettings}
                </Button>
              }
            >
              {copy('today.banner.offline')}
            </AlertPanel>
          </div>
        ) : null}

        {data.allRequiredComplete ? (
          <AlertPanel tone="success" icon={CheckCircle2}>
            {copy('today.banner.complete')}
          </AlertPanel>
        ) : null}

        {quizError ? <AlertPanel tone="danger">{quizError}</AlertPanel> : null}

        <StageCard title={copy('today.stage1.title')} chip={stage1Chip} description={stage1Explanation}>
          {stage1.status === 'active' ? (
            <div className="flex flex-col items-start gap-2">
              <Button
                onClick={() => startQuiz('daily_recall', stage1.activeQuizId)}
                disabled={offline}
                loading={pendingQuizType === 'daily_recall'}
                aria-describedby={offline ? 'today-offline-banner' : undefined}
              >
                {copy('today.stage1.action')}
              </Button>
            </div>
          ) : null}
        </StageCard>

        <StageCard
          title={copy('today.stage2.title')}
          chip={stage2Chip}
          description={
            stage2.status === 'empty'
              ? copy('today.stage2.empty')
              : stage2.status === 'completed'
                ? label('completedToday', { count: stage2.completedTodayCount })
                : undefined
          }
        >
          {stage2.status === 'active' ? (
            <div className="flex flex-col gap-4">
              <DuePreviewList items={stage2.dueItems} totalDue={stage2.dueCount} />
              <div className="flex flex-col items-start gap-2">
                <Button
                  onClick={() => startQuiz('spaced_review', stage2.activeQuizId)}
                  disabled={offline || stage1BlocksStage2}
                  loading={pendingQuizType === 'spaced_review'}
                  aria-describedby={
                    offline ? 'today-offline-banner' : stage1BlocksStage2 ? 'stage2-queued-note' : undefined
                  }
                >
                  {copy('today.stage2.action')}
                </Button>
                {stage1BlocksStage2 ? (
                  <p id="stage2-queued-note" className="type-label m-0 text-muted">
                    {LABEL.queuedAfterStage1}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </StageCard>

        <StageCard
          title={copy('today.stage3.title')}
          chip={stage3Chip}
          description={
            stage3.status === 'locked'
              ? stage3.reason || DEFAULT_STAGE3_LOCKED
              : stage3.status === 'skipped'
                ? stage3.reason || LABEL.skipped
                : undefined
          }
        >
          {stage3.status === 'locked' ? (
            <Button variant="link" onClick={() => setSkipOpen(true)}>
              {copy('today.stage3.skip')}
            </Button>
          ) : (
            <div className="flex flex-col gap-4">
              {data.nextLesson ? (
                <div className="flex flex-col gap-3 rounded-[16px] bg-fill p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="type-label m-0 font-semibold text-muted">{copy('today.nextUp')}</p>
                    <p className="type-h2 m-0 mt-1 break-words font-semibold">
                      {data.nextLesson.numberPadded} · {data.nextLesson.title}
                    </p>
                    {data.nextLesson.course ? (
                      <p className="type-label m-0 mt-1 break-words text-muted">
                        {data.nextLesson.course.role === 'overview'
                          ? copy('lessons.reader.overviewContext', {
                              section: data.nextLesson.course.sectionNumber,
                              title: data.nextLesson.course.sectionTitle,
                            })
                          : copy('lessons.reader.subsectionContext', {
                              section: data.nextLesson.course.sectionNumber,
                              number: data.nextLesson.course.subsectionNumber ?? '',
                              title: data.nextLesson.course.subsectionTitle ?? '',
                            })}
                      </p>
                    ) : null}
                    <p className="type-label m-0 mt-1.5 text-muted tabular">
                      {copy('today.nextUp.meta', {
                        topic: data.nextLesson.topicTag || LABEL.savedStatus,
                        minutes: data.nextLesson.estimatedMinutes,
                      })}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    className="self-start sm:self-auto"
                    render={<Link to={`/w/${workspaceId}/lessons/${data.nextLesson.id}`} />}
                  >
                    {copy('today.nextUp.action')}
                  </Button>
                </div>
              ) : null}
              <div>
                <Button render={<Link to={`/w/${workspaceId}/lessons`} />}>
                  {brandNew ? LABEL.generateFirstLesson : LABEL.continueNewMaterial}
                </Button>
              </div>
            </div>
          )}
        </StageCard>
      </div>

      <ConfirmDialog
        open={skipOpen}
        onOpenChange={(next) => {
          if (!skipMutation.isPending) {
            setSkipOpen(next);
            if (!next) setSkipError(null);
          }
        }}
        title={copy('today.skip.title')}
        body={
          <div className="flex flex-col gap-3">
            <p className="m-0">{copy('today.skip.body')}</p>
            {skipError ? <AlertPanel tone="danger">{skipError}</AlertPanel> : null}
          </div>
        }
        confirmLabel={copy('today.skip.confirm')}
        pending={skipMutation.isPending}
        onConfirm={confirmSkip}
        onCancel={() => {
          setSkipOpen(false);
          setSkipError(null);
        }}
      />
    </div>
  );
}

function DuePreviewList({ items, totalDue }: { items: DueReviewPreview[]; totalDue: number }) {
  const visible = items.slice(0, 5);
  const remaining = Math.max(0, totalDue - visible.length);

  return (
    <div>
      <ul className="m-0 flex list-none flex-col divide-y divide-line overflow-hidden rounded-[16px] bg-fill p-0">
        {visible.map((item) => (
          <li key={item.itemNumber} className="min-w-0 px-4 py-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="type-mono shrink-0 rounded-full bg-raised px-2.5 py-0.5 text-ink">
                #{item.itemNumber}
              </span>
              <span className="type-body line-clamp-2 min-w-0 break-words" title={item.prompt}>
                {item.prompt}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 pl-0">
              {item.isOverdue ? (
                <span className="inline-flex items-center gap-1 type-label font-medium text-warning">
                  <Clock size={16} strokeWidth={2} aria-hidden="true" />
                  {label('overdue', { date: item.nextReview })}
                </span>
              ) : (
                <span className="type-label text-muted tabular">{label('dueOn', { date: item.nextReview })}</span>
              )}
              {item.sourceRef ? <span className="type-mono text-muted">{item.sourceRef}</span> : null}
            </div>
          </li>
        ))}
      </ul>
      {remaining > 0 ? (
        <p className="type-label m-0 mt-3 text-muted">{label('moreDue', { count: remaining })}</p>
      ) : null}
    </div>
  );
}
