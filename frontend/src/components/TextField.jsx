import { useId } from 'react'

export function TextField({
  id,
  label,
  name,
  type = 'text',
  value,
  onChange,
  placeholder,
  hint,
  error,
  required = false,
  disabled = false,
  ...rest
}) {
  const autoId = useId()
  const inputId = id || `${name || 'field'}-${autoId}`
  const hintId = hint ? `${inputId}-hint` : undefined
  const errorId = error ? `${inputId}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className="ib-field">
      <label htmlFor={inputId} className="ib-label">
        {label}
        {required && (
          <span className="ib-required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        id={inputId}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`ib-input ${error ? 'ib-input--error' : ''}`.trim()}
        {...rest}
      />
      {hint && (
        <p id={hintId} className="ib-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="ib-error-text" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
