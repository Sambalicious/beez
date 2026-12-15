import type { WorkspaceSummary } from '@beez/contracts';
import { CircleDot, FolderX } from 'lucide-react';
import { LABEL } from '../../../shared/copy/copy';
import { formatDate } from '../../../shared/format';
import { Button } from '../../../shared/ui/button';
import { StatusChip } from '../../../shared/ui/status-chip';
import { workspaceCountLine } from '../domain/workspace-summary';

interface WorkspaceCardProps {
  workspace: WorkspaceSummary;
  isActive: boolean;
  onSelect: (workspace: WorkspaceSummary) => void;
  onRemove: (workspace: WorkspaceSummary) => void;
}

export function WorkspaceCard({ workspace, isActive, onSelect, onRemove }: WorkspaceCardProps) {
  const lastSession = workspace.lastSessionDate
    ? `Last session: ${formatDate(workspace.lastSessionDate)}`
    : LABEL.noSessionsYet;

  return (
    <article className="card card-raised flex min-w-0 flex-col gap-2 p-4" aria-label={workspace.displayName}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="type-h2 m-0 min-w-0 [overflow-wrap:anywhere]">
          <button
            type="button"
            className="text-left hover:underline"
            onClick={() => onSelect(workspace)}
            aria-label={`${LABEL.open} ${workspace.displayName}`}
          >
            {workspace.displayName}
          </button>
        </h2>
        <div className="flex shrink-0 items-center gap-1">
          {isActive ? <StatusChip tone="info" icon={CircleDot} label={LABEL.active} /> : null}
          {!workspace.directoryExists ? (
            <StatusChip tone="warning" icon={FolderX} label="Folder missing" strong />
          ) : null}
        </div>
      </div>
      <p className="type-label m-0 text-muted tabular">{workspaceCountLine(workspace)}</p>
      <p className="type-label m-0 text-muted tabular">{lastSession}</p>
      <div className="mt-1 flex items-center justify-end gap-1">
        <Button
          variant="subtle-danger"
          onClick={() => onRemove(workspace)}
          aria-label={`${LABEL.remove} ${workspace.displayName}`}
          className="min-h-[32px] px-3 py-1"
        >
          {LABEL.remove}
        </Button>
      </div>
    </article>
  );
}
