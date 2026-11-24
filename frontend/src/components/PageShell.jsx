import { Link } from 'react-router-dom'
import circuitPatternUrl from '../assets/circuit-pattern.svg'
import logoUrl from '../assets/infobrains-logo.svg'
import { EVENT_INFO } from '../lib/validation.js'
import { CalendarIcon } from './Icons.jsx'

export function PageShell({
  variant = 'default', // 'default' | 'narrow' | 'wide' | 'auth'
  narrow = false,
  headerSubtitle = null,
  showFooter = true,
  children,
}) {
  const layoutVariant = narrow ? 'narrow' : variant

  return (
    <div className={`ib-page ib-page--${layoutVariant}`}>
      <div className="ib-bg-decor" aria-hidden="true">
        <div className="ib-bg-grid" />
        <img
          src={circuitPatternUrl}
          alt=""
          width={800}
          height={500}
          loading="lazy"
          decoding="async"
          className="ib-bg-circuit"
        />
        <div className="ib-bg-glow ib-bg-glow--left" />
        <div className="ib-bg-glow ib-bg-glow--right" />
      </div>

      {layoutVariant !== 'auth' && (
        <header className="ib-header">
          <div className={`ib-header-inner ${layoutVariant === 'wide' ? 'ib-container--wide' : ''}`.trim()}>
            <Link to="/" className="ib-brand">
              <img
                src={logoUrl}
                alt=""
                width={32}
                height={32}
                decoding="async"
                className="ib-brand-logo"
              />
              <span className="ib-brand-name">InfoBrains</span>
              {headerSubtitle ? (
                <span className="ib-brand-divider">{headerSubtitle}</span>
              ) : (
                <span className="ib-brand-tag">OPEN DAY</span>
              )}
            </Link>

            <p className="ib-event-meta">
              <CalendarIcon size={15} />
              <span>{EVENT_INFO.name}</span>
              <span aria-hidden="true">&middot;</span>
              <time>{EVENT_INFO.date}</time>
            </p>
          </div>
        </header>
      )}

      <main className={`ib-main ib-main--${layoutVariant}`}>{children}</main>

      {showFooter && (
        <footer className="ib-footer">
          <div className={`ib-footer-inner ${layoutVariant === 'wide' ? 'ib-container--wide' : ''}`.trim()}>
            <span>
              InfoBrains Scientific Club &middot; {EVENT_INFO.name} ({EVENT_INFO.date})
            </span>
          </div>
        </footer>
      )}
    </div>
  )
}
