import { useId, type ComponentProps, type ReactNode } from 'react';
import { uiCopy } from '../../content/fa';

type InputProps = ComponentProps<'input'> & {
  label: string;
  hint?: string;
  error?: string | undefined;
  labelAction?: ReactNode;
};

export function Input({
  label,
  hint,
  error,
  labelAction,
  id,
  className = '',
  'aria-describedby': describedBy,
  'aria-invalid': isInvalid,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const description = [describedBy, hintId, errorId].filter(Boolean).join(' ');
  const fieldLabel = (
    <label htmlFor={inputId}>
      {label}
      {props.required && (
        <span aria-hidden="true" className="ui-field-hint">
          {' '}
          ({uiCopy.required})
        </span>
      )}
    </label>
  );

  return (
    <div className="ui-field">
      {labelAction ? (
        <div className="flex items-center justify-between gap-2">
          {fieldLabel}
          {labelAction}
        </div>
      ) : (
        fieldLabel
      )}
      <input
        {...props}
        id={inputId}
        className={`ui-input ${className}`.trim()}
        aria-describedby={description || undefined}
        aria-invalid={error ? true : isInvalid}
      />
      {hint && (
        <span id={hintId} className="ui-field-hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} className="ui-field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
