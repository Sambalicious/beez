import { useState, type FormEvent } from 'react';
import { copy } from '../../../shared/copy/copy';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { TextAreaField, TextField } from '../../../shared/ui/field';
import {
  reviewFormError,
  type ReviewFormValues,
} from '../domain/review-form';

export interface ReviewItemDialogProps {
  mode: 'create' | 'edit';
  initialValues: ReviewFormValues;
  pending: boolean;
  error: string | null;
  onSubmit: (values: ReviewFormValues) => void;
  onClose: () => void;
}

export const MAX_REVIEW_PROMPT_LENGTH = 1000;
export const MAX_REVIEW_CORRECTION_LENGTH = 2000;
export const MAX_REVIEW_SOURCE_LENGTH = 200;

export function ReviewItemDialog({
  mode,
  initialValues,
  pending,
  error,
  onSubmit,
  onClose,
}: ReviewItemDialogProps) {
  const [values, setValues] = useState<ReviewFormValues>(initialValues);
  const [attempted, setAttempted] = useState(false);

  const formError = attempted ? reviewFormError(values) : null;
  const promptError =
    formError && reviewFormError({ ...values, correction: 'ok', sourceRef: 'ok' }) ? formError : undefined;
  const correctionError =
    formError && reviewFormError({ ...values, prompt: 'ok', sourceRef: 'ok' }) ? formError : undefined;
  const sourceError =
    formError && reviewFormError({ ...values, prompt: 'ok', correction: 'ok' }) ? formError : undefined;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setAttempted(true);
    if (reviewFormError(values)) return;
    onSubmit(values);
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
      title={copy(mode === 'create' ? 'review.form.createTitle' : 'review.form.editTitle')}
      dismissible={!pending}
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          label={copy('review.form.prompt')}
          value={values.prompt}
          placeholder={copy('review.form.promptPlaceholder')}
          maxLength={MAX_REVIEW_PROMPT_LENGTH}
          disabled={pending}
          error={promptError}
          onChange={(event) => setValues((current) => ({ ...current, prompt: event.target.value }))}
        />
        <TextAreaField
          label={copy('review.form.correction')}
          value={values.correction}
          helper={copy('review.form.correctionHelper')}
          maxLength={MAX_REVIEW_CORRECTION_LENGTH}
          rows={4}
          disabled={pending}
          error={correctionError}
          onChange={(event) => setValues((current) => ({ ...current, correction: event.target.value }))}
        />
        <TextField
          label={copy('review.form.source')}
          value={values.sourceRef}
          placeholder={copy('review.form.sourcePlaceholder')}
          maxLength={MAX_REVIEW_SOURCE_LENGTH}
          disabled={pending}
          error={sourceError}
          onChange={(event) => setValues((current) => ({ ...current, sourceRef: event.target.value }))}
        />
        {error ? <AlertPanel tone="danger">{error}</AlertPanel> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {copy('review.form.cancel')}
          </Button>
          <Button type="submit" loading={pending}>
            {copy(mode === 'create' ? 'review.form.submitCreate' : 'review.form.submitEdit')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
