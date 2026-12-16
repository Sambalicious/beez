import type { TimelineEvent } from '@beez/contracts';

export function timelineHref(workspaceId: string, event: TimelineEvent): string {
  if (event.type === 'lesson') {
    return event.lessonId
      ? `/w/${workspaceId}/lessons/${event.lessonId}`
      : `/w/${workspaceId}/lessons`;
  }
  if (event.targetPath) {
    return `/w/${workspaceId}/files?path=${encodeURIComponent(event.targetPath)}`;
  }
  return `/w/${workspaceId}/files`;
}
