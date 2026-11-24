export function Card({
  title,
  subtitle,
  as: Tag = 'section',
  headingAs: HeadingTag = 'h1',
  className = '',
  children,
}) {
  return (
    <Tag className={`ib-card ${className}`.trim()}>
      {(title || subtitle) && (
        <header className="ib-card-header">
          {title && <HeadingTag className="ib-card-title">{title}</HeadingTag>}
          {subtitle && <p className="ib-card-subtitle">{subtitle}</p>}
        </header>
      )}
      {children}
    </Tag>
  )
}
