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

function decodeRequestBody(body) {
  const bytes = Uint8Array.from(body.match(/.{2}/g) || [], (byte) =>
    Number.parseInt(byte, 16),
  )
  return JSON.parse(new TextDecoder().decode(bytes))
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
  fireEvent.click(screen.getByRole('radio', { name: 'LMD' }))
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
      track: 'LMD',
      level: 'M1',
      email: 'student@usthb.dz',
    })
  })

  it('validates ING program track cross-field rules', () => {
    const okIng = validateAttendanceForm({
      full_name: 'Amine Benali',
      registration_number: '2025/ING-001',
      specialty: 'INFORMATIQUE',
      track: 'ING',
      level: 'Y2',
      email: 'amine@example.com',
    })
    expect(okIng.errors).toEqual({})
    expect(okIng.cleaned.track).toBe('ING')
    expect(okIng.cleaned.level).toBe('Y2')

    const badSpec = validateAttendanceForm({
      full_name: 'Amine Benali',
      registration_number: '2025/ING-001',
      specialty: 'MATH',
      track: 'ING',
      level: 'Y1',
      email: 'amine@example.com',
    })
    expect(badSpec.cleaned).toBeNull()
    expect(badSpec.errors.track).toMatch(/Informatique/i)

    const badIngLevel = validateAttendanceForm({
      full_name: 'Amine Benali',
      registration_number: '2025/ING-001',
      specialty: 'INFORMATIQUE',
      track: 'ING',
      level: 'L2',
      email: 'amine@example.com',
    })
    expect(badIngLevel.cleaned).toBeNull()
    expect(badIngLevel.errors.level).toBeTruthy()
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

  it('switches level options by program track, clears level on change, and submits ING payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      headers: { get: () => 'application/json' },
      json: async () => ({
        full_name: 'Yasmine Khelifi',
        registration_number: '2025/ING-042',
        specialty: 'INFORMATIQUE',
        track: 'ING',
        level: 'Y2',
        email: 'yasmine@example.com',
        created_at: '2026-11-25T10:00:00Z',
        email_status: 'sent',
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    renderFormPage()

    // Program selector hidden initially
    expect(screen.queryByRole('group', { name: /Program/i })).toBeNull()

    // Choosing Math keeps Program hidden
    fireEvent.click(screen.getByLabelText(/Specialty/i))
    fireEvent.click(screen.getByRole('option', { name: 'Math' }))
    expect(screen.queryByRole('group', { name: /Program/i })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'L2' }))
    expect(screen.getByRole('radio', { name: 'L2' })).toBeChecked()

    // Switching to Informatique clears level and reveals Program with no default selection
    fireEvent.click(screen.getByLabelText(/Specialty/i))
    fireEvent.click(screen.getByRole('option', { name: 'Informatique (CS)' }))
    expect(screen.getByRole('group', { name: /Program/i })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'LMD' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'ING' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'L2' })).not.toBeChecked()

    // Select LMD without picking a level, trigger level error, then switch to ING -> clears error & swaps to 1st..3rd year
    fireEvent.click(screen.getByRole('radio', { name: 'LMD' }))
    fireEvent.click(screen.getByRole('button', { name: /Mark My Presence/i }))
    expect(screen.getByText(/Please select your academic level/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: 'ING' }))
    expect(screen.queryByText(/Please select your academic level/i)).toBeNull()
    expect(screen.queryByRole('radio', { name: 'L3' })).toBeNull()
    const y1 = screen.getByRole('radio', { name: '1st year' })
    const y2 = screen.getByRole('radio', { name: '2nd year' })
    const y3 = screen.getByRole('radio', { name: '3rd year' })
    expect(y1).not.toBeChecked()
    expect(y2).not.toBeChecked()
    expect(y3).not.toBeChecked()

    // Switch back to LMD -> clears any ING level
    fireEvent.click(y2)
    expect(y2).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: 'LMD' }))
    expect(screen.getByRole('radio', { name: 'L1' })).not.toBeChecked()
    expect(screen.queryByRole('radio', { name: '2nd year' })).toBeNull()

    // Select ING + 2nd year and submit
    fireEvent.click(screen.getByRole('radio', { name: 'ING' }))
    fireEvent.click(screen.getByRole('radio', { name: '2nd year' }))
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Yasmine Khelifi' } })
    fireEvent.change(screen.getByLabelText(/Registration Number/i), {
      target: { value: '2025/ING-042' },
    })
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'yasmine@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Mark My Presence/i }))

    expect(await screen.findByRole('heading', { name: "You're marked present!" })).toBeInTheDocument()
    const [, reqInit] = fetchMock.mock.calls[0]
    expect(decodeRequestBody(reqInit.body)).toEqual({
      full_name: 'Yasmine Khelifi',
      registration_number: '2025/ING-042',
      specialty: 'INFORMATIQUE',
      track: 'ING',
      level: 'Y2',
      email: 'yasmine@example.com',
    })
    expect(screen.getByText('ING')).toBeInTheDocument()
    expect(screen.getByText('2nd year')).toBeInTheDocument()
  })
})
