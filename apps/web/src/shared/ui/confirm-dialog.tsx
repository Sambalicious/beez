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
      <AlertDialogBackdrop className="fixed inset-0 z-40 bg-[var(--overlay)] backdrop-blur-[3px] transition-opacity duration-200 ease-[var(--ease-out)] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-150 motion-reduce:transition-none" />
      <AlertDialogContent
        className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[430px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-raised text-ink shadow-[var(--shadow-overlay)] outline-none transition-[opacity,scale] duration-200 ease-[var(--ease-out)] data-starting-style:scale-[0.97] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-ending-style:duration-150 motion-reduce:transition-none"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4">
          <AlertDialogTitle className="type-h1 m-0 min-w-0 break-words text-[23px]">{title}</AlertDialogTitle>
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            aria-label={ARIA.overlayClose}
            disabled={pending}
            onClick={() => handleOpenChange(false)}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
          <div className="flex items-start gap-3.5">
            <span className="icon-tile h-9 w-9 rounded-[var(--radius-sm)]" data-tone="warning">
              <TriangleAlert size={18} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <AlertDialogDescription render={<div />} className="type-body min-w-0 flex-1 break-words text-ink">
              {body}
            </AlertDialogDescription>
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => handleOpenChange(false)} disabled={pending}>
              {cancelLabel}
            </Button>
            <Button variant={tone === 'danger' ? 'subtle-danger' : 'primary'} onClick={onConfirm} loading={pending}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
