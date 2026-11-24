export function Card({
  title,
  subtitle,
  badge = null,
  surface = 'light', // 'light' | 'dark'
  as: Tag = 'section',
  headingAs: HeadingTag = 'h1',
  className = '',
  children,
}) {
  return (
    <Tag className={`ib-card ib-card--${surface} ${className}`.trim()}>
      {(title || subtitle || badge) && (
        <header className="ib-card-header">
          <div className="ib-card-header-top">
            <div>
              {title && <HeadingTag className="ib-card-title">{title}</HeadingTag>}
              {subtitle && <p className="ib-card-subtitle">{subtitle}</p>}
            </div>
            {badge && <span className="ib-card-badge">{badge}</span>}
          </div>
        </header>
      )}
      {children}
    </Tag>
  )
}
