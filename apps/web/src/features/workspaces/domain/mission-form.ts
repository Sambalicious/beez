import type { CreateWorkspaceRequest, RefineMissionRequest } from '@beez/contracts';

export interface MissionFormValues {
  name: string;
  why: string;
  successCriteria: string[];
  constraints: string[];
  outOfScope: string[];
}

export type MissionField = keyof MissionFormValues;

export type MissionFieldError =
  | { code: 'required' }
  | { code: 'maxLength'; max: number }
  | { code: 'maxItems'; max: number }
  | { code: 'itemMaxLength'; max: number }
  | { code: 'server'; message: string };

export type MissionErrors = Partial<Record<MissionField, MissionFieldError>>;

export const EMPTY_MISSION_FORM: MissionFormValues = {
  name: '',
  why: '',
  successCriteria: [],
  constraints: [],
  outOfScope: [],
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

  if (!name) errors.name = { code: 'required' };
  else if (name.length > LIMITS.name) errors.name = { code: 'maxLength', max: LIMITS.name };

  if (!why) errors.why = { code: 'required' };
  else if (why.length > LIMITS.why) errors.why = { code: 'maxLength', max: LIMITS.why };

  for (const field of ['successCriteria', 'constraints', 'outOfScope'] as const) {
    const cleaned = cleanList(values[field]);
    if (cleaned.length > LIMITS.items) {
      errors[field] = { code: 'maxItems', max: LIMITS.items };
    } else if (cleaned.some((item) => item.length > LIMITS.item)) {
      errors[field] = { code: 'itemMaxLength', max: LIMITS.item };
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
    if (message) errors[field] = { code: 'server', message };
  }
  return errors;
}

export function hasErrors(errors: MissionErrors): boolean {
  return Object.keys(errors).length > 0;
}
