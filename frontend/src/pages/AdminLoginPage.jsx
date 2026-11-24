import { Alert, Card } from '../components/index.js'
import { PageShell } from '../components/PageShell.jsx'
import { useNoIndexMeta } from '../hooks/useNoIndexMeta.js'

export function AdminLoginPage() {
  useNoIndexMeta()

  return (
    <PageShell narrow>
      <Card title="Admin Sign In" subtitle="Restricted area for InfoBrains organizers.">
        <Alert variant="info">Admin login form will be wired here.</Alert>
      </Card>
    </PageShell>
  )
}
