import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App.jsx'
import {
  Alert,
  Card,
  ChoiceGroup,
  EmptyState,
  Loader,
  SelectField,
  SubmitButton,
  TextField,
} from '../components/index.js'
import { api } from '../lib/api.js'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  document.head.querySelectorAll('meta[name="robots"]').forEach((el) => el.remove())
})

describe('SubmitButton', () => {
  it('disables itself and shows loading state when loading or disabled', () => {
    const onClick = vi.fn()
    const { rerender } = render(
      <SubmitButton onClick={onClick} type="button">
        Mark Presence
      </SubmitButton>,
    )

    const btn = screen.getByRole('button', { name: 'Mark Presence' })
    expect(btn).toBeEnabled()
    expect(btn).not.toHaveAttribute('aria-busy')
    fireEvent.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)

    rerender(
      <SubmitButton onClick={onClick} type="button" disabled>
        Mark Presence
      </SubmitButton>,
    )
    expect(screen.getByRole('button', { name: 'Mark Presence' })).toBeDisabled()

    rerender(
      <SubmitButton onClick={onClick} type="button" loading loadingText="Saving...">
        Mark Presence
      </SubmitButton>,
    )
    const loadingBtn = screen.getByRole('button', { name: 'Saving...' })
    expect(loadingBtn).toBeDisabled()
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true')
    expect(loadingBtn.querySelector('.ib-loader')).toBeInTheDocument()
    fireEvent.click(loadingBtn)
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})

describe('Form labels, shared components, and keyboard focus order', () => {
  it('associates labels and preserves sequential keyboard focus order', () => {
    render(
      <Card title="Check-in">
        <form>
          <TextField
            label="Full Name"
            name="full_name"
            value="Amine Benali"
            onChange={() => {}}
            required
          />
          <SelectField
            label="Specialty"
            name="specialty"
            value="INFORMATIQUE"
            onChange={() => {}}
            options={[{ value: 'INFORMATIQUE', label: 'Computer Science' }]}
            required
          />
          <ChoiceGroup
            legend="Academic Level"
            name="level"
            value="L3"
            onChange={() => {}}
            options={[
              { value: 'L2', label: 'L2' },
              { value: 'L3', label: 'L3' },
            ]}
            required
          />
          <SubmitButton>Confirm Attendance</SubmitButton>
        </form>
        <Alert variant="success">Ready</Alert>
        <Loader label="Checking" />
        <EmptyState title="No records" description="Nothing yet" />
      </Card>,
    )

    const nameInput = screen.getByLabelText(/Full Name/i)
    const specialtySelect = screen.getByLabelText(/Specialty/i)
    const radioL2 = screen.getByRole('radio', { name: 'L2' })
    const radioL3 = screen.getByRole('radio', { name: 'L3' })
    const submitBtn = screen.getByRole('button', { name: 'Confirm Attendance' })

    expect(nameInput).toHaveAttribute('id')
    expect(specialtySelect).toHaveAttribute('id')
    expect(radioL3).toBeChecked()

    // Ensure every control is focusable (not display: none, not tabIndex < 0) in DOM order.
    const focusOrder = [nameInput, specialtySelect, radioL2, radioL3, submitBtn]
    focusOrder.forEach((el) => {
      expect(el).not.toHaveAttribute('tabindex', '-1')
      expect(getComputedStyle(el).display).not.toBe('none')
      el.focus()
      expect(el).toHaveFocus()
    })

    const positions = focusOrder.map((el, i) =>
      i === 0 ? true : Boolean(focusOrder[i - 1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING),
    )
    expect(positions.every(Boolean)).toBe(true)
  })
})

describe('Routing and noindex meta injection', () => {
  it('renders public page on / without admin links or noindex meta', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Mark Your Presence' })).toBeInTheDocument()
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull()
    const links = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(links.some((href) => href && href.includes('private-rk25'))).toBe(false)
  })

  it('injects <meta name="robots" content="noindex, nofollow"> on admin and login routes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        headers: { get: () => 'application/json' },
        json: async () => ({ code: 'unauthorized', error: 'Authentication required.' }),
      }),
    )

    const { unmount } = render(
      <MemoryRouter initialEntries={['/private-rk25/login']}>
        <AppRoutes />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument()
    const loginMeta = document.head.querySelector('meta[name="robots"]')
    expect(loginMeta).not.toBeNull()
    expect(loginMeta.getAttribute('content')).toBe('noindex, nofollow')
    unmount()

    expect(document.head.querySelector('meta[name="robots"]')).toBeNull()

    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (String(url).includes('/admin/me')) {
          return Promise.resolve({
            ok: true,
            headers: { get: () => 'application/json' },
            json: async () => ({ authenticated: true }),
          })
        }
        if (String(url).includes('/admin/stats')) {
          return Promise.resolve({
            ok: true,
            headers: { get: () => 'application/json' },
            json: async () => ({
              total: 0,
              by_specialty: {},
              by_level: {},
              matrix: {},
              by_email_status: {},
            }),
          })
        }
        return Promise.resolve({
          ok: true,
          headers: { get: () => 'application/json' },
          json: async () => ({ items: [], total: 0 }),
        })
      }),
    )

    render(
      <MemoryRouter initialEntries={['/private-rk25']}>
        <AppRoutes />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Admin Dashboard' })).toBeInTheDocument()
    const dashMeta = document.head.querySelector('meta[name="robots"]')
    expect(dashMeta).not.toBeNull()
    expect(dashMeta.getAttribute('content')).toBe('noindex, nofollow')
  })
})

describe('API client', () => {
  it('uses same-origin credentials and sets X-Requested-With on POST', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ authenticated: true }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await api.post('/admin/login', { password: 'test' })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/admin/login',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        }),
      }),
    )
  })
})
