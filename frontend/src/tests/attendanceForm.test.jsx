import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App.jsx'
import { validateOtpForm } from '../lib/validation.js'

const EVENTS = [
  { slug: 'game_jam', name: 'Game Jam', active: true },
  { slug: 'huawei_ict', name: 'Huawei ICT', active: false },
]
const FORM_TOKEN = 'signed-form-token'
const CHALLENGE_ID = '33ec6ce3-5fc0-4bdb-92e3-ddeef63bab55'

function jsonResponse(data, { status = 200, headers = {} } = {}) {
  const headerMap = new Map([
    ['content-type', 'application/json'],
    ...Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
  ])
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headerMap.get(name.toLowerCase()) || null },
    json: async () => data,
  }
}

function decodeRequestBody(body) {
  const bytes = Uint8Array.from(body.match(/.{2}/g) || [], (byte) =>
    Number.parseInt(byte, 16),
  )
  return JSON.parse(new TextDecoder().decode(bytes))
}

function setupApi() {
  const calls = []
  const fetchMock = vi.fn((url, options = {}) => {
    const path = String(url)
    calls.push({ path, options })
    if (path.endsWith('/public/config')) {
      return Promise.resolve(jsonResponse({ events: EVENTS, form_token: FORM_TOKEN }))
    }
    if (path.endsWith('/otp/request')) {
      return Promise.resolve(
        jsonResponse({ challenge_id: CHALLENGE_ID, expires_in: 180, resend_after: 60 }),
      )
    }
    if (path.endsWith('/otp/verify')) {
      return Promise.resolve(jsonResponse({ full_name: 'Amine Benali', event: 'game_jam' }))
    }
    if (path.endsWith('/otp/resend')) {
      return Promise.resolve(
        jsonResponse({ challenge_id: CHALLENGE_ID, expires_in: 180, resend_after: 60 }),
      )
    }
    return Promise.resolve(jsonResponse({ code: 'not_found' }, { status: 404 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return { calls, fetchMock }
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

async function fillValidForm({ track = 'LMD', level = 'L3' } = {}) {
  fireEvent.change(screen.getByLabelText(/Full name/i), {
    target: { value: 'Amine Benali' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  fireEvent.change(screen.getByLabelText(/Registration number/i), {
    target: { value: '2025123456' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  await screen.findByRole('radio', { name: /Game Jam/ })
  fireEvent.click(screen.getByRole('radio', { name: /Game Jam/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  fireEvent.click(screen.getByLabelText(/Specialty/i))
  fireEvent.click(await screen.findByRole('option', { name: 'Informatique (CS)' }))
  fireEvent.click(screen.getByRole('radio', { name: track }))
  if (level) fireEvent.click(screen.getByRole('radio', { name: level }))
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  fireEvent.change(screen.getByLabelText(/Gmail address/i), {
    target: { value: 'Student123@gmail.com' },
  })
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('OTP form validation', () => {
  const validForm = {
    full_name: '  Ａｍｉｎｅ Benali ',
    registration_number: '2025123456',
    email: 'STUDENT123@GMAIL.COM',
    event: 'game_jam',
    speciality: 'INFORMATIQUE',
  }

  it('normalizes NFKC names and email, and accepts only active configured events', () => {
    const result = validateOtpForm(validForm, EVENTS)
    expect(result.errors).toEqual({})
    expect(result.cleaned).toEqual({
      full_name: 'Amine Benali',
      registration_number: '2025123456',
      email: 'student123@gmail.com',
      event: 'game_jam',
      speciality: 'INFORMATIQUE',
      track: 'LMD',
      level: null,
    })
  })

  it.each([
    ['full_name', 'Ali  Benali'],
    ['full_name', 'Ali1 Benali'],
    ['full_name', 'abcd'],
    ['registration_number', '١٢٣٤٥٦'],
    ['registration_number', '12345'],
    ['email', 'example+1@gmail.com'],
    ['email', 'example@@gmail.com'],
    ['email', 'example@gmail.com.evil.com'],
    ['email', 'example@googlemail.com'],
    ['email', 'a.b@gmail.com'],
    ['event', 'huawei_ict'],
  ])('rejects invalid %s value', (field, value) => {
    expect(validateOtpForm({ ...validForm, [field]: value }, EVENTS).errors[field]).toBeTruthy()
  })
})

describe('Public OTP registration flow', () => {
  it('shows one field at a time, validates before advancing, and preserves earlier answers', async () => {
    setupApi()
    const { container } = renderPage()

    expect(await screen.findByLabelText(/Full name/i)).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
    expect(screen.queryByLabelText(/Registration number/i)).not.toBeInTheDocument()
    expect(container.querySelector('.ib-event-meta')).toBeNull()

    const nextButton = screen.getByRole('button', { name: 'Next' })
    Object.defineProperty(nextButton, 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, width: 100, height: 40 }),
    })
    fireEvent.pointerMove(nextButton, {
      pointerType: 'mouse',
      clientX: 75,
      clientY: 20,
    })
    expect(nextButton.style.getPropertyValue('--magnetic-x')).toBe('2px')
    fireEvent.pointerLeave(nextButton)
    expect(nextButton.style.getPropertyValue('--magnetic-x')).toBe('0px')
    fireEvent.click(nextButton)
    expect(await screen.findByText('Enter a name using letters and single spaces.')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Registration number/i)).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'Amine Benali' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
    fireEvent.change(screen.getByLabelText(/Registration number/i), {
      target: { value: '2025123456' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('radio', { name: /Game Jam/ })

    const eventCards = container.querySelectorAll('.ib-event-option')
    expect(eventCards).toHaveLength(2)
    Object.defineProperty(eventCards[0], 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, width: 100, height: 40 }),
    })
    fireEvent.pointerMove(eventCards[0], {
      pointerType: 'mouse',
      clientX: 25,
      clientY: 10,
    })
    expect(eventCards[0].style.getPropertyValue('--spotlight-x')).toBe('25%')
    expect(screen.getByRole('radio', { name: 'Game Jam' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Huawei ICT/ })).toBeInTheDocument()
    expect(container.querySelector('.ib-event-option__image')).toBeNull()
    expect(
      Array.from(container.querySelectorAll('.ib-form-actions button')).map((button) =>
        button.textContent.trim(),
      ),
    ).toEqual(['Next', 'Back'])

    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByLabelText(/Registration number/i)).toHaveValue('2025123456')
    expect(container.querySelector('.ib-step-panel')).toHaveClass('ib-step-panel--back')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
    expect(screen.queryByLabelText(/Full name/i)).not.toBeInTheDocument()
  })

  it('switches to Arabic RTL and includes the selected language in the OTP request', async () => {
    const { calls } = setupApi()
    const { container } = renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Switch to Arabic' }))
    expect(container.querySelector('.ib-page')).toHaveAttribute('lang', 'ar')
    expect(container.querySelector('.ib-page')).toHaveAttribute('dir', 'rtl')
    expect(screen.getByRole('heading', { name: 'التسجيل في اليوم المفتوح' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/الاسم الكامل/), {
      target: { value: 'Amine Benali' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'التالي' }))
    fireEvent.change(screen.getByLabelText(/رقم التسجيل/), {
      target: { value: '2025123456' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'التالي' }))
    fireEvent.click(screen.getByRole('radio', { name: /Game Jam/ }))
    fireEvent.click(screen.getByRole('button', { name: 'التالي' }))
    fireEvent.click(screen.getByLabelText(/التخصص/))
    fireEvent.click(await screen.findByRole('option', { name: 'الإعلام الآلي' }))
    fireEvent.click(screen.getByRole('radio', { name: 'LMD' }))
    fireEvent.click(screen.getByRole('radio', { name: 'L1' }))
    fireEvent.click(screen.getByRole('button', { name: 'التالي' }))
    fireEvent.change(screen.getByLabelText(/عنوان Gmail/), {
      target: { value: 'student123@gmail.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'إرسال رمز التحقق' }))

    expect(await screen.findByRole('heading', { name: 'تحقق من بريدك الإلكتروني' })).toBeInTheDocument()
    const request = calls.find(({ path }) => path.endsWith('/otp/request'))
    expect(decodeRequestBody(request.options.body).lang).toBe('ar')
  })

  it('requests a code, accepts a pasted OTP, and confirms without showing a check-in time', async () => {
    const { calls } = setupApi()
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Open Day registration' })).toBeInTheDocument()
    await fillValidForm()
    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }))

    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument()
    expect(screen.getByText('A verification code was sent to st********@gmail.com.')).toBeInTheDocument()
    const request = calls.find(({ path }) => path.endsWith('/otp/request'))
    expect(request.options.headers.get('Content-Type')).toBe('text/plain')
    expect(decodeRequestBody(request.options.body)).toEqual({
      full_name: 'Amine Benali',
      registration_number: '2025123456',
      email: 'student123@gmail.com',
      event: 'game_jam',
      speciality: 'INFORMATIQUE',
      track: 'LMD',
      level: 'L3',
      lang: 'en',
      form_token: FORM_TOKEN,
      hp: '',
    })

    expect(screen.getByRole('button', { name: /Resend code in 60s/ })).toBeDisabled()
    fireEvent.paste(screen.getByLabelText('Verification digit 1'), {
      clipboardData: { getData: () => '12345678' },
    })

    expect(await screen.findByRole('heading', { name: 'Attendance confirmed' })).toBeInTheDocument()
    expect(
      screen.getByText('Your attendance has been marked successfully for “Game Jam”.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Amine Benali')).toBeInTheDocument()
    expect(screen.getByText('Game Jam')).toBeInTheDocument()
    expect(screen.getByText('2025123456')).toBeInTheDocument()
    expect(screen.getByText('student123@gmail.com')).toBeInTheDocument()
    expect(screen.getByText('Informatique (CS)')).toBeInTheDocument()
    expect(screen.getByText('LMD')).toBeInTheDocument()
    expect(screen.getByText('L3')).toBeInTheDocument()
    expect(screen.queryByText(/Checked In|check-in time/i)).not.toBeInTheDocument()
    expect(calls.some(({ path }) => path.endsWith('/otp/verify'))).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'New registration' }))
    expect(await screen.findByRole('heading', { name: 'Open Day registration' })).toBeInTheDocument()
  })

  it('sets ING to first year and sends the selected program', async () => {
    const { calls } = setupApi()
    renderPage()
    await fillValidForm({ track: 'ING', level: '' })
    expect(screen.queryByRole('radio', { name: 'L1' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }))
    await screen.findByRole('heading', { name: 'Check your email' })

    const request = calls.find(({ path }) => path.endsWith('/otp/request'))
    expect(decodeRequestBody(request.options.body)).toMatchObject({
      track: 'ING',
      level: 'Y1',
    })
  })

  it('returns to email from the code step and preserves the disabled event choice', async () => {
    setupApi()
    renderPage()
    await fillValidForm()
    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }))
    await screen.findByRole('heading', { name: 'Check your email' })

    fireEvent.click(screen.getByRole('button', { name: 'Change email' }))
    expect(screen.getByLabelText(/Gmail address/i)).toHaveValue('student123@gmail.com')
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('radio', { name: /Huawei ICT/ })).toBeDisabled()
  })

  it('shows a generic rate limit message', async () => {
    const fetchMock = vi.fn((url) => {
      if (String(url).endsWith('/public/config')) {
        return Promise.resolve(jsonResponse({ events: EVENTS, form_token: FORM_TOKEN }))
      }
      return Promise.resolve(jsonResponse({ code: 'rate_limited' }, { status: 429 }))
    })
    vi.stubGlobal('fetch', fetchMock)
    renderPage()
    await fillValidForm()
    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }))
    expect(await screen.findByText('Too many attempts. Try again in a few minutes.')).toBeInTheDocument()
  })
})
