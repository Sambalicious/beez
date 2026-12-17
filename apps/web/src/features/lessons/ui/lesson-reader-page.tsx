import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronUp,
  Clock,
  ExternalLink,
  ListChecks,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Printer,
  ShieldAlert,
  Trash2,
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
import { useCreateQuiz } from '../../quiz/hooks/useCreateQuiz';
import { encodeReferencePath } from '../domain/lesson-links';
import { useDeleteLesson } from '../hooks/useDeleteLesson';
import { useLesson } from '../hooks/useLesson';
import { lessonsKeys } from '../hooks/lessonsKeys';
import { useLessonMessages } from '../hooks/useLessonMessages';
import { useLessonQa } from '../hooks/useLessonQa';
import { LessonQaDrawer, type QaMessage } from './lesson-qa-drawer';

export function LessonReaderPage() {
  const { workspaceId = '', lessonId = '' } = useParams();
  return <LessonReaderSession key={`${workspaceId}:${lessonId}`} workspaceId={workspaceId} lessonId={lessonId} />;
}

function LessonReaderSession({ workspaceId, lessonId }: { workspaceId: string; lessonId: string }) {
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const lessonQuery = useLesson(workspaceId, lessonId);
  const aiStatus = useAiStatus();
  const createQuizMutation = useCreateQuiz();
  const deleteMutation = useDeleteLesson();
  const qaMutation = useLessonQa(workspaceId, lessonId);
  const { pushToast } = useToast();

  const queryClient = useQueryClient();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const frameLoadedRef = useRef(false);
  const nextMessageId = useRef(0);
  const deletedRef = useRef(false);
  const [panelMode, setPanelMode] = useState<'normal' | 'minimized' | 'maximized'>('normal');
  const [qaOpen, setQaOpen] = useState(false);
  const [messages, setMessages] = useState<QaMessage[]>([]);
  const [qaError, setQaError] = useState<string | null>(null);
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

  useLessonMessages({
    iframeRef,
    onLesson: handleLessonNavigate,
    onReference: handleReferenceNavigate,
    onExternal: handleExternal,
    onBlocked: handleBlocked,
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
  }, [syncFrameTheme]);

  useEffect(() => {
    syncFrameTheme();
  }, [syncFrameTheme]);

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
          { workspaceId, body: { type: 'lesson_check', lessonId } },
          {
            onSuccess: (response) => navigate(`/w/${workspaceId}/quiz/${response.quiz.id}`),
            onError: (error) => setActionError(errorMessage(error, 'Could not start a quiz for this lesson. Try again.')),
          },
        );
      };

      const handleAsk = async (question: string): Promise<boolean> => {
        setQaError(null);
        nextMessageId.current += 1;
        setMessages((current) => [...current, { id: nextMessageId.current, role: 'user', text: question }]);
        try {
          const response = await qaMutation.mutateAsync(question);
          nextMessageId.current += 1;
          setMessages((current) => [
            ...current,
            {
              id: nextMessageId.current,
              role: 'assistant',
              text: response.answerMarkdown,
              citedSources: response.citedSources,
            },
          ]);
          return true;
        } catch (error) {
          if (isApiError(error, 'AI_UNAVAILABLE')) {
            setQaError(copy('reader.qa.offline'));
          } else {
            setQaError(errorMessage(error, 'Could not get an answer. Try again.'));
          }
          return false;
        }
      };

      return (
        <div className="mx-auto w-full max-w-[740px]">
          <div className="mb-4 flex flex-col gap-3">
            <div className="min-w-0">
              <Button variant="link" render={<Link to={`/w/${workspaceId}/lessons`} />}>
                <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
                {LABEL.lessonsBack}
              </Button>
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
              <Button onClick={() => setQaOpen(true)} aria-expanded={qaOpen}>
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
            lessonId={lessonId}
            messages={messages}
            pending={qaMutation.isPending}
            error={qaError}
            offline={offline}
            onAsk={handleAsk}
          />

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
