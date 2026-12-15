import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { ImportWorkspaceResponse, WorkspaceSummary } from '@beez/contracts';
import { TriangleAlert } from 'lucide-react';
import { copy, LABEL, fill } from '../../../shared/copy/copy';
import { ApiError, errorMessage } from '../../../shared/api/client';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog';
import { LoadingRegion } from '../../../shared/ui/skeleton';
import { EmptyState, ErrorPanel, PageHeading } from '../../../shared/ui/states';
import { useToast } from '../../../shared/ui/toast';
import { WorkspaceCard } from './workspace-card';
import { CreateWorkspaceDialog } from './create-workspace-dialog';
import { ImportWorkspaceDialog } from './import-workspace-dialog';
import { useWorkspaces } from '../hooks/useWorkspaces';
import { useDeleteWorkspace } from '../hooks/useDeleteWorkspace';
import { getWorkspace } from '../api/workspaces-api';
import { workspaceKeys } from '../hooks/workspaceKeys';
import { readActiveWorkspaceId, setActiveWorkspaceId, useActiveWorkspaceId } from '../hooks/useActiveWorkspace';

type DialogKind = 'create' | 'import' | null;

export function HubPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const activeId = useActiveWorkspaceId();
  const workspacesQuery = useWorkspaces();
  const deleteMutation = useDeleteWorkspace();

  const [dialog, setDialog] = useState<DialogKind>(null);
  const [importResult, setImportResult] = useState<ImportWorkspaceResponse | null>(null);
  const [missingWorkspace, setMissingWorkspace] = useState<WorkspaceSummary | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<WorkspaceSummary | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const workspaces = workspacesQuery.data?.workspaces ?? [];

  const selectWorkspace = async (workspace: WorkspaceSummary) => {
    setSwitchError(null);
    if (!workspace.directoryExists) {
      setMissingWorkspace(workspace);
      return;
    }
    try {
      await queryClient.fetchQuery({
        queryKey: workspaceKeys.detail(workspace.id),
        queryFn: ({ signal }) => getWorkspace(workspace.id, signal),
        staleTime: 0,
      });
      setActiveWorkspaceId(workspace.id);
      setMissingWorkspace(null);
      navigate(`/w/${workspace.id}/today`);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'WORKSPACE_DIR_MISSING') {
        setMissingWorkspace(workspace);
        return;
      }
      setSwitchError(errorMessage(error, 'Could not open that workspace. Try again.'));
    }
  };

  const handleCreated = (workspace: WorkspaceSummary) => {
    setDialog(null);
    setActiveWorkspaceId(workspace.id);
    pushToast({ message: copy('hub.toast.created'), tone: 'success' });
    navigate(`/w/${workspace.id}/today`);
  };

  const handleImported = (response: ImportWorkspaceResponse) => {
    setDialog(null);
    setImportResult(response);
  };

  const openImportFromResult = () => {
    if (!importResult) return;
    setActiveWorkspaceId(importResult.workspace.id);
    navigate(`/w/${importResult.workspace.id}/today`);
  };

  const openRemoveDialog = (workspace: WorkspaceSummary) => {
    setRemoveError(null);
    setRemoveTarget(workspace);
  };

  const confirmRemove = () => {
    if (!removeTarget) return;
    setRemoveError(null);
    deleteMutation.mutate(removeTarget.id, {
      onSuccess: () => {
        if (readActiveWorkspaceId() === removeTarget.id) setActiveWorkspaceId(null);
        setRemoveTarget(null);
        setMissingWorkspace(null);
        pushToast({ message: `Removed ${removeTarget.displayName}.`, tone: 'info' });
      },
      onError: (error) => setRemoveError(errorMessage(error, 'Could not remove that workspace. Try again.')),
    });
  };

  return (
    <div>
      <PageHeading
        actions={
          workspaces.length > 0 ? (
            <div className="flex flex-col-reverse items-start gap-2 sm:flex-row sm:items-center">
              <Button variant="secondary" onClick={() => setDialog('import')}>
                {copy('hub.action.import')}
              </Button>
              <Button onClick={() => setDialog('create')}>{copy('hub.action.create')}</Button>
            </div>
          ) : null
        }
      >
        {copy('hub.header.title')}
      </PageHeading>

      <div className="flex flex-col gap-4">
        {switchError ? <AlertPanel tone="danger">{switchError}</AlertPanel> : null}

        {missingWorkspace ? (
          <AlertPanel
            tone="danger"
            icon={TriangleAlert}
            action={
              <Button variant="subtle-danger" onClick={() => openRemoveDialog(missingWorkspace)}>
                {LABEL.removeBrokenEntry}
              </Button>
            }
          >
            {copy('hub.switch.missing', { name: missingWorkspace.displayName })}
          </AlertPanel>
        ) : null}

        {importResult ? (
          <AlertPanel
            tone="success"
            action={
              <Button onClick={openImportFromResult}>{LABEL.openToday}</Button>
            }
          >
            <p className="m-0">
              {copy('hub.import.success', {
                lessons: importResult.workspace.counts.lessons,
                records: importResult.workspace.counts.learningRecords,
                active: importResult.workspace.counts.activeReviews,
                due: importResult.workspace.counts.dueReviews,
                retired: importResult.workspace.counts.retiredReviews,
                sessions: importResult.workspace.counts.sessionLogs,
              })}
            </p>
            {importResult.warnings.length > 0 ? (
              <ul className="m-0 mt-2 list-disc pl-5">
                {importResult.warnings.map((warning, index) => (
                  <li key={`${warning.code}-${index}`}>{warning.message}</li>
                ))}
              </ul>
            ) : null}
          </AlertPanel>
        ) : null}

        {workspacesQuery.isPending ? (
          <LoadingRegion label={LABEL.loading} />
        ) : workspacesQuery.isError ? (
          <ErrorPanel
            message={errorMessage(workspacesQuery.error, 'Could not load workspaces. Try again.')}
            onRetry={() => {
              void workspacesQuery.refetch();
            }}
          />
        ) : workspaces.length === 0 ? (
          <EmptyState
            heading={copy('hub.empty.heading')}
            body={copy('hub.empty.body')}
            actions={
              <>
                <Button onClick={() => setDialog('create')}>{copy('hub.action.create')}</Button>
                <Button variant="secondary" onClick={() => setDialog('import')}>
                  {copy('hub.action.import')}
                </Button>
              </>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {workspaces.map((workspace) => (
              <WorkspaceCard
                key={workspace.id}
                workspace={workspace}
                isActive={workspace.id === activeId}
                onSelect={(target) => {
                  void selectWorkspace(target);
                }}
                onRemove={openRemoveDialog}
              />
            ))}
          </div>
        )}
      </div>

      {dialog === 'create' ? (
        <CreateWorkspaceDialog
          open
          onOpenChange={(next) => setDialog(next ? 'create' : null)}
          onCreated={handleCreated}
        />
      ) : null}
      {dialog === 'import' ? (
        <ImportWorkspaceDialog
          open
          onOpenChange={(next) => setDialog(next ? 'import' : null)}
          onImported={handleImported}
        />
      ) : null}

      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(next) => {
          if (!next) {
            setRemoveTarget(null);
            setRemoveError(null);
          }
        }}
        title={LABEL.removeWorkspaceTitle}
        body={
          <div className="flex flex-col gap-3">
            <p className="m-0">
              {fill(LABEL.removeWorkspaceBody, { name: removeTarget?.displayName ?? '' })}
            </p>
            {removeError ? <AlertPanel tone="danger">{removeError}</AlertPanel> : null}
          </div>
        }
        confirmLabel={LABEL.removeWorkspace}
        tone="danger"
        pending={deleteMutation.isPending}
        onConfirm={confirmRemove}
        onCancel={() => {
          setRemoveTarget(null);
          setRemoveError(null);
        }}
      />

      <p className="sr-only" aria-live="polite">
        {missingWorkspace ? copy('hub.switch.missing', { name: missingWorkspace.displayName }) : ''}
      </p>
    </div>
  );
}
