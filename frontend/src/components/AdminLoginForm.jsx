import { useRef, useState } from 'react'
import { Alert, Card, SubmitButton, TextField } from './index.js'
import { ApiError, api } from '../lib/api.js'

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
    <Card title="Admin Sign In" subtitle="Restricted area for InfoBrains organizers.">
      <form className="ib-form" onSubmit={handleSubmit} noValidate>
        <div className="ib-live-region" aria-live="polite">
          {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
        </div>

        <TextField
          label="Admin Password"
          name="password"
          type="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            if (errorMsg) setErrorMsg(null)
          }}
          autoComplete="current-password"
          disabled={isSubmitting}
          required
        />

        <SubmitButton loading={isSubmitting} loadingText="Signing in..." fullWidth>
          Sign In
        </SubmitButton>
      </form>
    </Card>
  )
}
