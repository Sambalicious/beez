import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { DashboardResponse, TopicMastery, TimelineEvent } from '@beez/contracts';
import { Archive, Brain, CalendarClock, Clock, Flame, Sparkles } from 'lucide-react';
import { ARIA, copy, LABEL, label, fill } from '../../../shared/copy/copy';
import { errorMessage } from '../../../shared/errors';
import { formatDate, formatPercent, pluralize } from '../../../shared/format';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { Skeleton } from '../../../shared/ui/skeleton';
import { EmptyState, ErrorPanel, PageHeading, SectionHeading } from '../../../shared/ui/states';
import { renderQueryState } from '../../../shared/ui/render-query-state';
import { StatusChip } from '../../../shared/ui/status-chip';
import { useAiStatus } from '../../ai/hooks/useAiStatus';
import { useCreateQuiz } from '../../quiz/hooks/useCreateQuiz';
import { useDashboard } from '../hooks/useDashboard';
import { timelineHref } from '../domain/timeline-links';
import { RECALL_STATUS_SPEC, TIMELINE_TYPE_SPEC } from './dashboard-presenters';

const INITIAL_TOPIC_LIMIT = 10;

export function ProgressPage() {
  const { workspaceId = '' } = useParams();
  const dashboardQuery = useDashboard(workspaceId);
  const todayPath = `/w/${workspaceId}/today`;
  const lessonsPath = `/w/${workspaceId}/lessons`;

  return renderQueryState(dashboardQuery, {
    LoadingStateView: (
      <div>
        <PageHeading>{copy('dashboard.header.title')}</PageHeading>
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="card p-5">
                <Skeleton className="mb-4 h-4 w-1/3" />
                <Skeleton className="mb-3 h-9 w-1/2" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="card p-5">
              <Skeleton className="mb-4 h-5 w-1/3" />
              <Skeleton className="mb-2 h-4 w-full" />
              <Skeleton className="mb-2 h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
            <div className="card p-5">
              <Skeleton className="mb-4 h-5 w-1/3" />
              <Skeleton className="mb-2 h-4 w-full" />
              <Skeleton className="mb-2 h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        </div>
      </div>
    ),
    ErrorStateView: (error) => (
      <div>
        <PageHeading>{copy('dashboard.header.title')}</PageHeading>
        <ErrorPanel
          message={copy('dashboard.error.load')}
          onRetry={() => {
            void dashboardQuery.refetch();
          }}
        >
          <p className="mb-0 mt-2 type-label">{errorMessage(error, '')}</p>
        </ErrorPanel>
      </div>
    ),
    EmptyStateView: (
      <div>
        <PageHeading>{copy('dashboard.header.title')}</PageHeading>
        <EmptyState
          heading={copy('dashboard.empty.heading')}
          body={copy('dashboard.empty.body')}
          actions={
            <>
              <Button render={<Link to={todayPath} />}>{LABEL.startToday}</Button>
              <Button variant="secondary" render={<Link to={lessonsPath} />}>
                {LABEL.generateLesson}
              </Button>
            </>
          }
        />
      </div>
    ),
    isEmpty: (data) => data.isEmpty,
    SuccessStateView: ({ data }) => <ProgressContent workspaceId={workspaceId} data={data} />,
  });
}

function ProgressContent({ workspaceId, data }: { workspaceId: string; data: DashboardResponse }) {
  const navigate = useNavigate();
  const aiStatus = useAiStatus();
  const createQuizMutation = useCreateQuiz();
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const todayPath = `/w/${workspaceId}/today`;
  const offline = aiStatus.data?.available === false;
  const pendingTopic =
    createQuizMutation.isPending && createQuizMutation.variables?.body.type === 'topic_drill'
      ? createQuizMutation.variables.body.topicTag ?? null
      : null;
  const recall = RECALL_STATUS_SPEC[data.dailyRecall.status];
  const recallTone =
    recall.tone === 'success' ? 'success' : recall.tone === 'info' ? 'info' : recall.tone === 'danger' ? 'warning' : 'warning';

  const practiceTopic = (topic: string) => {
    if (offline || createQuizMutation.isPending) return;
    setPracticeError(null);
    createQuizMutation.mutate(
      { workspaceId, body: { type: 'topic_drill', lessonId: null, topicTag: topic } },
      {
        onSuccess: (response) => navigate(`/w/${workspaceId}/quiz/${response.quiz.id}`),
        onError: (error) => setPracticeError(errorMessage(error, copy('progress.practiceError'))),
      },
    );
  };

  return (
    <div>
      <PageHeading
        actions={
          <Button render={<Link to={todayPath} />}>{LABEL.startToday}</Button>
        }
      >
        {copy('dashboard.header.title')}
      </PageHeading>

      <div className="flex flex-col gap-5 md:gap-7">
        {practiceError ? <AlertPanel tone="danger">{practiceError}</AlertPanel> : null}
        <div className="grid gap-4 md:grid-cols-2">
          <section className="card metric-card p-5" aria-labelledby="metric-streak">
            <div className="flex items-center gap-3">
              <span className="icon-tile h-9 w-9" data-tone="info">
                <Flame size={18} strokeWidth={2} aria-hidden="true" />
              </span>
              <h2 id="metric-streak" className="type-label m-0 text-muted">
                {copy('dashboard.metric.streak')}
              </h2>
            </div>
            <p className="type-display tabular m-0 mt-4 text-[36px] leading-none">
              {label('daysValue', { days: data.streak.currentDays })}
            </p>
            <p className="type-label tabular m-0 mt-2 text-muted">
              {label('bestStreak', { days: data.streak.longestDays })}
              {' · '}
              {data.streak.lastActiveDate
                ? label('progressSince', { date: formatDate(data.streak.lastActiveDate) })
                : LABEL.noSessionsYet}
            </p>
          </section>

          <Link
            to={todayPath}
            className="card card-raised card-interactive metric-card block p-5"
            data-tone="warning"
            aria-label={fill(ARIA.dashboardDueLink, { dueCount: data.dueReviewsCount })}
          >
            <div className="flex items-center gap-3">
              <span className="icon-tile h-9 w-9" data-tone="warning">
                <CalendarClock size={18} strokeWidth={2} aria-hidden="true" />
              </span>
              <h2 className="type-label m-0 text-muted">{copy('dashboard.metric.due')}</h2>
            </div>
            <p className="type-display tabular m-0 mt-4 text-[36px] leading-none">
              {label('dueValue', { count: data.dueReviewsCount })}
            </p>
            <p className="m-0 mt-2">
              {data.overdueReviewsCount > 0 ? (
                <span className="type-label inline-flex items-center gap-1 font-medium text-warning tabular">
                  <Clock size={16} strokeWidth={2} aria-hidden="true" />
                  {label('overdueCount', { count: data.overdueReviewsCount })}
                </span>
              ) : (
                <span className="type-label text-muted tabular">
                  {pluralize(data.activeReviewsCount, 'active review')}
                </span>
              )}
            </p>
          </Link>

          {data.dailyRecall.status === 'pending' ? (
            <Link
              to={todayPath}
              className="card card-raised card-interactive metric-card block p-5"
              data-tone={recallTone}
              aria-label={ARIA.dashboardRecallLink}
            >
              <RecallCardBody data={data} recall={recall} tone={recallTone} />
            </Link>
          ) : (
            <div className="card metric-card p-5" data-tone={recallTone}>
              <RecallCardBody data={data} recall={recall} tone={recallTone} />
            </div>
          )}

          <section className="card metric-card p-5" data-tone="success" aria-labelledby="metric-retired">
            <div className="flex items-center gap-3">
              <span className="icon-tile h-9 w-9" data-tone="success">
                <Archive size={18} strokeWidth={2} aria-hidden="true" />
              </span>
              <h2 id="metric-retired" className="type-label m-0 text-muted">
                {copy('dashboard.metric.retired')}
              </h2>
            </div>
            <p className="type-display tabular m-0 mt-4 text-[36px] leading-none">{data.retiredReviewsCount}</p>
            <p className="type-label m-0 mt-2 text-muted tabular">
              {label('retiredNailed', { count: data.retiredReviewsCount })}
            </p>
          </section>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <MasterySection
            topics={data.topicMastery}
            offline={offline}
            pendingTopic={pendingTopic}
            onPractice={practiceTopic}
          />
          <TimelineSection workspaceId={workspaceId} events={data.timeline} />
        </div>
      </div>
    </div>
  );
}

function RecallCardBody({
  data,
  recall,
  tone,
}: {
  data: DashboardResponse;
  recall: (typeof RECALL_STATUS_SPEC)[keyof typeof RECALL_STATUS_SPEC];
  tone: 'success' | 'info' | 'warning';
}) {
  return (
    <>
      <div className="flex items-center gap-3">
        <span className="icon-tile h-9 w-9" data-tone={tone === 'warning' ? 'warning' : tone === 'success' ? 'success' : 'info'}>
          <Brain size={18} strokeWidth={2} aria-hidden="true" />
        </span>
        <h2 className="type-label m-0 text-muted">{copy('dashboard.metric.recall')}</h2>
      </div>
      <div className="mt-5">
        <StatusChip tone={recall.tone} icon={recall.icon} label={recall.label} strong={recall.strong} />
      </div>
      {data.dailyRecall.sourceSessionDate ? (
        <p className="type-label tabular m-0 mt-2 text-muted">
          {formatDate(data.dailyRecall.sourceSessionDate)}
        </p>
      ) : null}
    </>
  );
}

function MasterySection({
  topics,
  offline,
  pendingTopic,
  onPractice,
}: {
  topics: TopicMastery[];
  offline: boolean;
  pendingTopic: string | null;
  onPractice: (topic: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? topics : topics.slice(0, INITIAL_TOPIC_LIMIT);
  const hasMore = topics.length > INITIAL_TOPIC_LIMIT;

  return (
    <section className="card p-5 md:p-6" aria-labelledby="mastery-heading">
      <SectionHeading>
        <span id="mastery-heading">{copy('dashboard.mastery.heading')}</span>
      </SectionHeading>
      {topics.length === 0 ? (
        <p className="type-body m-0 mt-3 text-muted">{LABEL.noTopics}</p>
      ) : (
        <ul className="m-0 mt-5 flex list-none flex-col gap-5 p-0">
          {visible.map((topic) => {
            const percent = formatPercent(topic.masteryPercent);
            return (
              <li key={topic.topic} className="min-w-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="type-body min-w-0 truncate font-medium" title={topic.topic}>
                    {topic.topic}
                  </span>
                  <span className="type-label shrink-0 font-semibold tabular text-ink">{percent}%</span>
                </div>
                <div
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-fill"
                  role="progressbar"
                  aria-label={topic.topic}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                >
                  <div
                    className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-300 ease-[var(--ease-out)]"
                    style={{ transform: `scaleX(${percent / 100})` }}
                  />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="type-label tabular m-0 text-muted">
                    {`${pluralize(topic.learningRecordsCount, 'learning record')} · ${pluralize(topic.lessonsCount, 'lesson')} · ${topic.retiredReviewsCount} retired · ${topic.activeReviewsCount} active`}
                  </p>
                  <Button
                    variant="secondary"
                    className="min-h-[32px] shrink-0 px-3 py-1 text-[13px]"
                    aria-label={`Practice this topic: ${topic.topic}`}
                    title={offline ? copy('review.practiceOffline') : undefined}
                    loading={pendingTopic === topic.topic}
                    disabled={offline || (pendingTopic !== null && pendingTopic !== topic.topic)}
                    onClick={() => onPractice(topic.topic)}
                  >
                    <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
                    {copy('review.practice')}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {hasMore ? (
        <Button variant="link" className="mt-4" onClick={() => setShowAll((current) => !current)}>
          {showAll ? LABEL.showFewerTopics : LABEL.showAllTopics}
        </Button>
      ) : null}
    </section>
  );
}

function TimelineSection({ workspaceId, events }: { workspaceId: string; events: TimelineEvent[] }) {
  return (
    <section className="card p-5 md:p-6" aria-labelledby="timeline-heading">
      <SectionHeading>
        <span id="timeline-heading">{copy('dashboard.timeline.heading')}</span>
      </SectionHeading>
      {events.length === 0 ? (
        <p className="type-body m-0 mt-3 text-muted">{LABEL.noTimeline}</p>
      ) : (
        <ol className="m-0 mt-5 flex list-none flex-col gap-1 p-0">
          {events.map((event) => {
            const spec = TIMELINE_TYPE_SPEC[event.type];
            const Icon = spec.icon;
            return (
              <li key={event.id}>
                <Link
                  to={timelineHref(workspaceId, event)}
                  className="group flex items-start gap-3 rounded-[12px] px-2.5 py-2.5 transition-colors hover:bg-fill"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-fill text-muted transition-colors group-hover:bg-accent-soft group-hover:text-ink">
                    <Icon size={16} strokeWidth={2} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="type-mono text-muted tabular">
                        {event.date ? formatDate(event.date) : LABEL.undated}
                      </span>
                      <span className="type-label text-muted">{spec.label}</span>
                    </span>
                    <span className="type-body block break-words font-medium group-hover:text-ink">
                      {event.title}
                    </span>
                    {event.subtitle ? (
                      <span className="type-label block break-words text-muted">{event.subtitle}</span>
                    ) : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
