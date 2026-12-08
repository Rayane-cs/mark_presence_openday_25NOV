import { useCallback, useEffect, useRef, useState } from 'react'
import logoUrl from '../assets/logo-icon.webp'
import { Alert, Card, SelectField, SubmitButton, TextField } from '../components/index.js'
import { ArrowRightIcon, GraduationIcon, HashIcon, MailIcon, UserIcon } from '../components/Icons.jsx'
import { PageShell } from '../components/PageShell.jsx'
import { ApiError, api } from '../lib/api.js'
import { SPECIALTY_OPTIONS, validateOtpForm } from '../lib/validation.js'

const EMPTY_FORM = {
  full_name: '',
  registration_number: '',
  email: '',
  event: '',
  speciality: '',
  hp: '',
}
const OTP_LENGTH = 8
const COPY = {
  en: {
    language: 'العربية',
    heading: 'Open Day registration',
    stepLabel: (step) => `Step ${step} of 3`,
    stepDetails: '1. Details',
    stepCode: '2. Email code',
    configError: 'Registration details could not be loaded. Try again.',
    reload: 'Reload',
    fullName: 'Full name',
    registrationNumber: 'Registration number',
    email: 'Gmail address',
    event: 'Event',
    closed: 'Registration closed',
    specialty: 'Specialty',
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
    success: 'Attendance confirmed',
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
    },
  },
  ar: {
    language: 'English',
    heading: 'التسجيل في اليوم المفتوح',
    stepLabel: (step) => `الخطوة ${step} من 3`,
    stepDetails: '1. المعلومات',
    stepCode: '2. رمز البريد',
    configError: 'تعذر تحميل معلومات التسجيل. حاول مرة أخرى.',
    reload: 'إعادة التحميل',
    fullName: 'الاسم الكامل',
    registrationNumber: 'رقم التسجيل',
    email: 'عنوان Gmail',
    event: 'الفعالية',
    closed: 'التسجيل مغلق',
    specialty: 'التخصص',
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
    success: 'تم تأكيد التسجيل',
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
  const [challengeId, setChallengeId] = useState('')
  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(''))
  const [resendRemaining, setResendRemaining] = useState(0)
  const [statusMessage, setStatusMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(null)
  const digitRefs = useRef([])
  const submittingRef = useRef(false)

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
      setForm((current) => ({ ...current, [field]: value }))
      setFieldErrors((current) => {
        const next = { ...current }
        delete next[field]
        return next
      })
      setStatusMessage('')
    }
  }

  async function handleRequestCode(event) {
    event.preventDefault()
    if (submittingRef.current) return

    const { cleaned, errors } = validateOtpForm(form, events)
    if (errors && Object.keys(errors).length) {
      setFieldErrors(
        Object.fromEntries(Object.keys(errors).map((field) => [field, copy.fieldErrors[field]])),
      )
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
      setStep(2)
      setStatusMessage('')
      window.setTimeout(() => digitRefs.current[0]?.focus(), 0)
    } catch (error) {
      if (error instanceof ApiError && error.status === 422 && error.fields) {
        setFieldErrors(
          Object.fromEntries(
            Object.entries(error.fields).map(([field]) => [
              field,
              copy.fieldErrors[field] || copy.connectionError,
            ]),
          ),
        )
      } else {
        setStatusMessage(apiMessage(error, copy))
      }
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
    }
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
        event_name: selectedEvent?.name || form.event,
      })
      setStep(3)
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
    setStep(1)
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
    setStep(1)
  }

  if (step === 3 && submitted) {
    return (
      <PageShell narrow lang={lang}>
        <section className="ib-success-stage" aria-labelledby="success-heading">
          <div className="ib-public-controls">
            <img src={logoUrl} alt="InfoBrains" width={36} height={36} decoding="async" />
            <LanguageToggle lang={lang} onChange={() => setLang((value) => value === 'en' ? 'ar' : 'en')} />
          </div>
          <h1 id="success-heading">{copy.success}</h1>
          <p>{submitted.full_name}</p>
          <p>{submitted.event_name}</p>
          <button type="button" className="ib-btn ib-btn--primary ib-btn--full" onClick={resetRegistration}>
            {copy.newRegistration}
          </button>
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
          <span aria-current={step === 1 ? 'step' : undefined}>{copy.stepDetails}</span>
          <span aria-current={step === 2 ? 'step' : undefined}>{copy.stepCode}</span>
        </div>
        <div className="ib-live-region" aria-live="polite">
          {statusMessage && <Alert variant="error">{statusMessage}</Alert>}
          {configError && (
            <Alert variant="error">
              {copy.configError} <button type="button" onClick={refreshConfig}>{copy.reload}</button>
            </Alert>
          )}
        </div>

        {step === 1 ? (
          <form className="ib-form" onSubmit={handleRequestCode} noValidate>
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
            <fieldset className="ib-event-options" disabled={isSubmitting || Boolean(configError)}>
              <legend>{copy.event}</legend>
              {events.map((event) => (
                <label key={event.slug} className={!event.active ? 'ib-event-option is-closed' : 'ib-event-option'}>
                  <input
                    type="radio"
                    name="event"
                    value={event.slug}
                    checked={form.event === event.slug}
                    disabled={!event.active}
                    onChange={changeField('event')}
                  />
                  <span>{event.name}</span>
                  {!event.active && <small>{copy.closed}</small>}
                </label>
              ))}
              {fieldErrors.event && <p className="ib-error-text" role="alert">{fieldErrors.event}</p>}
            </fieldset>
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
            <SubmitButton
              loading={isSubmitting}
              loadingText={copy.sending}
              trailingIcon={<ArrowRightIcon size={17} />}
              fullWidth
              disabled={Boolean(configError) || !formToken}
            >
              {copy.sendCode}
            </SubmitButton>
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
