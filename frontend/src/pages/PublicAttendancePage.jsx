import { Alert, Card } from '../components/index.js'
import { PageShell } from '../components/PageShell.jsx'

export function PublicAttendancePage() {
  return (
    <PageShell narrow>
      <Card
        title="Mark Your Presence"
        subtitle="Confirm your attendance at the InfoBrains university open day."
      >
        <Alert variant="info">
          Public attendance registration form will be connected in the next step.
        </Alert>
      </Card>
    </PageShell>
  )
}
