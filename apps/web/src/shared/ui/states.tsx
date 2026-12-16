import type { ReactNode } from 'react';
import { cn } from 'cn';
import { AlertPanel } from './alert-panel';
import { Button } from './button';
import { BrandMark } from './brand-mark';
import { LABEL } from '../copy/copy';

interface PageHeadingProps {
  children: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PageHeading({ children, meta, actions, className }: PageHeadingProps) {
  return (
    <div className={cn('mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between', className)}>
      <div className="min-w-0">
        <h1 tabIndex={-1} className="type-display m-0 break-words">
          {children}
        </h1>
        {meta ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 type-label text-muted">
            {meta}
          </div>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

interface ErrorPanelProps {
  message: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  title?: ReactNode;
  className?: string;
  children?: ReactNode;
}

export function ErrorPanel({ message, onRetry, retryLabel = LABEL.tryAgain, action, title, className, children }: ErrorPanelProps) {
  const retry = onRetry ? (
    <Button variant="secondary" onClick={onRetry}>
      {retryLabel}
    </Button>
  ) : null;
  return (
    <AlertPanel
      tone="danger"
      title={title}
      action={action ?? retry}
      className={className}
    >
      <p className="m-0">{message}</p>
      {children}
    </AlertPanel>
  );
}

interface EmptyStateProps {
  heading: string;
  body?: string;
  actions?: ReactNode;
  className?: string;
}

export function EmptyState({ heading, body, actions, className }: EmptyStateProps) {
  return (
    <div className={cn('card p-6 md:p-8', className)}>
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-start sm:gap-5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-line bg-subtle">
          <BrandMark size={30} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="type-h1 m-0 max-w-[560px] break-words">{heading}</h2>
          {body ? <p className="type-body m-0 mt-2 max-w-[560px] text-muted">{body}</p> : null}
          {actions ? <div className="mt-5 flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      </div>
    </div>
  );
}

export function SectionHeading({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn('type-h1 m-0 break-words text-[20px]', className)}>{children}</h2>;
}
