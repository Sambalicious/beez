import type { ComponentProps, ReactNode } from 'react';
import { Button as ButtonPrimitive } from '@ui-sdk/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { Loader2 } from 'lucide-react';
import { useDelayedFlag } from '../hooks/useDelayedFlag';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-transparent type-body font-semibold no-underline outline-none transition-[background-color,border-color,color,opacity,transform] duration-[140ms] ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.97] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100 data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-accent-contrast hover:bg-accent-hover',
        secondary: 'bg-fill text-ink hover:bg-fill-hover',
        danger: 'bg-danger-soft text-danger hover:bg-danger/25',
        'subtle-danger': 'bg-transparent text-danger hover:bg-danger-soft',
        ghost: 'bg-transparent text-muted hover:bg-fill hover:text-ink',
        link: 'rounded-[var(--radius-sm)] border-0 bg-transparent px-0 text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink',
      },
      size: {
        default: 'min-h-11 px-5 py-2',
        icon: 'h-11 w-11 p-0',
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
      {showSpinner ? <Loader2 size={16} strokeWidth={2} className="spinner" aria-hidden="true" /> : null}
      <span className={cn('contents', showSpinner && '[&_svg]:hidden')}>{children}</span>
    </ButtonPrimitive>
  );
}
