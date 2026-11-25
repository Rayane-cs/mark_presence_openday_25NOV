import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App.jsx'
import { validateAttendanceForm } from '../lib/validation.js'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function renderFormPage() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

function fillValidForm() {
  fireEvent.change(screen.getByLabelText(/Full Name/i), {
    target: { value: '  Amine   Benali  ' },
  })
  fireEvent.change(screen.getByLabelText(/Registration Number/i), {
    target: { value: ' 2025 / inf - 007 ' },
  })
  fireEvent.click(screen.getByLabelText(/Specialty/i))
  fireEvent.click(screen.getByRole('option', { name: 'Informatique (CS)' }))
  fireEvent.click(screen.getByRole('radio', { name: 'L3' }))
  fireEvent.change(screen.getByLabelText(/Email Address/i), {
    target: { value: 'Amine@Example.COM' },
  })
}

describe('AttendanceForm validation and normalization', () => {
  it('validates and normalizes Unicode/Arabic names and UI aliases', () => {
    const { cleaned, errors } = validateAttendanceForm({
      full_name: '  محمد   أمين  ',
      registration_number: ' 2025 / 123 ',
      specialty: 'cs',
      level: 'm1',
      email: '  Student@USTHB.DZ ',
    })
    expect(errors).toEqual({})
    expect(cleaned).toEqual({
      full_name: 'محمد أمين',
      registration_number: '2025/123',
      specialty: 'INFORMATIQUE',
      level: 'M1',
      email: 'student@usthb.dz',
    })
  })

  it('shows accessible inline validation errors and skips fetch on invalid submit', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderFormPage()
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Ali 123' } })
    fireEvent.change(screen.getByLabelText(/Registration Number/i), { target: { value: 'AB' } })
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'bad-email' } })

    fireEvent.click(screen.getByRole('button', { name: /Mark My Presence/i }))

    expect(fetchMock).not.toHaveBeenCalled()
    const nameInput = screen.getByLabelText(/Full Name/i)
    expect(nameInput).toHaveAttribute('aria-invalid', 'true')
    const describedById = nameInput.getAttribute('aria-describedby')
    expect(describedById).toBeTruthy()
    expect(document.getElementById(describedById)).toHaveTextContent(/letters/i)
    expect(screen.getByText(/Please select your specialty/i)).toBeInTheDocument()
    expect(screen.getByText(/Please select your academic level/i)).toBeInTheDocument()
  })
})

describe('AttendanceForm submission states', () => {
  it('guards against rapid double submit with a ref and disables button while loading', async () => {
    let resolveFetch
    const fetchMock = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve
        }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const { container } = renderFormPage()
    fillValidForm()

    const form = container.querySelector('form')
    const submitBtn = screen.getByRole('button', { name: /Mark My Presence/i })

    // Synchronous double submit (before React re-renders disabled state) + click.
    fireEvent.submit(form)
    fireEvent.submit(form)
    fireEvent.click(submitBtn)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const loadingBtn = screen.getByRole('button', { name: /Marking Presence/i })
    expect(loadingBtn).toBeDisabled()
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true')

    resolveFetch({
      ok: true,
      status: 201,
      headers: { get: () => 'application/json' },
      json: async () => ({
        full_name: 'Amine Benali',
        registration_number: '2025/INF-007',
        specialty: 'INFORMATIQUE',
        level: 'L3',
        email: 'amine@example.com',
        created_at: '2026-11-25T09:00:00Z',
        email_status: 'sent',
      }),
    })

    expect(await screen.findByRole('heading', { name: "You're marked present!" })).toBeInTheDocument()
    expect(screen.getByText(/A confirmation email has been sent to amine@example.com/i)).toBeInTheDocument()
    expect(screen.getByText(/2025\/INF-007/)).toBeInTheDocument()
    expect(screen.getByText(/10:00 \(Algiers\)/)).toBeInTheDocument()
  })

  it('preserves form data and displays 422 field errors or 500 retry message', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
        headers: { get: () => 'application/json' },
        json: async () => ({
          error: 'Validation failed.',
          code: 'validation_error',
          fields: { registration_number: 'Server rejected format.' },
        }),
      })
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))

    vi.stubGlobal('fetch', fetchMock)
    renderFormPage()
    fillValidForm()

    fireEvent.click(screen.getByRole('button', { name: /Mark My Presence/i }))
    expect(await screen.findByText('Server rejected format.')).toBeInTheDocument()

    // All user inputs remain preserved and button is re-enabled.
    expect(screen.getByLabelText(/Full Name/i)).toHaveValue('  Amine   Benali  ')
    expect(screen.getByLabelText(/Email Address/i)).toHaveValue('Amine@Example.COM')
    expect(screen.getByRole('button', { name: /Mark My Presence/i })).toBeEnabled()

    // Network failure shows friendly retry message and still preserves data.
    fireEvent.click(screen.getByRole('button', { name: /Mark My Presence/i }))
    expect(await screen.findByText(/Your details are still here/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Full Name/i)).toHaveValue('  Amine   Benali  ')
    expect(screen.getByRole('button', { name: /Mark My Presence/i })).toBeEnabled()
  })

  it('shows friendly 409 duplicate message without crashing and preserves form data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        headers: { get: () => 'application/json' },
        json: async () => ({
          error: 'This registration number is already marked present. No changes were made.',
          code: 'duplicate_registration',
        }),
      }),
    )

    renderFormPage()
    fillValidForm()
    fireEvent.click(screen.getByRole('button', { name: /Mark My Presence/i }))

    expect(
      await screen.findByText('You are already marked present. Nothing was changed.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/Registration Number/i)).toHaveValue(' 2025 / inf - 007 ')
    expect(screen.getByRole('button', { name: /Mark My Presence/i })).toBeEnabled()
  })

  it('shows gentle note on success screen when email_status is failed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 201,
        headers: { get: () => 'application/json' },
        json: async () => ({
          full_name: 'Sara Khelifi',
          registration_number: '2025/MATH-012',
          specialty: 'MATH',
          level: 'M2',
          email: 'sara@example.com',
          created_at: '2026-11-25T11:30:00Z',
          email_status: 'failed',
        }),
      }),
    )

    renderFormPage()
    fillValidForm()
    fireEvent.click(screen.getByRole('button', { name: /Mark My Presence/i }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: "You're marked present!" })).toBeInTheDocument()
    })
    expect(screen.getByText(/Your attendance is registered! However, we could not send/i)).toBeInTheDocument()
    expect(screen.getByText('Sara Khelifi')).toBeInTheDocument()
    expect(screen.getByText('2025/MATH-012')).toBeInTheDocument()
    expect(screen.getByText('Math')).toBeInTheDocument()
  })
})
