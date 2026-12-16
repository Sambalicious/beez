import type { WorkspaceFileGroup } from '@beez/contracts';
import { LABEL } from '../../../shared/copy/copy';

export const FILE_GROUP_LABELS = {
  core: LABEL.coreGroup,
  learning_records: LABEL.recordsGroup,
  reference: LABEL.referenceGroup,
} satisfies Record<WorkspaceFileGroup, string>;
