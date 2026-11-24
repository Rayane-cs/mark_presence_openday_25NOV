import { Link } from 'react-router-dom'
import { Card, EmptyState } from '../components/index.js'
import { PageShell } from '../components/PageShell.jsx'

export function NotFoundPage() {
  return (
    <PageShell narrow>
      <Card surface="dark">
        <EmptyState
          title="Page not found"
          description="The requested page does not exist."
          action={
            <Link to="/" className="ib-btn ib-btn--primary ib-btn--sm">
              Return to attendance check-in
            </Link>
          }
        />
      </Card>
    </PageShell>
  )
}
