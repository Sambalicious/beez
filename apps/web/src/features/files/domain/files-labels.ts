import type { WorkspaceFileEntry, WorkspaceFileGroup } from '@beez/contracts';
import { LABEL } from '../../../shared/copy/copy';

export const MAX_FILE_BYTES = 2 * 1024 * 1024;

export const GROUP_ORDER: WorkspaceFileGroup[] = ['core', 'learning_records', 'reference'];

export const GROUP_LABELS = {
  core: LABEL.coreGroup,
  learning_records: LABEL.recordsGroup,
  reference: LABEL.referenceGroup,
} satisfies Record<WorkspaceFileGroup, string>;

export function filterFiles(files: WorkspaceFileEntry[], query: string): WorkspaceFileEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return files;
  return files.filter((file) => file.path.toLowerCase().includes(needle) || file.name.toLowerCase().includes(needle));
}

export function groupFiles(files: WorkspaceFileEntry[]): Array<{ group: WorkspaceFileGroup; label: string; files: WorkspaceFileEntry[] }> {
  const groups: Array<{ group: WorkspaceFileGroup; label: string; files: WorkspaceFileEntry[] }> = [];
  for (const group of GROUP_ORDER) {
    const inGroup = files.filter((file) => file.group === group);
    if (inGroup.length > 0) groups.push({ group, label: GROUP_LABELS[group], files: inGroup });
  }
  return groups;
}
