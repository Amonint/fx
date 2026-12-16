import { periodFor } from './universidad.mjs'

// Única fuente de fechas y periodos. «Hoy» es siempre la fecha de Ecuador (UTC-5, sin horario de verano).
export const TIME_ZONE = 'America/Guayaquil'
const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

export const ecuadorToday = (now = new Date()) => isoDay.format(now)
export const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
export const daysBetween = (since, until) => Math.round((Date.parse(`${until}T00:00:00Z`) - Date.parse(`${since}T00:00:00Z`)) / 86400000)

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const isDay = (s) => ISO_DAY.test(s ?? '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s

// Las fechas las calcula el código, nunca el modelo. Los rangos son inclusivos y «últimos N días» son días cerrados:
// «últimos 7 días» son los 7 que terminan ayer en Ecuador.
export function resolveDatePreset(preset, { since, until } = {}, now = new Date()) {
  if (preset === 'custom') {
    if (!isDay(since) || !isDay(until) || since > until) throw new Error('Rango de fechas inválido (usa AAAA-MM-DD, desde <= hasta).')
    return { since, until }
  }
  const [y, mo, d0] = ecuadorToday(now).split('-').map(Number)
  const day = (offset) => new Date(Date.UTC(y, mo - 1, d0 + offset)).toISOString().slice(0, 10)
  const month = (m, d) => new Date(Date.UTC(y, mo - 1 + m, d)).toISOString().slice(0, 10)
  if (preset === 'yesterday') return { since: day(-1), until: day(-1) }
  if (preset === 'this_month') return { since: month(0, 1), until: day(0) }
  if (preset === 'last_month') return { since: month(-1, 1), until: month(0, 0) }
  // Periodo académico en curso: de la apertura al cierre de admisión (nunca más allá de ayer).
  if (preset === 'academic') {
    const { apertura, cierre } = periodFor(ecuadorToday(now))
    const yesterday = day(-1)
    return { since: apertura, until: cierre < yesterday ? cierre : yesterday }
  }
  if (preset === 'maximum') return { since: '1970-01-01', until: day(0) }
  const length = { today: 1, last_7d: 7, last_30d: 30, last_90d: 90, last_6m: 182 }[preset]
  if (!length) throw new Error(`Periodo desconocido: ${preset}`)
  if (preset === 'today') return { since: day(0), until: day(0) }
  return { since: day(-length), until: day(-1) }
}

// Periodos del selector común (`?periodo=` en la URL y en /api/overview).
export const PERIODS = [['academic', 'Periodo académico en curso'], ['yesterday', 'Ayer'], ['last_7d', 'Últimos 7 días'], ['last_30d', 'Últimos 30 días'], ['last_90d', 'Últimos 90 días'],
  ['last_6m', 'Últimos 6 meses'], ['this_month', 'Este mes'], ['last_month', 'Mes pasado'], ['custom', 'Rango personalizado']]
export const DEFAULT_PERIOD = 'last_30d'

// Siempre días cerrados: nunca incluye hoy.
export function resolvePeriod(preset, range = {}, now = new Date()) {
  const name = preset || DEFAULT_PERIOD
  if (!PERIODS.some(([value]) => value === name)) throw new Error(`Periodo desconocido: ${name}`)
  const { since, until } = resolveDatePreset(name, range, now)
  const yesterday = addDays(ecuadorToday(now), -1)
  const end = until > yesterday ? yesterday : until
  if (since > end) throw new Error('Ese periodo todavía no tiene días cerrados (terminan ayer).')
  return { preset: name, since, until: end, days: daysBetween(since, end) + 1 }
}

// El periodo inmediatamente anterior, con el mismo número de días.
export const previousPeriod = ({ since, days }) => ({ since: addDays(since, -days), until: addDays(since, -1) })
