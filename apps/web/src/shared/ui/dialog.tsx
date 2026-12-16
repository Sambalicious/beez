import type { ReactNode } from 'react';
import { Dialog as DialogPrimitive, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/react/dialog';
import { cn } from 'cn';
import { X } from 'lucide-react';
import { ARIA } from '../copy/copy';
import { Button } from './button';

const SIZE_CLASSES = {
  sm: 'md:max-w-[420px]',
  md: 'md:max-w-[540px]',
  lg: 'md:max-w-[700px]',
} as const;

const OVERLAY_CLASS =
  'dialog-backdrop fixed inset-0 z-40 transition-opacity duration-240 ease-[var(--ease-out)] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-180 motion-reduce:transition-none';

const PANEL_CLASS = 'dialog-panel text-ink';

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
          'fixed z-50 flex flex-col overflow-hidden outline-none transition-[opacity,translate,scale] duration-240 ease-[var(--ease-out)] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-180 motion-reduce:transition-none',
          'max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:max-h-[calc(100dvh-env(safe-area-inset-top,0px))] max-md:w-full max-md:rounded-t-[24px] max-md:rounded-b-none max-md:pb-[env(safe-area-inset-bottom,0px)] max-md:data-starting-style:translate-y-full max-md:data-ending-style:translate-y-full',
          'md:top-1/2 md:left-1/2 md:bottom-auto md:right-auto md:max-h-[calc(100dvh-32px)] md:w-[calc(100vw-32px)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[24px] md:data-starting-style:scale-[0.97] md:data-ending-style:scale-[0.98]',
          PANEL_CLASS,
          SIZE_CLASSES[size],
        )}
      >
        <div aria-hidden="true" className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-line-strong md:hidden" />
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-3.5 md:px-6">
          <DialogTitle className="type-h1 m-0 min-w-0 break-words text-[20px]">{title}</DialogTitle>
          <DialogClose
            render={<Button variant="ghost" size="icon" className="shrink-0" />}
            aria-label={ARIA.overlayClose}
          >
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </DialogClose>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 md:px-6">{children}</div>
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
          'drawer-panel fixed inset-y-0 z-50 flex h-dvh w-full flex-col overflow-hidden pb-[env(safe-area-inset-bottom,0px)] pt-[env(safe-area-inset-top,0px)] text-ink outline-none transition-[opacity,translate] duration-260 ease-[var(--ease-ios)] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-200 motion-reduce:transition-none',
          side === 'right'
            ? 'right-0 border-l data-starting-style:translate-x-full data-ending-style:translate-x-full'
            : 'left-0 border-r data-starting-style:-translate-x-full data-ending-style:-translate-x-full',
          className,
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <DialogTitle className="type-h1 m-0 min-w-0 break-words text-[20px]">{title}</DialogTitle>
          <DialogClose render={<Button variant="ghost" size="icon" className="shrink-0" />} aria-label={closeLabel}>
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </DialogClose>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </DialogContent>
    </DialogPrimitive>
  );
}
