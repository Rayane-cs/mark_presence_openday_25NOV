import { useRef, useState } from 'react'
import {
  Alert,
  Card,
  ChoiceGroup,
  SelectField,
  SubmitButton,
  TextField,
} from '../components/index.js'
import { PageShell } from '../components/PageShell.jsx'
import { ApiError, api } from '../lib/api.js'
import { formatAlgiersDateTime } from '../lib/time.js'
import {
  EVENT_INFO,
  LEVEL_OPTIONS,
  SPECIALTY_LABELS,
  SPECIALTY_OPTIONS,
  validateAttendanceForm,
} from '../lib/validation.js'

const INITIAL_FORM = {
  full_name: '',
  registration_number: '',
  specialty: '',
  level: '',
  email: '',
}

export function PublicAttendancePage() {
  const [form, setForm] = useState(INITIAL_FORM)
  const [fieldErrors, setFieldErrors] = useState({})
  const [statusBanner, setStatusBanner] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(null)
  const submittingRef = useRef(false)

  function handleFieldChange(field) {
    return (event) => {
      const value = event.target.value
      setForm((prev) => ({ ...prev, [field]: value }))
      if (fieldErrors[field]) {
        setFieldErrors((prev) => {
          const next = { ...prev }
          delete next[field]
          return next
        })
      }
      if (statusBanner) {
        setStatusBanner(null)
      }
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submittingRef.current) return

    const { cleaned, errors } = validateAttendanceForm(form)
    if (errors && Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setStatusBanner({
        variant: 'error',
        title: 'Please check the highlighted fields',
        message: 'Fix the errors below and submit again.',
      })
      return
    }

    submittingRef.current = true
    setIsSubmitting(true)
    setFieldErrors({})
    setStatusBanner(null)

    try {
      const response = await api.post('/attendance', cleaned)
      submittingRef.current = false
      setSubmitted(response)
    } catch (err) {
      submittingRef.current = false
      setIsSubmitting(false)

      if (err instanceof ApiError && err.status === 422) {
        setFieldErrors(err.fields || {})
        setStatusBanner({
          variant: 'error',
          title: 'Validation error',
          message: err.message || 'Please review the highlighted fields.',
        })
      } else if (err instanceof ApiError && err.status === 409) {
        setStatusBanner({
          variant: 'warning',
          title: 'Already Registered',
          message: 'You are already marked present. Nothing was changed.',
        })
      } else if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        setStatusBanner({
          variant: 'error',
          title: 'Unable to submit',
          message: err.message || 'Please review your submission and try again.',
        })
      } else {
        setStatusBanner({
          variant: 'error',
          title: 'Temporary connection issue',
          message:
            'We could not reach the server right now. Your details are still here — please try again.',
        })
      }
    }
  }

  if (submitted) {
    const emailFailed = submitted.email_status === 'failed'
    const emailSent = submitted.email_status === 'sent'

    return (
      <PageShell narrow>
        <Card
          title="Attendance Confirmed"
          subtitle={`${EVENT_INFO.name} · ${EVENT_INFO.date}`}
        >
          <div className="ib-live-region" aria-live="polite">
            {emailFailed ? (
              <Alert variant="warning" title="Presence recorded — email delayed">
                Your attendance is registered! However, we could not send the confirmation
                email to <strong>{submitted.email}</strong> right now. Please save or
                screenshot this page for your records.
              </Alert>
            ) : (
              <Alert variant="success" title="You are marked present">
                {emailSent
                  ? `A confirmation email has been sent to ${submitted.email}.`
                  : `A confirmation email is on its way to ${submitted.email}.`}
              </Alert>
            )}
          </div>

          <dl className="ib-summary-list">
            <div className="ib-summary-row">
              <dt>Event</dt>
              <dd>
                {EVENT_INFO.name} ({EVENT_INFO.date})
              </dd>
            </div>
            <div className="ib-summary-row">
              <dt>Full Name</dt>
              <dd>{submitted.full_name}</dd>
            </div>
            <div className="ib-summary-row">
              <dt>Registration Number</dt>
              <dd className="ib-mono">{submitted.registration_number}</dd>
            </div>
            <div className="ib-summary-row">
              <dt>Specialty</dt>
              <dd>{SPECIALTY_LABELS[submitted.specialty] || submitted.specialty}</dd>
            </div>
            <div className="ib-summary-row">
              <dt>Level</dt>
              <dd>{submitted.level}</dd>
            </div>
            <div className="ib-summary-row">
              <dt>Email</dt>
              <dd>{submitted.email}</dd>
            </div>
            {submitted.created_at && (
              <div className="ib-summary-row">
                <dt>Checked In</dt>
                <dd>{formatAlgiersDateTime(submitted.created_at)}</dd>
              </div>
            )}
          </dl>
        </Card>
      </PageShell>
    )
  }

  return (
    <PageShell narrow>
      <Card
        title="Mark Your Presence"
        subtitle={`${EVENT_INFO.name} · ${EVENT_INFO.date}. Enter your university details once to confirm attendance.`}
      >
        <form className="ib-form" onSubmit={handleSubmit} noValidate>
          <div className="ib-live-region" aria-live="polite">
            {statusBanner && (
              <Alert variant={statusBanner.variant} title={statusBanner.title}>
                {statusBanner.message}
              </Alert>
            )}
          </div>

          <TextField
            label="Full Name"
            name="full_name"
            value={form.full_name}
            onChange={handleFieldChange('full_name')}
            placeholder="e.g. Amine Benali"
            autoComplete="name"
            maxLength={120}
            error={fieldErrors.full_name}
            disabled={isSubmitting}
            required
          />

          <TextField
            label="Registration Number"
            name="registration_number"
            value={form.registration_number}
            onChange={handleFieldChange('registration_number')}
            placeholder="e.g. 2025/INF-001"
            hint="4–30 characters: letters, numbers, / or -"
            autoCapitalize="characters"
            maxLength={30}
            error={fieldErrors.registration_number}
            disabled={isSubmitting}
            required
          />

          <SelectField
            label="Specialty"
            name="specialty"
            value={form.specialty}
            onChange={handleFieldChange('specialty')}
            options={SPECIALTY_OPTIONS}
            placeholder="Choose your specialty"
            error={fieldErrors.specialty}
            disabled={isSubmitting}
            required
          />

          <ChoiceGroup
            legend="Academic Level"
            name="level"
            value={form.level}
            onChange={handleFieldChange('level')}
            options={LEVEL_OPTIONS}
            error={fieldErrors.level}
            disabled={isSubmitting}
            required
          />

          <TextField
            label="Email Address"
            name="email"
            type="email"
            value={form.email}
            onChange={handleFieldChange('email')}
            placeholder="student@example.com"
            autoComplete="email"
            maxLength={254}
            error={fieldErrors.email}
            disabled={isSubmitting}
            required
          />

          <SubmitButton
            loading={isSubmitting}
            loadingText="Marking Presence..."
            fullWidth
          >
            Mark My Presence
          </SubmitButton>
        </form>
      </Card>
    </PageShell>
  )
}
