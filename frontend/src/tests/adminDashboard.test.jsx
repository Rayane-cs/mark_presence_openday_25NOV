import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App.jsx'

function jsonResponse(data, { ok = true, status = 200, headers = {} } = {}) {
  const map = new Map([['content-type', 'application/json'], ...Object.entries(headers)])
  return Promise.resolve({
    ok,
    status,
    headers: { get: (k) => map.get(k.toLowerCase()) || null },
    json: async () => data,
  })
}

const SAMPLE_STATS = {
  total: 3,
  by_specialty: { INFORMATIQUE: 2, MATH: 1, PHYS: 0, CHIM: 0 },
  by_track: { LMD: 2, ING: 1 },
  by_level: { L1: 0, L2: 0, L3: 1, M1: 1, M2: 0, Y1: 0, Y2: 1, Y3: 0 },
  matrix: {
    INFORMATIQUE: { L1: 0, L2: 0, L3: 1, M1: 0, M2: 0, Y1: 0, Y2: 1, Y3: 0 },
    MATH: { L1: 0, L2: 0, L3: 0, M1: 1, M2: 0, Y1: 0, Y2: 0, Y3: 0 },
    PHYS: { L1: 0, L2: 0, L3: 0, M1: 0, M2: 0, Y1: 0, Y2: 0, Y3: 0 },
    CHIM: { L1: 0, L2: 0, L3: 0, M1: 0, M2: 0, Y1: 0, Y2: 0, Y3: 0 },
  },
  by_specialty_track_level: {
    INFORMATIQUE: {
      LMD: { L1: 0, L2: 0, L3: 1, M1: 0, M2: 0 },
      ING: { Y1: 0, Y2: 1, Y3: 0 },
    },
    MATH: { LMD: { L1: 0, L2: 0, L3: 0, M1: 1, M2: 0 } },
    PHYS: { LMD: { L1: 0, L2: 0, L3: 0, M1: 0, M2: 0 } },
    CHIM: { LMD: { L1: 0, L2: 0, L3: 0, M1: 0, M2: 0 } },
  },
  by_email_status: { pending: 0, sending: 0, sent: 2, failed: 1 },
}

const ROW_1 = {
  id: 1,
  full_name: 'Amine Benali',
  registration_number: '2025/INF-001',
  specialty: 'INFORMATIQUE',
  track: 'LMD',
  level: 'L3',
  email: 'amine@example.com',
  email_status: 'sent',
  email_sent_at: '2026-11-25T09:00:05Z',
  created_at: '2026-11-25T09:00:00Z',
}

const ROW_2 = {
  id: 2,
  full_name: 'Sara Khelifi',
  registration_number: '2025/MATH-002',
  specialty: 'MATH',
  track: 'LMD',
  level: 'M1',
  email: 'sara@example.com',
  email_status: 'failed',
  email_sent_at: null,
  created_at: '2026-11-25T09:05:00Z',
}

const ROW_3_ING = {
  id: 3,
  full_name: 'Yasmine Haddad',
  registration_number: '2025/ING-003',
  specialty: 'INFORMATIQUE',
  track: 'ING',
  level: 'Y2',
  email: 'yasmine@example.com',
  email_status: 'sent',
  email_sent_at: '2026-11-25T09:10:05Z',
  created_at: '2026-11-25T09:10:00Z',
}

function setDocumentHidden(hidden) {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
}

afterEach(() => {
  vi.useRealTimers()
  setDocumentHidden(false)
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.head.querySelectorAll('meta[name="robots"]').forEach((el) => el.remove())
})

function renderAdmin() {
  return render(
    <MemoryRouter initialEntries={['/private-rk25']}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

function decodeRequestBody(body) {
  const bytes = Uint8Array.from(body.match(/.{2}/g) || [], (byte) =>
    Number.parseInt(byte, 16),
  )
  return JSON.parse(new TextDecoder().decode(bytes))
}

describe('Admin login, rate-limit, and logout', () => {
  it('checks /admin/me, displays 429 wait message and generic 401 error, then logs in and out', async () => {
    const fetchMock = vi.fn((url, opts = {}) => {
      const path = String(url)
      if (path.endsWith('/admin/me')) {
        return jsonResponse({ code: 'unauthorized' }, { ok: false, status: 401 })
      }
      if (path.endsWith('/admin/login') && opts.method === 'POST') {
        const body = decodeRequestBody(opts.body)
        if (body.password === 'locked') {
          return jsonResponse(
            { error: 'Too many failed login attempts.' },
            { ok: false, status: 429, headers: { 'retry-after': '900' } },
          )
        }
        if (body.password === 'wrong') {
          return jsonResponse({ error: 'Invalid credentials.' }, { ok: false, status: 401 })
        }
        return jsonResponse({ authenticated: true })
      }
      if (path.endsWith('/admin/logout')) {
        return jsonResponse({ authenticated: false })
      }
      if (path.endsWith('/admin/stats')) {
        return jsonResponse(SAMPLE_STATS)
      }
      if (path.endsWith('/admin/events')) {
        return jsonResponse({ items: [{ slug: 'game_jam', name: 'Game Jam', active: true }] })
      }
      if (path.endsWith('/admin/audit')) {
        return jsonResponse({ items: [] })
      }
      return jsonResponse({ items: [ROW_1], total: 1 })
    })
    vi.stubGlobal('fetch', fetchMock)

    renderAdmin()
    expect(await screen.findByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument()

    // Generic error on wrong password
    fireEvent.change(screen.getByLabelText(/Admin Password/i), { target: { value: 'wrong' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))
    expect(await screen.findByText('Invalid credentials.')).toBeInTheDocument()

    // 429 shows clear wait duration from Retry-After
    fireEvent.change(screen.getByLabelText(/Admin Password/i), { target: { value: 'locked' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))
    expect(await screen.findByText(/wait 15 minutes/i)).toBeInTheDocument()

    // Correct login transitions to dashboard; Logout returns to login
    fireEvent.change(screen.getByLabelText(/Admin Password/i), { target: { value: 'good-pw' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))
    expect(await screen.findByRole('heading', { name: 'Admin Dashboard' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))
    expect(await screen.findByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument()
  })
})

describe('Admin polling, hidden tab pause, and 401 redirect', () => {
  it('polls every 7s, highlights new rows, pauses when hidden, and redirects on 401', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let listCallCount = 0

    const fetchMock = vi.fn((url) => {
      const path = String(url)
      if (path.endsWith('/admin/me')) {
        return jsonResponse({ authenticated: true })
      }
      if (path.endsWith('/admin/stats')) {
        return jsonResponse(SAMPLE_STATS)
      }
      if (path.endsWith('/admin/events')) {
        return jsonResponse({ items: [{ slug: 'game_jam', name: 'Game Jam', active: true }] })
      }
      if (path.endsWith('/admin/audit')) {
        return jsonResponse({ items: [] })
      }
      if (path.includes('/admin/attendances')) {
        listCallCount += 1
        if (listCallCount === 1) {
          return jsonResponse({ items: [ROW_1], total: 1 })
        }
        if (listCallCount === 2 || listCallCount === 3) {
          return jsonResponse({ items: [ROW_2, ROW_1], total: 2 })
        }
        return jsonResponse({ code: 'unauthorized' }, { ok: false, status: 401 })
      }
      return jsonResponse({})
    })
    vi.stubGlobal('fetch', fetchMock)

    renderAdmin()
    await waitFor(() => {
      expect(screen.getByText('Amine Benali')).toBeInTheDocument()
    })
    expect(screen.queryByText('NEW')).not.toBeInTheDocument()

    // First 7s poll delivers ROW_2 and shows NEW badge without page reload.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(7000)
    })
    expect(screen.getByText('Sara Khelifi')).toBeInTheDocument()
    expect(screen.getByText('NEW')).toBeInTheDocument()
    expect(listCallCount).toBe(2)

    // Hide tab -> advancing 21s must NOT poll.
    setDocumentHidden(true)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(21000)
    })
    expect(listCallCount).toBe(2)

    // Unhide tab -> immediate refresh runs (call 3).
    setDocumentHidden(false)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(listCallCount).toBe(3)

    // Next 7s poll receives 401 -> immediately returns to Admin Sign In.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(7000)
    })
    expect(screen.getByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument()
  })
})

describe('Admin filters, empty/error states, details modal and export', () => {
  it('updates query params on search/filter changes and renders details modal, empty and error states', async () => {
    const requestedUrls = []
    let mode = 'normal'

    const fetchMock = vi.fn((url, opts = {}) => {
      const sUrl = String(url)
      requestedUrls.push(sUrl)

      if (sUrl.endsWith('/admin/me')) {
        return jsonResponse({ authenticated: true })
      }
      if (sUrl.endsWith('/admin/events')) {
        return jsonResponse({ items: [{ slug: 'game_jam', name: 'Game Jam', active: true }] })
      }
      if (sUrl.endsWith('/admin/audit')) {
        return jsonResponse({ items: [] })
      }
      if (mode === 'error' && sUrl.includes('/admin/attendances')) {
        return jsonResponse({ error: 'Database unavailable.' }, { ok: false, status: 500 })
      }
      if (sUrl.endsWith('/admin/stats')) {
        return jsonResponse(SAMPLE_STATS)
      }
      if (sUrl.endsWith('/admin/attendances/3')) {
        return jsonResponse({
          attendance: ROW_3_ING,
          email_logs: [],
        })
      }
      if (sUrl.endsWith('/admin/attendances/1')) {
        return jsonResponse({
          attendance: ROW_1,
          email_logs: [
            {
              id: 10,
              attempt_no: 1,
              status: 'sent',
              provider_message_id: '<msg-1@gmail.com>',
              error_message: null,
              created_at: '2026-11-25T09:00:05Z',
            },
          ],
        })
      }
      if (sUrl.includes('/admin/export.csv')) {
        if (mode === 'export401') {
          return jsonResponse({ code: 'unauthorized' }, { ok: false, status: 401 })
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'text/csv; charset=utf-8' },
          blob: async () => new Blob(['id,full_name\n1,Amine\n'], { type: 'text/csv' }),
        })
      }
      if (mode === 'empty' && sUrl.includes('/admin/attendances')) {
        return jsonResponse({ items: [], total: 0 })
      }
      return jsonResponse({ items: [ROW_1, ROW_2, ROW_3_ING], total: 3 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const createObjectURL = vi.fn(() => 'blob:mock-csv')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL })

    renderAdmin()
    await waitFor(() => {
      expect(screen.getByText('Amine Benali')).toBeInTheDocument()
    })

    // ING charts, Program column, and formatted ING level labels render cleanly
    expect(screen.getAllByText('Informatique (LMD)').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Informatique (ING)').length).toBeGreaterThan(0)
    expect(screen.getAllByText('2nd year').length).toBeGreaterThan(0)

    // Times render in Africa/Algiers (09:00 UTC -> 10:00 Africa/Algiers)
    expect(screen.getAllByText(/10:00 \(Africa\/Algiers\)/).length).toBeGreaterThan(0)

    // Row click opens details modal for ING student with formatted level
    fireEvent.click(screen.getByText('Yasmine Haddad'))
    const ingDialog = await screen.findByRole('dialog')
    expect(ingDialog).toHaveTextContent('ING')
    expect(ingDialog).toHaveTextContent('2nd year')
    fireEvent.click(screen.getByRole('button', { name: /Close details/i }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Filter by specialty, program track, level, sort, and debounced search
    fireEvent.change(screen.getByLabelText(/^Specialty$/i), { target: { value: 'MATH' } })
    fireEvent.change(screen.getByLabelText(/^Program$/i), { target: { value: 'LMD' } })
    fireEvent.change(screen.getByLabelText(/^Level$/i), { target: { value: 'M1' } })
    fireEvent.change(screen.getByLabelText(/^Sort$/i), { target: { value: 'asc' } })
    fireEvent.change(screen.getByLabelText(/^Search$/i), { target: { value: 'Sara' } })

    await waitFor(() => {
      expect(
        requestedUrls.some(
          (u) =>
            u.includes('q=Sara') &&
            u.includes('specialty=MATH') &&
            u.includes('track=LMD') &&
            u.includes('level=M1') &&
            u.includes('sort=asc'),
        ),
      ).toBe(true)
    })

    // Row click opens details modal with email logs
    fireEvent.click(screen.getByText('Amine Benali'))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(await screen.findByText(/<msg-1@gmail\.com>/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Close details/i }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    expect(screen.queryByRole('button', { name: 'Retry failed emails' })).not.toBeInTheDocument()

    // Export CSV uses current filters + credentials
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() => {
      expect(
        requestedUrls.some(
          (u) =>
            u.includes('/admin/export.csv?') &&
            u.includes('specialty=MATH') &&
            u.includes('track=LMD') &&
            u.includes('level=M1') &&
            u.includes('q=Sara'),
        ),
      ).toBe(true)
    })
    expect(createObjectURL).toHaveBeenCalledTimes(1)

    // Empty state
    mode = 'empty'
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText('No attendance records found')).toBeInTheDocument()

    // Error state
    mode = 'error'
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText('Database unavailable.')).toBeInTheDocument()

    // 401 on export redirects to login immediately
    mode = 'export401'
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(await screen.findByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument()
  })
})

describe('Admin event settings and registration flags', () => {
  it('updates event registration and attendance status through audited admin mutations', async () => {
    const calls = []
    const fetchMock = vi.fn((url, opts = {}) => {
      const path = String(url)
      calls.push({ path, opts })
      if (path.endsWith('/admin/me')) return jsonResponse({ authenticated: true })
      if (path.endsWith('/admin/stats')) return jsonResponse(SAMPLE_STATS)
      if (path.endsWith('/admin/events') && opts.method !== 'PATCH') {
        return jsonResponse({ items: [{ slug: 'game_jam', name: 'Game Jam', active: true }] })
      }
      if (path.endsWith('/admin/audit')) return jsonResponse({ items: [] })
      if (path.endsWith('/admin/events/game_jam')) {
        return jsonResponse({ slug: 'game_jam', active: false })
      }
      if (path.endsWith('/admin/attendances/1/status')) {
        return jsonResponse({ id: 1, status: 'spam' })
      }
      if (path.endsWith('/admin/attendances/1')) {
        return jsonResponse({
          attendance: { ...ROW_1, status: 'valid', event: 'game_jam' },
          email_logs: [],
        })
      }
      if (path.includes('/admin/attendances')) {
        return jsonResponse({ items: [{ ...ROW_1, status: 'valid' }], total: 1 })
      }
      return jsonResponse({})
    })
    vi.stubGlobal('fetch', fetchMock)
    renderAdmin()

    const registrationSwitch = await screen.findByRole('switch', {
      name: 'Registration active for Game Jam',
    })
    expect(registrationSwitch).toBeChecked()
    fireEvent.click(registrationSwitch)
    expect(await screen.findByText('Event registration settings saved.')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Amine Benali'))
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Mark as spam' }))
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toHaveTextContent('spam')
    })

    const eventUpdate = calls.find(({ path }) => path.endsWith('/admin/events/game_jam'))
    const flagUpdate = calls.find(({ path }) => path.endsWith('/admin/attendances/1/status'))
    expect(eventUpdate.opts.method).toBe('PATCH')
    expect(decodeRequestBody(eventUpdate.opts.body)).toEqual({ active: false })
    expect(flagUpdate.opts.method).toBe('PATCH')
    expect(decodeRequestBody(flagUpdate.opts.body)).toEqual({ status: 'spam' })
  })
})

describe('Admin sorting motion', () => {
  it('animates rows into their new positions when the sort order changes', async () => {
    let order = 'desc'
    const fetchMock = vi.fn((url) => {
      const path = String(url)
      if (path.endsWith('/admin/me')) return jsonResponse({ authenticated: true })
      if (path.endsWith('/admin/stats')) return jsonResponse(SAMPLE_STATS)
      if (path.endsWith('/admin/events')) {
        return jsonResponse({ items: [{ slug: 'game_jam', name: 'Game Jam', active: true }] })
      }
      if (path.endsWith('/admin/audit')) return jsonResponse({ items: [] })
      if (path.includes('/admin/attendances?')) {
        const items = order === 'asc' ? [ROW_2, ROW_1] : [ROW_1, ROW_2]
        return jsonResponse({ items, total: items.length })
      }
      return jsonResponse({})
    })
    vi.stubGlobal('fetch', fetchMock)

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
      if (this.dataset?.sortRowId) {
        const topById = order === 'asc' ? { 1: 50, 2: 0 } : { 1: 0, 2: 50 }
        const top = topById[this.dataset.sortRowId]
        return {
          left: 0,
          top,
          right: 500,
          bottom: top + 48,
          width: 500,
          height: 48,
          x: 0,
          y: top,
          toJSON: () => ({}),
        }
      }
      return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) }
    })

    renderAdmin()
    await screen.findByText('Sara Khelifi')

    const animations = []
    document.querySelectorAll('[data-sort-row-id]').forEach((row) => {
      Object.defineProperty(row, 'animate', {
        configurable: true,
        value: vi.fn((keyframes, options) => {
          const animation = { cancel: vi.fn(), onfinish: null }
          animations.push({ keyframes, options, animation })
          return animation
        }),
      })
    })

    order = 'asc'
    fireEvent.change(screen.getByLabelText(/^Sort$/i), { target: { value: 'asc' } })
    await waitFor(() => expect(animations).toHaveLength(2))
    expect(animations[0].options.easing).toBe('cubic-bezier(0.22, 1, 0.36, 1)')
    expect(animations[0].keyframes[0].transform).not.toBe('translate(0, 0)')

    order = 'desc'
    fireEvent.change(screen.getByLabelText(/^Sort$/i), { target: { value: 'desc' } })
    await waitFor(() => expect(animations).toHaveLength(4))
    expect(animations[0].animation.cancel).toHaveBeenCalledOnce()
  })
})
