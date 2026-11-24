export function Alert({ variant = 'info', title, children, className = '' }) {
  const role = variant === 'error' ? 'alert' : 'status'

  return (
    <div role={role} className={`ib-alert ib-alert--${variant} ${className}`.trim()}>
      {title && <p className="ib-alert-title">{title}</p>}
      <div>{children}</div>
    </div>
  )
}
