import { Link } from 'react-router-dom'
import { EVENT_INFO } from '../lib/validation.js'

export function PageShell({ narrow = false, children }) {
  return (
    <div className="ib-page">
      <header className="ib-header">
        <div className="ib-header-inner">
          <Link to="/" className="ib-brand">
            <span className="ib-brand-mark" aria-hidden="true">
              IB
            </span>
            <span>InfoBrains Open Day</span>
          </Link>
          <p className="ib-event-meta">
            <span>{EVENT_INFO.name}</span>
            <span aria-hidden="true">&middot;</span>
            <time>{EVENT_INFO.date}</time>
          </p>
        </div>
      </header>

      <main className={`ib-main ${narrow ? 'ib-main--narrow' : ''}`.trim()}>
        {children}
      </main>

      <footer className="ib-footer">
        <div className="ib-footer-inner">
          InfoBrains Scientific Club &middot; {EVENT_INFO.name} ({EVENT_INFO.date})
        </div>
      </footer>
    </div>
  )
}
