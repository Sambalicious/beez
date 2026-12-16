import type { WorkspaceSummary } from '@beez/contracts';
import { ArrowUpRight, CircleDot, FolderKanban, FolderX } from 'lucide-react';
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
    <article
      className="card card-interactive group flex min-w-0 flex-col gap-4 p-5"
      aria-label={workspace.displayName}
      data-active={isActive ? 'true' : 'false'}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="icon-tile" data-tone={isActive ? 'warning' : undefined}>
            <FolderKanban size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="type-h1 m-0 min-w-0 text-[23px] [overflow-wrap:anywhere]">
              <button
                type="button"
                className="text-left underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                onClick={() => onSelect(workspace)}
                aria-label={`${LABEL.open} ${workspace.displayName}`}
              >
                {workspace.displayName}
              </button>
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {isActive ? <StatusChip tone="info" icon={CircleDot} label={LABEL.active} /> : null}
              {!workspace.directoryExists ? (
                <StatusChip tone="warning" icon={FolderX} label="Folder missing" strong />
              ) : null}
            </div>
          </div>
        </div>
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-pill)] border border-line bg-subtle text-muted transition-colors group-hover:border-accent/40 group-hover:bg-accent-soft group-hover:text-accent"
        >
          <ArrowUpRight size={17} strokeWidth={1.75} />
        </span>
      </div>

      <div className="flex flex-col gap-1.5 rounded-[var(--radius-sm)] border border-line bg-subtle/55 px-3.5 py-3">
        <p className="type-label m-0 text-muted tabular">{workspaceCountLine(workspace)}</p>
        <p className="type-label m-0 text-muted tabular">{lastSession}</p>
      </div>

      <div className="flex items-center justify-end gap-1">
        <Button
          variant="subtle-danger"
          onClick={() => onRemove(workspace)}
          aria-label={`${LABEL.remove} ${workspace.displayName}`}
          className="min-h-[34px] rounded-[var(--radius-pill)] px-3 py-1 text-[13px]"
        >
          {LABEL.remove}
        </Button>
      </div>
    </article>
  );
}
