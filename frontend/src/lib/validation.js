export const EVENT_INFO = {
  name: import.meta.env.VITE_EVENT_NAME || 'InfoBrains Open Day',
  date: import.meta.env.VITE_EVENT_DATE || 'November 25, 2026',
  location: import.meta.env.VITE_EVENT_LOCATION || 'University Campus',
}

export const SPECIALTY_OPTIONS = [
  { value: 'INFORMATIQUE', label: 'Informatique (CS)' },
  { value: 'MATH', label: 'Math' },
  { value: 'PHYS', label: 'Physique' },
  { value: 'CHIM', label: 'Chimie' },
]

export const SPECIALTY_LABELS = Object.fromEntries(
  SPECIALTY_OPTIONS.map((opt) => [opt.value, opt.label]),
)

export const LEVEL_OPTIONS = ['L1', 'L2', 'L3', 'M1', 'M2'].map((v) => ({
  value: v,
  label: v,
}))

const SPECIALTY_ALIAS_MAP = {
  INFORMATIQUE: 'INFORMATIQUE',
  CS: 'INFORMATIQUE',
  MATH: 'MATH',
  PHYS: 'PHYS',
  CHIM: 'CHIM',
  CHIMIC: 'CHIM',
}

const VALID_LEVELS = new Set(['L1', 'L2', 'L3', 'M1', 'M2'])
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/
const FULL_NAME_CHARS_RE = /^[\p{L} '-]+$/u
const REG_NUMBER_RE = /^[A-Z0-9/-]{4,30}$/
const EMAIL_LOCAL_RE = /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?$/
const EMAIL_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

export function validateAttendanceForm(raw) {
  const errors = {}
  const cleaned = {}

  const rawName = typeof raw.full_name === 'string' ? raw.full_name : ''
  if (CONTROL_CHARS_RE.test(rawName)) {
    errors.full_name = 'Full name contains invalid characters.'
  } else {
    const name = rawName.normalize('NFC').replace(/\u2019/g, "'").trim().replace(/ {2,}/g, ' ')
    const letterCount = (name.match(/\p{L}/gu) || []).length
    if (!name) {
      errors.full_name = 'Full name is required.'
    } else if (name.length < 2 || name.length > 120) {
      errors.full_name = 'Full name must be between 2 and 120 characters.'
    } else if (!FULL_NAME_CHARS_RE.test(name) || letterCount < 2) {
      errors.full_name = 'Use letters, spaces, hyphens, or apostrophes only.'
    } else {
      cleaned.full_name = name
    }
  }

  const rawReg = typeof raw.registration_number === 'string' ? raw.registration_number : ''
  if (CONTROL_CHARS_RE.test(rawReg)) {
    errors.registration_number = 'Registration number contains invalid characters.'
  } else {
    const reg = rawReg.trim().replace(/ /g, '').toUpperCase()
    if (!reg) {
      errors.registration_number = 'Registration number is required.'
    } else if (!REG_NUMBER_RE.test(reg) || !/[A-Z0-9]/.test(reg)) {
      errors.registration_number =
        'Must be 4-30 characters using A-Z, 0-9, / or -.'
    } else {
      cleaned.registration_number = reg
    }
  }

  const rawSpec = typeof raw.specialty === 'string' ? raw.specialty.trim().toUpperCase() : ''
  const canonicalSpec = SPECIALTY_ALIAS_MAP[rawSpec]
  if (!canonicalSpec) {
    errors.specialty = 'Please select your specialty.'
  } else {
    cleaned.specialty = canonicalSpec
  }

  const rawLevel = typeof raw.level === 'string' ? raw.level.trim().toUpperCase() : ''
  if (!VALID_LEVELS.has(rawLevel)) {
    errors.level = 'Please select your academic level.'
  } else {
    cleaned.level = rawLevel
  }

  const rawEmail = typeof raw.email === 'string' ? raw.email : ''
  if (CONTROL_CHARS_RE.test(rawEmail)) {
    errors.email = 'Email contains invalid characters.'
  } else {
    const email = rawEmail.trim().toLowerCase()
    if (!email) {
      errors.email = 'Email address is required.'
    } else if (email.length > 254 || /\s/.test(email) || email.includes('..')) {
      errors.email = 'Enter a valid email address.'
    } else {
      const parts = email.split('@')
      const [local, domain] = parts
      const labels = domain ? domain.split('.') : []
      const tld = labels[labels.length - 1] || ''
      const validEmail =
        parts.length === 2 &&
        local.length >= 1 &&
        local.length <= 64 &&
        domain.length >= 3 &&
        domain.length <= 253 &&
        EMAIL_LOCAL_RE.test(local) &&
        labels.length >= 2 &&
        labels.every((lbl) => EMAIL_LABEL_RE.test(lbl)) &&
        tld.length >= 2 &&
        /[a-z]/.test(tld)
      if (!validEmail) {
        errors.email = 'Enter a valid email address.'
      } else {
        cleaned.email = email
      }
    }
  }

  return {
    cleaned: Object.keys(errors).length === 0 ? cleaned : null,
    errors,
  }
}
