import type { ReviewItem } from '@beez/contracts';
import { CheckCircle2, Clock, TriangleAlert } from 'lucide-react';
import { LABEL } from '../../../shared/copy/copy';
import { errorMessage } from '../../../shared/errors';
import { formatDate } from '../../../shared/format';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Skeleton } from '../../../shared/ui/skeleton';
import { ErrorPanel, SectionHeading } from '../../../shared/ui/states';
import { renderQueryState } from '../../../shared/ui/render-query-state';
import { StatusChip } from '../../../shared/ui/status-chip';
import { useReviews } from '../hooks/useReviews';

export function ReviewTracker({ workspaceId }: { workspaceId: string }) {
  const reviewsQuery = useReviews(workspaceId);

  return renderQueryState(reviewsQuery, {
    LoadingStateView: (
      <div className="card p-4">
        <Skeleton className="mb-3 h-5 w-40" />
        <Skeleton className="mb-2 h-4 w-full" />
        <Skeleton className="mb-2 h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    ),
    ErrorStateView: (error) => (
      <ErrorPanel
        message={errorMessage(error, 'Could not load review items. Try again.')}
        onRetry={() => {
          void reviewsQuery.refetch();
        }}
      />
    ),
    SuccessStateView: ({ data }) => {
      const { active, retired, parseWarnings } = data;

      return (
        <div className="flex flex-col gap-4">
          {parseWarnings.length > 0 ? (
            <AlertPanel tone="warning" icon={TriangleAlert}>
              <p className="type-h2 m-0">{LABEL.parseWarnings}</p>
              <ul className="m-0 mt-2 list-disc pl-5">
                {parseWarnings.map((warning, index) => (
                  <li key={`${warning.line}-${index}`}>{warning.message}</li>
                ))}
              </ul>
            </AlertPanel>
          ) : null}

          <section className="flex flex-col gap-2" aria-labelledby="active-reviews-heading">
            <SectionHeading>
              <span id="active-reviews-heading">{LABEL.activeTableHeading}</span>
            </SectionHeading>
            {active.length === 0 ? (
              <p className="type-body m-0 text-muted">{LABEL.noActiveReviews}</p>
            ) : (
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-line">
                      <th className="type-label p-3 text-muted">{LABEL.itemNumber}</th>
                      <th className="type-label p-3 text-muted">{LABEL.prompt}</th>
                      <th className="type-label p-3 text-muted">{LABEL.source}</th>
                      <th className="type-label p-3 text-muted">{LABEL.stage}</th>
                      <th className="type-label p-3 text-muted">{LABEL.nextReview}</th>
                      <th className="type-label p-3 text-muted">{LABEL.overdueColumn}</th>
                      <th className="type-label p-3 text-muted">{LABEL.misses}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {active.map((item) => (
                      <tr key={item.itemNumber} className="border-b border-line last:border-b-0 align-top">
                        <td className="type-mono p-3 whitespace-nowrap">#{item.itemNumber}</td>
                        <td className="type-body max-w-[360px] min-w-[220px] p-3 break-words">{item.prompt}</td>
                        <td className="type-mono p-3 break-all text-muted">{item.sourceRef ?? '—'}</td>
                        <td className="p-3">
                          <StageBadge stage={item.stage} />
                        </td>
                        <td className="type-mono p-3 whitespace-nowrap tabular">{item.nextReview}</td>
                        <td className="p-3">
                          {item.isOverdue ? (
                            <StatusChip tone="warning" icon={Clock} label={LABEL.overdueColumn} strong />
                          ) : item.isDue ? (
                            <StatusChip tone="warning" icon={Clock} label={LABEL.dueToday} />
                          ) : (
                            <span className="type-label text-muted">{LABEL.notDue}</span>
                          )}
                        </td>
                        <td className="type-mono p-3 tabular">{item.misses}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="flex flex-col gap-2" aria-labelledby="retired-reviews-heading">
            <SectionHeading>
              <span id="retired-reviews-heading">{LABEL.retiredTableHeading}</span>
            </SectionHeading>
            {retired.length === 0 ? (
              <p className="type-body m-0 text-muted">{LABEL.noRetiredReviews}</p>
            ) : (
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-line">
                      <th className="type-label p-3 text-muted">{LABEL.itemNumber}</th>
                      <th className="type-label p-3 text-muted">{LABEL.prompt}</th>
                      <th className="type-label p-3 text-muted">{LABEL.source}</th>
                      <th className="type-label p-3 text-muted">{LABEL.stage}</th>
                      <th className="type-label p-3 text-muted">{LABEL.retiredOn}</th>
                      <th className="type-label p-3 text-muted">{LABEL.misses}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {retired.map((item) => (
                      <tr key={item.itemNumber} className="border-b border-line last:border-b-0 align-top">
                        <td className="type-mono p-3 whitespace-nowrap">#{item.itemNumber}</td>
                        <td className="type-body max-w-[360px] min-w-[220px] p-3 break-words">{item.prompt}</td>
                        <td className="type-mono p-3 break-all text-muted">{item.sourceRef ?? '—'}</td>
                        <td className="p-3">
                          <StatusChip tone="success" icon={CheckCircle2} label={LABEL.actionRetired} />
                        </td>
                        <td className="type-mono p-3 whitespace-nowrap tabular">
                          {item.retiredOn ? formatDate(item.retiredOn) : '—'}
                        </td>
                        <td className="type-mono p-3 tabular">{item.misses}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      );
    },
  });
}

function StageBadge({ stage }: { stage: ReviewItem['stage'] }) {
  return (
    <span className="type-mono inline-flex rounded-full bg-fill px-2.5 py-0.5 text-muted">{stage}</span>
  );
}
