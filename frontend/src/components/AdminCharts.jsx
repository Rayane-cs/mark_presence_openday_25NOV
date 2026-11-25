import { ChartWrapper } from '@/components/ui/chart.jsx'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table.jsx'
import { LEVEL_OPTIONS, SPECIALTY_LABELS, SPECIALTY_OPTIONS } from '../lib/validation.js'

const SPECIALTY_COLORS = {
  INFORMATIQUE: '#5491d8',
  MATH: '#08b0f8',
  PHYS: '#2e6fc0',
  CHIM: '#58f0ff',
}

function SpecialtyDonutChart({ rows, total }) {
  const size = 180
  const cx = size / 2
  const cy = size / 2
  const radius = 64
  const strokeWidth = 22
  const circumference = 2 * Math.PI * radius
  const safeTotal = total > 0 ? total : 0

  let cumulativeOffset = 0
  const segments =
    safeTotal > 0
      ? rows
          .filter((r) => r.count > 0)
          .map((row) => {
            const fraction = row.count / safeTotal
            const dash = fraction * circumference
            const seg = {
              ...row,
              dash,
              offset: cumulativeOffset,
            }
            cumulativeOffset += dash
            return seg
          })
      : []

  return (
    <ChartWrapper title="Attendance by Specialty">
      <div className="ib-donut-layout">
        <div className="ib-donut-wrap">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label={`Attendance by specialty donut chart totaling ${total} students`}
            className="ib-donut-svg"
          >
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="rgba(148, 163, 184, 0.14)"
              strokeWidth={strokeWidth}
            />
            {segments.map((seg) => (
              <circle
                key={seg.key}
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${seg.dash} ${circumference}`}
                strokeDashoffset={-seg.offset}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
            ))}
          </svg>
          <div className="ib-donut-center" aria-hidden="true">
            <strong className="ib-donut-total ib-mono">{total}</strong>
            <span className="ib-donut-sub">Total Students</span>
          </div>
        </div>

        <ul className="ib-donut-legend">
          {rows.map((row) => {
            const pct = safeTotal > 0 ? Math.round((row.count / safeTotal) * 100) : 0
            return (
              <li key={row.key} className="ib-donut-legend-row">
                <span className="ib-legend-left">
                  <span
                    className="ib-legend-dot"
                    style={{ backgroundColor: row.color }}
                    aria-hidden="true"
                  />
                  <span className="ib-legend-pct ib-mono">{pct}%</span>
                  <span className="ib-legend-label">{row.label}</span>
                </span>
                <span className="ib-legend-count ib-mono">{row.count}</span>
              </li>
            )
          })}
        </ul>
      </div>
    </ChartWrapper>
  )
}

function LevelBarChart({ rows }) {
  const maxVal = Math.max(1, ...rows.map((r) => r.count))

  return (
    <ChartWrapper title="Registrations by Level">
      <div className="ib-vbar-chart" role="list" aria-label="Registrations by academic level">
        {rows.map((row) => {
          const heightPct = row.count > 0 ? Math.max(6, Math.round((row.count / maxVal) * 100)) : 0
          return (
            <div key={row.key} className="ib-vbar-col" role="listitem">
              <span className="ib-vbar-count ib-mono">{row.count}</span>
              <div className="ib-vbar-track" aria-hidden="true">
                <div className="ib-vbar-fill" style={{ height: `${heightPct}%` }} />
              </div>
              <span className="ib-vbar-label">{row.label}</span>
            </div>
          )
        })}
      </div>
    </ChartWrapper>
  )
}

export function AdminCharts({ stats }) {
  const bySpecialty = stats?.by_specialty || {}
  const byLevel = stats?.by_level || {}
  const matrix = stats?.matrix || {}
  const total = stats?.total ?? 0

  const specialtyRows = SPECIALTY_OPTIONS.map((opt) => ({
    key: opt.value,
    label: opt.label,
    color: SPECIALTY_COLORS[opt.value] || '#5491d8',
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
        <SpecialtyDonutChart rows={specialtyRows} total={total} />
        <LevelBarChart rows={levelRows} />
      </div>

      <ChartWrapper title="Specialty × Level Breakdown">
        <div className="ib-table-scroll">
          <Table className="ib-matrix-table">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Specialty</TableHead>
                {LEVEL_OPTIONS.map((lvl) => (
                  <TableHead key={lvl.value} scope="col">
                    {lvl.label}
                  </TableHead>
                ))}
                <TableHead scope="col">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {SPECIALTY_OPTIONS.map((spec) => (
                <TableRow key={spec.value}>
                  <th scope="row">{SPECIALTY_LABELS[spec.value]}</th>
                  {LEVEL_OPTIONS.map((lvl) => {
                    const count = matrix?.[spec.value]?.[lvl.value] || 0
                    return (
                      <TableCell
                        key={lvl.value}
                        className={count > 0 ? 'ib-matrix-cell--active' : ''}
                      >
                        {count}
                      </TableCell>
                    )
                  })}
                  <TableCell className="ib-matrix-total ib-mono">
                    {bySpecialty[spec.value] || 0}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </ChartWrapper>
    </section>
  )
}
