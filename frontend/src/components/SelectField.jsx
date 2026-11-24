import { useId } from 'react'

export function SelectField({
  id,
  label,
  name,
  value,
  onChange,
  options = [],
  placeholder = 'Select an option',
  icon = null,
  hideLabel = false,
  error,
  required = false,
  disabled = false,
  ...rest
}) {
  const autoId = useId()
  const selectId = id || `${name || 'select'}-${autoId}`
  const errorId = error ? `${selectId}-error` : undefined

  const selectClasses = [
    'ib-input',
    'ib-select',
    icon ? 'ib-input--with-icon' : '',
    error ? 'ib-input--error' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="ib-field">
      <label htmlFor={selectId} className={hideLabel ? 'ib-sr-only' : 'ib-label'}>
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
        <select
          id={selectId}
          name={name}
          value={value}
          onChange={onChange}
          required={required}
          disabled={disabled}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={errorId}
          className={selectClasses}
          {...rest}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p id={errorId} className="ib-error-text" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
