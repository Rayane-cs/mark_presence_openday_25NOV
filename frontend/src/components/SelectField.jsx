import { useId } from 'react'

export function SelectField({
  id,
  label,
  name,
  value,
  onChange,
  options = [],
  placeholder = 'Select an option',
  error,
  required = false,
  disabled = false,
  ...rest
}) {
  const autoId = useId()
  const selectId = id || `${name || 'select'}-${autoId}`
  const errorId = error ? `${selectId}-error` : undefined

  return (
    <div className="ib-field">
      <label htmlFor={selectId} className="ib-label">
        {label}
        {required && (
          <span className="ib-required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <select
        id={selectId}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={errorId}
        className={`ib-input ${error ? 'ib-input--error' : ''}`.trim()}
        {...rest}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={errorId} className="ib-error-text" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
