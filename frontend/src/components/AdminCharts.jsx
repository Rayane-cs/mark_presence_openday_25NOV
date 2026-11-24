import { Card } from './index.js'
import { LEVEL_OPTIONS, SPECIALTY_LABELS, SPECIALTY_OPTIONS } from '../lib/validation.js'

function BarList({ title, rows }) {
  const maxVal = Math.max(1, ...rows.map((r) => r.count))

  return (
    <Card title={title} headingAs="h2" className="ib-chart-card">
      <ul className="ib-bar-list">
        {rows.map((row) => {
          const pct = Math.round((row.count / maxVal) * 100)
          return (
            <li key={row.key} className="ib-bar-row">
              <div className="ib-bar-meta">
                <span>{row.label}</span>
                <span className="ib-mono">{row.count}</span>
              </div>
              <div className="ib-bar-track" aria-hidden="true">
                <div className="ib-bar-fill" style={{ width: `${pct}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export function AdminCharts({ stats }) {
  const bySpecialty = stats?.by_specialty || {}
  const byLevel = stats?.by_level || {}
  const matrix = stats?.matrix || {}

  const specialtyRows = SPECIALTY_OPTIONS.map((opt) => ({
    key: opt.value,
    label: opt.label,
    count: bySpecialty[opt.value] || 0,
  }))

  const levelRows = LEVEL_OPTIONS.map((opt) => ({
    key: opt.value,
    label: opt.label,
    count: byLevel[opt.value] || 0,
  }))

  return (
    <section aria-label="Attendance breakdowns" className="ib-charts-section">
      <div className="ib-charts-grid">
        <BarList title="By Specialty" rows={specialtyRows} />
        <BarList title="By Academic Level" rows={levelRows} />
      </div>

      <Card title="Specialty × Level Breakdown" headingAs="h2" className="ib-chart-card">
        <div className="ib-table-scroll">
          <table className="ib-matrix-table">
            <thead>
              <tr>
                <th scope="col">Specialty</th>
                {LEVEL_OPTIONS.map((lvl) => (
                  <th key={lvl.value} scope="col">
                    {lvl.label}
                  </th>
                ))}
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {SPECIALTY_OPTIONS.map((spec) => (
                <tr key={spec.value}>
                  <th scope="row">{SPECIALTY_LABELS[spec.value]}</th>
                  {LEVEL_OPTIONS.map((lvl) => {
                    const count = matrix?.[spec.value]?.[lvl.value] || 0
                    return (
                      <td key={lvl.value} className={count > 0 ? 'ib-matrix-cell--active' : ''}>
                        {count}
                      </td>
                    )
                  })}
                  <td className="ib-matrix-total">{bySpecialty[spec.value] || 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </section>
  )
}
