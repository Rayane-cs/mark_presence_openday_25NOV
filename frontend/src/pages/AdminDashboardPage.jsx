import { Alert, Card } from '../components/index.js'
import { PageShell } from '../components/PageShell.jsx'
import { useNoIndexMeta } from '../hooks/useNoIndexMeta.js'

export function AdminDashboardPage() {
  useNoIndexMeta()

  return (
    <PageShell>
      <Card title="Admin Dashboard" subtitle="Attendance overview and exports.">
        <Alert variant="info">Admin dashboard views will be wired here.</Alert>
      </Card>
    </PageShell>
  )
}
