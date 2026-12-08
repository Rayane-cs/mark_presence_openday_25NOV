import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button.jsx'
import { formatAlgiersDateTime } from '../lib/time.js'
import { ApiError, api } from '../lib/api.js'
import { Alert, Card, Loader } from './index.js'

export function AdminEventSettings({ onUnauthorized }) {
  const [events, setEvents] = useState([])
  const [audit, setAudit] = useState([])
  const [loading, setLoading] = useState(true)
  const [savingSlug, setSavingSlug] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    setError('')
    try {
      const [eventResponse, auditResponse] = await Promise.all([
        api.get('/admin/events'),
        api.get('/admin/audit'),
      ])
      if (!Array.isArray(eventResponse.items) || !Array.isArray(auditResponse.items)) {
        throw new Error('The server returned invalid event settings.')
      }
      setEvents(eventResponse.items)
      setAudit(auditResponse.items)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized()
        return
      }
      setError(err instanceof ApiError ? err.message : err.message || 'Unable to load event settings.')
    } finally {
      setLoading(false)
    }
  }, [onUnauthorized])

  useEffect(() => {
    refresh()
  }, [refresh])

  async function updateEvent(event) {
    setSavingSlug(event.slug)
    setError('')
    setNotice('')
    try {
      await api.patch(`/admin/events/${event.slug}`, { active: !event.active })
      setNotice('Event registration settings saved.')
      await refresh()
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized()
        return
      }
      setError(err instanceof ApiError ? err.message : err.message || 'Unable to save event settings.')
    } finally {
      setSavingSlug('')
    }
  }

  return (
    <Card title="Event settings and audit" headingAs="h2" surface="dark">
      {error && <Alert variant="error">{error}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}
      {loading ? (
        <Loader inverse label="Loading event settings..." />
      ) : (
        <>
          <section aria-label="Event registration settings" className="ib-admin-event-list">
            {events.map((event) => (
              <div key={event.slug} className="ib-admin-event-setting">
                <span>
                  <strong>{event.name}</strong>
                  <small>{event.active ? 'Registration open' : 'Registration closed'}</small>
                </span>
                <Button
                  type="button"
                  role="switch"
                  aria-label={`Registration active for ${event.name}`}
                  aria-checked={event.active}
                  disabled={Boolean(savingSlug)}
                  variant="outline"
                  size="sm"
                  onClick={() => updateEvent(event)}
                >
                  {event.active ? 'Open' : 'Closed'}
                </Button>
              </div>
            ))}
          </section>
          <section aria-label="Recent admin activity" className="ib-admin-audit">
            <h3>Recent admin activity</h3>
            {audit.length === 0 ? (
              <p className="ib-hint ib-hint--dark">No administrative changes recorded.</p>
            ) : (
              <ul className="ib-log-list">
                {audit.slice(0, 10).map((entry) => (
                  <li key={entry.id} className="ib-log-item">
                    <strong>{entry.action.replaceAll('_', ' ')}</strong>
                    {entry.event && <span> · {entry.event}</span>}
                    {entry.entity_id && <span> · {entry.entity_id}</span>}
                    {entry.detail && <span> · {entry.detail}</span>}
                    <time className="ib-hint ib-admin-audit-time">
                      {formatAlgiersDateTime(entry.created_at, { tzLabel: 'Africa/Algiers' })}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </Card>
  )
}
