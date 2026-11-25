import { useId } from 'react'
import { toggleVariants } from '@/components/ui/toggle.jsx'
import { cn } from '@/lib/utils'
import { AlertCircleIcon, CheckIcon } from './Icons.jsx'

export function ChoiceGroup({
  legend,
  name,
  value,
  onChange,
  options = [],
  error,
  required = false,
  disabled = false,
}) {
  const autoId = useId()
  const errorId = error ? `${name || 'choice'}-${autoId}-error` : undefined

  return (
    <fieldset className="ib-fieldset" aria-describedby={errorId}>
      <legend className="ib-label">
        {legend}
        {required && (
          <span className="ib-required" aria-hidden="true">
            *
          </span>
        )}
      </legend>
      <div
        className="ib-choice-group"
        style={{ '--ib-choice-cols': Math.max(1, options.length) }}
      >
        {options.map((opt) => {
          const optId = `${name || 'choice'}-${autoId}-${opt.value}`
          const isChecked = value === opt.value
          return (
            <label key={opt.value} htmlFor={optId} className="ib-choice-item">
              <input
                id={optId}
                type="radio"
                name={name}
                value={opt.value}
                checked={isChecked}
                onChange={onChange}
                required={required}
                disabled={disabled}
                className="ib-choice-input"
              />
              <span
                className={cn(
                  toggleVariants({ variant: 'outline' }),
                  'ib-choice-pill h-auto min-h-11 w-full rounded-[12px] px-1 py-1.5 font-semibold'
                )}
              >
                {isChecked && <CheckIcon size={14} className="ib-choice-check" />}
                <span>{opt.label}</span>
              </span>
            </label>
          )
        })}
      </div>
      {error && (
        <p id={errorId} className="ib-error-text" role="alert">
          <AlertCircleIcon size={15} className="ib-error-icon" />
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  )
}
