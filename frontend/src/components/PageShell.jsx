import { Link } from 'react-router-dom'
import logoUrl from '../assets/logo-icon.webp'
import { EVENT_INFO } from '../lib/validation.js'
import { CalendarIcon } from './Icons.jsx'

export function PageShell({
  variant = 'default', // 'default' | 'narrow' | 'wide' | 'auth'
  narrow = false,
  headerSubtitle = null,
  showFooter = true,
  lang = 'en',
  children,
}) {
  const layoutVariant = narrow ? 'narrow' : variant
  const isArabic = lang === 'ar'
  const eventDate = isArabic ? '9 ديسمبر 2026' : EVENT_INFO.date

  return (
    <div className={`ib-page ib-page--${layoutVariant}`} lang={lang} dir={isArabic ? 'rtl' : 'ltr'}>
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
              ) : null}
            </Link>

            <p className="ib-event-meta">
              <CalendarIcon size={15} />
              <span>{EVENT_INFO.name}</span>
              <span aria-hidden="true">&middot;</span>
              <time>{eventDate}</time>
            </p>
          </div>
        </header>
      )}

      <main className={`ib-main ib-main--${layoutVariant}`}>{children}</main>

      {showFooter && (
        <footer className="ib-footer">
          <div className={`ib-footer-inner ${layoutVariant === 'wide' ? 'ib-container--wide' : ''}`.trim()}>
            <span>
              {isArabic ? 'النادي العلمي InfoBrains' : 'InfoBrains Scientific Club'}
              {' · '}
              {EVENT_INFO.name} ({eventDate})
            </span>
          </div>
        </footer>
      )}
    </div>
  )
}
