import { useState } from 'react'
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

describe('SelectField accessible dropdown and keyboard operation', () => {
  const OPTIONS = [
    { value: 'INFORMATIQUE', label: 'Informatique (CS)' },
    { value: 'MATH', label: 'Math' },
    { value: 'PHYS', label: 'Physique' },
    { value: 'CHIM', label: 'Chimie' },
  ]

  function ControlledSelect({ onChangeSpy }) {
    const [val, setVal] = useState('')
    return (
      <SelectField
        label="Specialty"
        name="specialty"
        value={val}
        placeholder="Choose your specialty"
        options={OPTIONS}
        required
        onChange={(e) => {
          setVal(e.target.value)
          onChangeSpy?.(e.target.value)
        }}
      />
    )
  }

  it('supports keyboard open, arrows, Home/End, type-ahead, Enter selection, Escape close and focus return', () => {
    const onChangeSpy = vi.fn()
    render(<ControlledSelect onChangeSpy={onChangeSpy} />)

    const trigger = screen.getByLabelText(/Specialty/i)
    expect(trigger).toHaveAttribute('role', 'combobox')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')

    // Open with ArrowDown
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    const listbox = screen.getByRole('listbox')
    expect(listbox).toHaveFocus()

    // Navigate with ArrowDown -> Math, End -> Chimie, Home -> Informatique, type 'p' -> Physique
    fireEvent.keyDown(listbox, { key: 'ArrowDown' })
    expect(listbox).toHaveAttribute('aria-activedescendant', expect.stringContaining('-opt-1'))

    fireEvent.keyDown(listbox, { key: 'End' })
    expect(listbox).toHaveAttribute('aria-activedescendant', expect.stringContaining('-opt-3'))

    fireEvent.keyDown(listbox, { key: 'Home' })
    expect(listbox).toHaveAttribute('aria-activedescendant', expect.stringContaining('-opt-0'))

    fireEvent.keyDown(listbox, { key: 'p' })
    expect(listbox).toHaveAttribute('aria-activedescendant', expect.stringContaining('-opt-2'))

    // Select Physique with Enter and verify focus returns to trigger
    fireEvent.keyDown(listbox, { key: 'Enter' })
    expect(onChangeSpy).toHaveBeenCalledWith('PHYS')
    expect(trigger).toHaveTextContent('Physique')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveFocus()

    // Re-open with Enter, move down to Chimie, then press Escape -> cancels and returns focus to trigger
    fireEvent.keyDown(trigger, { key: 'Enter' })
    const reopened = screen.getByRole('listbox')
    fireEvent.keyDown(reopened, { key: 'ArrowDown' })
    fireEvent.keyDown(reopened, { key: 'Escape' })

    expect(trigger).toHaveTextContent('Physique')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveFocus()
  })

  it('falls back to native select on mobile when the panel overflows the viewport', () => {
    const origWidth = window.innerWidth
    const origHeight = window.innerHeight
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 420 })

    render(<ControlledSelect />)
    const trigger = screen.getByLabelText(/Specialty/i)
    const panel = document.getElementById(trigger.getAttribute('aria-controls'))

    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 148,
      left: 16,
      right: 344,
      width: 328,
      height: 48,
    })
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue({
      top: 156,
      bottom: 480,
      left: 16,
      right: 344,
      width: 328,
      height: 324,
    })

    fireEvent.click(trigger)
    const fallbackSelect = screen.getByLabelText(/Specialty/i)
    expect(fallbackSelect.tagName).toBe('SELECT')

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: origWidth })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: origHeight })
  })
})

describe('ChoiceGroup and TextField refined states', () => {
  it('renders radio chips with checked visual state, keyboard navigation, and accessible error icon', () => {
    function ControlledChips() {
      const [level, setLevel] = useState('L2')
      return (
        <ChoiceGroup
          legend="Academic Level"
          name="level"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          options={[
            { value: 'L1', label: 'L1' },
            { value: 'L2', label: 'L2' },
            { value: 'L3', label: 'L3' },
          ]}
          error="Please pick one"
          required
        />
      )
    }

    const { container } = render(<ControlledChips />)
    const r2 = screen.getByRole('radio', { name: 'L2' })
    const r3 = screen.getByRole('radio', { name: 'L3' })
    expect(r2).toBeChecked()
    expect(r2.closest('label').querySelector('.ib-choice-check')).toBeInTheDocument()

    fireEvent.click(r3)
    expect(r3).toBeChecked()
    expect(r3.closest('label').querySelector('.ib-choice-check')).toBeInTheDocument()
    expect(r2.closest('label').querySelector('.ib-choice-check')).toBeNull()

    const err = screen.getByRole('alert')
    expect(err).toHaveTextContent('Please pick one')
    expect(container.querySelector('.ib-error-icon')).toBeInTheDocument()
  })

  it('renders TextField valid checkmark when valid and alert icon on error', () => {
    const { rerender } = render(
      <TextField
        label="Full Name"
        name="full_name"
        value="Amine Benali"
        onChange={() => {}}
        valid
      />,
    )
    expect(screen.getByTestId('full_name-valid-icon')).toBeInTheDocument()

    rerender(
      <TextField
        label="Full Name"
        name="full_name"
        value="A"
        onChange={() => {}}
        valid={false}
        error="Too short"
      />,
    )
    expect(screen.queryByTestId('full_name-valid-icon')).toBeNull()
    const alertEl = screen.getByRole('alert')
    expect(alertEl).toHaveTextContent('Too short')
    expect(alertEl.querySelector('.ib-error-icon')).toBeInTheDocument()
  })
})
