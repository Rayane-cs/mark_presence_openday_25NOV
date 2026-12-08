import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Label as UiLabel } from '@/components/ui/label.jsx'
import {
  Select as UiSelect,
  SelectContent as UiSelectContent,
  SelectItem as UiSelectItem,
  SelectTrigger as UiSelectTrigger,
  SelectValue as UiSelectValue,
} from '@/components/ui/select.jsx'
import { cn } from '@/lib/utils'
import { AlertCircleIcon, ChevronDownIcon } from './Icons.jsx'

// Wraps shadcn/Radix Select with mobile viewport overflow fallback to a native <select>.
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
  native = false,
  error,
  required = false,
  disabled = false,
  ...rest
}) {
  const autoId = useId()
  const controlId = id || `${name || 'select'}-${autoId}`
  const errorId = error ? `${controlId}-error` : undefined

  const [isOpen, setIsOpen] = useState(false)
  const [overflowFallback, setOverflowFallback] = useState(false)
  const [contentEl, setContentEl] = useState(null)

  const triggerRef = useRef(null)
  const nativeSelectRef = useRef(null)
  const focusNativeRef = useRef(false)
  const sawPointerDownRef = useRef(false)

  const useNative = native || overflowFallback

  useEffect(() => {
    if (overflowFallback && focusNativeRef.current) {
      focusNativeRef.current = false
      const sel = nativeSelectRef.current
      if (sel) {
        sel.focus()
        try {
          if (typeof sel.showPicker === 'function') sel.showPicker()
        } catch {
          // Ignore browsers blocking programmatic showPicker().
        }
      }
    }
  }, [overflowFallback])

  useEffect(() => {
    if (!overflowFallback) return undefined
    const handleResize = () => {
      if (window.innerWidth >= 768) setOverflowFallback(false)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [overflowFallback])

  useLayoutEffect(() => {
    if (!isOpen || useNative || !contentEl) return
    const triggerEl = triggerRef.current
    if (!triggerEl) return

    const triggerRect = triggerEl.getBoundingClientRect()
    const contentRect = contentEl.getBoundingClientRect()
    if (triggerRect.width === 0 && triggerRect.height === 0 && contentRect.height === 0) {
      return
    }

    const neededHeight = Math.max(contentRect.height, contentEl.scrollHeight || 0)
    const spaceBelow = window.innerHeight - triggerRect.bottom - 12
    const spaceAbove = triggerRect.top - 12
    const horizontalOverflow = contentRect.left < 4 || contentRect.right > window.innerWidth - 4

    const isMobile = window.innerWidth < 768
    if (horizontalOverflow || (isMobile && spaceBelow < neededHeight && spaceAbove < neededHeight)) {
      focusNativeRef.current = true
      setIsOpen(false)
      setOverflowFallback(true)
    }
  }, [isOpen, useNative, contentEl])

  function handleRadixValueChange(nextVal) {
    onChange?.({ target: { name, value: nextVal } })
  }

  return (
    <div className="ib-field">
      <UiLabel htmlFor={controlId} className={hideLabel ? 'ib-sr-only' : 'ib-label'}>
        {label}
        {required && (
          <span className="ib-required" aria-hidden="true">
            *
          </span>
        )}
      </UiLabel>

      {useNative ? (
        <div className="ib-input-wrap">
          {icon && (
            <span className="ib-input-icon" aria-hidden="true">
              {icon}
            </span>
          )}
          <select
            ref={nativeSelectRef}
            id={controlId}
            name={name}
            value={value}
            onChange={onChange}
            required={required}
            disabled={disabled}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={errorId}
            className={cn(
              'ib-input ib-select ib-select-native',
              icon && 'ib-input--with-icon',
              error && 'ib-input--error'
            )}
            {...rest}
          >
            {placeholder && <option value="">{placeholder}</option>}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <span className="ib-select-chevron" aria-hidden="true">
            <ChevronDownIcon size={17} />
          </span>
        </div>
      ) : (
        <div className="ib-input-wrap">
          {icon && (
            <span className="ib-input-icon z-10" aria-hidden="true">
              {icon}
            </span>
          )}
          <UiSelect
            value={value ?? ''}
            onValueChange={handleRadixValueChange}
            open={isOpen}
            onOpenChange={(nextOpen) => {
              setIsOpen(nextOpen)
              sawPointerDownRef.current = false
            }}
            disabled={disabled}
            name={name}
            required={required}
          >
            <UiSelectTrigger
              ref={triggerRef}
              id={controlId}
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={errorId}
              onPointerDown={() => {
                sawPointerDownRef.current = true
              }}
              onClick={() => {
                // Support synthetic click events in non-pointer JSDOM tests.
                if (!sawPointerDownRef.current) {
                  setIsOpen((prev) => !prev)
                }
                sawPointerDownRef.current = false
              }}
              className={cn(
                'ib-input ib-select-trigger',
                icon && 'ib-input--with-icon',
                error && 'ib-input--error'
              )}
              {...rest}
            >
              <UiSelectValue placeholder={placeholder} />
            </UiSelectTrigger>
            <UiSelectContent ref={setContentEl} position="popper" sideOffset={8}>
              {options
                .filter((opt) => opt.value !== '')
                .map((opt) => (
                  <UiSelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </UiSelectItem>
                ))}
            </UiSelectContent>
          </UiSelect>
        </div>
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
