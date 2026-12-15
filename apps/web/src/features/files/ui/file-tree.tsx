import type { WorkspaceFileEntry } from '@beez/contracts';
import clsx from 'clsx';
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
    <div className="flex min-w-0 flex-col gap-3">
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
              <p className="type-label m-0 mb-1 text-muted uppercase">{group.label}</p>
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
                        className={clsx(
                          'block w-full truncate rounded-sm px-2 py-1 text-left type-body transition-colors',
                          selected
                            ? 'bg-accent-soft font-medium text-ink'
                            : 'text-ink hover:bg-subtle',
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
