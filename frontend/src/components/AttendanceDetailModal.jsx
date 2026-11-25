import { useEffect } from 'react'
import { Alert, Loader } from './index.js'
import { CloseIcon } from './Icons.jsx'
import { formatAlgiersDateTime } from '../lib/time.js'
import { SPECIALTY_LABELS } from '../lib/validation.js'

export function AttendanceDetailModal({
  isOpen,
  loading,
  error,
  detail,
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) return undefined
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const student = detail?.attendance
  const logs = detail?.email_logs || []

  return (
    <div
      className="ib-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="ib-modal ib-card--dark"
        role="dialog"
        aria-modal="true"
        aria-labelledby="attendance-detail-title"
      >
        <div className="ib-modal-header">
          <h2 id="attendance-detail-title" className="ib-modal-title">
            Attendance Details
          </h2>
          <button
            type="button"
            className="ib-btn ib-btn--ghost ib-btn--sm"
            onClick={onClose}
            aria-label="Close details"
          >
            <CloseIcon size={15} />
            <span>Close</span>
          </button>
        </div>

        <div className="ib-modal-body">
          {loading && <Loader inverse label="Loading student details..." />}
          {error && <Alert variant="error">{error}</Alert>}

          {student && !loading && (
            <>
              <dl className="ib-summary-list ib-summary-list--dark">
                <div className="ib-summary-row">
                  <dt>Full Name</dt>
                  <dd>{student.full_name}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>Registration Number</dt>
                  <dd className="ib-mono">{student.registration_number}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>Specialty</dt>
                  <dd>{SPECIALTY_LABELS[student.specialty] || student.specialty}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>Level</dt>
                  <dd>{student.level}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>Email</dt>
                  <dd>{student.email}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>Email Status</dt>
                  <dd>
                    <span className={`ib-status-pill ib-status-pill--${student.email_status}`}>
                      {student.email_status}
                    </span>
                  </dd>
                </div>
                <div className="ib-summary-row">
                  <dt>Checked In</dt>
                  <dd>
                    {formatAlgiersDateTime(student.created_at, {
                      includeSeconds: true,
                      tzLabel: 'Africa/Algiers',
                    })}
                  </dd>
                </div>
                <div className="ib-summary-row">
                  <dt>Email Sent At</dt>
                  <dd>
                    {student.email_sent_at
                      ? formatAlgiersDateTime(student.email_sent_at, {
                          includeSeconds: true,
                          tzLabel: 'Africa/Algiers',
                        })
                      : 'Not sent'}
                  </dd>
                </div>
              </dl>

              <h3 className="ib-section-subtitle">Email Delivery Log</h3>
              {logs.length === 0 ? (
                <p className="ib-hint">No delivery attempts logged yet.</p>
              ) : (
                <ul className="ib-log-list">
                  {logs.map((log) => (
                    <li key={log.id} className="ib-log-item">
                      <div className="ib-log-head">
                        <span>
                          Attempt #{log.attempt_no} &middot;{' '}
                          <span className={`ib-status-pill ib-status-pill--${log.status}`}>
                            {log.status}
                          </span>
                        </span>
                        <span className="ib-hint">
                          {formatAlgiersDateTime(log.created_at, {
                            includeSeconds: true,
                            tzLabel: 'Africa/Algiers',
                          })}
                        </span>
                      </div>
                      {log.provider_message_id && (
                        <p className="ib-hint ib-mono">Message-ID: {log.provider_message_id}</p>
                      )}
                      {log.error_message && (
                        <p className="ib-error-text">{log.error_message}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
