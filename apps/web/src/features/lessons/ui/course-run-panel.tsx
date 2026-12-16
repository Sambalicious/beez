import { useEffect, useState } from 'react';
import type { CourseRun, CourseRunStatus } from '@beez/contracts';
import {
  CheckCircle2,
  Layers,
  Loader2,
  PauseCircle,
  Play,
  SkipForward,
  Square,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { copy, type CopyKey } from '../../../shared/copy/copy';
import { errorMessage } from '../../../shared/errors';
import { pluralize } from '../../../shared/format';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { StatusChip, type StatusTone } from '../../../shared/ui/status-chip';
import { useResumeCourseRun } from '../hooks/useResumeCourseRun';
import { useStopCourseRun } from '../hooks/useStopCourseRun';

const STATUS_META = {
  running: { tone: 'info', icon: Loader2, label: 'lessons.courseRun.status.running' },
  paused: { tone: 'warning', icon: PauseCircle, label: 'lessons.courseRun.status.paused' },
  interrupted: { tone: 'warning', icon: TriangleAlert, label: 'lessons.courseRun.status.interrupted' },
  completed: { tone: 'success', icon: CheckCircle2, label: 'lessons.courseRun.status.completed' },
  stopped: { tone: 'neutral', icon: Square, label: 'lessons.courseRun.status.stopped' },
} satisfies Record<CourseRunStatus, { tone: StatusTone; icon: LucideIcon; label: CopyKey }>;

type PendingAction = 'retry' | 'continue' | 'resume' | 'stop' | null;

export function CourseRunPanel({ workspaceId, run }: { workspaceId: string; run: CourseRun }) {
  const resumeMutation = useResumeCourseRun();
  const stopMutation = useStopCourseRun();
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setActionError(null);
  }, [run.id, run.status, run.lastError?.message]);

  const meta = STATUS_META[run.status];
  const skippedCount = run.skippedSections.length;
  const skippedLabel = pluralize(skippedCount, 'section skipped', 'sections skipped');
  const percent =
    run.totalSections > 0
      ? Math.min(100, Math.round((run.completedSections / run.totalSections) * 100))
      : 0;
  const progressText =
    skippedCount > 0
      ? copy('lessons.courseRun.progressWithSkipped', {
          completed: run.completedSections,
          total: run.totalSections,
          skippedLabel,
        })
      : copy('lessons.courseRun.progress', {
          completed: run.completedSections,
          total: run.totalSections,
        });
  const sectionVars = run.currentSection
    ? {
        number: run.currentSection.number,
        total: run.totalSections,
        title: run.currentSection.title,
      }
    : null;
  const currentLine = sectionVars ? copy('lessons.courseRun.current', sectionVars) : null;

  const triggerResume = (mode: 'retry' | 'continue', action: 'retry' | 'continue' | 'resume') => {
    if (pendingAction) return;
    setActionError(null);
    setPendingAction(action);
    resumeMutation.mutate(
      { workspaceId, body: { mode } },
      {
        onSettled: () => setPendingAction(null),
        onError: (error) => {
          setActionError(errorMessage(error, copy('lessons.courseRun.error.resume')));
        },
      },
    );
  };

  const triggerStop = () => {
    if (pendingAction || run.stopRequested) return;
    setActionError(null);
    setPendingAction('stop');
    stopMutation.mutate(
      { workspaceId },
      {
        onSettled: () => setPendingAction(null),
        onError: (error) => {
          setActionError(errorMessage(error, copy('lessons.courseRun.error.stop')));
        },
      },
    );
  };

  return (
    <section className="card flex flex-col gap-4 p-5 md:p-6" aria-labelledby="course-run-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="icon-tile">
            <Layers size={19} strokeWidth={2} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="type-label m-0 text-muted">{copy('lessons.courseRun.eyebrow')}</p>
            <h2 id="course-run-heading" className="type-h1 m-0 break-words text-[20px]">
              {run.courseTitle}
            </h2>
          </div>
        </div>
        <StatusChip tone={meta.tone} icon={meta.icon} label={copy(meta.label)} />
      </div>

      <div className="flex flex-col gap-2">
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-fill"
          role="progressbar"
          aria-label={copy('lessons.courseRun.progressLabel')}
          aria-valuemin={0}
          aria-valuemax={run.totalSections}
          aria-valuenow={run.completedSections}
        >
          <div
            className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-300 ease-[var(--ease-out)]"
            style={{ transform: `scaleX(${percent / 100})` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="type-label tabular m-0 text-muted">{progressText}</p>
          {run.status === 'running' && currentLine ? (
            <p className="type-label m-0 break-words text-ink">{currentLine}</p>
          ) : null}
        </div>
      </div>

      {run.status === 'running' ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="type-label m-0 max-w-[560px] text-muted">
            {run.stopRequested
              ? copy('lessons.courseRun.stopping')
              : copy('lessons.courseRun.runningNote')}
          </p>
          <Button
            variant="secondary"
            onClick={triggerStop}
            loading={pendingAction === 'stop' || run.stopRequested}
            disabled={pendingAction !== null || run.stopRequested}
          >
            {!run.stopRequested ? <Square size={14} strokeWidth={2} aria-hidden="true" /> : null}
            {run.stopRequested
              ? copy('lessons.courseRun.action.stopping')
              : copy('lessons.courseRun.action.stop')}
          </Button>
        </div>
      ) : null}

      {run.status === 'paused' ? (
        <div className="flex flex-col gap-3">
          {sectionVars ? (
            <p className="type-body m-0 font-medium">
              {copy('lessons.courseRun.paused', sectionVars)}
            </p>
          ) : null}
          <AlertPanel
            tone="danger"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => triggerResume('retry', 'retry')}
                  loading={pendingAction === 'retry'}
                  disabled={pendingAction !== null}
                >
                  {copy('lessons.courseRun.action.retry')}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => triggerResume('continue', 'continue')}
                  loading={pendingAction === 'continue'}
                  disabled={pendingAction !== null}
                >
                  <SkipForward size={15} strokeWidth={2} aria-hidden="true" />
                  {copy('lessons.courseRun.action.continue')}
                </Button>
              </div>
            }
          >
            {run.lastError?.message ?? copy('lessons.courseRun.error.resume')}
          </AlertPanel>
        </div>
      ) : null}

      {run.status === 'interrupted' || run.status === 'stopped' ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="type-body m-0 max-w-[560px]">
            {run.status === 'interrupted'
              ? sectionVars
                ? copy('lessons.courseRun.interrupted', sectionVars)
                : copy('lessons.courseRun.interruptedNoSection')
              : sectionVars
                ? copy('lessons.courseRun.stopped', sectionVars)
                : copy('lessons.courseRun.stoppedNoSection')}
          </p>
          {run.status === 'interrupted' || sectionVars ? (
            <Button
              onClick={() => triggerResume('retry', 'resume')}
              loading={pendingAction === 'resume'}
              disabled={pendingAction !== null}
            >
              <Play size={15} strokeWidth={2} aria-hidden="true" />
              {copy('lessons.courseRun.action.resume')}
            </Button>
          ) : null}
        </div>
      ) : null}

      {run.status === 'completed' ? (
        <AlertPanel
          tone={skippedCount > 0 ? 'warning' : 'success'}
          icon={skippedCount > 0 ? TriangleAlert : CheckCircle2}
          title={copy('lessons.courseRun.finishedTitle')}
        >
          {skippedCount > 0
            ? copy('lessons.courseRun.completedWithSkipped', {
                completed: run.completedSections,
                total: run.totalSections,
                skippedLabel,
              })
            : copy('lessons.courseRun.completed', { total: run.totalSections })}
        </AlertPanel>
      ) : null}

      {actionError ? <AlertPanel tone="danger">{actionError}</AlertPanel> : null}
    </section>
  );
}
