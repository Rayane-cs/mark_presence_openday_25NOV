import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge.jsx'
import { Button } from '@/components/ui/button.jsx'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table.jsx'
import { AdminCharts } from './AdminCharts.jsx'
import { AdminEventSettings } from './AdminEventSettings.jsx'
import { AttendanceDetailModal } from './AttendanceDetailModal.jsx'
import {
  Alert,
  Card,
  EmptyState,
  Loader,
  SelectField,
  SubmitButton,
  TextField,
} from './index.js'
import {
  AlertTriangleIcon,
  DownloadIcon,
  GraduationIcon,
  HourglassIcon,
  LogOutIcon,
  MailIcon,
  RefreshIcon,
  SearchIcon,
} from './Icons.jsx'
import { ApiError, api, downloadFile } from '../lib/api.js'
import { formatAlgiersDateTime } from '../lib/time.js'
import {
  ALL_LEVEL_OPTIONS,
  SPECIALTY_LABELS,
  SPECIALTY_OPTIONS,
  TRACK_OPTIONS,
  formatLevel,
} from '../lib/validation.js'

const POLL_INTERVAL_MS = 7000
const NEW_HIGHLIGHT_MS = 6000
const SEARCH_DEBOUNCE_MS = 300

const SORT_OPTIONS = [
  { value: 'desc', label: 'Newest first' },
  { value: 'asc', label: 'Oldest first' },
]

function formatPct(part, total) {
  if (!total || total <= 0) return '0%'
  return `${Math.round((part / total) * 100)}%`
}

function statusBadgeVariant(status) {
  if (status === 'sent') return 'success'
  if (status === 'failed') return 'error'
  return 'warning'
}

function registrationBadgeVariant(status) {
  if (!status || status === 'valid') return 'success'
  if (status === 'spam' || status === 'fake') return 'error'
  return 'warning'
}

export function AdminDashboard({ onUnauthorized, onLogout }) {
  const [searchInput, setSearchInput] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [track, setTrack] = useState('')
  const [level, setLevel] = useState('')
  const [sort, setSort] = useState('desc')
  const [page, setPage] = useState(1)
  const pageSize = 25

  const [stats, setStats] = useState(null)
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null)

  const [initialLoading, setInitialLoading] = useState(true)
  const [isFetching, setIsFetching] = useState(false)
  const [errorMsg, setErrorMsg] = useState(null)
  const [actionNotice, setActionNotice] = useState(null)
  const [highlightedIds, setHighlightedIds] = useState(() => new Set())

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState(null)
  const [detailData, setDetailData] = useState(null)
  const [statusError, setStatusError] = useState('')
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)

  const [isExporting, setIsExporting] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const knownIdsRef = useRef(null)
  const lastQueryKeyRef = useRef('')
  const requestSeqRef = useRef(0)
  const highlightTimersRef = useRef([])
  const mountedRef = useRef(true)
  const tableRef = useRef(null)
  const previousRowPositionsRef = useRef(new Map())
  const sortAnimationsRef = useRef(new Map())
  const pendingSortAnimationRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      highlightTimersRef.current.forEach((id) => clearTimeout(id))
      highlightTimersRef.current = []
      sortAnimationsRef.current.forEach((animation) => animation.cancel())
      sortAnimationsRef.current.clear()
    }
  }, [])

  useLayoutEffect(() => {
    const rows = tableRef.current?.querySelectorAll('[data-sort-row-id]') || []
    const previousPositions = previousRowPositionsRef.current
    const currentPositions = new Map()
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    rows.forEach((row) => {
      const id = row.dataset.sortRowId
      const position = row.getBoundingClientRect()
      currentPositions.set(id, position)

      const previousAnimation = sortAnimationsRef.current.get(id)
      if (pendingSortAnimationRef.current) {
        previousAnimation?.cancel()
        sortAnimationsRef.current.delete(id)
      }

      const previousPosition = previousPositions.get(id)
      if (
        pendingSortAnimationRef.current &&
        previousPosition &&
        !prefersReducedMotion &&
        typeof row.animate === 'function'
      ) {
        const x = previousPosition.left - position.left
        const y = previousPosition.top - position.top
        if (x || y) {
          const animation = row.animate(
            [
              { transform: `translate(${x}px, ${y}px)` },
              { transform: 'translate(0, 0)' },
            ],
            { duration: 350, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          )
          sortAnimationsRef.current.set(id, animation)
          animation.onfinish = () => {
            if (sortAnimationsRef.current.get(id) === animation) {
              sortAnimationsRef.current.delete(id)
            }
          }
        }
      }
    })

    previousRowPositionsRef.current = currentPositions
    pendingSortAnimationRef.current = false
  }, [items])

  // Debounce search query and reset to page 1.
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim()
      setDebouncedQ((prev) => {
        if (prev !== trimmed) {
          setPage(1)
        }
        return trimmed
      })
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [searchInput])

  const queryKey = `${debouncedQ}|${specialty}|${track}|${level}|${sort}|${page}|${pageSize}`

  const buildQueryString = useCallback(
    (includePagination) => {
      const params = new URLSearchParams()
      if (debouncedQ) params.set('q', debouncedQ)
      if (specialty) params.set('specialty', specialty)
      if (track) params.set('track', track)
      if (level) params.set('level', level)
      params.set('sort', sort)
      if (includePagination) {
        params.set('page', String(page))
        params.set('page_size', String(pageSize))
      }
      return params.toString()
    },
    [debouncedQ, specialty, track, level, sort, page, pageSize],
  )

  const markNewRows = useCallback((incomingItems, currentKey) => {
    const incomingIds = new Set(incomingItems.map((r) => r.id))
    if (lastQueryKeyRef.current !== currentKey || knownIdsRef.current === null) {
      knownIdsRef.current = incomingIds
      lastQueryKeyRef.current = currentKey
      setHighlightedIds(new Set())
      return
    }

    const newlyArrived = incomingItems
      .map((r) => r.id)
      .filter((id) => !knownIdsRef.current.has(id))

    knownIdsRef.current = incomingIds

    if (newlyArrived.length > 0) {
      setHighlightedIds((prev) => {
        const next = new Set(prev)
        newlyArrived.forEach((id) => next.add(id))
        return next
      })
      const timer = setTimeout(() => {
        if (!mountedRef.current) return
        setHighlightedIds((prev) => {
          const next = new Set(prev)
          newlyArrived.forEach((id) => next.delete(id))
          return next
        })
      }, NEW_HIGHLIGHT_MS)
      highlightTimersRef.current.push(timer)
    }
  }, [])

  const fetchDashboard = useCallback(async () => {
    const seq = ++requestSeqRef.current
    const currentKey = queryKey
    setIsFetching(true)

    try {
      const [statsRes, listRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get(`/admin/attendances?${buildQueryString(true)}`),
      ])
      if (!mountedRef.current || seq !== requestSeqRef.current) return

      const incomingItems = listRes?.items || []
      setStats(statsRes)
      setItems(incomingItems)
      setTotal(listRes?.total ?? 0)
      setLastUpdatedAt(new Date())
      setErrorMsg(null)
      setInitialLoading(false)
      markNewRows(incomingItems, currentKey)
    } catch (err) {
      if (!mountedRef.current || seq !== requestSeqRef.current) return
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized()
        return
      }
      setInitialLoading(false)
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Failed to load dashboard data. Try refreshing.',
      )
    } finally {
      if (mountedRef.current && seq === requestSeqRef.current) {
        setIsFetching(false)
      }
    }
  }, [queryKey, buildQueryString, markNewRows, onUnauthorized])

  const fetchRef = useRef(fetchDashboard)
  fetchRef.current = fetchDashboard

  // Fetch immediately on filter/page change and run 7s polling paused when tab is hidden.
  useEffect(() => {
    let intervalId = null

    const startPolling = () => {
      if (intervalId !== null || document.hidden) return
      intervalId = setInterval(() => {
        if (!document.hidden) {
          fetchRef.current()
        }
      }, POLL_INTERVAL_MS)
    }

    const stopPolling = () => {
      if (intervalId !== null) {
        clearInterval(intervalId)
        intervalId = null
      }
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopPolling()
      } else {
        fetchRef.current()
        startPolling()
      }
    }

    fetchDashboard()
    startPolling()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      stopPolling()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [fetchDashboard])

  async function handleOpenDetail(attendanceId) {
    setDetailOpen(true)
    setDetailLoading(true)
    setDetailError(null)
    setStatusError('')
    setDetailData(null)

    try {
      const data = await api.get(`/admin/attendances/${attendanceId}`)
      if (!mountedRef.current) return
      setDetailData(data)
    } catch (err) {
      if (!mountedRef.current) return
      if (err instanceof ApiError && err.status === 401) {
        setDetailOpen(false)
        onUnauthorized()
        return
      }
      setDetailError(err instanceof ApiError ? err.message : 'Unable to load student details.')
    } finally {
      if (mountedRef.current) setDetailLoading(false)
    }
  }

  async function handleSetAttendanceStatus(attendanceId, status) {
    setIsUpdatingStatus(true)
    setStatusError('')
    try {
      const result = await api.patch(`/admin/attendances/${attendanceId}/status`, { status })
      setDetailData((current) => current
        ? { ...current, attendance: { ...current.attendance, status: result.status } }
        : current)
      setItems((current) => current.map((item) =>
        item.id === attendanceId ? { ...item, status: result.status } : item))
      setActionNotice({ variant: 'success', message: 'Registration flag updated.' })
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized()
        return
      }
      setStatusError(err instanceof ApiError ? err.message : 'Unable to update registration flag.')
    } finally {
      setIsUpdatingStatus(false)
    }
  }

  async function handleExportCsv() {
    setIsExporting(true)
    setActionNotice(null)
    try {
      const blob = await downloadFile(`/admin/export.csv?${buildQueryString(false)}`)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'infobrains-attendances.csv'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized()
        return
      }
      setActionNotice({
        variant: 'error',
        message: err instanceof ApiError ? err.message : 'CSV export failed.',
      })
    } finally {
      if (mountedRef.current) setIsExporting(false)
    }
  }

  async function handleLogout() {
    setIsLoggingOut(true)
    try {
      await api.post('/admin/logout')
    } catch {
      // Clear client state even if session already expired.
    } finally {
      onLogout()
    }
  }

  const totalCount = stats?.total ?? 0
  const emailCounts = stats?.by_email_status || {}
  const sentCount = emailCounts.sent ?? 0
  const pendingCount = (emailCounts.pending || 0) + (emailCounts.sending || 0)
  const failedCount = emailCounts.failed ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="ib-admin-dark ib-admin-stack">
      <div className="ib-admin-topbar">
        <div>
          <h1 className="ib-admin-heading">Admin Dashboard</h1>
          <div className="ib-admin-meta-line">
            <Badge variant="success" className="ib-live-pill">
              <span className="ib-live-dot ib-live-dot--green" aria-hidden="true" />
              <span>LIVE</span>
            </Badge>
            <p className="ib-hint ib-hint--dark">
              {lastUpdatedAt
                ? `Last updated: ${formatAlgiersDateTime(lastUpdatedAt, {
                    includeSeconds: true,
                    tzLabel: 'Africa/Algiers',
                  })}`
                : 'Auto-refresh every 7s (Africa/Algiers)'}
            </p>
          </div>
        </div>

        <div className="ib-admin-actions">
          {isFetching && !initialLoading && (
            <span className="ib-refresh-indicator">
              <Loader size="sm" decorative inverse />
              <span>Updating...</span>
            </span>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={fetchDashboard}
            disabled={isFetching}
          >
            <RefreshIcon size={15} />
            <span>Refresh</span>
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={handleExportCsv}
            disabled={isExporting}
          >
            <DownloadIcon size={15} />
            <span>{isExporting ? 'Exporting...' : 'Export CSV'}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            disabled={isLoggingOut}
          >
            <LogOutIcon size={15} />
            <span>Logout</span>
          </Button>
        </div>
      </div>

      <div className="ib-live-region ib-admin-alerts" aria-live="polite">
        {actionNotice && (
          <Alert variant={actionNotice.variant}>{actionNotice.message}</Alert>
        )}
        {errorMsg && (
          <Alert variant="error" title="Could not refresh attendance data">
            {errorMsg}
          </Alert>
        )}
      </div>

      <section aria-label="Attendance summary" className="ib-stat-grid">
        <div className="ib-stat-card">
          <div className="ib-stat-head">
            <span className="ib-stat-icon ib-stat-icon--primary" aria-hidden="true">
              <GraduationIcon size={17} />
            </span>
            <span className="ib-stat-label">Total Registrations</span>
          </div>
          <strong className="ib-stat-value ib-mono">{totalCount}</strong>
          <Badge variant="info">All checked-in students</Badge>
        </div>

        <div className="ib-stat-card">
          <div className="ib-stat-head">
            <span className="ib-stat-icon ib-stat-icon--success" aria-hidden="true">
              <MailIcon size={17} />
            </span>
            <span className="ib-stat-label">Emails Sent</span>
          </div>
          <strong className="ib-stat-value ib-mono">{sentCount}</strong>
          <Badge variant="success">{formatPct(sentCount, totalCount)} delivery rate</Badge>
        </div>

        <div className="ib-stat-card">
          <div className="ib-stat-head">
            <span className="ib-stat-icon ib-stat-icon--warning" aria-hidden="true">
              <HourglassIcon size={17} />
            </span>
            <span className="ib-stat-label">Pending</span>
          </div>
          <strong className="ib-stat-value ib-mono">{pendingCount}</strong>
          <Badge variant="warning">{formatPct(pendingCount, totalCount)} in queue</Badge>
        </div>

        <div className="ib-stat-card">
          <div className="ib-stat-head">
            <span className="ib-stat-icon ib-stat-icon--error" aria-hidden="true">
              <AlertTriangleIcon size={17} />
            </span>
            <span className="ib-stat-label">Failed</span>
          </div>
          <strong className="ib-stat-value ib-mono">{failedCount}</strong>
          <Badge variant="error">{formatPct(failedCount, totalCount)} failure rate</Badge>
        </div>
      </section>

      {stats && <AdminCharts stats={stats} />}
      <AdminEventSettings onUnauthorized={onUnauthorized} />

      <Card
        title="Live Attendance Records"
        headingAs="h2"
        surface="dark"
        subtitle={`${total} matching registration${total === 1 ? '' : 's'} · Auto-refresh every 7s`}
      >
        <div className="ib-filter-bar">
          <TextField
            label="Search"
            name="q"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Name or registration number..."
            icon={<SearchIcon size={16} />}
          />
          <SelectField
            label="Specialty"
            name="filter_specialty"
            value={specialty}
            onChange={(e) => {
              setSpecialty(e.target.value)
              setPage(1)
            }}
            options={SPECIALTY_OPTIONS}
            placeholder="All specialties"
            native
          />
          <SelectField
            label="Program"
            name="filter_track"
            value={track}
            onChange={(e) => {
              setTrack(e.target.value)
              setPage(1)
            }}
            options={TRACK_OPTIONS}
            placeholder="All programs"
            native
          />
          <SelectField
            label="Level"
            name="filter_level"
            value={level}
            onChange={(e) => {
              setLevel(e.target.value)
              setPage(1)
            }}
            options={ALL_LEVEL_OPTIONS}
            placeholder="All levels"
            native
          />
          <SelectField
            label="Sort"
            name="filter_sort"
            value={sort}
            onChange={(e) => {
              if (e.target.value !== sort) {
                pendingSortAnimationRef.current = true
                setSort(e.target.value)
              }
              setPage(1)
            }}
            options={SORT_OPTIONS}
            placeholder=""
            native
          />
        </div>

        {initialLoading ? (
          <div className="ib-center-loader">
            <Loader size="md" inverse label="Loading attendance records..." />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No attendance records found"
            description={
              debouncedQ || specialty || track || level
                ? 'Try clearing or adjusting your search and filters.'
                : 'Submissions from the open day check-in form will appear here automatically.'
            }
          />
        ) : (
          <div ref={tableRef} className="ib-table-scroll">
            <Table className="ib-data-table">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Student</TableHead>
                  <TableHead scope="col">Registration #</TableHead>
                  <TableHead scope="col">Specialty</TableHead>
                  <TableHead scope="col">Program</TableHead>
                  <TableHead scope="col">Level</TableHead>
                  <TableHead scope="col">Email Status</TableHead>
                  <TableHead scope="col">Registration Flag</TableHead>
                  <TableHead scope="col">Submitted (Africa/Algiers)</TableHead>
                  <TableHead scope="col">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((row) => {
                  const isNew = highlightedIds.has(row.id)
                  return (
                    <TableRow
                      key={row.id}
                      data-sort-row-id={row.id}
                      className={`ib-table-row ${isNew ? 'ib-table-row--new' : ''}`.trim()}
                      onClick={() => handleOpenDetail(row.id)}
                    >
                      <TableCell data-label="Student">
                        <div>
                          <div className="ib-cell-name">
                            <span>{row.full_name}</span>
                            {isNew && <Badge variant="accent">NEW</Badge>}
                          </div>
                          <div className="ib-hint">{row.email}</div>
                        </div>
                      </TableCell>
                      <TableCell data-label="Registration #" className="ib-mono">
                        {row.registration_number}
                      </TableCell>
                      <TableCell data-label="Specialty">
                        {SPECIALTY_LABELS[row.specialty] || row.specialty}
                      </TableCell>
                      <TableCell data-label="Program">{row.track || 'LMD'}</TableCell>
                      <TableCell data-label="Level">{formatLevel(row.track, row.level)}</TableCell>
                      <TableCell data-label="Email Status">
                        <Badge variant={statusBadgeVariant(row.email_status)}>
                          {row.email_status}
                        </Badge>
                      </TableCell>
                      <TableCell data-label="Registration Flag">
                        <Badge variant={registrationBadgeVariant(row.status)}>
                          {row.status || 'valid'}
                        </Badge>
                      </TableCell>
                      <TableCell data-label="Submitted">
                        {formatAlgiersDateTime(row.created_at, { tzLabel: 'Africa/Algiers' })}
                      </TableCell>
                      <TableCell data-label="Action">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenDetail(row.id)
                          }}
                        >
                          Details
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {totalPages > 1 && (
          <nav className="ib-pagination" aria-label="Pagination">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={page <= 1 || isFetching}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="ib-hint">
              Page {page} of {totalPages} ({total} total)
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={page >= totalPages || isFetching}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </nav>
        )}
      </Card>

      <AttendanceDetailModal
        isOpen={detailOpen}
        loading={detailLoading}
        error={detailError}
        detail={detailData}
        statusError={statusError}
        statusUpdating={isUpdatingStatus}
        onSetStatus={handleSetAttendanceStatus}
        onClose={() => setDetailOpen(false)}
      />
    </div>
  )
}
