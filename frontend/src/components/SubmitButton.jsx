import { Button } from '@/components/ui/button.jsx'
import { cn } from '@/lib/utils'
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
  const uiVariant = variant === 'primary' ? 'default' : variant === 'secondary' ? 'outline' : 'ghost'
  const isSm = className.includes('ib-btn--sm')

  return (
    <Button
      type={type}
      variant={uiVariant}
      size={isSm ? 'sm' : 'default'}
      disabled={isDisabled}
      aria-busy={loading ? 'true' : undefined}
      className={cn(
        'ib-btn',
        `ib-btn--${variant}`,
        fullWidth && 'ib-btn--full w-full',
        className
      )}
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
    </Button>
  )
}
