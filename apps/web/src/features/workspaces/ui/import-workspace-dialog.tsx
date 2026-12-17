import { useState, type FormEvent } from 'react';
import type { ImportWorkspaceResponse } from '@beez/contracts';
import { FolderOpen, ShieldAlert, type LucideIcon } from 'lucide-react';
import { copy, LABEL } from '../../../shared/copy/copy';
import { isApiError } from '../../../shared/errors';
import { getDesktopBridge } from '../../../shared/desktop/bridge';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { TextField } from '../../../shared/ui/field';
import { useImportWorkspace } from '../hooks/useImportWorkspace';
import { importErrorCopy } from './import-error-copy';

interface ImportWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: (response: ImportWorkspaceResponse) => void;
}

interface ImportErrorState {
  message: string;
  icon?: LucideIcon;
}

export function ImportWorkspaceDialog({ open, onOpenChange, onImported }: ImportWorkspaceDialogProps) {
  const [sourcePath, setSourcePath] = useState('');
  const [pathError, setPathError] = useState<string | undefined>(undefined);
  const [importError, setImportError] = useState<ImportErrorState | null>(null);
  const importMutation = useImportWorkspace();
  const bridge = getDesktopBridge();

  const runImport = (path: string) => {
    const trimmed = path.trim();
    setImportError(null);
    if (!trimmed) {
      setPathError(copy('form.field.error', { fieldName: LABEL.folderPath }));
      return;
    }
    setPathError(undefined);
    importMutation.mutate(
      { sourcePath: trimmed },
      {
        onSuccess: (response) => onImported(response),
        onError: (error) =>
          setImportError({
            message: importErrorCopy(error),
            icon: isApiError(error, 'PERMISSION_DENIED') ? ShieldAlert : undefined,
          }),
      },
    );
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    runImport(sourcePath);
  };

  const handleChooseFolder = async () => {
    if (!bridge) return;
    try {
      const picked = await bridge.pickFolder();
      if (!picked) return;
      setSourcePath(picked);
      runImport(picked);
    } catch (error) {
      setImportError({ message: error instanceof Error ? error.message : 'Could not open the folder picker.' });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!importMutation.isPending) onOpenChange(next);
      }}
      title={copy('hub.action.import')}
      dismissible={!importMutation.isPending}
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <p className="type-body m-0 text-muted">
          Beez copies only supported workspace files into a managed copy. The folder you pick is never modified.
        </p>
        {importError ? (
          <AlertPanel tone="danger" icon={importError.icon}>
            {importError.message}
          </AlertPanel>
        ) : null}
        <TextField
          label={LABEL.folderPath}
          value={sourcePath}
          error={pathError}
          placeholder="/Users/you/Desktop/devops/road-to-devops"
          disabled={importMutation.isPending}
          onChange={(event) => setSourcePath(event.target.value)}
        />
        {importMutation.isPending ? (
          <p className="type-label m-0 text-info" role="status" aria-live="polite">
            Copying workspace files into a managed workspace...
          </p>
        ) : null}
        <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-wrap justify-end gap-2 border-t border-line bg-[var(--material-thick)] px-5 py-4 backdrop-blur-2xl md:-mx-6 md:-mb-6 md:px-6">
          {bridge ? (
            <Button variant="secondary" onClick={handleChooseFolder} disabled={importMutation.isPending}>
              <FolderOpen size={16} strokeWidth={2} aria-hidden="true" />
              {LABEL.chooseFolder}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={importMutation.isPending}>
            {LABEL.cancel}
          </Button>
          <Button type="submit" loading={importMutation.isPending}>
            {LABEL.importAction}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
