import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { DashboardResponse, TopicMastery, TimelineEvent } from '@beez/contracts';
import { Clock } from 'lucide-react';
import { ARIA, copy, LABEL, label, fill } from '../../../shared/copy/copy';
import { errorMessage } from '../../../shared/api/client';
import { formatDate, formatPercent, pluralize } from '../../../shared/format';
import { Skeleton } from '../../../shared/ui/skeleton';
import { EmptyState, ErrorPanel, PageHeading, SectionHeading } from '../../../shared/ui/states';
import { StatusChip } from '../../../shared/ui/status-chip';
import { useDashboard } from '../hooks/useDashboard';
import { RECALL_STATUS_SPEC, TIMELINE_TYPE_SPEC, timelineHref } from '../domain/dashboard-labels';

const INITIAL_TOPIC_LIMIT = 10;

export function ProgressPage() {
  const { workspaceId = '' } = useParams();
  const dashboardQuery = useDashboard(workspaceId);

  if (dashboardQuery.isPending) {
    return (
      <div>
        <PageHeading>{copy('dashboard.header.title')}</PageHeading>
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="card p-4">
                <Skeleton className="mb-3 h-4 w-1/3" />
                <Skeleton className="mb-2 h-6 w-1/2" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="card p-4">
              <Skeleton className="mb-3 h-5 w-1/3" />
              <Skeleton className="mb-2 h-4 w-full" />
              <Skeleton className="mb-2 h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
            <div className="card p-4">
              <Skeleton className="mb-3 h-5 w-1/3" />
              <Skeleton className="mb-2 h-4 w-full" />
              <Skeleton className="mb-2 h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (dashboardQuery.isError) {
    return (
      <div>
        <PageHeading>{copy('dashboard.header.title')}</PageHeading>
        <ErrorPanel
          message={copy('dashboard.error.load')}
          onRetry={() => {
            void dashboardQuery.refetch();
          }}
        >
          <p className="mb-0 mt-2 type-label">{errorMessage(dashboardQuery.error, '')}</p>
        </ErrorPanel>
      </div>
    );
  }

  const data: DashboardResponse = dashboardQuery.data;
  const todayPath = `/w/${workspaceId}/today`;
  const lessonsPath = `/w/${workspaceId}/lessons`;

  if (data.isEmpty) {
    return (
      <div>
        <PageHeading>{copy('dashboard.header.title')}</PageHeading>
        <EmptyState
          heading={copy('dashboard.empty.heading')}
          body={copy('dashboard.empty.body')}
          actions={
            <>
              <Link className="btn btn-primary" to={todayPath}>
                {LABEL.startToday}
              </Link>
              <Link className="btn btn-secondary" to={lessonsPath}>
                {LABEL.generateLesson}
              </Link>
            </>
          }
        />
      </div>
    );
  }

  const recall = RECALL_STATUS_SPEC[data.dailyRecall.status];

  return (
    <div>
      <PageHeading
        actions={
          <Link className="btn btn-primary" to={todayPath}>
            {LABEL.startToday}
          </Link>
        }
      >
        {copy('dashboard.header.title')}
      </PageHeading>

      <div className="flex flex-col gap-4 md:gap-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card p-4">
            <h2 className="type-label m-0 text-muted">{copy('dashboard.metric.streak')}</h2>
            <p className="type-h1 tabular m-0 mt-2">{label('daysValue', { days: data.streak.currentDays })}</p>
            <p className="type-label tabular m-0 mt-1 text-muted">
              {label('bestStreak', { days: data.streak.longestDays })}
              {' · '}
              {data.streak.lastActiveDate
                ? label('progressSince', { date: formatDate(data.streak.lastActiveDate) })
                : LABEL.noSessionsYet}
            </p>
          </div>

          <Link
            to={todayPath}
            className="card card-raised block p-4 hover:bg-subtle"
            aria-label={fill(ARIA.dashboardDueLink, { dueCount: data.dueReviewsCount })}
          >
            <h2 className="type-label m-0 text-muted">{copy('dashboard.metric.due')}</h2>
            <p className="type-h1 tabular m-0 mt-2">{label('dueValue', { count: data.dueReviewsCount })}</p>
            <p className="m-0 mt-1">
              {data.overdueReviewsCount > 0 ? (
                <span className="type-label inline-flex items-center gap-1 font-medium text-warning tabular">
                  <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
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
              className="card card-raised block p-4 hover:bg-subtle"
              aria-label={ARIA.dashboardRecallLink}
            >
              <RecallCardBody data={data} recall={recall} />
            </Link>
          ) : (
            <div className="card p-4">
              <RecallCardBody data={data} recall={recall} />
            </div>
          )}

          <div className="card p-4">
            <h2 className="type-label m-0 text-muted">{copy('dashboard.metric.retired')}</h2>
            <p className="type-h1 tabular m-0 mt-2">{data.retiredReviewsCount}</p>
            <p className="type-label m-0 mt-1 text-muted tabular">
              {label('retiredNailed', { count: data.retiredReviewsCount })}
            </p>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <MasterySection topics={data.topicMastery} />
          <TimelineSection workspaceId={workspaceId} events={data.timeline} />
        </div>
      </div>
    </div>
  );
}

function RecallCardBody({
  data,
  recall,
}: {
  data: DashboardResponse;
  recall: (typeof RECALL_STATUS_SPEC)[keyof typeof RECALL_STATUS_SPEC];
}) {
  return (
    <>
      <h2 className="type-label m-0 text-muted">{copy('dashboard.metric.recall')}</h2>
      <div className="mt-2">
        <StatusChip tone={recall.tone} icon={recall.icon} label={recall.label} strong={recall.strong} />
      </div>
      {data.dailyRecall.sourceSessionDate ? (
        <p className="type-label tabular m-0 mt-1 text-muted">
          {formatDate(data.dailyRecall.sourceSessionDate)}
        </p>
      ) : null}
    </>
  );
}

function MasterySection({ topics }: { topics: TopicMastery[] }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? topics : topics.slice(0, INITIAL_TOPIC_LIMIT);
  const hasMore = topics.length > INITIAL_TOPIC_LIMIT;

  return (
    <section className="card p-4 md:p-6" aria-labelledby="mastery-heading">
      <SectionHeading>
        <span id="mastery-heading">{copy('dashboard.mastery.heading')}</span>
      </SectionHeading>
      {topics.length === 0 ? (
        <p className="type-body m-0 mt-3 text-muted">{LABEL.noTopics}</p>
      ) : (
        <ul className="m-0 mt-4 flex list-none flex-col gap-4 p-0">
          {visible.map((topic) => {
            const percent = formatPercent(topic.masteryPercent);
            return (
              <li key={topic.topic} className="min-w-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="type-body min-w-0 truncate font-medium" title={topic.topic}>
                    {topic.topic}
                  </span>
                  <span className="type-mono shrink-0">{percent}%</span>
                </div>
                <div
                  className="mt-1 h-2 w-full overflow-hidden rounded-sm bg-subtle"
                  role="progressbar"
                  aria-label={topic.topic}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                >
                  <div className="h-full rounded-sm bg-accent" style={{ width: `${percent}%` }} />
                </div>
                <p className="type-label tabular m-0 mt-1 text-muted">
                  {`${pluralize(topic.learningRecordsCount, 'learning record')} · ${pluralize(topic.lessonsCount, 'lesson')} · ${topic.retiredReviewsCount} retired · ${topic.activeReviewsCount} active`}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {hasMore ? (
        <button type="button" className="btn-link mt-4" onClick={() => setShowAll((current) => !current)}>
          {showAll ? LABEL.showFewerTopics : LABEL.showAllTopics}
        </button>
      ) : null}
    </section>
  );
}

function TimelineSection({ workspaceId, events }: { workspaceId: string; events: TimelineEvent[] }) {
  return (
    <section className="card p-4 md:p-6" aria-labelledby="timeline-heading">
      <SectionHeading>
        <span id="timeline-heading">{copy('dashboard.timeline.heading')}</span>
      </SectionHeading>
      {events.length === 0 ? (
        <p className="type-body m-0 mt-3 text-muted">{LABEL.noTimeline}</p>
      ) : (
        <ol className="m-0 mt-4 flex list-none flex-col p-0">
          {events.map((event) => {
            const spec = TIMELINE_TYPE_SPEC[event.type];
            const Icon = spec.icon;
            return (
              <li key={event.id} className="border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0">
                <Link to={timelineHref(workspaceId, event)} className="group flex items-start gap-3">
                  <Icon size={20} strokeWidth={1.75} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="type-mono text-muted tabular">
                        {event.date ? formatDate(event.date) : LABEL.undated}
                      </span>
                      <span className="type-label text-muted">{spec.label}</span>
                    </span>
                    <span className="type-body block break-words font-medium group-hover:underline">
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
