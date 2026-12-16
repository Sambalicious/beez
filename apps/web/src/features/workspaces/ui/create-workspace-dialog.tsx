import { useState, type FormEvent } from 'react';
import type { CreateWorkspaceResponse, RefineMissionResponse } from '@beez/contracts';
import { Sparkles } from 'lucide-react';
import { copy, LABEL } from '../../../shared/copy/copy';
import { errorMessage, fieldErrors } from '../../../shared/errors';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { TextAreaField, TextField } from '../../../shared/ui/field';
import { useCreateWorkspace } from '../hooks/useCreateWorkspace';
import { useRefineMission } from '../hooks/useRefineMission';
import {
  EMPTY_MISSION_FORM,
  applyServerFieldErrors,
  cleanList,
  hasErrors,
  toCreateRequest,
  toRefineRequest,
  validateMissionForm,
  type MissionErrors,
  type MissionFormValues,
} from '../domain/mission-form';
import { missionFieldErrorCopy } from './mission-error-copy';
import { ListField } from './list-field';

interface CreateWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (workspace: CreateWorkspaceResponse['workspace']) => void;
}

export function CreateWorkspaceDialog({ open, onOpenChange, onCreated }: CreateWorkspaceDialogProps) {
  const [values, setValues] = useState<MissionFormValues>(EMPTY_MISSION_FORM);
  const [errors, setErrors] = useState<MissionErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<RefineMissionResponse | null>(null);
  const [refineError, setRefineError] = useState<string | null>(null);
  const createMutation = useCreateWorkspace();
  const refineMutation = useRefineMission();

  const setField = <K extends keyof MissionFormValues>(field: K, value: MissionFormValues[K]) => {
    setValues((current) => ({ ...current, [field]: value }));
  };

  const handleRefine = () => {
    setRefineError(null);
    if (!values.why.trim()) {
      setErrors((current) => ({ ...current, why: { code: 'required' } }));
      return;
    }
    refineMutation.mutate(toRefineRequest(values), {
      onSuccess: (response) => setSuggestion(response),
      onError: (error) => setRefineError(errorMessage(error, copy('today.banner.offline'))),
    });
  };

  const acceptSuggestion = () => {
    if (!suggestion) return;
    const { suggestedMission } = suggestion;
    setValues((current) => ({
      ...current,
      why: suggestedMission.why,
      successCriteria: suggestedMission.successCriteria,
      constraints: suggestedMission.constraints,
      outOfScope: suggestedMission.outOfScope,
    }));
    setErrors({});
    setSuggestion(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const validation = validateMissionForm(values);
    setErrors(validation);
    if (hasErrors(validation)) return;

    createMutation.mutate(toCreateRequest(values), {
      onSuccess: (response) => onCreated(response.workspace),
      onError: (error) => {
        const serverFieldErrors = applyServerFieldErrors(fieldErrors(error));
        if (hasErrors(serverFieldErrors)) {
          setErrors(serverFieldErrors);
          return;
        }
        setFormError(errorMessage(error, 'Could not save the workspace. Try again.'));
      },
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!createMutation.isPending) onOpenChange(next);
      }}
      title={copy('hub.create.title')}
      size="lg"
      dismissible={!createMutation.isPending}
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {formError ? <AlertPanel tone="danger">{formError}</AlertPanel> : null}

        <TextField
          label={LABEL.name}
          value={values.name}
          maxLength={120}
          error={missionFieldErrorCopy('name', errors.name)}
          onChange={(event) => setField('name', event.target.value)}
        />
        <TextAreaField
          label={LABEL.why}
          value={values.why}
          maxLength={4000}
          rows={4}
          error={missionFieldErrorCopy('why', errors.why)}
          onChange={(event) => setField('why', event.target.value)}
        />
        <ListField
          labelText={LABEL.successLooksLike}
          items={values.successCriteria}
          error={missionFieldErrorCopy('successCriteria', errors.successCriteria)}
          onChange={(items) => setField('successCriteria', items)}
        />
        <ListField
          labelText={LABEL.constraints}
          items={values.constraints}
          error={missionFieldErrorCopy('constraints', errors.constraints)}
          onChange={(items) => setField('constraints', items)}
        />
        <ListField
          labelText={LABEL.outOfScope}
          items={values.outOfScope}
          error={missionFieldErrorCopy('outOfScope', errors.outOfScope)}
          onChange={(items) => setField('outOfScope', items)}
        />

        <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-line bg-subtle p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="type-label m-0 text-muted">
              Optional. Uses your AI provider and swaps the draft only when you accept.
            </p>
            <Button variant="secondary" onClick={handleRefine} loading={refineMutation.isPending}>
              <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
              {copy('hub.create.refine')}
            </Button>
          </div>
          {refineError ? <AlertPanel tone="warning">{refineError}</AlertPanel> : null}
          {suggestion ? (
            <div className="flex flex-col gap-3">
              <div>
                <h3 className="type-h2 m-0">{LABEL.refineQuestions}</h3>
                <ul className="m-0 mt-2 list-disc pl-5 type-body">
                  {suggestion.questions.map((question, index) => (
                    <li key={index}>{question}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="type-h2 m-0">{LABEL.suggestedMission}</h3>
                <p className="type-body mt-2 mb-0 break-words">{suggestion.suggestedMission.why}</p>
                {cleanList(suggestion.suggestedMission.successCriteria).length > 0 ? (
                  <ul className="m-0 mt-2 list-disc pl-5 type-body">
                    {suggestion.suggestedMission.successCriteria.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={acceptSuggestion}>{LABEL.acceptSuggestion}</Button>
                <Button variant="secondary" onClick={() => setSuggestion(null)}>
                  {LABEL.keepDraft}
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-wrap justify-end gap-2 border-t border-line bg-raised px-5 py-4 md:-mx-6 md:-mb-6 md:px-6">
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={createMutation.isPending}>
            {LABEL.cancel}
          </Button>
          <Button type="submit" loading={createMutation.isPending}>
            {copy('hub.create.save')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
