export const EVENT_INFO = {
  name: import.meta.env.VITE_EVENT_NAME || 'InfoBrains Open Day',
  date: 'December 9, 2026',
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

export const TRACK_OPTIONS = [
  { value: 'LMD', label: 'LMD' },
  { value: 'ING', label: 'ING' },
]

export const LMD_LEVEL_OPTIONS = ['L1', 'L2', 'L3', 'M1', 'M2'].map((v) => ({
  value: v,
  label: v,
}))

export const ING_LEVEL_OPTIONS = [
  { value: 'Y1', label: '1st year' },
  { value: 'Y2', label: '2nd year' },
  { value: 'Y3', label: '3rd year' },
]

export const LEVEL_OPTIONS = LMD_LEVEL_OPTIONS

export const ALL_LEVEL_OPTIONS = [...LMD_LEVEL_OPTIONS, ...ING_LEVEL_OPTIONS]

const ING_LEVEL_LABELS = Object.fromEntries(
  ING_LEVEL_OPTIONS.map((opt) => [opt.value, opt.label]),
)

export function getLevelOptionsForTrack(track) {
  return track === 'ING' ? ING_LEVEL_OPTIONS : LMD_LEVEL_OPTIONS
}

export function formatLevel(track, level) {
  const code = typeof level === 'string' ? level.trim().toUpperCase() : ''
  if (!code) return ''
  if (track === 'ING' || ING_LEVEL_LABELS[code]) {
    return ING_LEVEL_LABELS[code] || code
  }
  return code
}

const SPECIALTY_ALIAS_MAP = {
  INFORMATIQUE: 'INFORMATIQUE',
  CS: 'INFORMATIQUE',
  MATH: 'MATH',
  PHYS: 'PHYS',
  CHIM: 'CHIM',
  CHIMIC: 'CHIM',
}

const VALID_TRACKS = new Set(['LMD', 'ING'])
const LMD_LEVEL_SET = new Set(LMD_LEVEL_OPTIONS.map((o) => o.value))
const ING_LEVEL_SET = new Set(ING_LEVEL_OPTIONS.map((o) => o.value))
const LEVEL_ALIAS_MAP = {
  L1: 'L1',
  L2: 'L2',
  L3: 'L3',
  M1: 'M1',
  M2: 'M2',
  Y1: 'Y1',
  Y2: 'Y2',
  Y3: 'Y3',
  '1ST YEAR': 'Y1',
  '2ND YEAR': 'Y2',
  '3RD YEAR': 'Y3',
}

const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/
const FULL_NAME_CHARS_RE = /^[\p{L} '-]+$/u
const REG_NUMBER_RE = /^[A-Z0-9/-]{4,30}$/
const EMAIL_LOCAL_RE = /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?$/
const EMAIL_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const OTP_NAME_RE = /^[\p{L}\p{M}]+(?: [\p{L}\p{M}]+)*$/u
const OTP_REG_RE = /^[0-9]{6,20}$/
const OTP_EMAIL_RE = /^(?=.{6,30}@)[a-z0-9]+(?:\.[a-z0-9]+)*@gmail\.com$/

export function validateOtpForm(raw, events) {
  const errors = {}
  const cleaned = {}

  const fullName = typeof raw.full_name === 'string' ? raw.full_name.normalize('NFKC').trim() : ''
  const nameLength = Array.from(fullName).length
  if (nameLength < 5 || nameLength > 50 || !OTP_NAME_RE.test(fullName)) {
    errors.full_name = 'Enter a name using letters and single spaces.'
  } else {
    cleaned.full_name = fullName
  }

  const registrationNumber =
    typeof raw.registration_number === 'string' ? raw.registration_number : ''
  if (!OTP_REG_RE.test(registrationNumber)) {
    errors.registration_number = 'Enter 6 to 20 ASCII digits.'
  } else {
    cleaned.registration_number = registrationNumber
  }

  const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : ''
  if (!/^[\x00-\x7f]*$/.test(email) || email.length > 254 || !OTP_EMAIL_RE.test(email)) {
    errors.email = 'Enter a valid Gmail address.'
  } else {
    cleaned.email = email
  }

  const availableEvent = Array.isArray(events)
    ? events.find((item) => item?.slug === raw.event && item.active === true)
    : null
  if (!availableEvent) {
    errors.event = 'Choose an open event.'
  } else {
    cleaned.event = availableEvent.slug
  }

  if (!SPECIALTY_OPTIONS.some((option) => option.value === raw.speciality)) {
    errors.speciality = 'Choose a specialty.'
  } else {
    cleaned.speciality = raw.speciality
  }

  const hasAcademicFields =
    Object.prototype.hasOwnProperty.call(raw, 'track') ||
    Object.prototype.hasOwnProperty.call(raw, 'level')
  const rawTrack = typeof raw.track === 'string' ? raw.track.trim().toUpperCase() : ''
  let track = ''
  if (!hasAcademicFields || (!rawTrack && raw.speciality !== 'INFORMATIQUE')) {
    track = 'LMD'
  } else if (VALID_TRACKS.has(rawTrack)) {
    track = rawTrack
    if (track === 'ING' && raw.speciality !== 'INFORMATIQUE') {
      errors.track = 'Choose a valid program.'
      track = ''
    }
  } else {
    errors.track = 'Choose a valid program.'
  }
  if (track) cleaned.track = track

  const rawLevel = typeof raw.level === 'string' ? raw.level.trim().toUpperCase() : ''
  if (track === 'ING') {
    if (!rawLevel || rawLevel === 'Y1') {
      cleaned.level = 'Y1'
    } else {
      errors.level = 'Choose your academic level.'
    }
  } else if (track === 'LMD') {
    if (!hasAcademicFields) {
      cleaned.level = null
    } else if (LMD_LEVEL_SET.has(rawLevel)) {
      cleaned.level = rawLevel
    } else {
      errors.level = 'Choose your academic level.'
    }
  }

  return {
    cleaned: Object.keys(errors).length === 0 ? cleaned : null,
    errors,
  }
}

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

  let canonicalTrack = ''
  if (raw.track === undefined || raw.track === null) {
    canonicalTrack = 'LMD'
  } else if (typeof raw.track === 'string') {
    const normalizedTrack = raw.track.trim().toUpperCase()
    if (!normalizedTrack) {
      if (canonicalSpec === 'INFORMATIQUE') {
        errors.track = 'Please select your program.'
      } else if (canonicalSpec) {
        canonicalTrack = 'LMD'
      }
    } else if (!VALID_TRACKS.has(normalizedTrack)) {
      errors.track = 'Please select a valid program.'
    } else if (normalizedTrack === 'ING' && canonicalSpec && canonicalSpec !== 'INFORMATIQUE') {
      errors.track = 'ING program is only available for Informatique.'
    } else {
      canonicalTrack = normalizedTrack
    }
  } else {
    errors.track = 'Please select a valid program.'
  }
  if (!errors.track && canonicalTrack) {
    cleaned.track = canonicalTrack
  }

  const rawLevel =
    typeof raw.level === 'string' ? raw.level.trim().toUpperCase().replace(/ {2,}/g, ' ') : ''
  const canonicalLevel = LEVEL_ALIAS_MAP[rawLevel]
  const activeTrack = canonicalTrack || 'LMD'
  const allowedLevels = activeTrack === 'ING' ? ING_LEVEL_SET : LMD_LEVEL_SET
  if (!canonicalLevel || !allowedLevels.has(canonicalLevel)) {
    errors.level =
      activeTrack === 'ING'
        ? 'Please select your ING year level.'
        : 'Please select your academic level.'
  } else {
    cleaned.level = canonicalLevel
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
