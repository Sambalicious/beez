import type { ReactNode } from 'react';
import { Dialog as DialogPrimitive, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/react/dialog';
import { cn } from 'cn';
import { X } from 'lucide-react';
import { ARIA } from '../copy/copy';
import { Button } from './button';

const SIZE_CLASSES = {
  sm: 'max-w-[400px]',
  md: 'max-w-[520px]',
  lg: 'max-w-[680px]',
} as const;

const OVERLAY_CLASS =
  'fixed inset-0 z-40 bg-[color-mix(in_srgb,var(--text)_36%,transparent)] transition-opacity duration-200 ease-[var(--ease-out)] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-150 motion-reduce:transition-none';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  size?: keyof typeof SIZE_CLASSES;
  dismissible?: boolean;
}

export function Dialog({ open, onOpenChange, title, children, size = 'md', dismissible = true }: DialogProps) {
  return (
    <DialogPrimitive open={open} onOpenChange={(next) => onOpenChange(next)} dismissible={dismissible}>
      <DialogBackdrop className={OVERLAY_CLASS} />
      <DialogContent
        className={cn(
          'fixed top-[8vh] right-0 left-0 z-50 mx-auto max-h-[calc(100vh-32px)] w-[calc(100vw-32px)] overflow-y-auto overscroll-contain rounded-[var(--radius-lg)] border border-line bg-raised text-ink shadow-[var(--shadow-overlay)] outline-none transition-[opacity,transform] duration-200 ease-[var(--ease-out)] data-starting-style:translate-y-2 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:translate-y-1 data-ending-style:scale-[0.99] data-ending-style:opacity-0 data-ending-style:duration-150 motion-reduce:transition-none',
          SIZE_CLASSES[size],
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-6">
          <DialogTitle className="type-h2 m-0 min-w-0 break-words">{title}</DialogTitle>
          <DialogClose
            render={<Button variant="ghost" size="icon" className="shrink-0" />}
            aria-label={ARIA.overlayClose}
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </DialogClose>
        </div>
        <div className="px-4 py-4 md:px-6">{children}</div>
      </DialogContent>
    </DialogPrimitive>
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
    <DialogPrimitive open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DialogBackdrop className={OVERLAY_CLASS} />
      <DialogContent
        className={cn(
          'fixed inset-y-0 z-50 flex h-full w-full flex-col overflow-hidden border-line bg-raised text-ink shadow-[var(--shadow-overlay)] outline-none transition-[opacity,transform] duration-200 ease-[var(--ease-out)] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-150 motion-reduce:transition-none',
          side === 'right'
            ? 'right-0 border-l data-starting-style:translate-x-4 data-ending-style:translate-x-4'
            : 'left-0 border-r data-starting-style:-translate-x-4 data-ending-style:-translate-x-4',
          className,
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
          <DialogTitle className="type-h2 m-0 min-w-0 break-words">{title}</DialogTitle>
          <DialogClose render={<Button variant="ghost" size="icon" className="shrink-0" />} aria-label={closeLabel}>
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </DialogClose>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </DialogContent>
    </DialogPrimitive>
  );
}
