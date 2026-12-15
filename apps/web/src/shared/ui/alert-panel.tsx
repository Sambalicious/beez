import type { ReactNode } from 'react';
import clsx from 'clsx';
import { CheckCircle2, Info, TriangleAlert, XCircle, type LucideIcon } from 'lucide-react';
import type { StatusTone } from './status-chip';

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-subtle text-muted',
  info: 'bg-info-soft text-info',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  success: 'bg-success-soft text-success',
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
      className={clsx('rounded-md px-4 py-3 type-body', TONE_CLASSES[tone], className)}
      data-tone={tone}
    >
      <div className="flex items-start gap-3">
        <Icon size={20} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1 break-words">
          {title ? <p className="type-h2 m-0">{title}</p> : null}
          <div className={clsx(title && 'mt-1')}>{children}</div>
          {action ? <div className="mt-3">{action}</div> : null}
        </div>
      </div>
    </div>
  );
}
