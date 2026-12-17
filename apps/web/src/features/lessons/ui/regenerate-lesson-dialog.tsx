import { useState, type FormEvent } from 'react';
import type { LessonDepth } from '@beez/contracts';
import { copy } from '../../../shared/copy/copy';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { TextAreaField } from '../../../shared/ui/field';

const DEPTH_OPTIONS = [
  { value: 'quick', labelKey: 'reader.regen.depth.quick' },
  { value: 'standard', labelKey: 'reader.regen.depth.standard' },
  { value: 'deep', labelKey: 'reader.regen.depth.deep' },
] as const satisfies ReadonlyArray<{ value: LessonDepth; labelKey: Parameters<typeof copy>[0] }>;

const MAX_REFINEMENT_LENGTH = 500;

interface RegenerateLessonDialogProps {
  filename: string;
  pending: boolean;
  offline: boolean;
  error: string | null;
  onSubmit: (input: { depth: LessonDepth; refinementNote: string | null }) => void;
  onClose: () => void;
}

export function RegenerateLessonDialog({
  filename,
  pending,
  offline,
  error,
  onSubmit,
  onClose,
}: RegenerateLessonDialogProps) {
  const [depth, setDepth] = useState<LessonDepth>('standard');
  const [note, setNote] = useState('');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || offline) return;
    const trimmed = note.trim();
    onSubmit({ depth, refinementNote: trimmed.length > 0 ? trimmed : null });
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
      title={copy('reader.regen.title')}
      dismissible={!pending}
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <p className="type-body m-0 text-muted">{copy('reader.regen.body', { filename })}</p>

        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="type-label mb-1.5 text-ink">{copy('reader.regen.depthLabel')}</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {DEPTH_OPTIONS.map((option) => {
              const checked = depth === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex min-h-11 cursor-pointer items-center justify-center rounded-full border px-3 py-2 text-center type-label font-semibold transition-colors duration-150 ease-[var(--ease-out)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
                    checked
                      ? 'border-transparent bg-accent text-accent-contrast'
                      : 'border-line bg-fill text-muted hover:bg-fill-hover hover:text-ink'
                  } ${pending ? 'pointer-events-none opacity-55' : ''}`}
                >
                  <input
                    type="radio"
                    name="lesson-depth"
                    value={option.value}
                    checked={checked}
                    disabled={pending}
                    onChange={() => setDepth(option.value)}
                    className="sr-only"
                  />
                  {copy(option.labelKey)}
                </label>
              );
            })}
          </div>
        </fieldset>

        <TextAreaField
          label={copy('reader.regen.noteLabel')}
          value={note}
          placeholder={copy('reader.regen.notePlaceholder')}
          helper={copy('reader.regen.noteHelper')}
          rows={3}
          maxLength={MAX_REFINEMENT_LENGTH}
          disabled={pending}
          onChange={(event) => setNote(event.target.value)}
        />

        {offline ? <AlertPanel tone="warning">{copy('reader.regen.offline')}</AlertPanel> : null}
        {error ? <AlertPanel tone="danger">{error}</AlertPanel> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {copy('review.form.cancel')}
          </Button>
          <Button type="submit" loading={pending} disabled={offline}>
            {copy('reader.regen.submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
