export function Loader({ size = 'md', label = 'Loading...', decorative = false, inverse = false }) {
  const spinner = (
    <span
      className={`ib-loader ib-loader--${size} ${inverse ? 'ib-loader--inverse' : ''}`.trim()}
      aria-hidden={decorative ? 'true' : undefined}
    />
  )

  if (decorative) {
    return spinner
  }

  return (
    <span className="ib-loader-wrap" role="status" aria-live="polite" aria-label={label}>
      {spinner}
      <span className="ib-sr-only">{label}</span>
    </span>
  )
}
