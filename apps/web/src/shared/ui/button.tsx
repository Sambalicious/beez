import type { ButtonHTMLAttributes, ReactNode } from 'react';
import clsx from 'clsx';
import { Loader2 } from 'lucide-react';
import { useDelayedFlag } from '../hooks/useDelayedFlag';

type ButtonVariant = 'primary' | 'secondary' | 'subtle-danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  loading = false,
  disabled,
  children,
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  const showSpinner = useDelayedFlag(loading, 400);

  return (
    <button
      type={type}
      className={clsx('btn', `btn-${variant}`, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {showSpinner ? <Loader2 size={16} strokeWidth={1.75} className="spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
