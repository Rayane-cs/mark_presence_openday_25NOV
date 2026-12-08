import { Badge } from '@/components/ui/badge.jsx'
import { Button } from '@/components/ui/button.jsx'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog.jsx'
import { formatAlgiersDateTime } from '../lib/time.js'
import { SPECIALTY_LABELS, formatLevel } from '../lib/validation.js'
import { Alert, Loader } from './index.js'
import { CloseIcon } from './Icons.jsx'

function statusVariant(status) {
  if (status === 'sent') return 'success'
  if (status === 'failed') return 'error'
  return 'warning'
}

export function AttendanceDetailModal({
  isOpen,
  loading,
  error,
  detail,
  statusError,
  statusUpdating,
  onSetStatus,
  onClose,
}) {
  const student = detail?.attendance
  const logs = detail?.email_logs || []

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="ib-admin-dark ib-modal ib-card--dark">
        <DialogHeader className="ib-modal-header">
          <div>
            <DialogTitle id="attendance-detail-title" className="ib-modal-title">
              Attendance Details
            </DialogTitle>
            <DialogDescription className="sr-only">
              Full attendance submission record and email delivery attempts
            </DialogDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Close details"
          >
            <CloseIcon size={15} />
            <span>Close</span>
          </Button>
        </DialogHeader>

        <div className="ib-modal-body pt-2">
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
                  <dt>Program</dt>
                  <dd>{student.track || 'LMD'}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>Level</dt>
                  <dd>{formatLevel(student.track, student.level)}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>Email</dt>
                  <dd>{student.email}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>Email Status</dt>
                  <dd>
                    <Badge variant={statusVariant(student.email_status)}>
                      {student.email_status}
                    </Badge>
                  </dd>
                </div>
                <div className="ib-summary-row">
                  <dt>Registration flag</dt>
                  <dd>
                    <Badge variant={student.status && student.status !== 'valid' ? 'error' : 'success'}>
                      {student.status || 'valid'}
                    </Badge>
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

              <section className="ib-admin-flag-actions" aria-label="Registration flag">
                <h3 className="ib-section-subtitle">Set registration flag</h3>
                <div>
                  {['valid', 'spam', 'fake'].map((status) => (
                    <Button
                      key={status}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={statusUpdating || (student.status || 'valid') === status}
                      onClick={() => onSetStatus(student.id, status)}
                    >
                      Mark as {status}
                    </Button>
                  ))}
                </div>
                {statusError && <Alert variant="error">{statusError}</Alert>}
              </section>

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
                          <Badge variant={statusVariant(log.status)}>{log.status}</Badge>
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
      </DialogContent>
    </Dialog>
  )
}
