import type { ReactNode } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { ARIA } from '../copy/copy';

const SIZE_CLASSES = {
  sm: 'max-w-[400px]',
  md: 'max-w-[520px]',
  lg: 'max-w-[680px]',
} as const;

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  size?: keyof typeof SIZE_CLASSES;
}

export function Dialog({ open, onOpenChange, title, children, size = 'md' }: DialogProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="dialog-overlay" />
        <DialogPrimitive.Content
          className={clsx(
            'dialog-content top-[8vh] right-0 left-0 mx-auto w-[calc(100vw-32px)]',
            SIZE_CLASSES[size],
          )}
          aria-describedby={undefined}
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-6">
            <DialogPrimitive.Title className="type-h2 m-0 min-w-0 break-words">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close className="btn-icon shrink-0" aria-label={ARIA.overlayClose}>
              <X size={20} strokeWidth={1.75} aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          <div className="px-4 py-4 md:px-6">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

interface SideDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  side: 'left' | 'right';
  closeLabel: string;
  className?: string;
}

export function SideDrawer({
  open,
  onOpenChange,
  title,
  children,
  side,
  closeLabel,
  className,
}: SideDrawerProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="dialog-overlay" />
        <DialogPrimitive.Content
          className={clsx(
            'fixed top-0 bottom-0 z-50 flex h-full w-full flex-col overflow-hidden border-line bg-raised shadow-[var(--shadow-overlay)]',
            side === 'right' ? 'right-0 border-l' : 'left-0 border-r',
            side === 'right' ? 'drawer-content' : 'drawer-content-left',
            className,
          )}
          aria-describedby={undefined}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
            <DialogPrimitive.Title className="type-h2 m-0 min-w-0 break-words">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close className="btn-icon shrink-0" aria-label={closeLabel}>
              <X size={20} strokeWidth={1.75} aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
