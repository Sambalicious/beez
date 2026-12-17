import { useEffect, useRef, useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { LessonQaMessage } from '@beez/contracts';
import { BookmarkPlus, MessageSquare, NotebookPen, TriangleAlert, X } from 'lucide-react';
import { ARIA, copy, LABEL, fill } from '../../../shared/copy/copy';
import { errorMessage } from '../../../shared/errors';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { SideDrawer } from '../../../shared/ui/dialog';
import { TextAreaField } from '../../../shared/ui/field';
import { Skeleton } from '../../../shared/ui/skeleton';
import { renderQueryState } from '../../../shared/ui/render-query-state';
import { pairedQuestionFor } from '../domain/lesson-qa';
import { useLessonQaThread } from '../hooks/useLessonQaThread';

export type QaMessage = LessonQaMessage;

interface LessonQaDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  lessonId: string;
  pending: boolean;
  pendingQuestion: string | null;
  error: string | null;
  offline: boolean;
  selectedExcerpt: string | null;
  onClearSelection: () => void;
  onAsk: (question: string, selectedExcerpt: string | null) => Promise<boolean>;
  savingReviewFor: string | null;
  savingNotesFor: string | null;
  onSaveToReview: (message: LessonQaMessage, question: LessonQaMessage | null) => void;
  onAppendToNotes: (message: LessonQaMessage) => void;
}

const MAX_QUESTION_LENGTH = 2000;

export function LessonQaDrawer({
  open,
  onOpenChange,
  workspaceId,
  lessonId,
  pending,
  pendingQuestion,
  error,
  offline,
  selectedExcerpt,
  onClearSelection,
  onAsk,
  savingReviewFor,
  savingNotesFor,
  onSaveToReview,
  onAppendToNotes,
}: LessonQaDrawerProps) {
  const [question, setQuestion] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const threadQuery = useLessonQaThread(workspaceId, lessonId, open);
  const threadCount = threadQuery.data?.messages.length ?? 0;

  useEffect(() => {
    if (!open) return;
    const node = endRef.current;
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'end' });
    }
  }, [open, threadCount, pendingQuestion, pending]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || offline) return;
    const trimmed = question.trim();
    if (!trimmed) {
      setValidationError(LABEL.enterQuestion);
      return;
    }
    if (trimmed.length > MAX_QUESTION_LENGTH) {
      setValidationError(LABEL.questionTooLong);
      return;
    }
    setValidationError(null);
    const accepted = await onAsk(trimmed, selectedExcerpt);
    if (accepted) setQuestion('');
  };

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={copy('reader.qa.title')}
      side="right"
      closeLabel={ARIA.drawerClose}
      className="md:w-[560px] md:max-w-[92vw]"
    >
      <div className="flex h-full min-h-0 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
          <p className="type-label m-0 text-muted">
            {fill(LABEL.groundedIn, { lessonId })}
          </p>

          {offline ? (
            <AlertPanel tone="warning" icon={TriangleAlert} className="mt-3">
              {copy('reader.qa.offline')}
            </AlertPanel>
          ) : null}

          {open ? (
            <div className="mt-4">
              {renderQueryState(threadQuery, {
                LoadingStateView: (
                  <div className="flex flex-col gap-2" aria-label={copy('reader.qa.loading')}>
                    <Skeleton className="h-12 w-3/4" />
                    <Skeleton className="ml-auto h-16 w-5/6" />
                    <Skeleton className="h-20 w-11/12" />
                    <p className="type-label m-0 text-muted">{copy('reader.qa.loading')}</p>
                  </div>
                ),
                ErrorStateView: (threadError) => (
                  <AlertPanel
                    tone="danger"
                    action={
                      <Button
                        variant="secondary"
                        onClick={() => {
                          void threadQuery.refetch();
                        }}
                      >
                        {LABEL.tryAgain}
                      </Button>
                    }
                  >
                    <p className="m-0">{copy('reader.qa.loadError')}</p>
                    <p className="type-label m-0 mt-1">{errorMessage(threadError, '')}</p>
                  </AlertPanel>
                ),
                SuccessStateView: ({ data }) => {
                  const messages = data.messages;
                  const showOptimistic =
                    pendingQuestion !== null &&
                    !messages.some((message) => message.role === 'user' && message.text === pendingQuestion);
                  return messages.length === 0 && !showOptimistic ? (
                    <p className="type-body m-0 text-muted">{copy('reader.qa.empty')}</p>
                  ) : (
                    <ol className="m-0 flex list-none flex-col gap-4 p-0" aria-live="polite">
                      {messages.map((message) =>
                        message.role === 'user' ? (
                          <UserBubble key={message.id} text={message.text} selectedExcerpt={message.selectedExcerpt} />
                        ) : (
                          <AssistantBubble
                            key={message.id}
                            message={message}
                            savingReview={savingReviewFor === message.id}
                            savingNotes={savingNotesFor === message.id}
                            savingBusy={savingReviewFor === message.id || savingNotesFor === message.id}
                            onSaveToReview={() => {
                              onSaveToReview(message, pairedQuestionFor(messages, message.id));
                            }}
                            onAppendToNotes={() => onAppendToNotes(message)}
                          />
                        ),
                      )}
                      {showOptimistic ? <UserBubble text={pendingQuestion} selectedExcerpt={selectedExcerpt} /> : null}
                      {pending ? (
                        <li className="mr-auto max-w-[94%] rounded-[20px] rounded-bl-[7px] bg-fill px-4 py-3 text-ink">
                          <p className="type-label m-0 text-muted" role="status" aria-live="polite">
                            {LABEL.asking}
                          </p>
                        </li>
                      ) : null}
                    </ol>
                  );
                },
              })}
            </div>
          ) : null}
          <div ref={endRef} />
        </div>

        <form onSubmit={handleSubmit} noValidate className="shrink-0 border-t border-line px-5 py-4">
          {error ? (
            <AlertPanel tone={offline ? 'warning' : 'danger'} className="mb-3">
              {error}
            </AlertPanel>
          ) : null}
          {selectedExcerpt ? (
            <div className="mb-3 rounded-[14px] bg-fill px-3.5 py-3">
              <div className="flex items-start justify-between gap-2">
                <p className="type-label m-0 font-semibold text-muted">{copy('reader.qa.selectedLabel')}</p>
                <button
                  type="button"
                  onClick={onClearSelection}
                  disabled={pending}
                  aria-label={copy('reader.qa.clearSelection')}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-fill-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                >
                  <X size={15} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <p className="type-body m-0 mt-1 line-clamp-3 break-words text-ink">{selectedExcerpt}</p>
            </div>
          ) : null}
          <TextAreaField
            label={LABEL.answerLabel}
            value={question}
            rows={3}
            maxLength={MAX_QUESTION_LENGTH + 200}
            disabled={offline || pending}
            error={validationError ?? undefined}
            onChange={(event) => {
              setQuestion(event.target.value);
              if (validationError) setValidationError(null);
            }}
          />
          <div className="mt-2 flex justify-end">
            <Button type="submit" loading={pending} disabled={offline}>
              <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />
              {LABEL.ask}
            </Button>
          </div>
        </form>
      </div>
    </SideDrawer>
  );
}

function UserBubble({ text, selectedExcerpt }: { text: string; selectedExcerpt?: string | null }) {
  return (
    <li className="ml-auto max-w-[88%] rounded-[20px] rounded-br-[7px] bg-accent px-4 py-2.5 text-accent-contrast">
      <p className="type-label m-0 mb-0.5 font-semibold opacity-70">{LABEL.youLabel}</p>
      {selectedExcerpt ? (
        <p className="type-label m-0 mb-2 border-l-2 border-current/30 pl-2.5 opacity-80 break-words">
          “{selectedExcerpt}”
        </p>
      ) : null}
      <p className="type-body m-0 break-words whitespace-pre-wrap">{text}</p>
    </li>
  );
}

function AssistantBubble({
  message,
  savingReview,
  savingNotes,
  savingBusy,
  onSaveToReview,
  onAppendToNotes,
}: {
  message: LessonQaMessage;
  savingReview: boolean;
  savingNotes: boolean;
  savingBusy: boolean;
  onSaveToReview: () => void;
  onAppendToNotes: () => void;
}) {
  return (
    <li className="mr-auto max-w-[94%] rounded-[20px] rounded-bl-[7px] bg-fill px-4 py-3 text-ink">
      <p className="type-label m-0 mb-1 text-muted">{LABEL.teacherLabel}</p>
      <div className="prose-lesson">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.text}</ReactMarkdown>
      </div>
      {message.citedSources.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5" aria-label={LABEL.citedSources}>
          <span className="type-label text-muted">{LABEL.citedSources}:</span>
          {message.citedSources.map((source) => (
            <span key={source} className="type-mono break-all rounded-full bg-raised px-2.5 py-0.5 text-muted">
              {source}
            </span>
          ))}
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <Button
          variant="secondary"
          className="min-h-[32px] px-3 py-1 text-[13px]"
          loading={savingReview}
          disabled={savingBusy}
          onClick={onSaveToReview}
        >
          <BookmarkPlus size={14} strokeWidth={2} aria-hidden="true" />
          {copy('reader.qa.saveReview')}
        </Button>
        <Button
          variant="secondary"
          className="min-h-[32px] px-3 py-1 text-[13px]"
          loading={savingNotes}
          disabled={savingBusy}
          onClick={onAppendToNotes}
        >
          <NotebookPen size={14} strokeWidth={2} aria-hidden="true" />
          {copy('reader.qa.appendNotes')}
        </Button>
      </div>
    </li>
  );
}
