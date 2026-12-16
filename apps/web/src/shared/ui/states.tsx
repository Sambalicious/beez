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
    <div className={cn('mb-7 flex flex-col gap-5 md:flex-row md:items-end md:justify-between', className)}>
      <div className="min-w-0">
        <div className="mb-3 flex items-center gap-2.5" aria-hidden="true">
          <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_12px_var(--accent)]" />
          <span className="h-px w-10 bg-gradient-to-r from-accent/80 via-accent/40 to-transparent" />
        </div>
        <h1 tabIndex={-1} className="type-display m-0 break-words">
          {children}
        </h1>
        {meta ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 type-label text-muted">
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
    <div className={cn('card card-feature relative overflow-hidden p-6 md:p-10', className)}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full border border-accent/15 bg-[radial-gradient(circle_at_center,color-mix(in_srgb,var(--accent)_15%,transparent),transparent_68%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -right-6 h-40 w-40 rounded-full border border-accent/10"
      />
      <div className="relative flex flex-col items-start gap-5 md:flex-row md:items-end md:gap-8">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[18px] border border-accent/25 bg-[linear-gradient(150deg,color-mix(in_srgb,var(--accent)_16%,var(--surface-raised)),var(--surface-raised))] shadow-[inset_0_1px_0_0_var(--highlight),0_18px_36px_-24px_color-mix(in_srgb,var(--accent)_60%,transparent)]">
          <BrandMark size={46} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="type-display m-0 max-w-[620px] break-words text-[30px] md:text-[34px]">{heading}</h2>
          {body ? <p className="type-body m-0 mt-3 max-w-[560px] text-muted">{body}</p> : null}
          {actions ? <div className="mt-6 flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      </div>
    </div>
  );
}

export function SectionHeading({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn('type-h1 m-0 break-words text-[22px]', className)}>{children}</h2>;
}
