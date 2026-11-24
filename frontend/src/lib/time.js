const algiersDateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Algiers',
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const algiersTimeWithSecondsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Algiers',
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

export function formatAlgiersDateTime(
  isoUtc,
  { includeSeconds = false, tzLabel = 'Algiers' } = {},
) {
  if (!isoUtc) return ''
  const date = isoUtc instanceof Date ? isoUtc : new Date(isoUtc)
  if (Number.isNaN(date.getTime())) return ''
  const formatter = includeSeconds ? algiersTimeWithSecondsFormatter : algiersDateTimeFormatter
  return `${formatter.format(date)} (${tzLabel})`
}
