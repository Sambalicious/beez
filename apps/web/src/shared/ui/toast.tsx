import type { ReactNode } from 'react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Toast, ToastClose, ToastRegion, ToastTitle, createToaster } from '@ui-sdk/react/toast';
import { cn } from 'cn';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { ARIA } from '../copy/copy';
import { buttonVariants } from './button';
import type { StatusTone } from './status-chip';

type ToastTone = Extract<StatusTone, 'success' | 'info' | 'danger'>;

interface ToastInput {
  message: string;
  tone?: ToastTone;
}

interface ToastContextValue {
  pushToast: (input: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_ICONS = {
  success: CheckCircle2,
  info: Info,
  danger: XCircle,
} as const;

const TOAST_ICON_CLASSES = {
  success: 'text-success',
  info: 'text-info',
  danger: 'text-danger',
} as const;

const TOAST_DURATION_MS = 4000;

function toneForType(type: string): ToastTone {
  if (type === 'error') return 'danger';
  if (type === 'info') return 'info';
  return 'success';
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toaster] = useState(() => createToaster({ duration: TOAST_DURATION_MS }));

  useEffect(() => () => toaster.dismiss(), [toaster]);

  const pushToast = useCallback(
    (input: ToastInput) => {
      const tone = input.tone ?? 'success';
      if (tone === 'danger') {
        toaster.error(input.message);
      } else if (tone === 'info') {
        toaster.info(input.message);
      } else {
        toaster.success(input.message);
      }
    },
    [toaster],
  );

  const value = useMemo(() => ({ pushToast }), [pushToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastRegion
        toaster={toaster}
        side="bottom"
        align="end"
        aria-label={ARIA.toastRegion}
        className="pointer-events-none z-[60] m-4 mb-[calc(1rem+env(safe-area-inset-bottom,0px))] w-[min(24rem,calc(100vw-2rem))] [&>ol]:flex [&>ol]:flex-col-reverse [&>ol]:gap-2"
      >
        {(item) => {
          const tone = toneForType(item.type);
          const Icon = TOAST_ICONS[tone];
          return (
            <Toast
              className={cn(
                'toast-item toast-material pointer-events-auto flex w-full items-start gap-2.5 rounded-[18px] border border-[var(--material-border)] px-4 py-3 type-body text-ink',
              )}
            >
              <Icon
                size={18}
                strokeWidth={2}
                className={cn('mt-0.5 shrink-0', TOAST_ICON_CLASSES[tone])}
                aria-hidden="true"
              />
              <ToastTitle className="min-w-0 flex-1 break-words font-medium" />
              <ToastClose
                aria-label={ARIA.toastDismiss}
                className={cn(
                  buttonVariants({ variant: 'ghost', size: 'icon' }),
                  '-my-1 -mr-1 h-10 w-10 shrink-0 text-muted hover:bg-fill hover:text-ink',
                )}
              >
                <X size={15} strokeWidth={2} aria-hidden="true" />
              </ToastClose>
            </Toast>
          );
        }}
      </ToastRegion>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return context;
}
