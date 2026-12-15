import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { FolderOpen } from 'lucide-react';
import { ARIA, copy, LABEL, fill } from '../../../shared/copy/copy';
import { errorMessage, isApiError } from '../../../shared/api/client';
import { getDesktopBridge } from '../../../shared/desktop/bridge';
import { useBeforeUnloadWarning } from '../../../shared/hooks/useBeforeUnloadWarning';
import { useUnsavedLinkGuard } from '../../../shared/hooks/useUnsavedLinkGuard';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog';
import { SelectField } from '../../../shared/ui/field';
import { Skeleton } from '../../../shared/ui/skeleton';
import { ErrorPanel, PageHeading } from '../../../shared/ui/states';
import { getWorkspace } from '../../workspaces/api/workspaces-api';
import { workspaceKeys } from '../../workspaces/hooks/workspaceKeys';
import { useFileContent } from '../hooks/useFileContent';
import { useFiles } from '../hooks/useFiles';
import { filterFiles, groupFiles } from '../domain/files-labels';
import { FileEditor } from './file-editor';
import { FileTree } from './file-tree';
import { ReviewTracker } from './review-tracker';

type FilesTab = 'files' | 'reviews';
type PendingTarget = { kind: 'file'; path: string } | { kind: 'tab'; tab: FilesTab } | { kind: 'href'; href: string };

export function FilesPage() {
  const { workspaceId = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const filesQuery = useFiles(workspaceId);

  const bridge = getDesktopBridge();
  const [editorDirty, setEditorDirty] = useState(false);
  const [pendingTarget, setPendingTarget] = useState<PendingTarget | null>(null);
  const [filter, setFilter] = useState('');

  useBeforeUnloadWarning(editorDirty);
  useUnsavedLinkGuard(editorDirty, (href) => setPendingTarget({ kind: 'href', href }));

  const tab: FilesTab = searchParams.get('view') === 'reviews' ? 'reviews' : 'files';
  const pathParam = searchParams.get('path');
  const files = filesQuery.data?.files ?? [];
  const selectedPath = pathParam ?? files[0]?.path ?? null;
  const selectedFile = selectedPath ? files.find((file) => file.path === selectedPath) : undefined;

  const applyPath = (path: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('path', path);
    setSearchParams(next);
  };

  const applyTab = (nextTab: FilesTab) => {
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'reviews') next.set('view', 'reviews');
    else next.delete('view');
    setSearchParams(next);
  };

  const requestSelectPath = (path: string) => {
    if (path === selectedPath) return;
    if (editorDirty) {
      setPendingTarget({ kind: 'file', path });
      return;
    }
    applyPath(path);
  };

  const requestTab = (nextTab: FilesTab) => {
    if (nextTab === tab) return;
    if (editorDirty && tab === 'files') {
      setPendingTarget({ kind: 'tab', tab: nextTab });
      return;
    }
    applyTab(nextTab);
  };

  const confirmDiscard = () => {
    if (!pendingTarget) return;
    setEditorDirty(false);
    if (pendingTarget.kind === 'file') applyPath(pendingTarget.path);
    else if (pendingTarget.kind === 'tab') applyTab(pendingTarget.tab);
    else navigate(pendingTarget.href);
    setPendingTarget(null);
  };

  const revealWorkspace = async () => {
    if (!bridge) return;
    try {
      const response = await queryClient.fetchQuery({
        queryKey: workspaceKeys.detail(workspaceId),
        queryFn: ({ signal }) => getWorkspace(workspaceId, signal),
      });
      await bridge.revealWorkspace(response.workspace.rootPath);
    } catch {
      // Missing folders surface through the workspace hub alert.
    }
  };

  const filteredGroups = groupFiles(filterFiles(files, filter));

  return (
    <div>
      <PageHeading
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              void revealWorkspace();
            }}
            disabled={!bridge}
            aria-label={ARIA.filesReveal}
            title={bridge ? ARIA.filesReveal : LABEL.revealInFinderUnavailable}
          >
            <FolderOpen size={16} strokeWidth={1.75} aria-hidden="true" />
            {LABEL.revealInFinder}
          </Button>
        }
      >
        {copy('files.header.title')}
      </PageHeading>

      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-line">
        <TabButton active={tab === 'files'} onClick={() => requestTab('files')}>
          {LABEL.filesTab}
        </TabButton>
        <TabButton active={tab === 'reviews'} onClick={() => requestTab('reviews')}>
          {LABEL.reviewsTab}
        </TabButton>
      </div>

      {tab === 'reviews' ? (
        <ReviewTracker workspaceId={workspaceId} />
      ) : filesQuery.isPending ? (
        <div className="grid gap-6 xl:grid-cols-[260px_minmax(0,1fr)]">
          <div className="hidden flex-col gap-2 xl:flex">
            <Skeleton className="mb-2 h-9 w-full" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="card flex flex-col gap-3 p-4">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-[420px] w-full" />
          </div>
        </div>
      ) : filesQuery.isError ? (
        <ErrorPanel
          message={errorMessage(filesQuery.error, copy('files.error.load'))}
          onRetry={() => {
            void filesQuery.refetch();
          }}
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="hidden min-w-0 xl:block">
            <FileTree
              files={files}
              selectedPath={selectedPath}
              filter={filter}
              onFilterChange={setFilter}
              onSelect={requestSelectPath}
            />
          </aside>

          <div className="flex min-w-0 flex-col gap-4">
            {files.length > 0 ? (
              <SelectField
                label={LABEL.fileSelectLabel}
                value={selectedPath ?? ''}
                onChange={(event) => requestSelectPath(event.target.value)}
                fieldClassName="xl:hidden"
              >
                {filteredGroups.map((group) => (
                  <optgroup key={group.group} label={group.label}>
                    {group.files.map((file) => (
                      <option key={file.path} value={file.path}>
                        {file.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </SelectField>
            ) : null}

            {selectedPath ? (
              <FileContentPanel
                key={selectedPath}
                workspaceId={workspaceId}
                path={selectedPath}
                onDirtyChange={setEditorDirty}
              />
            ) : (
              <div className="card p-6">
                <p className="type-body m-0">{copy('files.empty.state')}</p>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingTarget !== null}
        onOpenChange={(next) => {
          if (!next) setPendingTarget(null);
        }}
        title={LABEL.leaveFilesTitle}
        body={fill(LABEL.leaveFilesBody, { filename: selectedFile?.name ?? selectedPath ?? '' })}
        confirmLabel={LABEL.discardChanges}
        cancelLabel={LABEL.keepEditing}
        tone="danger"
        onConfirm={confirmDiscard}
        onCancel={() => setPendingTarget(null)}
      />
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={
        active
          ? 'border-b-2 border-accent px-3 py-2 type-body font-medium text-ink'
          : 'border-b-2 border-transparent px-3 py-2 type-body text-muted hover:text-ink'
      }
    >
      {children}
    </button>
  );
}

function FileContentPanel({
  workspaceId,
  path,
  onDirtyChange,
}: {
  workspaceId: string;
  path: string;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const contentQuery = useFileContent(workspaceId, path);

  if (contentQuery.isPending) {
    return (
      <div className="card flex flex-col gap-3 p-4">
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-[420px] w-full" />
      </div>
    );
  }

  if (contentQuery.isError) {
    const error = contentQuery.error;
    if (isApiError(error, 'PAYLOAD_TOO_LARGE')) {
      return <AlertPanel tone="danger">{copy('files.error.size')}</AlertPanel>;
    }
    return (
      <AlertPanel
        tone="danger"
        action={
          <Button
            variant="secondary"
            onClick={() => {
              void contentQuery.refetch();
            }}
          >
            {LABEL.tryAgain}
          </Button>
        }
      >
        <p className="m-0">{copy('files.error.load')}</p>
        <p className="type-label m-0 mt-1">{errorMessage(error, '')}</p>
      </AlertPanel>
    );
  }

  return <FileEditor workspaceId={workspaceId} file={contentQuery.data} onDirtyChange={onDirtyChange} />;
}
