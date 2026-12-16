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
    <div className={cn('mb-7 flex flex-col gap-4 md:flex-row md:items-end md:justify-between', className)}>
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
    <div className={cn('card px-6 py-10 md:px-10 md:py-14', className)}>
      <div className="mx-auto flex max-w-[460px] flex-col items-center text-center">
        <span className="mb-5 flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-[20px] bg-fill">
          <BrandMark size={40} />
        </span>
        <h2 className="type-h1 m-0 max-w-[420px] break-words text-[22px]">{heading}</h2>
        {body ? <p className="type-body m-0 mt-2 max-w-[400px] text-muted">{body}</p> : null}
        {actions ? <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

export function SectionHeading({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn('type-h1 m-0 break-words text-[19px]', className)}>{children}</h2>;
}
