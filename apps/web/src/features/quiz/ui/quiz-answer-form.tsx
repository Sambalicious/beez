import type { KeyboardEvent } from 'react';
import type { QuizQuestionPublic } from '@beez/contracts';
import { cn } from 'cn';
import { copy, LABEL } from '../../../shared/copy/copy';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { TextAreaField } from '../../../shared/ui/field';

interface QuizAnswerFormProps {
  question: QuizQuestionPublic;
  answerText: string;
  onAnswerTextChange: (value: string) => void;
  selectedOption: number | null;
  onSelectOption: (index: number) => void;
  validationError: string | null;
  gradeError: string | null;
  pending: boolean;
  pendingLong: boolean;
  onSubmit: () => void;
  onRetry: () => void;
}

export function QuizAnswerForm({
  question,
  answerText,
  onAnswerTextChange,
  selectedOption,
  onSelectOption,
  validationError,
  gradeError,
  pending,
  pendingLong,
  onSubmit,
  onRetry,
}: QuizAnswerFormProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (!pending) onSubmit();
    }
  };

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) onSubmit();
      }}
    >
      {question.kind === 'mcq' && question.options ? (
        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="type-label mb-1 block text-ink">{copy('quiz.input.label')}</legend>
          <div className="flex flex-col gap-2">
            {question.options.map((option, index) => {
              const checked = selectedOption === index;
              return (
                <label
                  key={index}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border px-4 py-3.5 type-body transition-colors',
                    checked
                      ? 'border-accent/70 bg-accent-soft shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent)_30%,transparent)]'
                      : 'border-line bg-raised hover:border-line-strong hover:bg-subtle',
                  )}
                >
                  <input
                    type="radio"
                    name={`question-${question.id}`}
                    value={index}
                    checked={checked}
                    disabled={pending}
                    onChange={() => onSelectOption(index)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
                  />
                  <span className="min-w-0 flex-1 break-words">{option}</span>
                </label>
              );
            })}
          </div>
          {validationError ? (
            <p className="type-label m-0 mt-1 font-medium text-danger" role="alert">
              {validationError}
            </p>
          ) : null}
        </fieldset>
      ) : (
        <TextAreaField
          label={copy('quiz.input.label')}
          value={answerText}
          rows={6}
          disabled={pending}
          error={validationError ?? undefined}
          onChange={(event) => onAnswerTextChange(event.target.value)}
          onKeyDown={handleKeyDown}
        />
      )}

      {gradeError ? (
        <AlertPanel
          tone="danger"
          action={
            <Button variant="secondary" onClick={onRetry} disabled={pending}>
              {LABEL.tryAgain}
            </Button>
          }
        >
          {gradeError}
        </AlertPanel>
      ) : null}

      <div>
        <Button type="submit" loading={pending}>
          {pendingLong ? copy('quiz.loading.grading') : copy('quiz.action.submit')}
        </Button>
      </div>
    </form>
  );
}
