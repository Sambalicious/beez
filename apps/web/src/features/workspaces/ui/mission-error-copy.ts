import { copy } from '../../../shared/copy/copy';
import type { MissionField, MissionFieldError } from '../domain/mission-form';

const FIELD_LABELS: Record<MissionField, string> = {
  name: 'Name',
  why: 'Why',
  successCriteria: 'Success looks like',
  constraints: 'Constraints',
  outOfScope: 'Out of scope',
};

export function missionFieldErrorCopy(
  field: MissionField,
  error: MissionFieldError | undefined,
): string | undefined {
  if (!error) return undefined;
  const fieldName = FIELD_LABELS[field];
  switch (error.code) {
    case 'required':
      return copy('form.field.error', { fieldName });
    case 'maxLength':
      return `${fieldName} must be at most ${error.max} characters.`;
    case 'maxItems':
      return `${fieldName} can have at most ${error.max} items.`;
    case 'itemMaxLength':
      return `${fieldName} items must be at most ${error.max} characters.`;
    case 'server':
      return error.message;
  }
}
