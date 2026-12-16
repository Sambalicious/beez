import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { LessonSummary } from '@beez/contracts';
import { ArrowUpRight, BookOpen, CheckCircle2, Sparkles, TriangleAlert } from 'lucide-react';
import { copy, LABEL } from '../../../shared/copy/copy';
import { errorMessage, isApiError } from '../../../shared/api/client';
import { formatDate } from '../../../shared/format';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { TextField } from '../../../shared/ui/field';
import { SkeletonCard } from '../../../shared/ui/skeleton';
import { EmptyState, ErrorPanel, PageHeading, SectionHeading } from '../../../shared/ui/states';
import { StatusChip } from '../../../shared/ui/status-chip';
import { useToast } from '../../../shared/ui/toast';
import { useAiStatus } from '../../ai/hooks/useAiStatus';
import { useLessons } from '../hooks/useLessons';
import { useGenerateLesson } from '../hooks/useGenerateLesson';

type GenerateErrorState =
  | { kind: 'failed' }
  | { kind: 'conflict'; message: string }
  | { kind: 'other'; message: string }
  | null;

const MAX_TOPIC_LENGTH = 200;

export function LessonsPage() {
  const { workspaceId = '' } = useParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const lessonsQuery = useLessons(workspaceId);
  const aiStatus = useAiStatus();
  const generateMutation = useGenerateLesson();

  const [topic, setTopic] = useState('');
  const [generateError, setGenerateError] = useState<GenerateErrorState>(null);

  const offline = aiStatus.data?.available === false;
  const conflict = generateError?.kind === 'conflict';

  const submitGenerate = () => {
    setGenerateError(null);
    const focus = topic.trim();
    generateMutation.mutate(
      { workspaceId, body: { topicFocus: focus.length > 0 ? focus : null } },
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

  const lessons = lessonsQuery.data?.lessons ?? [];
  const generating = generateMutation.isPending;
  const isEmpty = !lessonsQuery.isPending && !lessonsQuery.isError && lessons.length === 0;
  const canGenerate = !generating && !offline && !conflict;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canGenerate) return;
    submitGenerate();
  };

  const handleGenerate = () => {
    if (!canGenerate) return;
    submitGenerate();
  };

  return (
    <div>
      <PageHeading>{copy('lessons.header.title')}</PageHeading>

      <div className="flex flex-col gap-6">
        <section className="card card-feature flex flex-col gap-4 p-5 md:p-7" aria-labelledby="lesson-generator-heading">
          <div className="flex items-center gap-3.5">
            <span className="icon-tile">
              <Sparkles size={19} strokeWidth={1.75} aria-hidden="true" />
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
              disabled={generating || offline}
              onChange={(event) => setTopic(event.target.value)}
            />
            {!isEmpty ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="submit"
                  loading={generating}
                  disabled={offline || conflict}
                  aria-describedby={offline ? 'lessons-offline-note' : undefined}
                >
                  <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
                  {copy('lessons.generator.action')}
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
                <Button variant="secondary" onClick={submitGenerate} disabled={offline}>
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
        </section>

        {lessonsQuery.isPending ? (
          <div className="grid gap-5 md:grid-cols-2">
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
          </div>
        ) : lessonsQuery.isError ? (
          <ErrorPanel
            message={errorMessage(lessonsQuery.error, 'Could not load lessons. Try again.')}
            onRetry={() => {
              void lessonsQuery.refetch();
            }}
          />
        ) : isEmpty ? (
          <EmptyState
            heading={copy('lessons.empty.heading')}
            actions={
              <Button
                onClick={handleGenerate}
                loading={generating}
                disabled={offline || conflict}
                aria-describedby={offline ? 'lessons-offline-note' : undefined}
              >
                {copy('lessons.empty.action')}
              </Button>
            }
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {lessons.map((lesson) => (
              <LessonRow key={lesson.id} workspaceId={workspaceId} lesson={lesson} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function LessonRow({ workspaceId, lesson }: { workspaceId: string; lesson: LessonSummary }) {
  const quizzed = lesson.status === 'quizzed';
  return (
    <Link
      to={`/w/${workspaceId}/lessons/${lesson.id}`}
      className="card card-interactive group relative flex min-w-0 flex-col gap-3 overflow-hidden p-5"
      aria-label={`${lesson.numberPadded} ${lesson.title}`}
    >
      <span
        aria-hidden="true"
        className="stage-watermark pointer-events-none absolute -right-1 -bottom-4 hidden text-[92px] sm:block"
      >
        {lesson.numberPadded}
      </span>
      <div className="relative flex items-center justify-between gap-2">
        <span className="type-mono inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-line bg-subtle px-2.5 py-1 text-accent">
          {lesson.numberPadded}
        </span>
        <div className="flex items-center gap-2">
          <StatusChip
            tone={quizzed ? 'success' : 'info'}
            icon={quizzed ? CheckCircle2 : BookOpen}
            label={quizzed ? LABEL.quizzedStatus : LABEL.savedStatus}
          />
          <span className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-pill)] border border-line bg-subtle text-muted transition-colors group-hover:border-accent/40 group-hover:bg-accent-soft group-hover:text-accent">
            <ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" />
          </span>
        </div>
      </div>
      <h2 className="type-h1 relative m-0 line-clamp-2 text-[23px] [overflow-wrap:anywhere]">{lesson.title}</h2>
      <div className="relative flex flex-wrap items-center gap-x-2 gap-y-1 type-label text-muted">
        {lesson.topicTag ? <span className="break-words">{lesson.topicTag}</span> : null}
        {lesson.topicTag ? <span aria-hidden="true">·</span> : null}
        <span className="tabular">{formatDate(lesson.mtimeIso)}</span>
      </div>
    </Link>
  );
}
