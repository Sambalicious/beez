import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { LessonSummary } from '@beez/contracts';
import { BookOpen, CheckCircle2, Sparkles, TriangleAlert } from 'lucide-react';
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

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (generateMutation.isPending || offline || conflict) return;
    submitGenerate();
  };

  const lessons = lessonsQuery.data?.lessons ?? [];
  const generating = generateMutation.isPending;

  return (
    <div>
      <PageHeading>{copy('lessons.header.title')}</PageHeading>

      <div className="flex flex-col gap-4">
        <section className="card flex flex-col gap-4 p-4 md:p-6" aria-labelledby="lesson-generator-heading">
          <SectionHeading>
            <span id="lesson-generator-heading">{copy('lessons.generator.heading')}</span>
          </SectionHeading>
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
            <TextField
              label={copy('lessons.generator.label')}
              value={topic}
              maxLength={MAX_TOPIC_LENGTH}
              helper={LABEL.topicHelper}
              disabled={generating || offline}
              onChange={(event) => setTopic(event.target.value)}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                loading={generating}
                disabled={offline || conflict}
                aria-describedby={offline ? 'lessons-offline-note' : undefined}
              >
                <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
                {copy('lessons.generator.action')}
              </Button>
              {offline ? (
                <p id="lessons-offline-note" className="type-label m-0 text-warning">
                  {copy('lessons.offline.note')}
                </p>
              ) : null}
            </div>
          </form>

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
          <div className="grid gap-4 md:grid-cols-2">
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
        ) : lessons.length === 0 ? (
          <EmptyState
            heading={copy('lessons.empty.heading')}
            body={LABEL.topicHelper}
            actions={
              <>
                <Button
                  onClick={submitGenerate}
                  loading={generating}
                  disabled={offline || conflict}
                  aria-describedby={offline ? 'lessons-offline-note' : undefined}
                >
                  {copy('lessons.empty.action')}
                </Button>
                {offline ? (
                  <p id="lessons-offline-note" className="type-label m-0 text-warning">
                    {copy('lessons.offline.note')}
                  </p>
                ) : null}
              </>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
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
      className="card card-raised flex min-w-0 flex-col gap-2 p-4 hover:bg-subtle"
      aria-label={`${lesson.numberPadded} ${lesson.title}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="type-mono shrink-0 text-muted">{lesson.numberPadded}</span>
        <StatusChip
          tone={quizzed ? 'success' : 'info'}
          icon={quizzed ? CheckCircle2 : BookOpen}
          label={quizzed ? LABEL.quizzedStatus : LABEL.savedStatus}
        />
      </div>
      <h2 className="type-h2 m-0 line-clamp-2 [overflow-wrap:anywhere]">{lesson.title}</h2>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 type-label text-muted">
        {lesson.topicTag ? <span className="break-words">{lesson.topicTag}</span> : null}
        {lesson.topicTag ? <span aria-hidden="true">·</span> : null}
        <span className="tabular">{formatDate(lesson.mtimeIso)}</span>
      </div>
    </Link>
  );
}
