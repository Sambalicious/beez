import type { CreateWorkspaceRequest, RefineMissionRequest } from '@beez/contracts';
import { copy } from '../../../shared/copy/copy';

export interface MissionFormValues {
  name: string;
  why: string;
  successCriteria: string[];
  constraints: string[];
  outOfScope: string[];
}

export type MissionField = keyof MissionFormValues;
export type MissionErrors = Partial<Record<MissionField, string>>;

export const EMPTY_MISSION_FORM: MissionFormValues = {
  name: '',
  why: '',
  successCriteria: [],
  constraints: [],
  outOfScope: [],
};

export const MISSION_FIELD_LABELS: Record<MissionField, string> = {
  name: 'Name',
  why: 'Why',
  successCriteria: 'Success looks like',
  constraints: 'Constraints',
  outOfScope: 'Out of scope',
};

const LIMITS = {
  name: 120,
  why: 4000,
  item: 500,
  items: 20,
} as const;

export function cleanList(items: string[]): string[] {
  return items.map((item) => item.trim()).filter((item) => item.length > 0);
}

export function validateMissionForm(values: MissionFormValues): MissionErrors {
  const errors: MissionErrors = {};
  const name = values.name.trim();
  const why = values.why.trim();

  if (!name) errors.name = copy('form.field.error', { fieldName: 'Name' });
  else if (name.length > LIMITS.name) errors.name = `Name must be at most ${LIMITS.name} characters.`;

  if (!why) errors.why = copy('form.field.error', { fieldName: 'Why' });
  else if (why.length > LIMITS.why) errors.why = `Why must be at most ${LIMITS.why} characters.`;

  for (const field of ['successCriteria', 'constraints', 'outOfScope'] as const) {
    const cleaned = cleanList(values[field]);
    if (cleaned.length > LIMITS.items) {
      errors[field] = `${MISSION_FIELD_LABELS[field]} can have at most ${LIMITS.items} items.`;
    } else if (cleaned.some((item) => item.length > LIMITS.item)) {
      errors[field] = `${MISSION_FIELD_LABELS[field]} items must be at most ${LIMITS.item} characters.`;
    }
  }

  return errors;
}

export function toCreateRequest(values: MissionFormValues): CreateWorkspaceRequest {
  return {
    name: values.name.trim(),
    why: values.why.trim(),
    successCriteria: cleanList(values.successCriteria),
    constraints: cleanList(values.constraints),
    outOfScope: cleanList(values.outOfScope),
  };
}

export function toRefineRequest(values: MissionFormValues): RefineMissionRequest {
  return toCreateRequest(values);
}

export function applyServerFieldErrors(serverErrors: Record<string, string>): MissionErrors {
  const errors: MissionErrors = {};
  for (const field of ['name', 'why', 'successCriteria', 'constraints', 'outOfScope'] as const) {
    const message = serverErrors[field];
    if (message) errors[field] = message;
  }
  return errors;
}

export function hasErrors(errors: MissionErrors): boolean {
  return Object.keys(errors).length > 0;
}
