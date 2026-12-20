import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { orderLessonsByCourse, type LessonDepth, type LessonQaMessage } from '@beez/contracts';
import {
  ArrowLeft,
  BookOpen,
  BookmarkPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  ListChecks,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Printer,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { ARIA, copy, LABEL } from '../../../shared/copy/copy';
import { useTheme } from '../../../shared/hooks/useTheme';
import { errorMessage, isApiError } from '../../../shared/errors';
import { isHttpsUrl, openExternalSafe } from '../../../shared/desktop/bridge';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog';
import { IconButton } from '../../../shared/ui/icon-button';
import { Skeleton } from '../../../shared/ui/skeleton';
import { ErrorPanel } from '../../../shared/ui/states';
import { renderQueryState } from '../../../shared/ui/render-query-state';
import { StatusChip } from '../../../shared/ui/status-chip';
import { useToast } from '../../../shared/ui/toast';
import { useAiStatus } from '../../ai/hooks/useAiStatus';
import { useCreateReviewItem } from '../../files/hooks/useReviewMutations';
import { useCreateQuiz } from '../../quiz/hooks/useCreateQuiz';
import { encodeReferencePath } from '../domain/lesson-links';
import {
  answerToReviewCorrection,
  selectionToReviewPrompt,
} from '../domain/lesson-qa';
import { useAppendQaAnswerToNotes } from '../hooks/useAppendQaAnswerToNotes';
import { useDeleteLesson } from '../hooks/useDeleteLesson';
import { useGenerateLesson } from '../hooks/useGenerateLesson';
import { useLesson } from '../hooks/useLesson';
import { lessonsKeys } from '../hooks/lessonsKeys';
import { useLessonMessages } from '../hooks/useLessonMessages';
import { useLessonQa } from '../hooks/useLessonQa';
import { useLessons } from '../hooks/useLessons';
import { LessonQaDrawer } from './lesson-qa-drawer';
import { RegenerateLessonDialog } from './regenerate-lesson-dialog';

const MAX_REVIEW_PROMPT_LENGTH = 1000;

function scrollStorageKey(workspaceId: string, lessonId: string): string {
  return `beez.lessonScroll.${workspaceId}.${lessonId}`;
}

function readSavedScroll(workspaceId: string, lessonId: string): number {
  try {
    const raw = window.localStorage.getItem(scrollStorageKey(workspaceId, lessonId));
    const value = raw === null ? 0 : Number.parseInt(raw, 10);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function LessonReaderPage() {
  const { workspaceId = '', lessonId = '' } = useParams();
  return <LessonReaderSession key={`${workspaceId}:${lessonId}`} workspaceId={workspaceId} lessonId={lessonId} />;
}

function LessonReaderSession({ workspaceId, lessonId }: { workspaceId: string; lessonId: string }) {
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const lessonQuery = useLesson(workspaceId, lessonId);
  const lessonsQuery = useLessons(workspaceId);
  const aiStatus = useAiStatus();
  const createQuizMutation = useCreateQuiz();
  const deleteMutation = useDeleteLesson();
  const generateMutation = useGenerateLesson();
  const qaMutation = useLessonQa(workspaceId, lessonId);
  const appendNotesMutation = useAppendQaAnswerToNotes(workspaceId, lessonId);
  const createReviewMutation = useCreateReviewItem();
  const { pushToast } = useToast();

  const queryClient = useQueryClient();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const frameLoadedRef = useRef(false);
  const deletedRef = useRef(false);
  const [panelMode, setPanelMode] = useState<'normal' | 'minimized' | 'maximized'>('normal');
  const [qaOpen, setQaOpen] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [selectedText, setSelectedText] = useState<string | null>(null);
  const [selectedExcerpt, setSelectedExcerpt] = useState<string | null>(null);
  const [savingSelectionReview, setSavingSelectionReview] = useState(false);
  const [savingReviewFor, setSavingReviewFor] = useState<string | null>(null);
  const [savingNotesFor, setSavingNotesFor] = useState<string | null>(null);
  const [regenOpen, setRegenOpen] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (deletedRef.current) {
        queryClient.removeQueries({ queryKey: lessonsKeys.detail(workspaceId, lessonId) });
      }
    };
  }, [lessonId, queryClient, workspaceId]);

  const offline = aiStatus.data?.available === false;

  const handleLessonNavigate = useCallback(
    (nextLessonId: string) => {
      navigate(`/w/${workspaceId}/lessons/${nextLessonId}`);
    },
    [navigate, workspaceId],
  );
  const handleReferenceNavigate = useCallback(
    (path: string) => {
      navigate(`/w/${workspaceId}/reference/${encodeReferencePath(path)}`);
    },
    [navigate, workspaceId],
  );
  const handleExternal = useCallback((url: string) => {
    void openExternalSafe(url);
  }, []);
  const handleBlocked = useCallback(() => {
    setBlocked(true);
  }, []);
  const handleSelection = useCallback((text: string) => {
    setSelectedText(text);
  }, []);
  const handleScroll = useCallback(
    (y: number) => {
      try {
        window.localStorage.setItem(scrollStorageKey(workspaceId, lessonId), String(Math.max(0, Math.round(y))));
      } catch {
        // Resuming scroll is a convenience; storage failures must not interrupt reading.
      }
    },
    [lessonId, workspaceId],
  );

  useLessonMessages({
    iframeRef,
    onLesson: handleLessonNavigate,
    onReference: handleReferenceNavigate,
    onExternal: handleExternal,
    onBlocked: handleBlocked,
    onSelection: handleSelection,
    onScroll: handleScroll,
  });

  const syncFrameTheme = useCallback(() => {
    if (!frameLoadedRef.current) return;
    const frameWindow = iframeRef.current?.contentWindow;
    if (!frameWindow) return;
    try {
      frameWindow.postMessage({ type: 'beez:theme', theme: resolvedTheme }, '*');
    } catch {
      // Frame may be tearing down; the next load syncs the theme again.
    }
  }, [resolvedTheme]);

  const handleFrameLoad = useCallback(() => {
    frameLoadedRef.current = true;
    syncFrameTheme();
    const savedY = readSavedScroll(workspaceId, lessonId);
    if (savedY > 0) {
      try {
        iframeRef.current?.contentWindow?.postMessage({ type: 'beez:scrollTo', y: savedY }, '*');
      } catch {
        // Ignore scroll restore failures; the lesson still renders at the top.
      }
    }
  }, [lessonId, syncFrameTheme, workspaceId]);

  useEffect(() => {
    syncFrameTheme();
  }, [syncFrameTheme]);

  const handleAsk = async (question: string, excerpt: string | null): Promise<boolean> => {
    setQaError(null);
    setPendingQuestion(question);
    try {
      await qaMutation.mutateAsync({
        question,
        ...(excerpt ? { selectedExcerpt: excerpt } : {}),
      });
      setSelectedExcerpt(null);
      setSelectedText(null);
      return true;
    } catch (error) {
      if (isApiError(error, 'AI_UNAVAILABLE') && offline) {
        setQaError(copy('reader.qa.offline'));
      } else {
        setQaError(errorMessage(error, 'Could not get an answer. Try again.'));
      }
      return false;
    } finally {
      setPendingQuestion(null);
    }
  };

  const handleAddSelectionToReview = () => {
    if (!selectedText || savingSelectionReview) return;
    setSavingSelectionReview(true);
    createReviewMutation.mutate(
      {
        workspaceId,
        body: {
          prompt: selectionToReviewPrompt(selectedText),
          correction: null,
          sourceRef: `lesson-${lessonId}`,
        },
      },
      {
        onSuccess: (response) => {
          pushToast({
            message: copy('review.form.toast.created', { itemNumber: response.item.itemNumber }),
            tone: 'success',
          });
          setSelectedText(null);
          setSelectedExcerpt(null);
        },
        onError: (error) => {
          pushToast({ message: errorMessage(error, copy('review.form.error.create')), tone: 'danger' });
        },
        onSettled: () => setSavingSelectionReview(false),
      },
    );
  };

  const handleSaveAnswerToReview = (message: LessonQaMessage, question: LessonQaMessage | null) => {
    if (savingReviewFor) return;
    setSavingReviewFor(message.id);
    const questionText = question?.text.trim() || `Explain this answer from Lesson ${lessonId}`;
    const correction = answerToReviewCorrection(message.text);
    createReviewMutation.mutate(
      {
        workspaceId,
        body: {
          prompt: questionText.slice(0, MAX_REVIEW_PROMPT_LENGTH),
          correction: correction.length > 0 ? correction : null,
          sourceRef: `lesson-${lessonId}`,
        },
      },
      {
        onSuccess: (response) => {
          pushToast({
            message: copy('reader.qa.toast.reviewSaved', { itemNumber: response.item.itemNumber }),
            tone: 'success',
          });
        },
        onError: (error) => {
          pushToast({ message: errorMessage(error, copy('reader.qa.error.review')), tone: 'danger' });
        },
        onSettled: () => setSavingReviewFor(null),
      },
    );
  };

  const handleAppendToNotes = (message: LessonQaMessage) => {
    if (savingNotesFor) return;
    setSavingNotesFor(message.id);
    appendNotesMutation.mutate(message.id, {
      onSuccess: () => pushToast({ message: copy('reader.qa.toast.notesSaved'), tone: 'success' }),
      onError: (error) => {
        pushToast({ message: errorMessage(error, copy('reader.qa.error.notes')), tone: 'danger' });
      },
      onSettled: () => setSavingNotesFor(null),
    });
  };

  return renderQueryState(lessonQuery, {
    LoadingStateView: (
      <div className="mx-auto flex w-full max-w-[740px] flex-col gap-4">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-7 w-2/3" />
        <div className="card p-4">
          <Skeleton className="h-4 w-1/2" />
        </div>
        <Skeleton className="h-[420px] w-full" />
      </div>
    ),
    ErrorStateView: (error) => {
      const notFound = isApiError(error, 'LESSON_NOT_FOUND');
      const missingWorkspace = isApiError(error, 'WORKSPACE_NOT_FOUND') || isApiError(error, 'WORKSPACE_DIR_MISSING');
      const tooLarge = isApiError(error, 'PAYLOAD_TOO_LARGE');
      const forbidden = isApiError(error, 'PATH_FORBIDDEN');

      return (
        <div className="mx-auto flex w-full max-w-[740px] flex-col gap-4">
          <Button variant="link" render={<Link to={`/w/${workspaceId}/lessons`} />}>
            <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
            {LABEL.lessonsBack}
          </Button>
          <h1 tabIndex={-1} className="type-h1 m-0 break-words">
            {copy('lessons.header.title')}
          </h1>
          {notFound ? (
            <AlertPanel
              tone="danger"
              action={
                <Button variant="secondary" render={<Link to={`/w/${workspaceId}/lessons`} />}>
                  {LABEL.referenceBack}
                </Button>
              }
            >
              {copy('reader.error.notfound', { lessonId })}
            </AlertPanel>
          ) : missingWorkspace ? (
            <ErrorPanel
              message={errorMessage(error, 'Workspace was not found.')}
              action={
                <Button variant="secondary" render={<Link to="/" />}>
                  {copy('shell.nav.workspaces')}
                </Button>
              }
            />
          ) : tooLarge || forbidden ? (
            <AlertPanel tone="danger">{errorMessage(error, copy('files.error.size'))}</AlertPanel>
          ) : (
            <ErrorPanel
              message={errorMessage(error, 'Could not load this lesson. Try again.')}
              onRetry={() => {
                void lessonQuery.refetch();
              }}
            />
          )}
        </div>
      );
    },
    SuccessStateView: ({ data }) => {
      const lesson = data.lesson;
      const quizzed = lesson.status === 'quizzed';
      const sortedLessons = orderLessonsByCourse(lessonsQuery.data?.lessons ?? []);
      const currentIndex = sortedLessons.findIndex((item) => item.id === lessonId);
      const previousLesson = currentIndex > 0 ? sortedLessons[currentIndex - 1] ?? null : null;
      const nextLesson =
        currentIndex >= 0 && currentIndex < sortedLessons.length - 1 ? sortedLessons[currentIndex + 1] ?? null : null;

      const handlePrint = () => {
        iframeRef.current?.contentWindow?.postMessage({ type: 'beez:print' }, '*');
      };

      const closeDeleteDialog = () => {
        if (deleteMutation.isPending) return;
        setDeleteOpen(false);
        setDeleteError(null);
      };

      const confirmDelete = () => {
        if (deleteMutation.isPending) return;
        setDeleteError(null);
        deleteMutation.mutate(
          { workspaceId, lessonId },
          {
            onSuccess: (response) => {
              deletedRef.current = true;
              pushToast({ message: copy('lessons.toast.deleted', { filename: response.filename }), tone: 'success' });
              setDeleteOpen(false);
              navigate(`/w/${workspaceId}/lessons`);
            },
            onError: (error) => {
              setDeleteError(errorMessage(error, copy('lessons.error.delete')));
            },
          },
        );
      };

      const startLessonQuiz = () => {
        setActionError(null);
        createQuizMutation.mutate(
          { workspaceId, body: { type: 'lesson_check', lessonId, topicTag: null } },
          {
            onSuccess: (response) => navigate(`/w/${workspaceId}/quiz/${response.quiz.id}`),
            onError: (error) => setActionError(errorMessage(error, 'Could not start a quiz for this lesson. Try again.')),
          },
        );
      };

      const closeRegenerateDialog = () => {
        if (generateMutation.isPending) return;
        setRegenOpen(false);
        setRegenError(null);
      };

      const submitRegenerate = (input: { depth: LessonDepth; refinementNote: string | null }) => {
        setRegenError(null);
        generateMutation.mutate(
          {
            workspaceId,
            body: {
              topicFocus: lesson.title.slice(0, 200),
              replaceLessonId: lessonId,
              depth: input.depth,
              refinementNote: input.refinementNote,
            },
          },
          {
            onSuccess: (response) => {
              setRegenOpen(false);
              setRegenError(null);
              setQaOpen(false);
              setQaError(null);
              setSelectedText(null);
              setSelectedExcerpt(null);
              pushToast({
                message: copy('reader.regen.toast', { filename: response.lesson.filename }),
                tone: 'success',
              });
            },
            onError: (error) => {
              if (
                isApiError(error, 'AI_UNAVAILABLE') ||
                isApiError(error, 'AI_RESPONSE_INVALID') ||
                isApiError(error, 'DISK_WRITE_FAILED') ||
                isApiError(error, 'INTERNAL_ERROR')
              ) {
                setRegenError(copy('reader.regen.error'));
                return;
              }
              setRegenError(errorMessage(error, 'Lesson regeneration failed. Try again.'));
            },
          },
        );
      };

      const openGeneralQa = () => {
        setSelectedExcerpt(null);
        setQaOpen(true);
      };

      return (
        <div className="mx-auto w-full max-w-[740px]">
          <div className="mb-4 flex flex-col gap-3">
            <div className="min-w-0">
              <Button variant="link" render={<Link to={`/w/${workspaceId}/lessons`} />}>
                <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
                {LABEL.lessonsBack}
              </Button>
              {lesson.course ? (
                <p className="type-label m-0 mt-2 break-words text-muted">
                  {lesson.course.role === 'overview'
                    ? copy('lessons.reader.overviewContext', {
                        section: lesson.course.sectionNumber,
                        title: lesson.course.sectionTitle,
                      })
                    : copy('lessons.reader.subsectionContext', {
                        section: lesson.course.sectionNumber,
                        number: lesson.course.subsectionNumber ?? '',
                        title: lesson.course.subsectionTitle ?? '',
                      })}
                </p>
              ) : null}
              <h1 tabIndex={-1} className="type-h1 m-0 mt-1.5 break-words text-[26px]">
                {lesson.numberPadded} · {lesson.title}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusChip
                  tone={quizzed ? 'success' : 'neutral'}
                  icon={quizzed ? CheckCircle2 : BookOpen}
                  label={quizzed ? LABEL.quizzedStatus : LABEL.savedStatus}
                />
                {lesson.topicTag ? <span className="type-label text-muted">{lesson.topicTag}</span> : null}
                <span className="type-label inline-flex items-center gap-1 text-muted tabular">
                  <Clock size={14} strokeWidth={2} aria-hidden="true" />
                  {copy('lessons.estimatedTime', { minutes: lesson.estimatedMinutes })}
                </span>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={handlePrint} aria-label={ARIA.readerPrint}>
                <Printer size={16} strokeWidth={2} aria-hidden="true" />
                {copy('reader.action.print')}
              </Button>
              <Button
                variant="secondary"
                onClick={startLessonQuiz}
                disabled={offline}
                loading={createQuizMutation.isPending}
                title={offline ? LABEL.quizThisLessonOffline : undefined}
              >
                <ListChecks size={16} strokeWidth={2} aria-hidden="true" />
                {LABEL.quizThisLesson}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setRegenError(null);
                  setRegenOpen(true);
                }}
                disabled={offline}
                title={offline ? copy('reader.regen.offline') : undefined}
              >
                <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />
                {copy('reader.regen.action')}
              </Button>
              <Button onClick={openGeneralQa} aria-expanded={qaOpen}>
                <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />
                {copy('reader.action.ask')}
              </Button>
              <Button
                variant="subtle-danger"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
              >
                <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                {copy('lessons.action.delete')}
              </Button>
            </div>
          </div>

          {sortedLessons.length > 0 ? (
            <nav
              aria-label={copy('reader.nav.label')}
              className="mb-4 flex flex-wrap items-center justify-between gap-2"
            >
              {previousLesson ? (
                <Button
                  variant="secondary"
                  className="min-h-[36px] px-3.5 py-1.5 text-[13px]"
                  render={<Link to={`/w/${workspaceId}/lessons/${previousLesson.id}`} />}
                  aria-label={copy('reader.prevNamed', {
                    numberPadded: previousLesson.numberPadded,
                    title: previousLesson.title,
                  })}
                  title={copy('reader.prevNamed', {
                    numberPadded: previousLesson.numberPadded,
                    title: previousLesson.title,
                  })}
                >
                  <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" />
                  {copy('reader.prev')}
                </Button>
              ) : (
                <span />
              )}
              {nextLesson ? (
                <Button
                  variant="secondary"
                  className="min-h-[36px] px-3.5 py-1.5 text-[13px]"
                  render={<Link to={`/w/${workspaceId}/lessons/${nextLesson.id}`} />}
                  aria-label={copy('reader.nextNamed', {
                    numberPadded: nextLesson.numberPadded,
                    title: nextLesson.title,
                  })}
                  title={copy('reader.nextNamed', {
                    numberPadded: nextLesson.numberPadded,
                    title: nextLesson.title,
                  })}
                >
                  {copy('reader.next')}
                  <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
                </Button>
              ) : null}
            </nav>
          ) : null}

          {offline ? <p className="type-label mb-3 text-warning">{LABEL.quizThisLessonOffline}</p> : null}

          {actionError ? (
            <AlertPanel tone="danger" className="mb-4">
              {actionError}
            </AlertPanel>
          ) : null}

          {lesson.primarySource ? (
            <div className="card mb-5 flex flex-col gap-2 p-4 md:p-5">
              <p className="type-label m-0 text-muted">{LABEL.primarySource}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="type-h2 break-words">{lesson.primarySource.title}</span>
                {lesson.primarySource.url && isHttpsUrl(lesson.primarySource.url) ? (
                  <Button
                    variant="link"
                    className="min-w-0 text-left"
                    onClick={() => {
                      void openExternalSafe(lesson.primarySource?.url ?? '');
                    }}
                  >
                    <span className="type-mono break-all">{lesson.primarySource.url}</span>
                    <ExternalLink size={16} strokeWidth={2} aria-hidden="true" />
                  </Button>
                ) : lesson.primarySource.url ? (
                  <span className="type-mono break-all text-muted">{lesson.primarySource.url}</span>
                ) : null}
              </div>
              {lesson.primarySource.note ? <p className="type-body m-0 text-muted">{lesson.primarySource.note}</p> : null}
            </div>
          ) : null}

          {blocked ? (
            <AlertPanel
              tone="warning"
              icon={ShieldAlert}
              className="mb-4"
              action={
                <Button variant="secondary" onClick={() => setBlocked(false)}>
                  {LABEL.dismiss}
                </Button>
              }
            >
              {copy('reader.alert.blocked')}
            </AlertPanel>
          ) : null}

          {selectedText ? (
            <section
              className="card mb-4 flex flex-col gap-2.5 p-4"
              aria-label={copy('reader.selection.heading')}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="type-label m-0 font-semibold text-muted">{copy('reader.selection.heading')}</p>
                <IconButton
                  label={copy('reader.selection.dismiss')}
                  className="-mt-2 -mr-2 h-9 w-9 shrink-0"
                  onClick={() => setSelectedText(null)}
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </IconButton>
              </div>
              <p className="type-body m-0 line-clamp-3 break-words text-ink">“{selectedText}”</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  className="min-h-[36px] px-4 py-1.5 text-[13px]"
                  onClick={() => {
                    setSelectedExcerpt(selectedText);
                    setQaOpen(true);
                  }}
                >
                  <MessageSquare size={15} strokeWidth={2} aria-hidden="true" />
                  {copy('reader.selection.ask')}
                </Button>
                <Button
                  variant="secondary"
                  className="min-h-[36px] px-4 py-1.5 text-[13px]"
                  loading={savingSelectionReview}
                  onClick={handleAddSelectionToReview}
                >
                  <BookmarkPlus size={15} strokeWidth={2} aria-hidden="true" />
                  {copy('reader.selection.addReview')}
                </Button>
              </div>
            </section>
          ) : null}

          <div className="paper-frame lesson-panel" data-mode={panelMode}>
            <div className="lesson-panel-bar">
              <div className="flex min-w-0 items-center gap-2">
                <BookOpen size={16} strokeWidth={2} className="shrink-0 text-muted" aria-hidden="true" />
                <span className="type-label truncate text-muted">
                  {panelMode === 'minimized' ? copy('reader.lesson.minimized') : copy('reader.lesson.label')}
                  {panelMode === 'minimized' ? <span className="text-ink"> · {lesson.title}</span> : null}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <IconButton
                  label={panelMode === 'minimized' ? ARIA.lessonRestore : ARIA.lessonMinimize}
                  aria-pressed={panelMode === 'minimized'}
                  onClick={() => setPanelMode((mode) => (mode === 'minimized' ? 'normal' : 'minimized'))}
                >
                  {panelMode === 'minimized' ? (
                    <ChevronUp size={16} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Minus size={16} strokeWidth={2} aria-hidden="true" />
                  )}
                </IconButton>
                <IconButton
                  label={panelMode === 'maximized' ? ARIA.lessonUnmaximize : ARIA.lessonMaximize}
                  aria-pressed={panelMode === 'maximized'}
                  onClick={() => setPanelMode((mode) => (mode === 'maximized' ? 'normal' : 'maximized'))}
                >
                  {panelMode === 'maximized' ? (
                    <Minimize2 size={16} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Maximize2 size={16} strokeWidth={2} aria-hidden="true" />
                  )}
                </IconButton>
              </div>
            </div>
            <iframe
              ref={iframeRef}
              srcDoc={lesson.sanitizedHtml}
              sandbox="allow-scripts allow-modals"
              title="Lesson content"
              onLoad={handleFrameLoad}
              className={
                panelMode === 'minimized'
                  ? 'hidden'
                  : panelMode === 'maximized'
                    ? 'block min-h-0 w-full flex-1 border-0'
                    : 'block h-[calc(100vh-410px)] min-h-[280px] w-full border-0'
              }
            />
          </div>

          <LessonQaDrawer
            open={qaOpen}
            onOpenChange={setQaOpen}
            workspaceId={workspaceId}
            lessonId={lessonId}
            pending={qaMutation.isPending}
            pendingQuestion={pendingQuestion}
            error={qaError}
            offline={offline}
            selectedExcerpt={selectedExcerpt}
            onClearSelection={() => setSelectedExcerpt(null)}
            onAsk={handleAsk}
            savingReviewFor={savingReviewFor}
            savingNotesFor={savingNotesFor}
            onSaveToReview={handleSaveAnswerToReview}
            onAppendToNotes={handleAppendToNotes}
          />

          {regenOpen ? (
            <RegenerateLessonDialog
              filename={lesson.filename}
              pending={generateMutation.isPending}
              offline={offline}
              error={regenError}
              onSubmit={submitRegenerate}
              onClose={closeRegenerateDialog}
            />
          ) : null}

          <ConfirmDialog
            open={deleteOpen}
            onOpenChange={(next) => {
              if (!next) closeDeleteDialog();
            }}
            title={copy('lessons.delete.title')}
            body={
              <div className="flex flex-col gap-3">
                <p className="m-0">{copy('lessons.delete.body', { filename: lesson.filename })}</p>
                {deleteError ? <AlertPanel tone="danger">{deleteError}</AlertPanel> : null}
              </div>
            }
            confirmLabel={copy('lessons.action.delete')}
            tone="danger"
            pending={deleteMutation.isPending}
            onConfirm={confirmDelete}
            onCancel={closeDeleteDialog}
          />
        </div>
      );
    },
  });
}
