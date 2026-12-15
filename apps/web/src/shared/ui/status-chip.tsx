import type { LucideIcon } from 'lucide-react';
import clsx from 'clsx';

export type StatusTone = 'neutral' | 'info' | 'warning' | 'danger' | 'success';

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-subtle text-muted',
  info: 'bg-info-soft text-info',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  success: 'bg-success-soft text-success',
};

interface StatusChipProps {
  tone: StatusTone;
  icon: LucideIcon;
  label: string;
  strong?: boolean;
  className?: string;
}

export function StatusChip({ tone, icon: Icon, label, strong = false, className }: StatusChipProps) {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center gap-1 rounded-sm px-2 py-1 type-label whitespace-nowrap',
        strong ? 'font-semibold' : 'font-medium',
        TONE_CLASSES[tone],
        className,
      )}
      data-tone={tone}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
      {label}
    </span>
  );
}
