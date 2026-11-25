import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { AlertCircleIcon, CheckIcon, ChevronDownIcon } from './Icons.jsx'

// ponytail: zero-dependency ARIA listbox with native fallback on mobile overflow; replace with Radix Select only if multi-group/virtualization is needed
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
  const labelId = `${controlId}-label`
  const valueId = `${controlId}-value`
  const listboxId = `${controlId}-listbox`
  const errorId = error ? `${controlId}-error` : undefined

  const menuItems = !required && placeholder ? [{ value: '', label: placeholder }, ...options] : options
  const selectedIndex = menuItems.findIndex((opt) => opt.value === value)
  const selectedOption =
    options.find((opt) => opt.value === value) ||
    (!required && value === '' && placeholder ? { value: '', label: placeholder } : null)
  const displayText = selectedOption ? selectedOption.label : placeholder

  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(() => (selectedIndex >= 0 ? selectedIndex : 0))
  const [placement, setPlacement] = useState('bottom')
  const [overflowFallback, setOverflowFallback] = useState(false)

  const boxRef = useRef(null)
  const triggerRef = useRef(null)
  const panelRef = useRef(null)
  const nativeSelectRef = useRef(null)
  const shouldReturnFocusRef = useRef(false)
  const focusNativeRef = useRef(false)
  const typeaheadRef = useRef({ buffer: '', timer: null })

  const useNative = native || overflowFallback

  const closePanel = useCallback((returnFocus = false) => {
    shouldReturnFocusRef.current = Boolean(returnFocus)
    setIsOpen(false)
  }, [])

  // Clear typeahead timer on unmount.
  useEffect(() => {
    return () => {
      if (typeaheadRef.current.timer) clearTimeout(typeaheadRef.current.timer)
    }
  }, [])

  // Sync focus when opening/closing the custom listbox.
  useEffect(() => {
    if (useNative) return
    if (isOpen) {
      shouldReturnFocusRef.current = false
      panelRef.current?.focus({ preventScroll: true })
    } else if (shouldReturnFocusRef.current) {
      shouldReturnFocusRef.current = false
      triggerRef.current?.focus()
    }
  }, [isOpen, useNative])

  // Focus native select if mobile overflow fallback activated.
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

  // Restore custom listbox if viewport widens past mobile breakpoint.
  useEffect(() => {
    if (!overflowFallback) return undefined
    const handleResize = () => {
      if (window.innerWidth >= 768) setOverflowFallback(false)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [overflowFallback])

  // Close on outside click without stealing focus from the clicked target.
  useEffect(() => {
    if (!isOpen || useNative) return undefined
    const handlePointerDown = (event) => {
      if (boxRef.current && !boxRef.current.contains(event.target)) {
        closePanel(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isOpen, useNative, closePanel])

  // Keep active option visible when navigating long lists.
  useEffect(() => {
    if (!isOpen || useNative) return
    const activeEl = panelRef.current?.querySelector(`[data-index="${activeIndex}"]`)
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' })
    }
  }, [isOpen, activeIndex, useNative])

  // Prevent mobile viewport overflow: flip up or fall back to the native picker.
  useLayoutEffect(() => {
    if (!isOpen || useNative) return
    const triggerEl = triggerRef.current
    const panelEl = panelRef.current
    if (!triggerEl || !panelEl) return

    const triggerRect = triggerEl.getBoundingClientRect()
    const panelRect = panelEl.getBoundingClientRect()
    if (triggerRect.width === 0 && triggerRect.height === 0 && panelRect.height === 0) {
      return
    }

    const neededHeight = Math.max(panelRect.height, panelEl.scrollHeight || 0)
    const spaceBelow = window.innerHeight - triggerRect.bottom - 12
    const spaceAbove = triggerRect.top - 12
    const horizontalOverflow = panelRect.left < 4 || panelRect.right > window.innerWidth - 4

    if (spaceBelow >= neededHeight && !horizontalOverflow) {
      setPlacement('bottom')
      return
    }
    if (spaceAbove >= neededHeight && !horizontalOverflow) {
      setPlacement('top')
      return
    }

    const isMobile = window.innerWidth < 768
    if (isMobile || horizontalOverflow) {
      focusNativeRef.current = true
      shouldReturnFocusRef.current = false
      setIsOpen(false)
      setOverflowFallback(true)
      return
    }

    setPlacement(spaceAbove > spaceBelow ? 'top' : 'bottom')
  }, [isOpen, useNative, menuItems.length])

  function openAt(index) {
    if (disabled || menuItems.length === 0) return
    const bounded = Math.max(0, Math.min(index, menuItems.length - 1))
    setActiveIndex(bounded)
    setIsOpen(true)
  }

  function selectOption(opt) {
    if (disabled) return
    onChange?.({ target: { name, value: opt.value } })
    closePanel(true)
  }

  function handleTypeAhead(char, openIfClosed = false) {
    const state = typeaheadRef.current
    if (state.timer) clearTimeout(state.timer)
    state.buffer = (state.buffer + char).toLowerCase()
    state.timer = setTimeout(() => {
      state.buffer = ''
    }, 500)

    const findMatch = (query, startFrom) => {
      for (let offset = 0; offset < menuItems.length; offset += 1) {
        const idx = (startFrom + offset) % menuItems.length
        if (menuItems[idx].label.toLowerCase().startsWith(query)) return idx
      }
      return -1
    }

    const startIdx = isOpen ? (activeIndex + 1) % Math.max(1, menuItems.length) : 0
    let matchIdx = findMatch(state.buffer, startIdx)
    if (matchIdx === -1 && state.buffer.length > 1) {
      // Fall back to single character cycling when buffer no longer matches.
      state.buffer = char.toLowerCase()
      matchIdx = findMatch(state.buffer, startIdx)
    }

    if (matchIdx !== -1) {
      setActiveIndex(matchIdx)
      if (openIfClosed && !isOpen) setIsOpen(true)
    } else if (openIfClosed && !isOpen) {
      openAt(selectedIndex >= 0 ? selectedIndex : 0)
    }
  }

  function handleKeyDown(event) {
    if (disabled || useNative) return

    if (!isOpen) {
      if (event.key === 'ArrowDown' || event.key === ' ' || event.key === 'Enter') {
        event.preventDefault()
        openAt(selectedIndex >= 0 ? selectedIndex : 0)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        openAt(selectedIndex >= 0 ? selectedIndex : Math.max(0, menuItems.length - 1))
      } else if (event.key === 'Home') {
        event.preventDefault()
        openAt(0)
      } else if (event.key === 'End') {
        event.preventDefault()
        openAt(Math.max(0, menuItems.length - 1))
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault()
        handleTypeAhead(event.key, true)
      }
      return
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActiveIndex((prev) => Math.min(menuItems.length - 1, prev + 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActiveIndex((prev) => Math.max(0, prev - 1))
        break
      case 'Home':
        event.preventDefault()
        setActiveIndex(0)
        break
      case 'End':
        event.preventDefault()
        setActiveIndex(Math.max(0, menuItems.length - 1))
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        if (menuItems[activeIndex]) {
          selectOption(menuItems[activeIndex])
        } else {
          closePanel(true)
        }
        break
      case 'Escape':
        event.preventDefault()
        closePanel(true)
        break
      case 'Tab':
        closePanel(false)
        break
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault()
          handleTypeAhead(event.key, false)
        }
        break
    }
  }

  const controlClasses = [
    'ib-input',
    'ib-select',
    icon ? 'ib-input--with-icon' : '',
    error ? 'ib-input--error' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="ib-field">
      <label id={labelId} htmlFor={controlId} className={hideLabel ? 'ib-sr-only' : 'ib-label'}>
        {label}
        {required && (
          <span className="ib-required" aria-hidden="true">
            *
          </span>
        )}
      </label>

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
            className={`${controlClasses} ib-select-native`}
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
        <div ref={boxRef} className="ib-select-box" onKeyDown={handleKeyDown}>
          <div className="ib-input-wrap">
            {icon && (
              <span className="ib-input-icon" aria-hidden="true">
                {icon}
              </span>
            )}
            <button
              ref={triggerRef}
              id={controlId}
              type="button"
              role="combobox"
              aria-haspopup="listbox"
              aria-expanded={isOpen}
              aria-controls={listboxId}
              aria-labelledby={`${labelId} ${valueId}`}
              aria-required={required ? 'true' : undefined}
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={errorId}
              disabled={disabled}
              onClick={() => (isOpen ? closePanel(true) : openAt(selectedIndex >= 0 ? selectedIndex : 0))}
              className={`${controlClasses} ib-select-trigger ${isOpen ? 'ib-select-trigger--open' : ''}`.trim()}
              {...rest}
            >
              <span
                id={valueId}
                className={`ib-select-value ${!value ? 'ib-select-value--placeholder' : ''}`.trim()}
              >
                {displayText}
              </span>
            </button>
            <span
              className={`ib-select-chevron ${isOpen ? 'ib-select-chevron--open' : ''}`.trim()}
              aria-hidden="true"
            >
              <ChevronDownIcon size={17} />
            </span>
          </div>

          <ul
            ref={panelRef}
            id={listboxId}
            role="listbox"
            tabIndex={-1}
            aria-label="Available options"
            aria-hidden={!isOpen}
            aria-activedescendant={
              isOpen && menuItems[activeIndex] ? `${controlId}-opt-${activeIndex}` : undefined
            }
            className={[
              'ib-select-panel',
              placement === 'top' ? 'ib-select-panel--top' : '',
              isOpen ? 'ib-select-panel--open' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {menuItems.map((opt, idx) => {
              const isSelected = opt.value === value
              const isActive = idx === activeIndex
              return (
                <li
                  key={opt.value || '__empty__'}
                  id={`${controlId}-opt-${idx}`}
                  data-index={idx}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectOption(opt)}
                  className={[
                    'ib-select-option',
                    isSelected ? 'ib-select-option--selected' : '',
                    isActive ? 'ib-select-option--active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <span>{opt.label}</span>
                  {isSelected && <CheckIcon size={16} className="ib-select-option-check" />}
                </li>
              )
            })}
          </ul>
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
