// «Hoy» es siempre la fecha de Ecuador (UTC-5, sin horario de verano), no la de UTC ni la del servidor.
export const TIME_ZONE = 'America/Guayaquil'
const format = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

export const ecuadorToday = (now = new Date()) => format.format(now)
export const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
export const daysBetween = (since, until) => Math.round((Date.parse(`${until}T00:00:00Z`) - Date.parse(`${since}T00:00:00Z`)) / 86400000)
