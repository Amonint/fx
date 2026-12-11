// Única fuente de formato: es-EC, dinero como «US$ 1.234,50», hora de Ecuador. null o undefined se muestran «—».
import { TIME_ZONE } from './period.mjs'

const missing = (v) => v === null || v === undefined || Number.isNaN(v)

export const number = (v, decimals = 0) => (missing(v) ? '—' : Number(v).toLocaleString('es-EC', { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: 'always' }))
export const count = (v) => number(v, 0)
export const money = (v, decimals = 2) => (missing(v) ? '—' : `US$ ${number(v, decimals)}`)
export const percent = (part, whole) => (missing(part) || !whole ? '—' : `${((part / whole) * 100).toLocaleString('es-EC', { maximumFractionDigits: 1 })} %`)

export const when = (iso) => (iso ? new Date(iso).toLocaleString('es-EC', { timeZone: TIME_ZONE, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')
// Para días AAAA-MM-DD: se anclan al mediodía de Ecuador para que no cambien de fecha.
const day = (iso, options) => (iso ? new Date(`${iso}T12:00:00-05:00`).toLocaleDateString('es-EC', { timeZone: TIME_ZONE, ...options }) : '—')
export const dayLabel = (iso) => day(iso, { weekday: 'long', day: 'numeric', month: 'long' })
export const shortDate = (iso) => day(iso, { day: 'numeric', month: 'short', year: 'numeric' })
export const dateRange = ({ since, until }) => (since === until ? shortDate(since) : `${shortDate(since)} – ${shortDate(until)}`)
