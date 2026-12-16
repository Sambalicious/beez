import type { WorkspaceFileEntry, WorkspaceFileGroup } from '@beez/contracts';

export const MAX_FILE_BYTES = 2 * 1024 * 1024;

export const GROUP_ORDER: WorkspaceFileGroup[] = ['core', 'learning_records', 'reference'];

export interface FileGroup {
  group: WorkspaceFileGroup;
  files: WorkspaceFileEntry[];
}

export function filterFiles(files: WorkspaceFileEntry[], query: string): WorkspaceFileEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return files;
  return files.filter((file) => file.path.toLowerCase().includes(needle) || file.name.toLowerCase().includes(needle));
}

export function groupFiles(files: WorkspaceFileEntry[]): FileGroup[] {
  const groups: FileGroup[] = [];
  for (const group of GROUP_ORDER) {
    const inGroup = files.filter((file) => file.group === group);
    if (inGroup.length > 0) groups.push({ group, files: inGroup });
  }
  return groups;
}
