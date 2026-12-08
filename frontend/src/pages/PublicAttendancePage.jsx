import { useCallback, useEffect, useRef, useState } from 'react'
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
  CheckIcon,
  GraduationIcon,
  HashIcon,
  MailIcon,
  UserIcon,
} from '../components/Icons.jsx'
import { PageShell } from '../components/PageShell.jsx'
import { ApiError, api } from '../lib/api.js'
import {
  LMD_LEVEL_OPTIONS,
  SPECIALTY_OPTIONS,
  TRACK_OPTIONS,
  formatLevel,
  validateOtpForm,
} from '../lib/validation.js'

const EMPTY_FORM = {
  full_name: '',
  registration_number: '',
  email: '',
  event: '',
  speciality: '',
  track: '',
  level: '',
  hp: '',
}
const OTP_LENGTH = 8
const FORM_FIELDS = ['full_name', 'registration_number', 'event', 'speciality', 'email']
const EMAIL_STEP = FORM_FIELDS.indexOf('email') + 1
const SPECIALITY_STEP = FORM_FIELDS.indexOf('speciality') + 1
const OTP_STEP = FORM_FIELDS.length + 1
const SUCCESS_STEP = OTP_STEP + 1
const COPY = {
  en: {
    language: 'العربية',
    heading: 'Open Day registration',
    stepLabel: (step) => `Step ${step} of ${OTP_STEP}`,
    steps: ['Full name', 'Registration number', 'Event', 'Specialty', 'Gmail address', 'Email code'],
    next: 'Next',
    back: 'Back',
    configError: 'Registration details could not be loaded. Try again.',
    reload: 'Reload',
    fullName: 'Full name',
    registrationNumber: 'Registration number',
    email: 'Gmail address',
    event: 'Event',
    closed: 'Registration closed',
    specialty: 'Specialty',
    program: 'Program',
    academicLevel: 'Academic level',
    ingFirstYearOnly: 'ING is currently first year only. The year is set automatically.',
    selectPlaceholder: 'Select an option',
    specialties: {
      INFORMATIQUE: 'Informatique (CS)',
      MATH: 'Math',
      PHYS: 'Physique',
      CHIM: 'Chimie',
    },
    sendCode: 'Send verification code',
    sending: 'Sending code...',
    otpHeading: 'Check your email',
    codeSent: (email) => `A verification code was sent to ${email}.`,
    codeGroup: 'Eight digit verification code',
    digit: (index) => `Verification digit ${index}`,
    resendIn: (seconds) => `Resend code in ${seconds}s`,
    resend: 'Resend code',
    changeEmail: 'Change email',
    successHeading: 'Attendance confirmed',
    successMessage: (event) => `Your attendance has been marked successfully for “${event}”.`,
    successThanks: (name) => `Thank you, ${name}. Your registration details are below.`,
    newRegistration: 'New registration',
    leaveEmpty: 'Leave this field empty',
    connectionError: 'A connection issue occurred. Try again.',
    rateLimited: 'Too many attempts. Try again in a few minutes.',
    alreadyRegistered: 'This email or registration number is already registered for this event.',
    eventClosed: 'Registration for this event is closed.',
    mailUnavailable: 'Email delivery is unavailable. Try again later.',
    invalidCode: 'That code is not valid. Check it and try again.',
    challengeExpired: 'This code has expired. Request a new code.',
    invalidRequest: 'This request could not be verified. Reload and try again.',
    fieldErrors: {
      full_name: 'Enter a name using letters and single spaces.',
      registration_number: 'Enter 6 to 20 ASCII digits.',
      email: 'Enter a valid Gmail address.',
      event: 'Choose an open event.',
      speciality: 'Choose a specialty.',
      track: 'Choose a program.',
      level: 'Choose your academic level.',
    },
  },
  ar: {
    language: 'English',
    heading: 'التسجيل في اليوم المفتوح',
    stepLabel: (step) => `الخطوة ${step} من ${OTP_STEP}`,
    steps: ['الاسم الكامل', 'رقم التسجيل', 'الفعالية', 'التخصص', 'عنوان Gmail', 'رمز البريد'],
    next: 'التالي',
    back: 'السابق',
    configError: 'تعذر تحميل معلومات التسجيل. حاول مرة أخرى.',
    reload: 'إعادة التحميل',
    fullName: 'الاسم الكامل',
    registrationNumber: 'رقم التسجيل',
    email: 'عنوان Gmail',
    event: 'الفعالية',
    closed: 'التسجيل مغلق',
    specialty: 'التخصص',
    program: 'النظام',
    academicLevel: 'المستوى الدراسي',
    ingFirstYearOnly: 'برنامج ING يضم حاليًا السنة الأولى فقط، ويتم اختيارها تلقائيًا.',
    selectPlaceholder: 'اختر التخصص',
    specialties: {
      INFORMATIQUE: 'الإعلام الآلي',
      MATH: 'الرياضيات',
      PHYS: 'الفيزياء',
      CHIM: 'الكيمياء',
    },
    sendCode: 'إرسال رمز التحقق',
    sending: 'جارٍ إرسال الرمز...',
    otpHeading: 'تحقق من بريدك الإلكتروني',
    codeSent: (email) => `أُرسل رمز التحقق إلى ${email}.`,
    codeGroup: 'رمز تحقق من ثمانية أرقام',
    digit: (index) => `رقم التحقق ${index}`,
    resendIn: (seconds) => `إعادة إرسال الرمز بعد ${seconds} ث`,
    resend: 'إعادة إرسال الرمز',
    changeEmail: 'تغيير البريد الإلكتروني',
    successHeading: 'تم تأكيد الحضور',
    successMessage: (event) => `تم تسجيل حضورك بنجاح في فعالية «${event}».`,
    successThanks: (name) => `شكرًا لك، ${name}. إليك تفاصيل تسجيلك.`,
    newRegistration: 'تسجيل جديد',
    leaveEmpty: 'اترك هذا الحقل فارغًا',
    connectionError: 'حدثت مشكلة في الاتصال. حاول مرة أخرى.',
    rateLimited: 'محاولات كثيرة. حاول مرة أخرى بعد بضع دقائق.',
    alreadyRegistered: 'هذا البريد أو رقم التسجيل مسجل مسبقًا في هذه الفعالية.',
    eventClosed: 'التسجيل في هذه الفعالية مغلق.',
    mailUnavailable: 'خدمة البريد غير متاحة. حاول مرة أخرى لاحقًا.',
    invalidCode: 'الرمز غير صحيح. تحقق منه وحاول مرة أخرى.',
    challengeExpired: 'انتهت صلاحية الرمز. اطلب رمزًا جديدًا.',
    invalidRequest: 'تعذر التحقق من الطلب. أعد تحميل الصفحة وحاول مرة أخرى.',
    fieldErrors: {
      full_name: 'أدخل اسمًا بالحروف والمسافات المفردة فقط.',
      registration_number: 'أدخل رقم تسجيل من 6 إلى 20 رقمًا.',
      email: 'أدخل عنوان Gmail صحيحًا.',
      event: 'اختر فعالية مفتوحة للتسجيل.',
      speciality: 'اختر التخصص.',
      track: 'اختر النظام الدراسي.',
      level: 'اختر المستوى الدراسي.',
    },
  },
}

function apiMessage(error, copy) {
  if (!(error instanceof ApiError)) return copy.connectionError
  if (error.status === 429 || error.code === 'rate_limited') {
    return copy.rateLimited
  }
  if (error.code === 'already_registered') return copy.alreadyRegistered
  if (error.code === 'event_closed') return copy.eventClosed
  if (error.code === 'mail_unavailable') return copy.mailUnavailable
  if (error.code === 'invalid_code') return copy.invalidCode
  if (error.code === 'challenge_expired' || error.code === 'invalid_challenge') {
    return copy.challengeExpired
  }
  if (error.code === 'invalid_request') return copy.invalidRequest
  return copy.connectionError
}

function maskEmail(email) {
  const [local = '', domain = ''] = email.split('@')
  return `${local.slice(0, 2)}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`
}

function LanguageToggle({ lang, onChange }) {
  return (
    <button
      type="button"
      className="ib-language-toggle"
      aria-label={lang === 'en' ? 'Switch to Arabic' : 'التبديل إلى الإنجليزية'}
      aria-pressed={lang === 'ar'}
      onClick={onChange}
    >
      {COPY[lang].language}
    </button>
  )
}

export function PublicAttendancePage() {
  const [lang, setLang] = useState('en')
  const copy = COPY[lang]
  const [events, setEvents] = useState([])
  const [formToken, setFormToken] = useState('')
  const [configError, setConfigError] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [fieldErrors, setFieldErrors] = useState({})
  const [step, setStep] = useState(1)
  const [slideDirection, setSlideDirection] = useState('forward')
  const [challengeId, setChallengeId] = useState('')
  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(''))
  const [resendRemaining, setResendRemaining] = useState(0)
  const [statusMessage, setStatusMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(null)
  const digitRefs = useRef([])
  const submittingRef = useRef(false)

  function moveToStep(nextStep) {
    if (nextStep !== step) {
      setSlideDirection(nextStep < step ? 'back' : 'forward')
      setStep(nextStep)
    }
  }

  function handleMagneticPointer(event) {
    if (
      event.pointerType !== 'mouse' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) return

    const bounds = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - bounds.left) / Math.max(bounds.width, 1) - 0.5) * 8
    const y = ((event.clientY - bounds.top) / Math.max(bounds.height, 1) - 0.5) * 8
    event.currentTarget.style.setProperty('--magnetic-x', `${x}px`)
    event.currentTarget.style.setProperty('--magnetic-y', `${y}px`)
  }

  function resetMagneticPointer(event) {
    event.currentTarget.style.setProperty('--magnetic-x', '0px')
    event.currentTarget.style.setProperty('--magnetic-y', '0px')
  }

  function handleEventSpotlight(event) {
    if (
      event.pointerType !== 'mouse' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) return

    const bounds = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - bounds.left) / Math.max(bounds.width, 1)) * 100
    const y = ((event.clientY - bounds.top) / Math.max(bounds.height, 1)) * 100
    event.currentTarget.style.setProperty('--spotlight-x', `${x}%`)
    event.currentTarget.style.setProperty('--spotlight-y', `${y}%`)
  }

  function resetEventSpotlight(event) {
    event.currentTarget.style.removeProperty('--spotlight-x')
    event.currentTarget.style.removeProperty('--spotlight-y')
  }

  const refreshConfig = useCallback(async () => {
    try {
      const config = await api.get('/public/config')
      setEvents(Array.isArray(config?.events) ? config.events : [])
      setFormToken(typeof config?.form_token === 'string' ? config.form_token : '')
      setConfigError(false)
    } catch {
      setConfigError(true)
    }
  }, [])

  useEffect(() => {
    refreshConfig()
    const timer = window.setInterval(refreshConfig, 30_000)
    window.addEventListener('focus', refreshConfig)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshConfig)
    }
  }, [refreshConfig])

  useEffect(() => {
    if (!resendRemaining) return undefined
    const timer = window.setInterval(
      () => setResendRemaining((remaining) => Math.max(0, remaining - 1)),
      1000,
    )
    return () => window.clearInterval(timer)
  }, [resendRemaining > 0])

  function changeField(field) {
    return (event) => {
      const value = event.target.value
      setForm((current) => {
        const next = { ...current, [field]: value }
        if (field === 'speciality') {
          next.track = value === 'INFORMATIQUE' ? '' : 'LMD'
          next.level = ''
        }
        return next
      })
      setFieldErrors((current) => {
        const next = { ...current }
        delete next[field]
        if (field === 'speciality') {
          delete next.track
          delete next.level
        }
        return next
      })
      setStatusMessage('')
    }
  }

  function changeTrack(event) {
    const track = event.target.value
    setForm((current) => ({
      ...current,
      track,
      level: track === 'ING' ? 'Y1' : '',
    }))
    setFieldErrors((current) => {
      const next = { ...current }
      delete next.track
      delete next.level
      return next
    })
    setStatusMessage('')
  }

  function showFirstFieldError(errors) {
    const field =
      FORM_FIELDS.find((name) => errors[name]) ||
      (errors.track || errors.level ? 'speciality' : null)
    if (!field) return
    moveToStep(FORM_FIELDS.indexOf(field) + 1)
    setFieldErrors(
      Object.fromEntries(
        Object.keys(errors)
          .filter((name) => copy.fieldErrors[name])
          .map((name) => [name, copy.fieldErrors[name]]),
      ),
    )
  }

  async function handleRequestCode() {
    if (submittingRef.current) return

    const { cleaned, errors } = validateOtpForm(form, events)
    if (errors && Object.keys(errors).length) {
      showFirstFieldError(errors)
      return
    }
    if (!formToken) {
      setStatusMessage(copy.configError)
      return
    }

    submittingRef.current = true
    setIsSubmitting(true)
    setFieldErrors({})
    setStatusMessage('')
    try {
      const result = await api.post('/otp/request', {
        ...cleaned,
        lang,
        form_token: formToken,
        hp: form.hp,
      })
      setForm((current) => ({ ...current, ...cleaned }))
      setChallengeId(result.challenge_id)
      setOtpDigits(Array(OTP_LENGTH).fill(''))
      setResendRemaining(result.resend_after)
      moveToStep(OTP_STEP)
      setStatusMessage('')
      window.setTimeout(() => digitRefs.current[0]?.focus(), 0)
    } catch (error) {
      if (error instanceof ApiError && error.status === 422 && error.fields) {
        showFirstFieldError(error.fields)
      } else {
        setStatusMessage(apiMessage(error, copy))
      }
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
    }
  }

  function handleStepSubmit(event) {
    event.preventDefault()
    if (step === EMAIL_STEP) {
      handleRequestCode()
      return
    }

    const { errors } = validateOtpForm(form, events)
    const stepFields =
      step === SPECIALITY_STEP
        ? ['speciality', 'track', 'level']
        : [FORM_FIELDS[step - 1]]
    const stepErrors = Object.fromEntries(
      stepFields
        .filter((field) => errors[field])
        .map((field) => [field, copy.fieldErrors[field] || copy.connectionError]),
    )
    if (Object.keys(stepErrors).length) {
      setFieldErrors(stepErrors)
      return
    }

    setFieldErrors({})
    setStatusMessage('')
    moveToStep(step + 1)
  }

  async function verifyCode(code) {
    if (submittingRef.current || !challengeId || code.length !== OTP_LENGTH) return
    submittingRef.current = true
    setIsSubmitting(true)
    setStatusMessage('')
    try {
      const result = await api.post('/otp/verify', {
        challenge_id: challengeId,
        code,
      })
      const selectedEvent = events.find((item) => item.slug === form.event)
      setSubmitted({
        full_name: result.full_name,
        registration_number: form.registration_number,
        email: form.email,
        speciality: form.speciality,
        track: form.track,
        level: form.level,
        event_name: selectedEvent?.name || form.event,
      })
      moveToStep(SUCCESS_STEP)
    } catch (error) {
      setStatusMessage(apiMessage(error, copy))
      if (error instanceof ApiError && error.code === 'challenge_expired') {
        setResendRemaining(0)
      }
      if (error instanceof ApiError && error.code === 'invalid_code') {
        setOtpDigits(Array(OTP_LENGTH).fill(''))
        digitRefs.current[0]?.focus()
      }
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
    }
  }

  function changeDigit(index, value) {
    const digit = value.replace(/[^0-9]/g, '').slice(-1)
    const next = [...otpDigits]
    next[index] = digit
    setOtpDigits(next)
    setStatusMessage('')
    if (digit && index < OTP_LENGTH - 1) digitRefs.current[index + 1]?.focus()
    if (next.every(Boolean)) verifyCode(next.join(''))
  }

  function pasteCode(event) {
    event.preventDefault()
    const pasted = event.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, OTP_LENGTH)
    if (!pasted) return
    const next = Array(OTP_LENGTH).fill('')
    for (let index = 0; index < pasted.length; index += 1) next[index] = pasted[index]
    setOtpDigits(next)
    digitRefs.current[Math.min(pasted.length, OTP_LENGTH) - 1]?.focus()
    if (pasted.length === OTP_LENGTH) verifyCode(pasted)
  }

  async function handleResend() {
    if (!challengeId || resendRemaining || isSubmitting) return
    setStatusMessage('')
    setIsSubmitting(true)
    try {
      const result = await api.post('/otp/resend', { challenge_id: challengeId })
      setResendRemaining(result.resend_after)
      setOtpDigits(Array(OTP_LENGTH).fill(''))
      digitRefs.current[0]?.focus()
    } catch (error) {
      setStatusMessage(apiMessage(error, copy))
    } finally {
      setIsSubmitting(false)
    }
  }

  function changeEmail() {
    moveToStep(EMAIL_STEP)
    setChallengeId('')
    setOtpDigits(Array(OTP_LENGTH).fill(''))
    setResendRemaining(0)
    setStatusMessage('')
  }

  function resetRegistration() {
    setSubmitted(null)
    setForm(EMPTY_FORM)
    setFieldErrors({})
    setChallengeId('')
    setOtpDigits(Array(OTP_LENGTH).fill(''))
    setResendRemaining(0)
    setStatusMessage('')
    moveToStep(1)
  }

  if (step === SUCCESS_STEP && submitted) {
    return (
      <PageShell narrow lang={lang}>
        <section className="ib-success-stage" aria-labelledby="success-heading">
          <div className="ib-public-controls">
            <img src={logoUrl} alt="InfoBrains" width={36} height={36} decoding="async" />
            <LanguageToggle lang={lang} onChange={() => setLang((value) => value === 'en' ? 'ar' : 'en')} />
          </div>
          <Card className="ib-success-card">
            <div className="ib-success-content">
              <div className="ib-success-emblem" aria-hidden="true">
                <CheckIcon size={30} />
              </div>
              <h1 id="success-heading" className="ib-success-title">{copy.successHeading}</h1>
              <p className="ib-success-message">{copy.successMessage(submitted.event_name)}</p>
              <p className="ib-success-thanks">{copy.successThanks(submitted.full_name)}</p>
              <dl className="ib-summary-list ib-success-details">
                <div className="ib-summary-row">
                  <dt>{copy.fullName}</dt>
                  <dd>{submitted.full_name}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>{copy.registrationNumber}</dt>
                  <dd dir="ltr">{submitted.registration_number}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>{copy.email}</dt>
                  <dd dir="ltr">{submitted.email}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>{copy.specialty}</dt>
                  <dd>{copy.specialties[submitted.speciality] || submitted.speciality}</dd>
                </div>
                <div className="ib-summary-row">
                  <dt>{copy.program}</dt>
                  <dd>{submitted.track}</dd>
                </div>
                {submitted.level && (
                  <div className="ib-summary-row">
                    <dt>{copy.academicLevel}</dt>
                    <dd>{formatLevel(submitted.track, submitted.level)}</dd>
                  </div>
                )}
                <div className="ib-summary-row">
                  <dt>{copy.event}</dt>
                  <dd>{submitted.event_name}</dd>
                </div>
              </dl>
              <SubmitButton
                fullWidth
                className="ib-btn--magnetic"
                onPointerMove={handleMagneticPointer}
                onPointerLeave={resetMagneticPointer}
                onClick={resetRegistration}
              >
                {copy.newRegistration}
              </SubmitButton>
            </div>
          </Card>
        </section>
      </PageShell>
    )
  }

  return (
    <PageShell narrow lang={lang}>
      <div className="ib-public-controls">
        <div className="ib-public-brand">
          <img src={logoUrl} alt="" width={36} height={36} decoding="async" />
          <span>InfoBrains</span>
        </div>
        <LanguageToggle lang={lang} onChange={() => setLang((value) => value === 'en' ? 'ar' : 'en')} />
      </div>
      <Card title={copy.heading} headingAs="h1" className="ib-form-card">
        <div className="ib-step-indicator" aria-label={copy.stepLabel(step)}>
          <div className="ib-step-indicator__labels">
            <span>{copy.stepLabel(step)}</span>
            <span aria-current="step">{copy.steps[step - 1]}</span>
          </div>
          <div
            className="ib-step-progress"
            role="progressbar"
            aria-label={copy.stepLabel(step)}
            aria-valuemin={1}
            aria-valuemax={OTP_STEP}
            aria-valuenow={step}
            aria-valuetext={`${copy.steps[step - 1]}, ${copy.stepLabel(step)}`}
          >
            <span
              className="ib-step-progress__fill"
              style={{
                transform: `scaleX(${step / OTP_STEP})`,
                transformOrigin: lang === 'ar' ? 'right' : 'left',
              }}
            />
          </div>
        </div>
        <div className="ib-live-region" aria-live="polite">
          {statusMessage && <Alert variant="error">{statusMessage}</Alert>}
          {configError && (
            <Alert variant="error">
              {copy.configError} <button type="button" onClick={refreshConfig}>{copy.reload}</button>
            </Alert>
          )}
        </div>

        {step <= FORM_FIELDS.length ? (
          <form className="ib-form" onSubmit={handleStepSubmit} noValidate>
            <div className="ib-honeypot" aria-hidden="true">
              <label htmlFor="hp">{copy.leaveEmpty}</label>
              <input
                id="hp"
                name="hp"
                type="text"
                value={form.hp}
                onChange={changeField('hp')}
                autoComplete="off"
                tabIndex={-1}
              />
            </div>
            <div
              key={step}
              className={`ib-step-panel ib-step-panel--${slideDirection}`}
            >
              {step === 1 && (
                <TextField
                  label={copy.fullName}
                  name="full_name"
                  value={form.full_name}
                  onChange={changeField('full_name')}
                  maxLength={50}
                  dir="auto"
                  autoComplete="name"
                  error={fieldErrors.full_name}
                  disabled={isSubmitting}
                  icon={<UserIcon size={17} />}
                  required
                />
              )}
              {step === 2 && (
                <TextField
                  label={copy.registrationNumber}
                  name="registration_number"
                  value={form.registration_number}
                  onChange={changeField('registration_number')}
                  maxLength={20}
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="off"
                  error={fieldErrors.registration_number}
                  disabled={isSubmitting}
                  icon={<HashIcon size={17} />}
                  required
                />
              )}
              {step === 3 && (
                <fieldset className="ib-event-options" disabled={isSubmitting || Boolean(configError)}>
                  <legend>{copy.event}</legend>
                  {events.map((event) => (
                    <label
                      key={event.slug}
                      className={[
                        'ib-event-option',
                        !event.active && 'is-closed',
                        form.event === event.slug && 'is-selected',
                      ].filter(Boolean).join(' ')}
                      onPointerMove={handleEventSpotlight}
                      onPointerLeave={resetEventSpotlight}
                    >
                      <span className="ib-event-option__body">
                        <input
                          type="radio"
                          name="event"
                          value={event.slug}
                          checked={form.event === event.slug}
                          disabled={!event.active}
                          onChange={changeField('event')}
                        />
                        <span>{event.name}</span>
                      </span>
                      {!event.active && <small>{copy.closed}</small>}
                    </label>
                  ))}
                  {fieldErrors.event && <p className="ib-error-text" role="alert">{fieldErrors.event}</p>}
                </fieldset>
              )}
              {step === SPECIALITY_STEP && (
                <SelectField
                  label={copy.specialty}
                  name="speciality"
                  value={form.speciality}
                  onChange={changeField('speciality')}
                  options={SPECIALTY_OPTIONS.map((option) => ({
                    ...option,
                    label: copy.specialties[option.value],
                  }))}
                  placeholder={copy.selectPlaceholder}
                  error={fieldErrors.speciality}
                  disabled={isSubmitting}
                  icon={<GraduationIcon size={17} />}
                  required
                />
              )}
              {step === SPECIALITY_STEP && form.speciality === 'INFORMATIQUE' && (
                <ChoiceGroup
                  legend={copy.program}
                  name="track"
                  value={form.track}
                  onChange={changeTrack}
                  options={TRACK_OPTIONS}
                  error={fieldErrors.track}
                  required
                  disabled={isSubmitting}
                />
              )}
              {step === SPECIALITY_STEP && form.track === 'LMD' && (
                <ChoiceGroup
                  legend={copy.academicLevel}
                  name="level"
                  value={form.level}
                  onChange={changeField('level')}
                  options={LMD_LEVEL_OPTIONS}
                  error={fieldErrors.level}
                  required
                  disabled={isSubmitting}
                />
              )}
              {step === SPECIALITY_STEP && form.track === 'ING' && (
                <p className="ib-hint" role="status">{copy.ingFirstYearOnly}</p>
              )}
              {step === EMAIL_STEP && (
                <TextField
                  label={copy.email}
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={changeField('email')}
                  maxLength={254}
                  dir="ltr"
                  autoComplete="email"
                  error={fieldErrors.email}
                  disabled={isSubmitting}
                  icon={<MailIcon size={17} />}
                  required
                />
              )}
              <div className="ib-form-actions">
                <SubmitButton
                  loading={isSubmitting}
                  loadingText={copy.sending}
                  trailingIcon={<ArrowRightIcon size={17} />}
                  className="ib-btn--magnetic"
                  onPointerMove={handleMagneticPointer}
                  onPointerLeave={resetMagneticPointer}
                  fullWidth
                  disabled={step === EMAIL_STEP && (Boolean(configError) || !formToken)}
                >
                  {step === EMAIL_STEP ? copy.sendCode : copy.next}
                </SubmitButton>
                {step > 1 && (
                  <SubmitButton
                    type="button"
                    variant="secondary"
                    fullWidth
                    disabled={isSubmitting}
                    className="ib-btn--magnetic"
                    onPointerMove={handleMagneticPointer}
                    onPointerLeave={resetMagneticPointer}
                    onClick={() => moveToStep(step - 1)}
                  >
                    {copy.back}
                  </SubmitButton>
                )}
              </div>
            </div>
          </form>
        ) : (
          <section className="ib-otp-step" aria-labelledby="otp-heading">
            <h2 id="otp-heading">{copy.otpHeading}</h2>
            <p>{copy.codeSent(maskEmail(form.email))}</p>
            <div className="ib-otp-inputs" role="group" aria-label={copy.codeGroup}>
              {otpDigits.map((digit, index) => (
                <input
                  key={index}
                  ref={(element) => { digitRefs.current[index] = element }}
                  aria-label={copy.digit(index + 1)}
                  type="text"
                  inputMode="numeric"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  maxLength={1}
                  value={digit}
                  disabled={isSubmitting}
                  dir="ltr"
                  onChange={(event) => changeDigit(index, event.target.value)}
                  onPaste={pasteCode}
                  onKeyDown={(event) => {
                    if (event.key === 'Backspace' && !digit && index > 0) {
                      digitRefs.current[index - 1]?.focus()
                    }
                  }}
                />
              ))}
            </div>
            <div className="ib-otp-actions">
              <button type="button" onClick={handleResend} disabled={Boolean(resendRemaining) || isSubmitting}>
                {resendRemaining ? copy.resendIn(resendRemaining) : copy.resend}
              </button>
              <button type="button" onClick={changeEmail} disabled={isSubmitting}>
                {copy.changeEmail}
              </button>
            </div>
          </section>
        )}
      </Card>
    </PageShell>
  )
}
