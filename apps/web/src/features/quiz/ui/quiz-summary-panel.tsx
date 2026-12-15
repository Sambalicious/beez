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
    <section className="card flex flex-col gap-4 p-4 md:p-6" aria-labelledby="quiz-summary-heading">
      <div className="flex items-center gap-2 text-success">
        <CheckCircle2 size={20} strokeWidth={1.75} aria-hidden="true" />
        <h1 id="quiz-summary-heading" tabIndex={-1} className="type-h1 m-0 break-words">
          {copy('quiz.summary.heading')}
        </h1>
      </div>

      <dl className="m-0 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-sm bg-subtle p-3">
          <dt className="type-label text-muted">{LABEL.nailedLabel}</dt>
          <dd className="type-mono m-0 mt-1">{score.nailedCount}</dd>
        </div>
        <div className="rounded-sm bg-subtle p-3">
          <dt className="type-label text-muted">{LABEL.missedLabel}</dt>
          <dd className="type-mono m-0 mt-1">{score.missedCount}</dd>
        </div>
        <div className="rounded-sm bg-subtle p-3">
          <dt className="type-label text-muted">{LABEL.skippedLabel}</dt>
          <dd className="type-mono m-0 mt-1">{score.skippedCount}</dd>
        </div>
        <div className="rounded-sm bg-subtle p-3">
          <dt className="type-label text-muted">{LABEL.totalLabel}</dt>
          <dd className="type-mono m-0 mt-1">{score.totalCount}</dd>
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
