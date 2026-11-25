import { useRef, useState } from 'react'
import heroBrainUrl from '../assets/hero-brain.webp'
import logoUrl from '../assets/logo-icon.webp'
import {
  Alert,
  Card,
  ChoiceGroup,
  SelectField,
  SubmitButton,
  TextField,
} from '../components/index.js'
import {
  ArrowRightIcon,
  CalendarIcon,
  GraduationIcon,
  HashIcon,
  MailIcon,
  MapPinIcon,
  UserIcon,
} from '../components/Icons.jsx'
import { PageShell } from '../components/PageShell.jsx'
import { ApiError, api } from '../lib/api.js'
import { formatAlgiersDateTime } from '../lib/time.js'
import {
  EVENT_INFO,
  SPECIALTY_LABELS,
  SPECIALTY_OPTIONS,
  TRACK_OPTIONS,
  formatLevel,
  getLevelOptionsForTrack,
  validateAttendanceForm,
} from '../lib/validation.js'

const INITIAL_FORM = {
  full_name: '',
  registration_number: '',
  specialty: '',
  track: '',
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

  const liveErrors = validateAttendanceForm(form).errors
  const isValidField = (field) =>
    Boolean(form[field].trim()) && !fieldErrors[field] && !liveErrors[field]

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

  function handleSpecialtyChange(event) {
    const value = event.target.value
    const nextTrack = value === 'INFORMATIQUE' || !value ? '' : 'LMD'
    setForm((prev) => ({
      ...prev,
      specialty: value,
      track: nextTrack,
      level: '',
    }))
    setFieldErrors((prev) => {
      if (!prev.specialty && !prev.track && !prev.level) return prev
      const next = { ...prev }
      delete next.specialty
      delete next.track
      delete next.level
      return next
    })
    if (statusBanner) {
      setStatusBanner(null)
    }
  }

  function handleTrackChange(event) {
    const value = event.target.value
    setForm((prev) => ({
      ...prev,
      track: value,
      level: '',
    }))
    setFieldErrors((prev) => {
      if (!prev.track && !prev.level) return prev
      const next = { ...prev }
      delete next.track
      delete next.level
      return next
    })
    if (statusBanner) {
      setStatusBanner(null)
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
      setIsSubmitting(false)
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

  function handleReset() {
    setSubmitted(null)
    setForm(INITIAL_FORM)
    setFieldErrors({})
    setStatusBanner(null)
  }

  if (submitted) {
    const emailFailed = submitted.email_status === 'failed'
    const emailSent = submitted.email_status === 'sent'

    return (
      <PageShell narrow>
        <section className="ib-success-stage" aria-labelledby="success-heading">
          <div className="ib-success-emblem" aria-hidden="true">
            <div className="ib-success-ring-outer">
              <div className="ib-success-ring-inner">
                <svg
                  width="38"
                  height="38"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </div>
            </div>
          </div>

          <div className="ib-success-brand">
            <img src={logoUrl} alt="InfoBrains Club" width={36} height={36} decoding="async" />
          </div>

          <h1 id="success-heading" className="ib-success-title">
            You&apos;re marked present!
          </h1>

          <p className="ib-success-subtext">Attendance confirmed for {EVENT_INFO.name}.</p>

          <Card
            title="Attendance Summary"
            headingAs="h2"
            badge={EVENT_INFO.date}
            className="ib-summary-card"
          >
            <dl className="ib-summary-list">
              <div className="ib-summary-row">
                <dt>
                  <UserIcon size={15} />
                  <span>Full Name</span>
                </dt>
                <dd>{submitted.full_name}</dd>
              </div>
              <div className="ib-summary-row">
                <dt>
                  <HashIcon size={15} />
                  <span>Registration Number</span>
                </dt>
                <dd className="ib-mono">{submitted.registration_number}</dd>
              </div>
              <div className="ib-summary-row">
                <dt>
                  <GraduationIcon size={15} />
                  <span>Specialty</span>
                </dt>
                <dd>{SPECIALTY_LABELS[submitted.specialty] || submitted.specialty}</dd>
              </div>
              <div className="ib-summary-row">
                <dt>
                  <GraduationIcon size={15} />
                  <span>Program</span>
                </dt>
                <dd>{submitted.track || 'LMD'}</dd>
              </div>
              <div className="ib-summary-row">
                <dt>
                  <GraduationIcon size={15} />
                  <span>Level</span>
                </dt>
                <dd>{formatLevel(submitted.track || 'LMD', submitted.level)}</dd>
              </div>
              <div className="ib-summary-row">
                <dt>
                  <MailIcon size={15} />
                  <span>Email</span>
                </dt>
                <dd>{submitted.email}</dd>
              </div>
              {submitted.created_at && (
                <div className="ib-summary-row">
                  <dt>
                    <CalendarIcon size={15} />
                    <span>Checked In</span>
                  </dt>
                  <dd>{formatAlgiersDateTime(submitted.created_at)}</dd>
                </div>
              )}
            </dl>
          </Card>

          <div className="ib-live-region ib-success-notice" aria-live="polite">
            {emailFailed ? (
              <Alert variant="warning" title="Presence recorded — email delayed">
                Your attendance is registered! However, we could not send the confirmation
                email to <strong>{submitted.email}</strong> right now. Please save or
                screenshot this page for your records.
              </Alert>
            ) : (
              <div className="ib-mail-banner" role="status">
                <MailIcon size={18} />
                <span>
                  {emailSent
                    ? `A confirmation email has been sent to ${submitted.email}.`
                    : `A confirmation email is on its way to ${submitted.email}.`}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="ib-btn ib-btn--primary ib-btn--full"
          >
            Done
          </button>
        </section>
      </PageShell>
    )
  }

  return (
    <PageShell variant="wide">
      <div className="ib-hero-layout">
        <section className="ib-hero-copy" aria-labelledby="hero-heading">
          <p className="ib-hero-eyebrow">
            {EVENT_INFO.name} &middot; {EVENT_INFO.date}
          </p>

          <h1 id="hero-heading" className="ib-hero-title">
            Welcome to the <span className="ib-hero-title--accent">Open Day</span>
          </h1>

          <p className="ib-hero-subtitle">
            Confirm your attendance, explore tech projects, and join our InfoBrains
            academic community.
          </p>

          <dl className="ib-hero-meta">
            <div className="ib-hero-meta-item">
              <CalendarIcon size={15} />
              <dt className="ib-sr-only">Date</dt>
              <dd>{EVENT_INFO.date}</dd>
            </div>
            <div className="ib-hero-meta-item">
              <MapPinIcon size={15} />
              <dt className="ib-sr-only">Location</dt>
              <dd>{EVENT_INFO.location}</dd>
            </div>
          </dl>

          <div className="ib-hero-visual" aria-hidden="true">
            <img
              src={heroBrainUrl}
              alt=""
              width={416}
              height={200}
              loading="lazy"
              decoding="async"
              className="ib-hero-brain-img"
            />
          </div>

          <ul className="ib-hero-highlights">
            <li>Project Demos</li>
            <li>Workshops</li>
            <li>Tech Talks</li>
            <li>Email Confirmation</li>
          </ul>
        </section>

        <Card
          title="Mark Your Presence"
          headingAs="h2"
          subtitle="Verify your participation at today's event"
          badge="OPEN DAY REGISTRATION"
          className="ib-form-card"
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
              icon={<UserIcon size={17} />}
              autoComplete="name"
              maxLength={120}
              valid={isValidField('full_name')}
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
              icon={<HashIcon size={17} />}
              autoCapitalize="characters"
              maxLength={30}
              valid={isValidField('registration_number')}
              error={fieldErrors.registration_number}
              disabled={isSubmitting}
              required
            />

            <SelectField
              label="Specialty"
              name="specialty"
              value={form.specialty}
              onChange={handleSpecialtyChange}
              options={SPECIALTY_OPTIONS}
              placeholder="Choose your specialty"
              icon={<GraduationIcon size={17} />}
              error={fieldErrors.specialty}
              disabled={isSubmitting}
              required
            />

            {form.specialty === 'INFORMATIQUE' && (
              <ChoiceGroup
                legend="Program"
                name="track"
                value={form.track}
                onChange={handleTrackChange}
                options={TRACK_OPTIONS}
                error={fieldErrors.track}
                disabled={isSubmitting}
                required
              />
            )}

            <ChoiceGroup
              legend="Academic Level"
              name="level"
              value={form.level}
              onChange={handleFieldChange('level')}
              options={getLevelOptionsForTrack(form.track)}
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
              icon={<MailIcon size={17} />}
              autoComplete="email"
              maxLength={254}
              valid={isValidField('email')}
              error={fieldErrors.email}
              disabled={isSubmitting}
              required
            />

            <SubmitButton
              loading={isSubmitting}
              loadingText="Marking Presence..."
              trailingIcon={<ArrowRightIcon size={17} />}
              fullWidth
            >
              Mark my presence
            </SubmitButton>

            <p className="ib-form-footnote">
              By marking your presence, you verify attendance. A confirmation email will be
              sent to your address.
            </p>
          </form>
        </Card>
      </div>
    </PageShell>
  )
}
