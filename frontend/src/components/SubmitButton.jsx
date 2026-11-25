import { Loader } from './Loader.jsx'

export function SubmitButton({
  children,
  loading = false,
  loadingText = 'Submitting...',
  disabled = false,
  type = 'submit',
  variant = 'primary',
  fullWidth = false,
  trailingIcon = null,
  className = '',
  ...rest
}) {
  const isDisabled = disabled || loading

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading ? 'true' : undefined}
      className={`ib-btn ib-btn--${variant} ${fullWidth ? 'ib-btn--full' : ''} ${className}`.trim()}
      {...rest}
    >
      {loading ? (
        <>
          <Loader size="sm" decorative inverse={variant === 'primary'} />
          <span>{loadingText}</span>
        </>
      ) : (
        <>
          <span>{children}</span>
          {trailingIcon}
        </>
      )}
    </button>
  )
}
