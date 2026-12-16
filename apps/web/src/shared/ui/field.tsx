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
  'flex min-h-10 w-full min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 type-body text-ink shadow-[inset_0_1px_0_0_var(--highlight)] outline-none transition-[border-color,box-shadow,background-color] duration-150 ease-[var(--ease-out)] placeholder:text-muted/70 hover:border-[color-mix(in_srgb,var(--accent)_35%,var(--border-strong))] focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-danger';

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
            'flex min-h-10 w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-left type-body text-ink shadow-[inset_0_1px_0_0_var(--highlight)] outline-none transition-[border-color,background-color,box-shadow] duration-150 ease-[var(--ease-out)] hover:border-[color-mix(in_srgb,var(--accent)_35%,var(--border-strong))] focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-open:border-accent data-open:shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent)_30%,transparent)] data-placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-danger',
            className,
          )}
        >
          <SelectValue className="min-w-0 flex-1 truncate" />
          <ChevronDown size={16} strokeWidth={1.75} className="shrink-0 text-muted" aria-hidden="true" />
        </SelectTrigger>
        <SelectContent
          sideOffset={6}
          align="start"
          className="z-50 max-h-[var(--available-height)] min-w-[var(--anchor-width)] overflow-x-hidden overflow-y-auto overscroll-contain rounded-[var(--radius-md)] border border-line bg-raised p-1.5 text-ink shadow-[var(--shadow-overlay)] outline-none transition-opacity duration-150 ease-[var(--ease-out)] data-starting-style:opacity-0 data-ending-style:opacity-0"
        >
          {entries.map((entry, entryIndex) => {
            const optionClass =
              'relative flex w-full cursor-pointer items-center rounded-[var(--radius-sm)] py-2 pr-8 pl-2.5 type-body outline-none select-none data-highlighted:bg-accent-soft data-highlighted:text-accent data-selected:font-semibold data-disabled:pointer-events-none data-disabled:opacity-55';
            if (isGroup(entry)) {
              return (
                <SelectGroup key={`${entry.label}-${entryIndex}`} className="flex flex-col">
                  <SelectGroupLabel className="px-2.5 pb-1 pt-2 type-eyebrow">{entry.label}</SelectGroupLabel>
                  {entry.options.map((option) => (
                    <SelectItem
                      key={option.value}
                      value={option.value}
                      disabled={option.disabled}
                      label={option.label}
                      className={optionClass}
                    >
                      <SelectItemText>{option.label}</SelectItemText>
                      <SelectItemIndicator className="pointer-events-none absolute right-2.5 flex size-4 items-center justify-center text-accent">
                        <Check size={15} strokeWidth={2} aria-hidden="true" />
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
                <SelectItemIndicator className="pointer-events-none absolute right-2.5 flex size-4 items-center justify-center text-accent">
                  <Check size={15} strokeWidth={2} aria-hidden="true" />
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
