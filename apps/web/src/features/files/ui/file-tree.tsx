import type { WorkspaceFileEntry } from '@beez/contracts';
import { cn } from 'cn';
import { LABEL } from '../../../shared/copy/copy';
import { TextField } from '../../../shared/ui/field';
import { filterFiles, groupFiles } from '../domain/files-labels';

interface FileTreeProps {
  files: WorkspaceFileEntry[];
  selectedPath: string | null;
  filter: string;
  onFilterChange: (value: string) => void;
  onSelect: (path: string) => void;
}

export function FileTree({ files, selectedPath, filter, onFilterChange, onSelect }: FileTreeProps) {
  const filtered = filterFiles(files, filter);
  const groups = groupFiles(filtered);

  return (
    <div className="card flex min-w-0 flex-col gap-3 p-4">
      <TextField
        label={LABEL.filterFiles}
        value={filter}
        onChange={(event) => onFilterChange(event.target.value)}
        placeholder="MISSION, 0018, glossary"
      />
      {groups.length === 0 ? (
        <p className="type-label m-0 text-muted">{LABEL.noMatchingFiles}</p>
      ) : (
        <nav aria-label={LABEL.filesTab} className="flex flex-col gap-4">
          {groups.map((group) => (
            <div key={group.group}>
              <p className="type-eyebrow m-0 mb-1.5 flex items-center gap-2 text-[10px]">
                <span className="h-1 w-1 rounded-full bg-accent/70" aria-hidden="true" />
                {group.label}
              </p>
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                {group.files.map((file) => {
                  const selected = file.path === selectedPath;
                  return (
                    <li key={file.path} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelect(file.path)}
                        aria-current={selected ? 'true' : undefined}
                        title={file.path}
                        className={cn(
                          'block w-full truncate rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left type-body transition-colors',
                          selected
                            ? 'bg-accent-soft font-medium text-accent shadow-[inset_2px_0_0_0_var(--accent)]'
                            : 'text-ink/85 hover:bg-subtle hover:text-ink',
                        )}
                      >
                        {file.name}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      )}
    </div>
  );
}
