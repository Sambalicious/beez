import type { DashboardRecallStatus, TimelineEvent, TimelineEventType } from '@beez/contracts';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Info,
  type LucideIcon,
} from 'lucide-react';
import { LABEL } from '../../../shared/copy/copy';
import type { StatusTone } from '../../../shared/ui/status-chip';

export interface RecallStatusSpec {
  tone: StatusTone;
  icon: LucideIcon;
  label: string;
  strong: boolean;
}

export const RECALL_STATUS_SPEC: Record<DashboardRecallStatus, RecallStatusSpec> = {
  pending: { tone: 'warning', icon: Clock, label: LABEL.pending, strong: true },
  up_to_date: { tone: 'success', icon: CheckCircle2, label: LABEL.upToDate, strong: false },
  skipped_same_day: { tone: 'neutral', icon: Info, label: LABEL.skippedSameDay, strong: false },
  none: { tone: 'neutral', icon: Info, label: LABEL.none, strong: false },
};

export const TIMELINE_TYPE_SPEC: Record<TimelineEventType, { icon: LucideIcon; label: string }> = {
  session: { icon: History, label: LABEL.timelineSession },
  lesson: { icon: BookOpen, label: LABEL.timelineLesson },
  learning_record: { icon: FileText, label: LABEL.timelineRecord },
  retired_review: { icon: CheckCircle2, label: LABEL.timelineRetired },
};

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
