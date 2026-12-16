import type { LucideIcon } from 'lucide-react';
import { cn } from 'cn';

export type StatusTone = 'neutral' | 'info' | 'warning' | 'danger' | 'success';

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'border-line bg-subtle text-muted',
  info: 'border-info/25 bg-info-soft text-info',
  warning: 'border-warning/25 bg-warning-soft text-warning',
  danger: 'border-danger/25 bg-danger-soft text-danger',
  success: 'border-success/25 bg-success-soft text-success',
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
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-1 type-label whitespace-nowrap',
        strong ? 'font-semibold' : 'font-medium',
        TONE_CLASSES[tone],
        className,
      )}
      data-tone={tone}
    >
      <Icon size={14} strokeWidth={1.85} aria-hidden="true" />
      {label}
    </span>
  );
}
