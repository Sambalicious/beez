import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { useId } from 'react';
import clsx from 'clsx';

interface FieldShellProps {
  label: string;
  htmlFor: string;
  error?: string;
  helper?: ReactNode;
  children: ReactNode;
  className?: string;
}

function FieldShell({ label, htmlFor, error, helper, children, className }: FieldShellProps) {
  return (
    <div className={clsx('min-w-0', className)}>
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {helper ? (
        <p id={`${htmlFor}-helper`} className="mt-1 type-label text-muted">
          {helper}
        </p>
      ) : null}
      {error ? (
        <p id={`${htmlFor}-error`} className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  error?: string;
  helper?: ReactNode;
  fieldClassName?: string;
}

export function TextField({ label, error, helper, fieldClassName, className, ...rest }: TextFieldProps) {
  const id = useId();
  return (
    <FieldShell label={label} htmlFor={id} error={error} helper={helper} className={fieldClassName}>
      <input
        id={id}
        className={clsx('field-input', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : helper ? `${id}-helper` : undefined}
        {...rest}
      />
    </FieldShell>
  );
}

interface TextAreaFieldProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  label: string;
  error?: string;
  helper?: ReactNode;
  fieldClassName?: string;
}

export function TextAreaField({ label, error, helper, fieldClassName, className, ...rest }: TextAreaFieldProps) {
  const id = useId();
  return (
    <FieldShell label={label} htmlFor={id} error={error} helper={helper} className={fieldClassName}>
      <textarea
        id={id}
        className={clsx('field-textarea', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : helper ? `${id}-helper` : undefined}
        {...rest}
      />
    </FieldShell>
  );
}

interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  label: string;
  error?: string;
  children: ReactNode;
  fieldClassName?: string;
  hideLabel?: boolean;
}

export function SelectField({ label, error, children, fieldClassName, hideLabel = false, className, ...rest }: SelectFieldProps) {
  const id = useId();
  return (
    <FieldShell label={label} htmlFor={id} error={error} className={fieldClassName}>
      <select
        id={id}
        className={clsx('field-select', hideLabel && 'sr-only', className)}
        aria-invalid={error ? true : undefined}
        {...rest}
      >
        {children}
      </select>
    </FieldShell>
  );
}
