import { useId } from 'react'
import { AlertCircleIcon, CheckIcon } from './Icons.jsx'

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
  valid = false,
  icon = null,
  endAdornment = null,
  hideLabel = false,
  required = false,
  disabled = false,
  ...rest
}) {
  const autoId = useId()
  const inputId = id || `${name || 'field'}-${autoId}`
  const hintId = hint ? `${inputId}-hint` : undefined
  const errorId = error ? `${inputId}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  const showValidCheck = Boolean(valid && !error && !endAdornment)
  const hasEndSlot = Boolean(endAdornment) || showValidCheck

  const inputClasses = [
    'ib-input',
    icon ? 'ib-input--with-icon' : '',
    hasEndSlot ? 'ib-input--with-end' : '',
    error ? 'ib-input--error' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="ib-field">
      <label htmlFor={inputId} className={hideLabel ? 'ib-sr-only' : 'ib-label'}>
        {label}
        {required && (
          <span className="ib-required" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <div className="ib-input-wrap">
        {icon && (
          <span className="ib-input-icon" aria-hidden="true">
            {icon}
          </span>
        )}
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
          className={inputClasses}
          {...rest}
        />
        {endAdornment ? (
          <div className="ib-input-end ib-input-end--interactive">{endAdornment}</div>
        ) : (
          showValidCheck && (
            <span className="ib-input-end ib-input-valid-icon" aria-hidden="true" data-testid={`${name || 'field'}-valid-icon`}>
              <CheckIcon size={17} />
            </span>
          )
        )}
      </div>

      {hint && (
        <p id={hintId} className="ib-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="ib-error-text" role="alert">
          <AlertCircleIcon size={15} className="ib-error-icon" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
