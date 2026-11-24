export function EmptyState({ title, description, action = null }) {
  return (
    <div className="ib-empty">
      <p className="ib-empty-title">{title}</p>
      {description && <p className="ib-empty-desc">{description}</p>}
      {action && <div className="ib-empty-action">{action}</div>}
    </div>
  )
}
