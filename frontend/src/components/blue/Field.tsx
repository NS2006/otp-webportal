import { useId } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cx } from './cx';
import type { BlueSelectProps, BlueTextareaProps, BlueTextFieldProps } from './types';

interface FieldShellProps {
  id: string;
  label?: ReactNode;
  required?: boolean;
  helperText?: ReactNode;
  error?: ReactNode;
  fieldSize: 'md' | 'sm';
  variant: 'filled' | 'outline';
  disabled?: boolean;
  multiline?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Kerangka bersama untuk text field, select, dan textarea:
 * label di atas, kontainer input, serta teks bantuan / error di bawah.
 */
function FieldShell({
  id,
  label,
  required,
  helperText,
  error,
  fieldSize,
  variant,
  disabled,
  multiline,
  className,
  children,
}: FieldShellProps) {
  return (
    <div
      className={cx(
        'blue-field',
        `blue-field--${fieldSize}`,
        variant === 'outline' && 'blue-field--outline',
        multiline && 'blue-field--multiline',
        Boolean(error) && 'blue-field--error',
        disabled && 'blue-field--disabled',
        className,
      )}
    >
      {label ? (
        <label className="blue-field__label" htmlFor={id}>
          {label}
          {required ? <span className="blue-field__required">*</span> : null}
        </label>
      ) : null}
      <div className="blue-field__container">{children}</div>
      {error ? (
        <p className="blue-field__error" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p className="blue-field__helper">{helperText}</p>
      ) : null}
    </div>
  );
}

/**
 * BlueTextField
 *
 * Input teks BLUE3 (latar abu, radius 8px) dengan label, ikon depan, dan pesan error.
 */
export function BlueTextField({
  label,
  helperText,
  error,
  fieldSize = 'md',
  variant = 'filled',
  leadingIcon,
  trailing,
  className,
  id,
  ...rest
}: BlueTextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <FieldShell
      id={inputId}
      label={label}
      required={rest.required}
      helperText={helperText}
      error={error}
      fieldSize={fieldSize}
      variant={variant}
      disabled={rest.disabled}
      className={className}
    >
      {leadingIcon ? <span className="blue-field__icon">{leadingIcon}</span> : null}
      <input id={inputId} className="blue-field__input" aria-invalid={Boolean(error) || undefined} {...rest} />
      {trailing ? <span className="blue-field__icon">{trailing}</span> : null}
    </FieldShell>
  );
}

/**
 * BlueSelect
 *
 * Dropdown native dengan tampilan text field BLUE3 dan ikon chevron.
 */
export function BlueSelect({
  label,
  helperText,
  error,
  fieldSize = 'md',
  variant = 'filled',
  leadingIcon,
  className,
  id,
  children,
  ...rest
}: BlueSelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;

  return (
    <FieldShell
      id={selectId}
      label={label}
      required={rest.required}
      helperText={helperText}
      error={error}
      fieldSize={fieldSize}
      variant={variant}
      disabled={rest.disabled}
      className={className}
    >
      {leadingIcon ? <span className="blue-field__icon">{leadingIcon}</span> : null}
      <select id={selectId} className="blue-field__input" aria-invalid={Boolean(error) || undefined} {...rest}>
        {children}
      </select>
      <span className="blue-field__icon" aria-hidden="true">
        <ChevronDown size={18} />
      </span>
    </FieldShell>
  );
}

/**
 * BlueTextarea
 *
 * Input teks multi-baris dengan gaya text field BLUE3.
 */
export function BlueTextarea({
  label,
  helperText,
  error,
  fieldSize = 'md',
  variant = 'filled',
  className,
  id,
  ...rest
}: BlueTextareaProps) {
  const autoId = useId();
  const textareaId = id ?? autoId;

  return (
    <FieldShell
      id={textareaId}
      label={label}
      required={rest.required}
      helperText={helperText}
      error={error}
      fieldSize={fieldSize}
      variant={variant}
      disabled={rest.disabled}
      multiline
      className={className}
    >
      <textarea id={textareaId} className="blue-field__input" aria-invalid={Boolean(error) || undefined} {...rest} />
    </FieldShell>
  );
}
