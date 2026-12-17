import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ImportWorkspaceResponse, WorkspaceSummary } from '@beez/contracts';
import { TriangleAlert } from 'lucide-react';
import { copy, LABEL, fill } from '../../../shared/copy/copy';
import { errorMessage } from '../../../shared/errors';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog';
import { LoadingRegion } from '../../../shared/ui/skeleton';
import { EmptyState, ErrorPanel, PageHeading } from '../../../shared/ui/states';
import { renderQueryState } from '../../../shared/ui/render-query-state';
import { useToast } from '../../../shared/ui/toast';
import { WorkspaceCard } from './workspace-card';
import { CreateWorkspaceDialog } from './create-workspace-dialog';
import { ImportWorkspaceDialog } from './import-workspace-dialog';
import { useWorkspaces } from '../hooks/useWorkspaces';
import { useDeleteWorkspace } from '../hooks/useDeleteWorkspace';
import { readActiveWorkspaceId, setActiveWorkspaceId, useActiveWorkspaceId } from '../hooks/useActiveWorkspace';
import { useOpenWorkspace } from '../hooks/useOpenWorkspace';

type DialogKind = 'create' | 'import' | null;

export function HubPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const activeId = useActiveWorkspaceId();
  const workspacesQuery = useWorkspaces();
  const deleteMutation = useDeleteWorkspace();

  const [dialog, setDialog] = useState<DialogKind>(null);
  const [importResult, setImportResult] = useState<ImportWorkspaceResponse | null>(null);
  const { openWorkspace, missingWorkspace, switchError, clearMissing } = useOpenWorkspace();
  const [removeTarget, setRemoveTarget] = useState<WorkspaceSummary | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const workspaces = workspacesQuery.data?.workspaces ?? [];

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
        clearMissing();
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

        {renderQueryState(workspacesQuery, {
          LoadingStateView: <LoadingRegion label={LABEL.loading} />,
          ErrorStateView: (error) => (
            <ErrorPanel
              message={errorMessage(error, 'Could not load workspaces. Try again.')}
              onRetry={() => {
                void workspacesQuery.refetch();
              }}
            />
          ),
          EmptyStateView: (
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
          ),
          isEmpty: (data) => data.workspaces.length === 0,
          SuccessStateView: ({ data }) => (
            <div className="grid gap-4 md:grid-cols-2">
              {data.workspaces.map((workspace) => (
                <WorkspaceCard
                  key={workspace.id}
                  workspace={workspace}
                  isActive={workspace.id === activeId}
                  onSelect={(target) => {
                    void openWorkspace(target);
                  }}
                  onRemove={openRemoveDialog}
                />
              ))}
            </div>
          ),
        })}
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
