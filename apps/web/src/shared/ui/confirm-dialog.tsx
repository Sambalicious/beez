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
      <AlertDialogBackdrop className="fixed inset-0 z-40 bg-[color-mix(in_srgb,var(--text)_36%,transparent)] transition-opacity duration-200 ease-[var(--ease-out)] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-150 motion-reduce:transition-none" />
      <AlertDialogContent
        className="fixed top-[12vh] right-0 left-0 z-50 mx-auto grid max-h-[calc(100vh-32px)] w-[calc(100vw-32px)] max-w-[400px] gap-4 overflow-y-auto overscroll-contain rounded-[var(--radius-lg)] border border-line bg-raised p-4 text-ink shadow-[var(--shadow-overlay)] outline-none transition-[opacity,transform] duration-200 ease-[var(--ease-out)] data-starting-style:translate-y-2 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:translate-y-1 data-ending-style:scale-[0.99] data-ending-style:opacity-0 data-ending-style:duration-150 motion-reduce:transition-none"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
          <AlertDialogTitle className="type-h2 m-0 min-w-0 break-words">{title}</AlertDialogTitle>
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            aria-label={ARIA.overlayClose}
            disabled={pending}
            onClick={() => handleOpenChange(false)}
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
        <div className="flex items-start gap-3">
          <TriangleAlert size={20} strokeWidth={1.75} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
          <AlertDialogDescription render={<div />} className="type-body min-w-0 break-words text-ink">
            {body}
          </AlertDialogDescription>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => handleOpenChange(false)} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'subtle-danger' : 'primary'} onClick={onConfirm} loading={pending}>
            {confirmLabel}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
