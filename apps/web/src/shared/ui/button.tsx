import type { ComponentProps, ReactNode } from 'react';
import { Button as ButtonPrimitive } from '@ui-sdk/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { Loader2 } from 'lucide-react';
import { useDelayedFlag } from '../hooks/useDelayedFlag';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-transparent type-body font-semibold no-underline outline-none transition-[background-color,border-color,color,opacity,transform] duration-[140ms] ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'border-accent bg-accent text-accent-contrast hover:border-accent-hover hover:bg-accent-hover',
        secondary: 'border-line bg-raised text-ink hover:border-line-strong hover:bg-subtle',
        'subtle-danger': 'border-transparent bg-transparent text-danger hover:bg-danger-soft',
        ghost: 'border-transparent bg-transparent text-muted hover:bg-subtle hover:text-ink',
        link: 'border-0 bg-transparent text-accent underline decoration-accent/35 underline-offset-4 hover:text-accent-hover hover:decoration-accent',
      },
      size: {
        default: 'min-h-10 px-4 py-2',
        icon: 'h-10 w-10 p-0',
        none: 'min-h-0 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

type PrimitiveButtonProps = ComponentProps<typeof ButtonPrimitive>;

interface ButtonProps extends Omit<PrimitiveButtonProps, 'children' | 'className'> {
  variant?: VariantProps<typeof buttonVariants>['variant'];
  size?: VariantProps<typeof buttonVariants>['size'];
  loading?: boolean;
  className?: string;
  children?: ReactNode;
}

export function Button({
  variant = 'primary',
  size,
  loading = false,
  disabled,
  children,
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  const showSpinner = useDelayedFlag(loading, 400);
  const resolvedSize = size ?? (variant === 'link' ? 'none' : 'default');

  return (
    <ButtonPrimitive
      type={type}
      className={cn(buttonVariants({ variant, size: resolvedSize }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {showSpinner ? <Loader2 size={16} strokeWidth={1.75} className="spinner" aria-hidden="true" /> : null}
      {children}
    </ButtonPrimitive>
  );
}
