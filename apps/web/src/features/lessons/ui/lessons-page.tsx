import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { LessonSummary } from '@beez/contracts';
import { ArrowUpRight, BookOpen, CheckCircle2, Clock, Layers, Sparkles, Trash2, TriangleAlert } from 'lucide-react';
import { copy, LABEL } from '../../../shared/copy/copy';
import { errorMessage, isApiError } from '../../../shared/errors';
import { formatDate } from '../../../shared/format';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog';
import { TextField } from '../../../shared/ui/field';
import { SkeletonCard } from '../../../shared/ui/skeleton';
import { EmptyState, ErrorPanel, PageHeading, SectionHeading } from '../../../shared/ui/states';
import { renderQueryState } from '../../../shared/ui/render-query-state';
import { StatusChip } from '../../../shared/ui/status-chip';
import { useToast } from '../../../shared/ui/toast';
import { useAiStatus } from '../../ai/hooks/useAiStatus';
import { useLessons } from '../hooks/useLessons';
import { useCourseRun } from '../hooks/useCourseRun';
import { useDeleteLesson } from '../hooks/useDeleteLesson';
import { useGenerateLesson } from '../hooks/useGenerateLesson';
import { useStartCourseRun } from '../hooks/useStartCourseRun';
import { CourseRunPanel } from './course-run-panel';

type GenerateErrorState =
  | { kind: 'failed' }
  | { kind: 'conflict'; message: string }
  | { kind: 'other'; message: string }
  | null;

const MAX_TOPIC_LENGTH = 200;
const MAX_COURSE_URL_LENGTH = 500;

export function LessonsPage() {
  const { workspaceId = '' } = useParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const lessonsQuery = useLessons(workspaceId);
  const courseRunQuery = useCourseRun(workspaceId);
  const aiStatus = useAiStatus();
  const generateMutation = useGenerateLesson();
  const startCourseMutation = useStartCourseRun();
  const deleteMutation = useDeleteLesson();

  const [topic, setTopic] = useState('');
  const [courseUrl, setCourseUrl] = useState('');
  const [generateError, setGenerateError] = useState<GenerateErrorState>(null);
  const [courseError, setCourseError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LessonSummary | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const lessons = lessonsQuery.data?.lessons ?? [];
  const run = courseRunQuery.data?.run ?? null;
  const runActive = run?.status === 'running';
  const offline = aiStatus.data?.available === false;
  const conflict = generateError?.kind === 'conflict';
  const generating = generateMutation.isPending;
  const startingCourse = startCourseMutation.isPending;
  const isEmpty = !lessonsQuery.isPending && !lessonsQuery.isError && lessons.length === 0;
  const canGenerate = !generating && !startingCourse && !runActive && !offline && !conflict;
  const canStartCourse =
    !generating && !startingCourse && !runActive && !offline && courseUrl.trim().length > 0;

  const submitGenerate = () => {
    if (generating || startingCourse || runActive || offline) return;
    setGenerateError(null);
    setCourseError(null);
    const focus = topic.trim();
    const courseLink = courseUrl.trim();
    generateMutation.mutate(
      {
        workspaceId,
        body: {
          topicFocus: focus.length > 0 ? focus : null,
          ...(courseLink.length > 0 ? { courseUrl: courseLink } : {}),
        },
      },
      {
        onSuccess: (response) => {
          pushToast({ message: copy('lessons.toast.generated', { filename: response.lesson.filename }), tone: 'success' });
          navigate(`/w/${workspaceId}/lessons/${response.lesson.id}`);
        },
        onError: (error) => {
          if (isApiError(error, 'GENERATION_IN_PROGRESS')) {
            setGenerateError({ kind: 'conflict', message: errorMessage(error, 'Lesson generation is already in progress for this workspace.') });
            return;
          }
          if (
            isApiError(error, 'AI_UNAVAILABLE') ||
            isApiError(error, 'AI_RESPONSE_INVALID') ||
            isApiError(error, 'DISK_WRITE_FAILED') ||
            isApiError(error, 'INTERNAL_ERROR')
          ) {
            setGenerateError({ kind: 'failed' });
            return;
          }
          setGenerateError({ kind: 'other', message: errorMessage(error, copy('lessons.error.generate')) });
        },
      },
    );
  };

  const submitWholeCourse = () => {
    const courseLink = courseUrl.trim();
    const focus = topic.trim();
    setCourseError(null);
    setGenerateError(null);
    startCourseMutation.mutate(
      {
        workspaceId,
        body: {
          courseUrl: courseLink,
          topicFocus: focus.length > 0 ? focus : null,
        },
      },
      {
        onError: (error) => {
          setCourseError(errorMessage(error, copy('lessons.courseRun.error.start')));
        },
      },
    );
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canGenerate) return;
    submitGenerate();
  };

  const handleGenerate = () => {
    if (!canGenerate) return;
    submitGenerate();
  };

  const handleGenerateWholeCourse = () => {
    if (!canStartCourse) return;
    submitWholeCourse();
  };

  const closeDeleteDialog = () => {
    if (deleteMutation.isPending) return;
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const confirmDelete = () => {
    if (!deleteTarget || deleteMutation.isPending) return;
    const target = deleteTarget;
    setDeleteError(null);
    deleteMutation.mutate(
      { workspaceId, lessonId: target.id },
      {
        onSuccess: (response) => {
          pushToast({ message: copy('lessons.toast.deleted', { filename: response.filename }), tone: 'success' });
          setDeleteTarget(null);
          setDeleteError(null);
        },
        onError: (error) => {
          setDeleteError(errorMessage(error, copy('lessons.error.delete')));
        },
      },
    );
  };

  return (
    <div>
      <PageHeading>{copy('lessons.header.title')}</PageHeading>

      <div className="flex flex-col gap-6">
        <section className="card flex flex-col gap-4 p-5 md:p-6" aria-labelledby="lesson-generator-heading">
          <div className="flex items-center gap-3.5">
            <span className="icon-tile">
              <Sparkles size={19} strokeWidth={2} aria-hidden="true" />
            </span>
            <SectionHeading>
              <span id="lesson-generator-heading">{copy('lessons.generator.heading')}</span>
            </SectionHeading>
          </div>
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
            <TextField
              label={copy('lessons.generator.label')}
              value={topic}
              maxLength={MAX_TOPIC_LENGTH}
              helper={LABEL.topicHelper}
              disabled={generating || startingCourse || offline}
              onChange={(event) => setTopic(event.target.value)}
            />
            <TextField
              label={copy('lessons.generator.courseLabel')}
              value={courseUrl}
              type="url"
              inputMode="url"
              maxLength={MAX_COURSE_URL_LENGTH}
              placeholder={copy('lessons.generator.coursePlaceholder')}
              helper={copy('lessons.generator.courseHelper')}
              disabled={generating || startingCourse || offline}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(event) => {
                setCourseUrl(event.target.value);
                if (courseError) setCourseError(null);
              }}
            />
            {!isEmpty ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="submit"
                  loading={generating}
                  disabled={offline || conflict || startingCourse || runActive}
                  aria-describedby={offline ? 'lessons-offline-note' : undefined}
                >
                  <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
                  {copy('lessons.generator.action')}
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleGenerateWholeCourse}
                  loading={startingCourse}
                  disabled={!canStartCourse}
                >
                  <Layers size={16} strokeWidth={2} aria-hidden="true" />
                  {copy('lessons.generator.courseAction')}
                </Button>
              </div>
            ) : null}
          </form>

          {offline ? (
            <p id="lessons-offline-note" className="type-label m-0 text-warning">
              {copy('lessons.offline.note')}
            </p>
          ) : null}

          {generating ? (
            <AlertPanel tone="info" icon={Sparkles}>
              <span role="status" aria-live="polite">
                {LABEL.generating}
              </span>
            </AlertPanel>
          ) : null}

          {generateError?.kind === 'conflict' ? (
            <AlertPanel
              tone="warning"
              icon={TriangleAlert}
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setGenerateError(null);
                    submitGenerate();
                  }}
                  disabled={offline || startingCourse || runActive}
                >
                  {LABEL.tryAgain}
                </Button>
              }
            >
              {generateError.message}
            </AlertPanel>
          ) : null}

          {generateError?.kind === 'failed' ? (
            <AlertPanel
              tone="danger"
              action={
                <Button
                  variant="secondary"
                  onClick={submitGenerate}
                  disabled={offline || startingCourse || runActive}
                >
                  {LABEL.tryAgain}
                </Button>
              }
            >
              {copy('lessons.error.generate')}
            </AlertPanel>
          ) : null}

          {generateError?.kind === 'other' ? (
            <AlertPanel tone="danger">{generateError.message}</AlertPanel>
          ) : null}

          {courseError ? <AlertPanel tone="danger">{courseError}</AlertPanel> : null}
        </section>

        {run ? <CourseRunPanel workspaceId={workspaceId} run={run} /> : null}
        {courseRunQuery.isError ? (
          <AlertPanel tone="danger">
            {errorMessage(courseRunQuery.error, copy('lessons.courseRun.error.status'))}
          </AlertPanel>
        ) : null}

        {renderQueryState(lessonsQuery, {
          LoadingStateView: (
            <div className="grid gap-4 md:grid-cols-2">
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
            </div>
          ),
          ErrorStateView: (error) => (
            <ErrorPanel
              message={errorMessage(error, 'Could not load lessons. Try again.')}
              onRetry={() => {
                void lessonsQuery.refetch();
              }}
            />
          ),
          EmptyStateView: (
            <EmptyState
              heading={copy('lessons.empty.heading')}
              actions={
                <>
                  <Button
                    onClick={handleGenerate}
                    loading={generating}
                    disabled={offline || conflict || startingCourse || runActive}
                    aria-describedby={offline ? 'lessons-offline-note' : undefined}
                  >
                    {copy('lessons.empty.action')}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={handleGenerateWholeCourse}
                    loading={startingCourse}
                    disabled={!canStartCourse}
                  >
                    <Layers size={16} strokeWidth={2} aria-hidden="true" />
                    {copy('lessons.generator.courseAction')}
                  </Button>
                </>
              }
            />
          ),
          isEmpty: (data) => data.lessons.length === 0,
          SuccessStateView: ({ data }) => (
            <div className="grid gap-5 md:grid-cols-2">
              {data.lessons.map((lesson) => (
                <LessonRow
                  key={lesson.id}
                  workspaceId={workspaceId}
                  lesson={lesson}
                  onDelete={(target) => {
                    setDeleteError(null);
                    setDeleteTarget(target);
                  }}
                />
              ))}
            </div>
          ),
        })}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(next) => {
          if (!next) closeDeleteDialog();
        }}
        title={copy('lessons.delete.title')}
        body={
          <div className="flex flex-col gap-3">
            <p className="m-0">
              {copy('lessons.delete.body', { filename: deleteTarget?.filename ?? '' })}
            </p>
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
}

function LessonRow({
  workspaceId,
  lesson,
  onDelete,
}: {
  workspaceId: string;
  lesson: LessonSummary;
  onDelete: (lesson: LessonSummary) => void;
}) {
  const quizzed = lesson.status === 'quizzed';
  return (
    <article className="card card-interactive group relative flex min-w-0 flex-col gap-3 p-5">
      <Link
        to={`/w/${workspaceId}/lessons/${lesson.id}`}
        className="flex min-w-0 flex-col gap-3 after:absolute after:inset-0 after:rounded-[var(--radius-md)] after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent"
        aria-label={`${lesson.numberPadded} ${lesson.title}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="type-mono inline-flex items-center gap-1.5 rounded-full bg-fill px-2.5 py-1 text-ink">
            {lesson.numberPadded}
          </span>
          <div className="flex items-center gap-2">
            <StatusChip
              tone={quizzed ? 'success' : 'info'}
              icon={quizzed ? CheckCircle2 : BookOpen}
              label={quizzed ? LABEL.quizzedStatus : LABEL.savedStatus}
            />
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-fill text-muted transition-colors group-hover:bg-accent-soft group-hover:text-ink">
              <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
            </span>
          </div>
        </div>
        <h2 className="type-h1 m-0 line-clamp-2 text-[20px] [overflow-wrap:anywhere]">{lesson.title}</h2>
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 type-label text-muted">
          {lesson.topicTag ? <span className="break-words">{lesson.topicTag}</span> : null}
          {lesson.topicTag ? <span aria-hidden="true">·</span> : null}
          <span className="inline-flex items-center gap-1 tabular">
            <Clock size={13} strokeWidth={2} aria-hidden="true" />
            {copy('lessons.estimatedTime', { minutes: lesson.estimatedMinutes })}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular">{formatDate(lesson.mtimeIso)}</span>
        </div>
        <Button
          variant="subtle-danger"
          onClick={() => onDelete(lesson)}
          aria-label={copy('lessons.action.deleteNamed', {
            numberPadded: lesson.numberPadded,
            title: lesson.title,
          })}
          className="relative z-10 min-h-[32px] shrink-0 px-2.5 py-1 text-[13px]"
        >
          <Trash2 size={14} strokeWidth={2} aria-hidden="true" />
          {copy('lessons.action.delete')}
        </Button>
      </div>
    </article>
  );
}
