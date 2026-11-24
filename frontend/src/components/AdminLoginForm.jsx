import { useRef, useState } from 'react'
import logoUrl from '../assets/infobrains-logo.svg'
import { ApiError, api } from '../lib/api.js'
import { Alert, Card, SubmitButton, TextField } from './index.js'
import { ArrowRightIcon, EyeIcon, EyeOffIcon, LockIcon } from './Icons.jsx'

function formatWaitDuration(retryAfterRaw) {
  const seconds = Number.parseInt(retryAfterRaw, 10)
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return 'a few minutes'
  }
  if (seconds < 60) {
    return `${seconds} second${seconds === 1 ? '' : 's'}`
  }
  const minutes = Math.ceil(seconds / 60)
  return `${minutes} minute${minutes === 1 ? '' : 's'}`
}

export function AdminLoginForm({ onLoginSuccess, initialNotice = null }) {
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorMsg, setErrorMsg] = useState(initialNotice)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submittingRef = useRef(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (submittingRef.current) return

    if (!password) {
      setErrorMsg('Please enter the admin password.')
      return
    }

    submittingRef.current = true
    setIsSubmitting(true)
    setErrorMsg(null)

    try {
      await api.post('/admin/login', { password })
      setPassword('')
      submittingRef.current = false
      setIsSubmitting(false)
      onLoginSuccess()
    } catch (err) {
      submittingRef.current = false
      setIsSubmitting(false)

      if (err instanceof ApiError && err.status === 429) {
        setErrorMsg(
          `Too many failed attempts. Please wait ${formatWaitDuration(err.retryAfter)} before trying again.`,
        )
      } else if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        setErrorMsg('Invalid credentials.')
      } else {
        setErrorMsg('Unable to sign in right now. Please try again.')
      }
    }
  }

  return (
    <div className="ib-auth-wrap">
      <div className="ib-auth-brand">
        <img src={logoUrl} alt="" width={36} height={36} decoding="async" />
        <span>InfoBrains</span>
      </div>

      <Card surface="dark" className="ib-auth-card">
        <div className="ib-auth-header">
          <div className="ib-auth-lock-badge" aria-hidden="true">
            <LockIcon size={24} />
          </div>
          <h1 className="ib-auth-title">Admin Sign In</h1>
          <p className="ib-auth-subtitle">Private Administrative Portal</p>
        </div>

        <form className="ib-form" onSubmit={handleSubmit} noValidate>
          <TextField
            label="Admin Password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              if (errorMsg) setErrorMsg(null)
            }}
            placeholder="Enter organizer passcode"
            icon={<LockIcon size={17} />}
            endAdornment={
              <button
                type="button"
                className="ib-icon-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                disabled={isSubmitting}
              >
                {showPassword ? <EyeOffIcon size={17} /> : <EyeIcon size={17} />}
              </button>
            }
            autoComplete="current-password"
            disabled={isSubmitting}
            required
          />

          <SubmitButton
            loading={isSubmitting}
            loadingText="Signing in..."
            trailingIcon={<ArrowRightIcon size={17} />}
            fullWidth
          >
            Sign In
          </SubmitButton>

          <div className="ib-live-region" aria-live="polite">
            {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
          </div>

          <p className="ib-auth-note">Authorized Personnel Only</p>
        </form>
      </Card>
    </div>
  )
}
