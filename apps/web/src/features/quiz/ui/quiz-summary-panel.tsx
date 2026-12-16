import type { CompleteQuizResponse } from '@beez/contracts';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { copy, LABEL } from '../../../shared/copy/copy';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';

interface QuizSummaryPanelProps {
  workspaceId: string;
  completion: CompleteQuizResponse;
}

export function QuizSummaryPanel({ workspaceId, completion }: QuizSummaryPanelProps) {
  const navigate = useNavigate();
  const { score, filesWritten, learningRecord, warnings } = completion;

  return (
    <section className="card card-feature flex flex-col gap-5 p-5 md:p-8" aria-labelledby="quiz-summary-heading">
      <div className="flex items-center gap-3.5">
        <span className="icon-tile" data-tone="success">
          <CheckCircle2 size={22} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h1 id="quiz-summary-heading" tabIndex={-1} className="type-display m-0 break-words text-[30px]">
          {copy('quiz.summary.heading')}
        </h1>
      </div>

      <dl className="m-0 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-[var(--radius-md)] border border-success/25 bg-success-soft p-4">
          <dt className="type-label text-muted">{LABEL.nailedLabel}</dt>
          <dd className="type-display tabular m-0 mt-2 text-[30px] leading-none text-success">{score.nailedCount}</dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-danger/20 bg-danger-soft p-4">
          <dt className="type-label text-muted">{LABEL.missedLabel}</dt>
          <dd className="type-display tabular m-0 mt-2 text-[30px] leading-none text-danger">{score.missedCount}</dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-line bg-subtle/60 p-4">
          <dt className="type-label text-muted">{LABEL.skippedLabel}</dt>
          <dd className="type-display tabular m-0 mt-2 text-[30px] leading-none">{score.skippedCount}</dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-line bg-subtle/60 p-4">
          <dt className="type-label text-muted">{LABEL.totalLabel}</dt>
          <dd className="type-display tabular m-0 mt-2 text-[30px] leading-none">{score.totalCount}</dd>
        </div>
      </dl>

      {filesWritten.length > 0 ? (
        <div>
          <p className="type-body m-0">
            {copy('quiz.summary.files', { fileList: filesWritten.join(', ') })}
          </p>
          <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
            {filesWritten.map((file) => (
              <li key={file} className="type-mono break-all text-muted">
                {file}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {learningRecord ? (
        <p className="type-body m-0 break-words">
          <span className="type-label text-muted">{LABEL.timelineRecord}: </span>
          <span className="type-mono">{learningRecord.path}</span>
          {learningRecord.title ? ` · ${learningRecord.title}` : ''}
        </p>
      ) : (
        <p className="type-body m-0 text-muted">{copy('quiz.summary.no_lr')}</p>
      )}

      {warnings.map((warning, index) => (
        <AlertPanel key={`${warning.code}-${index}`} tone="warning">
          {warning.message}
        </AlertPanel>
      ))}

      <div>
        <Button onClick={() => navigate(`/w/${workspaceId}/today`)}>{LABEL.backToToday}</Button>
      </div>
    </section>
  );
}
