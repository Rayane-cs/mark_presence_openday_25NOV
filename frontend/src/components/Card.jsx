export function Card({ title, subtitle, as: Tag = 'section', className = '', children }) {
  return (
    <Tag className={`ib-card ${className}`.trim()}>
      {(title || subtitle) && (
        <header className="ib-card-header">
          {title && <h1 className="ib-card-title">{title}</h1>}
          {subtitle && <p className="ib-card-subtitle">{subtitle}</p>}
        </header>
      )}
      {children}
    </Tag>
  )
}
