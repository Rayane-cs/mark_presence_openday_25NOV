import { useEffect, useState } from 'react'
import { AdminDashboard } from '../components/AdminDashboard.jsx'
import { AdminLoginForm } from '../components/AdminLoginForm.jsx'
import { Card, Loader } from '../components/index.js'
import { PageShell } from '../components/PageShell.jsx'
import { useNoIndexMeta } from '../hooks/useNoIndexMeta.js'
import { ApiError, api } from '../lib/api.js'

export function AdminPortalPage() {
  useNoIndexMeta()

  const [authState, setAuthState] = useState('checking')
  const [loginNotice, setLoginNotice] = useState(null)

  useEffect(() => {
    let ignore = false

    async function checkSession() {
      try {
        await api.get('/admin/me')
        if (!ignore) {
          setAuthState('authenticated')
          setLoginNotice(null)
        }
      } catch (err) {
        if (!ignore) {
          setAuthState('unauthenticated')
          if (err instanceof ApiError && err.status !== 401) {
            setLoginNotice('Unable to verify your session. Please sign in.')
          }
        }
      }
    }

    checkSession()
    return () => {
      ignore = true
    }
  }, [])

  if (authState === 'checking') {
    return (
      <PageShell variant="auth">
        <div className="ib-auth-wrap">
          <Card surface="dark" title="Admin Portal" subtitle="Verifying session...">
            <div className="ib-center-loader">
              <Loader size="md" label="Checking session..." />
            </div>
          </Card>
        </div>
      </PageShell>
    )
  }

  if (authState === 'unauthenticated') {
    return (
      <PageShell variant="auth">
        <AdminLoginForm
          initialNotice={loginNotice}
          onLoginSuccess={() => {
            setLoginNotice(null)
            setAuthState('authenticated')
          }}
        />
      </PageShell>
    )
  }

  return (
    <PageShell variant="wide" headerSubtitle="Organizer Command Center">
      <AdminDashboard
        onUnauthorized={() => {
          setLoginNotice('Your session expired. Please sign in again.')
          setAuthState('unauthenticated')
        }}
        onLogout={() => {
          setLoginNotice(null)
          setAuthState('unauthenticated')
        }}
      />
    </PageShell>
  )
}
