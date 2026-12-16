import type { ComponentProps, ReactNode } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Input as InputPrimitive } from '@ui-sdk/react/input';
import { Textarea as TextareaPrimitive } from '@ui-sdk/react/textarea';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
  type ListData,
} from '@ui-sdk/react/select';
import { cn } from 'cn';
import { Check, ChevronDown } from 'lucide-react';

const CONTROL_CLASS =
  'flex min-h-11 w-full min-w-0 rounded-[12px] border border-transparent bg-fill px-3.5 py-2.5 type-body text-ink outline-none transition-[background-color,border-color,box-shadow] duration-150 ease-[var(--ease-out)] placeholder:text-muted hover:border-line focus-visible:border-accent focus-visible:bg-raised focus-visible:shadow-[0_0_0_3px_var(--accent-soft)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-danger';

interface TextFieldProps extends Omit<ComponentProps<typeof InputPrimitive>, 'id' | 'className'> {
  label: string;
  error?: string;
  helper?: ReactNode;
  fieldClassName?: string;
  className?: string;
}

export function TextField({ label, error, helper, fieldClassName, className, ...rest }: TextFieldProps) {
  return (
    <Field invalid={error ? true : undefined} className={cn('flex min-w-0 flex-col gap-1.5', fieldClassName)}>
      <FieldLabel className="type-label block text-ink">{label}</FieldLabel>
      <InputPrimitive className={cn(CONTROL_CLASS, className)} {...rest} />
      {helper ? (
        <FieldDescription className="type-label m-0 text-muted">{helper}</FieldDescription>
      ) : null}
      {error ? (
        <FieldError match className="type-label m-0 font-semibold text-danger" role="alert">
          {error}
        </FieldError>
      ) : null}
    </Field>
  );
}

interface TextAreaFieldProps extends Omit<ComponentProps<typeof TextareaPrimitive>, 'id' | 'className'> {
  label: string;
  error?: string;
  helper?: ReactNode;
  fieldClassName?: string;
  className?: string;
}

export function TextAreaField({ label, error, helper, fieldClassName, className, ...rest }: TextAreaFieldProps) {
  return (
    <Field invalid={error ? true : undefined} className={cn('flex min-w-0 flex-col gap-1.5', fieldClassName)}>
      <FieldLabel className="type-label block text-ink">{label}</FieldLabel>
      <TextareaPrimitive className={cn(CONTROL_CLASS, 'min-h-28 resize-y', className)} {...rest} />
      {helper ? (
        <FieldDescription className="type-label m-0 text-muted">{helper}</FieldDescription>
      ) : null}
      {error ? (
        <FieldError match className="type-label m-0 font-semibold text-danger" role="alert">
          {error}
        </FieldError>
      ) : null}
    </Field>
  );
}

export interface SelectFieldOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectFieldGroup {
  label: string;
  options: SelectFieldOption[];
}

type SelectFieldEntry = SelectFieldOption | SelectFieldGroup;

interface SelectFieldProps {
  label: string;
  value: string | null;
  onValueChange: (value: string) => void;
  entries: SelectFieldEntry[];
  placeholder?: string;
  error?: string;
  fieldClassName?: string;
  className?: string;
  disabled?: boolean;
}

function isGroup(entry: SelectFieldEntry): entry is SelectFieldGroup {
  return 'options' in entry;
}

export function SelectField({
  label,
  value,
  onValueChange,
  entries,
  placeholder,
  error,
  fieldClassName,
  className,
  disabled = false,
}: SelectFieldProps) {
  const allGroups = entries.length > 0 && entries.every(isGroup);
  const listData: ListData = allGroups
    ? entries.filter(isGroup).map((entry) => ({
        type: 'group' as const,
        label: entry.label,
        items: entry.options.map((option) => ({
          value: option.value,
          label: option.label,
          disabled: option.disabled,
        })),
      }))
    : entries
        .flatMap((entry) => (isGroup(entry) ? entry.options : [entry]))
        .map((option) => ({
          value: option.value,
          label: option.label,
          disabled: option.disabled,
        }));

  return (
    <Field
      invalid={error ? true : undefined}
      disabled={disabled}
      className={cn('flex min-w-0 flex-col gap-1.5', fieldClassName)}
    >
      <FieldLabel className="type-label block text-ink">{label}</FieldLabel>
      <Select
        items={listData}
        value={value || null}
        onValueChange={(next) => {
          if (typeof next === 'string') onValueChange(next);
        }}
        disabled={disabled}
        placeholder={placeholder}
      >
        <SelectTrigger
          className={cn(
            'flex min-h-11 w-full items-center justify-between gap-2 rounded-[12px] border border-transparent bg-fill px-3.5 py-2.5 text-left type-body text-ink outline-none transition-[background-color,border-color,box-shadow] duration-150 ease-[var(--ease-out)] hover:border-line focus-visible:border-accent focus-visible:bg-raised focus-visible:shadow-[0_0_0_3px_var(--accent-soft)] focus-visible:outline-none data-open:border-accent data-open:bg-raised data-placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-danger',
            className,
          )}
        >
          <SelectValue className="min-w-0 flex-1 truncate" />
          <ChevronDown size={16} strokeWidth={1.9} className="shrink-0 text-muted" aria-hidden="true" />
        </SelectTrigger>
        <SelectContent
          sideOffset={6}
          align="start"
          className="z-50 max-h-[var(--available-height)] min-w-[var(--anchor-width)] origin-[var(--transform-origin,top)] overflow-x-hidden overflow-y-auto overscroll-contain rounded-[14px] border border-[var(--material-border)] bg-raised p-1.5 text-ink shadow-[var(--shadow-overlay)] outline-none transition-[opacity,scale] duration-180 ease-[var(--ease-out)] data-starting-style:scale-[0.97] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-ending-style:duration-150"
        >
          {entries.map((entry, entryIndex) => {
            const optionClass =
              'relative flex min-h-10 w-full cursor-pointer items-center rounded-[9px] py-2 pr-8 pl-2.5 type-body outline-none select-none data-highlighted:bg-accent-soft data-highlighted:text-ink data-selected:font-semibold data-disabled:pointer-events-none data-disabled:opacity-55';
            if (isGroup(entry)) {
              return (
                <SelectGroup key={`${entry.label}-${entryIndex}`} className="flex flex-col">
                  <SelectGroupLabel className="px-2.5 pb-1 pt-2 type-label text-muted">{entry.label}</SelectGroupLabel>
                  {entry.options.map((option) => (
                    <SelectItem
                      key={option.value}
                      value={option.value}
                      disabled={option.disabled}
                      label={option.label}
                      className={optionClass}
                    >
                      <SelectItemText>{option.label}</SelectItemText>
                      <SelectItemIndicator className="pointer-events-none absolute right-2.5 flex size-4 items-center justify-center text-ink">
                        <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                      </SelectItemIndicator>
                    </SelectItem>
                  ))}
                </SelectGroup>
              );
            }
            return (
              <SelectItem
                key={entry.value}
                value={entry.value}
                disabled={entry.disabled}
                label={entry.label}
                className={optionClass}
              >
                <SelectItemText>{entry.label}</SelectItemText>
                <SelectItemIndicator className="pointer-events-none absolute right-2.5 flex size-4 items-center justify-center text-ink">
                  <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                </SelectItemIndicator>
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
      {error ? (
        <FieldError match className="type-label m-0 font-semibold text-danger" role="alert">
          {error}
        </FieldError>
      ) : null}
    </Field>
  );
}
