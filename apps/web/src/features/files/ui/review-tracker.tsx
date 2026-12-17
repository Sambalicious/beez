import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ReviewItem } from '@beez/contracts';
import {
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { copy, LABEL } from '../../../shared/copy/copy';
import { errorMessage } from '../../../shared/errors';
import { formatDate } from '../../../shared/format';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { SelectField, TextField } from '../../../shared/ui/field';
import { Skeleton } from '../../../shared/ui/skeleton';
import { ErrorPanel, SectionHeading } from '../../../shared/ui/states';
import { renderQueryState } from '../../../shared/ui/render-query-state';
import { StatusChip } from '../../../shared/ui/status-chip';
import { useToast } from '../../../shared/ui/toast';
import { useAiStatus } from '../../ai/hooks/useAiStatus';
import { useCreateQuiz } from '../../quiz/hooks/useCreateQuiz';
import {
  emptyReviewForm,
  filterReviewItems,
  reviewFormFromItem,
  reviewFormToRequest,
  reviewTopics,
  type ReviewFormValues,
} from '../domain/review-form';
import { useReviews } from '../hooks/useReviews';
import {
  useCreateReviewItem,
  useResetReviewItem,
  useRetireReviewItem,
  useUpdateReviewItem,
} from '../hooks/useReviewMutations';
import { ReviewItemDialog } from './review-item-dialog';

type ReviewDialogState =
  | { mode: 'create'; initialValues: ReviewFormValues }
  | { mode: 'edit'; item: ReviewItem; initialValues: ReviewFormValues };

type ItemAction = { itemNumber: number; action: 'retire' | 'reset' };

export function ReviewTracker({ workspaceId }: { workspaceId: string }) {
  const navigate = useNavigate();
  const reviewsQuery = useReviews(workspaceId);
  const aiStatus = useAiStatus();
  const createQuizMutation = useCreateQuiz();
  const createReviewMutation = useCreateReviewItem();
  const updateReviewMutation = useUpdateReviewItem();
  const retireReviewMutation = useRetireReviewItem();
  const resetReviewMutation = useResetReviewItem();
  const { pushToast } = useToast();

  const [topicFilter, setTopicFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [dialog, setDialog] = useState<ReviewDialogState | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingItemAction, setPendingItemAction] = useState<ItemAction | null>(null);

  const offline = aiStatus.data?.available === false;
  const practicing = createQuizMutation.isPending && createQuizMutation.variables?.body.type === 'topic_drill';
  const dialogPending = createReviewMutation.isPending || updateReviewMutation.isPending;

  const closeDialog = () => {
    if (dialogPending) return;
    setDialog(null);
    setDialogError(null);
  };

  const openCreateDialog = () => {
    setDialogError(null);
    setDialog({ mode: 'create', initialValues: emptyReviewForm() });
  };

  const openEditDialog = (item: ReviewItem) => {
    setDialogError(null);
    setDialog({ mode: 'edit', item, initialValues: reviewFormFromItem(item) });
  };

  const submitDialog = (values: ReviewFormValues) => {
    if (!dialog || dialogPending) return;
    setDialogError(null);
    const body = reviewFormToRequest(values);
    if (dialog.mode === 'create') {
      createReviewMutation.mutate(
        { workspaceId, body },
        {
          onSuccess: (response) => {
            pushToast({
              message: copy('review.form.toast.created', { itemNumber: response.item.itemNumber }),
              tone: 'success',
            });
            setDialog(null);
            setDialogError(null);
          },
          onError: (error) => setDialogError(errorMessage(error, copy('review.form.error.create'))),
        },
      );
      return;
    }
    updateReviewMutation.mutate(
      { workspaceId, itemNumber: dialog.item.itemNumber, body },
      {
        onSuccess: (response) => {
          pushToast({
            message: copy('review.form.toast.updated', { itemNumber: response.item.itemNumber }),
            tone: 'success',
          });
          setDialog(null);
          setDialogError(null);
        },
        onError: (error) => setDialogError(errorMessage(error, copy('review.form.error.update'))),
      },
    );
  };

  const retireItem = (itemNumber: number) => {
    if (pendingItemAction) return;
    setActionError(null);
    setPendingItemAction({ itemNumber, action: 'retire' });
    retireReviewMutation.mutate(
      { workspaceId, itemNumber },
      {
        onSuccess: (response) => {
          pushToast({
            message: copy('review.form.toast.retired', { itemNumber: response.item.itemNumber }),
            tone: 'success',
          });
        },
        onError: (error) => setActionError(errorMessage(error, copy('review.form.error.retire'))),
        onSettled: () => setPendingItemAction(null),
      },
    );
  };

  const resetItem = (itemNumber: number) => {
    if (pendingItemAction) return;
    setActionError(null);
    setPendingItemAction({ itemNumber, action: 'reset' });
    resetReviewMutation.mutate(
      { workspaceId, itemNumber },
      {
        onSuccess: (response) => {
          pushToast({
            message: copy('review.form.toast.reset', { itemNumber: response.item.itemNumber }),
            tone: 'success',
          });
        },
        onError: (error) => setActionError(errorMessage(error, copy('review.form.error.reset'))),
        onSettled: () => setPendingItemAction(null),
      },
    );
  };

  return (
    <>
      {renderQueryState(reviewsQuery, {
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
    SuccessStateView: ({ data }) => (
      <ReviewTrackerContent
        data={data}
        topicFilter={topicFilter}
        keyword={keyword}
        offline={offline}
        practicing={practicing}
        pendingItemAction={pendingItemAction}
        actionError={actionError}
        onTopicFilterChange={setTopicFilter}
        onKeywordChange={setKeyword}
        onOpenCreate={openCreateDialog}
        onEdit={openEditDialog}
        onRetire={retireItem}
        onReset={resetItem}
        onPractice={(topic) => {
          if (offline || practicing) return;
          setActionError(null);
          createQuizMutation.mutate(
            { workspaceId, body: { type: 'topic_drill', lessonId: null, topicTag: topic } },
            {
              onSuccess: (response) => navigate(`/w/${workspaceId}/quiz/${response.quiz.id}`),
              onError: (error) => setActionError(errorMessage(error, copy('progress.practiceError'))),
            },
          );
        }}
      />
    ),
      })}
      {renderTrackerDialog()}
    </>
  );

  function renderTrackerDialog() {
    if (!dialog) return null;
    return (
      <ReviewItemDialog
        key={dialog.mode === 'edit' ? `edit-${dialog.item.itemNumber}` : 'create'}
        mode={dialog.mode}
        initialValues={dialog.initialValues}
        pending={dialogPending}
        error={dialogError}
        onSubmit={submitDialog}
        onClose={closeDialog}
      />
    );
  }
}

interface ReviewTrackerContentProps {
  data: {
    localDate: string;
    active: ReviewItem[];
    retired: ReviewItem[];
    parseWarnings: Array<{ file: string; line: number; message: string }>;
  };
  topicFilter: string;
  keyword: string;
  offline: boolean;
  practicing: boolean;
  pendingItemAction: ItemAction | null;
  actionError: string | null;
  onTopicFilterChange: (value: string) => void;
  onKeywordChange: (value: string) => void;
  onOpenCreate: () => void;
  onEdit: (item: ReviewItem) => void;
  onRetire: (itemNumber: number) => void;
  onReset: (itemNumber: number) => void;
  onPractice: (topic: string) => void;
}

function ReviewTrackerContent({
  data,
  topicFilter,
  keyword,
  offline,
  practicing,
  pendingItemAction,
  actionError,
  onTopicFilterChange,
  onKeywordChange,
  onOpenCreate,
  onEdit,
  onRetire,
  onReset,
  onPractice,
}: ReviewTrackerContentProps) {
  const { active, retired, parseWarnings } = data;
  const topics = useMemo(() => reviewTopics([...active, ...retired]), [active, retired]);
  const effectiveTopic = topicFilter !== 'all' && !topics.includes(topicFilter) ? 'all' : topicFilter;
  const filteredActive = useMemo(
    () => filterReviewItems(active, { topic: effectiveTopic, keyword }),
    [active, effectiveTopic, keyword],
  );
  const filteredRetired = useMemo(
    () => filterReviewItems(retired, { topic: effectiveTopic, keyword }),
    [retired, effectiveTopic, keyword],
  );
  const filtersActive = effectiveTopic !== 'all' || keyword.trim().length > 0;
  const filteredTopics = reviewTopics([...filteredActive, ...filteredRetired]);
  const drillTopic =
    effectiveTopic !== 'all' ? effectiveTopic : filteredTopics.length === 1 ? filteredTopics[0] ?? null : null;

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

      {actionError ? <AlertPanel tone="danger">{actionError}</AlertPanel> : null}

      <div className="card flex flex-col gap-3 p-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_240px_auto] md:items-end">
          <TextField
            label={copy('review.filterLabel')}
            value={keyword}
            placeholder={copy('review.filterPlaceholder')}
            maxLength={120}
            onChange={(event) => onKeywordChange(event.target.value)}
          />
          <SelectField
            label={copy('review.topicFilterLabel')}
            value={effectiveTopic}
            entries={[
              { value: 'all', label: copy('review.topicAll') },
              ...topics.map((topic) => ({ value: topic, label: topic })),
            ]}
            onValueChange={onTopicFilterChange}
          />
          <Button variant="secondary" onClick={onOpenCreate}>
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            {copy('review.add')}
          </Button>
        </div>
        {drillTopic ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              loading={practicing}
              disabled={offline}
              title={offline ? copy('review.practiceOffline') : undefined}
              onClick={() => onPractice(drillTopic)}
            >
              <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
              {copy('review.practice')}
            </Button>
            {offline ? <span className="type-label text-warning">{copy('review.practiceOffline')}</span> : null}
          </div>
        ) : null}
      </div>

      <section className="flex flex-col gap-2" aria-labelledby="active-reviews-heading">
        <SectionHeading>
          <span id="active-reviews-heading">{LABEL.activeTableHeading}</span>
        </SectionHeading>
        {filteredActive.length === 0 ? (
          <p className="type-body m-0 text-muted">
            {filtersActive && active.length > 0 ? copy('review.none') : LABEL.noActiveReviews}
          </p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line">
                  <th className="type-label p-3 text-muted">{LABEL.itemNumber}</th>
                  <th className="type-label p-3 text-muted">{LABEL.prompt}</th>
                  <th className="type-label p-3 text-muted">{LABEL.source}</th>
                  <th className="type-label p-3 text-muted">{LABEL.stage}</th>
                  <th className="type-label p-3 text-muted">{LABEL.nextReview}</th>
                  <th className="type-label p-3 text-muted">{LABEL.overdueColumn}</th>
                  <th className="type-label p-3 text-muted">{LABEL.misses}</th>
                  <th className="type-label p-3 text-muted">{copy('review.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredActive.map((item) => (
                  <tr key={item.itemNumber} className="border-b border-line last:border-b-0 align-top">
                    <td className="type-mono p-3 whitespace-nowrap">#{item.itemNumber}</td>
                    <td className="type-body max-w-[360px] min-w-[220px] p-3 break-words">
                      <span className="block">{item.prompt}</span>
                      <span className="type-label mt-1 block text-muted">{item.topicTag}</span>
                    </td>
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
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          variant="ghost"
                          className="min-h-[32px] px-2.5 py-1 text-[13px]"
                          aria-label={`Edit review item #${item.itemNumber}`}
                          onClick={() => onEdit(item)}
                          disabled={pendingItemAction !== null}
                        >
                          <Pencil size={14} strokeWidth={2} aria-hidden="true" />
                          {copy('review.action.edit')}
                        </Button>
                        <Button
                          variant="ghost"
                          className="min-h-[32px] px-2.5 py-1 text-[13px]"
                          aria-label={`Reset review item #${item.itemNumber} to 1d`}
                          loading={pendingItemAction?.itemNumber === item.itemNumber && pendingItemAction.action === 'reset'}
                          disabled={pendingItemAction !== null}
                          onClick={() => onReset(item.itemNumber)}
                        >
                          <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
                          {copy('review.action.reset')}
                        </Button>
                        <Button
                          variant="subtle-danger"
                          className="min-h-[32px] px-2.5 py-1 text-[13px]"
                          aria-label={`Retire review item #${item.itemNumber}`}
                          loading={pendingItemAction?.itemNumber === item.itemNumber && pendingItemAction.action === 'retire'}
                          disabled={pendingItemAction !== null}
                          onClick={() => onRetire(item.itemNumber)}
                        >
                          <CheckCircle2 size={14} strokeWidth={2} aria-hidden="true" />
                          {copy('review.action.retire')}
                        </Button>
                      </div>
                    </td>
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
        {filteredRetired.length === 0 ? (
          <p className="type-body m-0 text-muted">
            {filtersActive && retired.length > 0 ? copy('review.none') : LABEL.noRetiredReviews}
          </p>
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
                {filteredRetired.map((item) => (
                  <tr key={item.itemNumber} className="border-b border-line last:border-b-0 align-top">
                    <td className="type-mono p-3 whitespace-nowrap">#{item.itemNumber}</td>
                    <td className="type-body max-w-[360px] min-w-[220px] p-3 break-words">
                      <span className="block">{item.prompt}</span>
                      <span className="type-label mt-1 block text-muted">{item.topicTag}</span>
                    </td>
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
}

function StageBadge({ stage }: { stage: ReviewItem['stage'] }) {
  return (
    <span className="type-mono inline-flex rounded-full bg-fill px-2.5 py-0.5 text-muted">{stage}</span>
  );
}
