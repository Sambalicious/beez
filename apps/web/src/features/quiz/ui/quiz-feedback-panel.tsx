import type { QuizAttempt } from '@beez/contracts';
import { CheckCircle2, XCircle } from 'lucide-react';
import { LABEL, label } from '../../../shared/copy/copy';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { missedVerdictText, nailedVerdictText, reviewUpdateText } from '../domain/quiz-format';

export function QuizFeedbackPanel({ attempt }: { attempt: QuizAttempt }) {
  const nailed = attempt.verdict === 'nailed';
  const verdictText = nailed ? nailedVerdictText(attempt.reviewUpdate) : missedVerdictText(attempt.reviewUpdate);

  return (
    <div aria-live="polite">
      <AlertPanel tone={nailed ? 'success' : 'danger'} icon={nailed ? CheckCircle2 : XCircle} title={verdictText}>
        {attempt.reExplanation ? (
          <p className="type-body m-0 mt-1 break-words">{attempt.reExplanation}</p>
        ) : null}
        {attempt.feedback ? (
          <p className="type-body m-0 mt-1 break-words">{attempt.feedback}</p>
        ) : null}
        {attempt.reviewUpdate ? (
          <p className="type-label m-0 mt-2 text-muted tabular">
            {label('reviewUpdate')}: {reviewUpdateText(attempt.reviewUpdate)}
          </p>
        ) : null}
        {attempt.sourceRef ? (
          <p className="mt-2 mb-0">
            <span className="type-label inline-flex items-center gap-1 rounded-sm bg-subtle px-2 py-1 text-muted">
              {LABEL.sourceRef}: <span className="type-mono">{attempt.sourceRef}</span>
            </span>
          </p>
        ) : null}
      </AlertPanel>
    </div>
  );
}
