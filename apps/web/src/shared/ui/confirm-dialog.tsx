import type { ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@ui-sdk/react/alert-dialog';
import { TriangleAlert, X } from 'lucide-react';
import { ARIA, LABEL } from '../copy/copy';
import { Button } from './button';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  pending?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  cancelLabel = LABEL.cancel,
  tone = 'primary',
  pending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const handleOpenChange = (next: boolean) => {
    if (pending) return;
    if (!next) onCancel?.();
    onOpenChange(next);
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogBackdrop className="dialog-backdrop fixed inset-0 z-40 transition-opacity duration-200 ease-[var(--ease-out)] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-150 motion-reduce:transition-none" />
      <AlertDialogContent className="dialog-panel fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-24px)] w-[calc(100vw-24px)] max-w-[420px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[24px] text-ink outline-none transition-[opacity,scale] duration-200 ease-[var(--ease-out)] data-starting-style:scale-[0.95] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-ending-style:duration-150 motion-reduce:transition-none">
        <div className="relative flex shrink-0 items-center justify-center px-14 pb-1 pt-5">
          <AlertDialogTitle className="type-h1 m-0 min-w-0 break-words text-center text-[19px]">{title}</AlertDialogTitle>
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-2.5 right-2.5 h-10 w-10 shrink-0"
            aria-label={ARIA.overlayClose}
            disabled={pending}
            onClick={() => handleOpenChange(false)}
          >
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-2">
          <div className="flex flex-col items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
              <TriangleAlert size={21} strokeWidth={2} aria-hidden="true" />
            </span>
            <AlertDialogDescription
              render={<div />}
              className="type-body min-w-0 max-w-[34ch] text-center break-words text-muted"
            >
              {body}
            </AlertDialogDescription>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button variant="secondary" className="w-full" onClick={() => handleOpenChange(false)} disabled={pending}>
              {cancelLabel}
            </Button>
            <Button variant={tone === 'danger' ? 'danger' : 'primary'} className="w-full" onClick={onConfirm} loading={pending}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
