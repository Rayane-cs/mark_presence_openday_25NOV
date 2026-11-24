import { Link } from 'react-router-dom'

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
        </div>
      </header>

      <main className={`ib-main ${narrow ? 'ib-main--narrow' : ''}`.trim()}>
        {children}
      </main>

      <footer className="ib-footer">
        <div className="ib-footer-inner">
          InfoBrains Scientific Club &middot; University Open Day Attendance
        </div>
      </footer>
    </div>
  )
}
