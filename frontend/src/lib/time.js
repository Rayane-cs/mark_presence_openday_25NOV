const algiersFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Algiers',
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function formatAlgiersDateTime(isoUtc) {
  if (!isoUtc) return ''
  const date = new Date(isoUtc)
  if (Number.isNaN(date.getTime())) return ''
  return `${algiersFormatter.format(date)} (Algiers)`
}
