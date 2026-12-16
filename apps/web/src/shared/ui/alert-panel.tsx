import type { ReactNode } from 'react';
import { cn } from 'cn';
import { CheckCircle2, Info, TriangleAlert, XCircle, type LucideIcon } from 'lucide-react';
import type { StatusTone } from './status-chip';

const TONE_SURFACE: Record<StatusTone, string> = {
  neutral: 'border-line bg-subtle',
  info: 'border-info/25 bg-info-soft',
  warning: 'border-warning/25 bg-warning-soft',
  danger: 'border-danger/25 bg-danger-soft',
  success: 'border-success/25 bg-success-soft',
};

const TONE_ICON: Record<StatusTone, string> = {
  neutral: 'text-muted',
  info: 'text-info',
  warning: 'text-warning',
  danger: 'text-danger',
  success: 'text-success',
};

const DEFAULT_ICONS: Record<StatusTone, LucideIcon> = {
  neutral: Info,
  info: Info,
  warning: TriangleAlert,
  danger: XCircle,
  success: CheckCircle2,
};

interface AlertPanelProps {
  tone: StatusTone;
  children: ReactNode;
  icon?: LucideIcon;
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function AlertPanel({ tone, children, icon, title, action, className }: AlertPanelProps) {
  const Icon = icon ?? DEFAULT_ICONS[tone];
  const assertive = tone === 'danger' || tone === 'warning';

  return (
    <div
      role={assertive ? 'alert' : 'status'}
      aria-live={assertive ? 'assertive' : 'polite'}
      className={cn('rounded-[var(--radius-md)] border px-4 py-3.5 type-body shadow-[inset_0_1px_0_0_var(--highlight)]', TONE_SURFACE[tone], className)}
      data-tone={tone}
    >
      <div className="flex items-start gap-3">
        <Icon size={19} strokeWidth={1.85} className={cn('mt-0.5 shrink-0', TONE_ICON[tone])} aria-hidden="true" />
        <div className="min-w-0 flex-1 break-words text-ink">
          {title ? <p className="type-h2 m-0">{title}</p> : null}
          <div className={cn(title && 'mt-1')}>{children}</div>
          {action ? <div className="mt-3">{action}</div> : null}
        </div>
      </div>
    </div>
  );
}
