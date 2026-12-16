// Preferencias de la cuenta de demostración. Sin Node: lo usan el cliente, la API y los tests.
export const SETTINGS_STORAGE_KEY = 'bi.userSettings'
export const APPEARANCE_STORAGE_KEY = 'bi.appearance'

export const DEMO_PROFILE = {
  name: 'Andrea Andrade',
  email: 'andrea@oderbiz.com',
  company: 'Oderbiz S.A.',
  title: 'Jefa de marketing',
  language: 'es-EC',
  timeZone: 'America/Guayaquil',
  currency: 'USD',
  dateFormat: 'd_mmm_yyyy',
  numberFormat: 'es-EC',
  weekStart: 'monday',
}

export const LANGUAGES = [
  { value: 'es-EC', label: 'Español (Ecuador)' },
  { value: 'es-ES', label: 'Español (España)' },
  { value: 'en', label: 'English' },
]

export const TIME_ZONES = [
  { value: 'America/Guayaquil', label: 'América/Guayaquil (UTC-5)' },
  { value: 'America/Bogota', label: 'América/Bogotá (UTC-5)' },
  { value: 'America/Mexico_City', label: 'América/Ciudad de México (UTC-6)' },
  { value: 'America/New_York', label: 'América/Nueva York' },
  { value: 'UTC', label: 'UTC' },
]

export const CURRENCIES = [
  { value: 'USD', label: 'USD — Dólar estadounidense' },
  { value: 'EUR', label: 'EUR — Euro' },
  { value: 'COP', label: 'COP — Peso colombiano' },
  { value: 'MXN', label: 'MXN — Peso mexicano' },
]

export const DATE_FORMATS = [
  { value: 'd_mmm_yyyy', label: '16 nov 2026' },
  { value: 'dmy', label: '16/11/2026' },
  { value: 'iso', label: '2026-11-16' },
]

export const NUMBER_FORMATS = [
  { value: 'es-EC', label: '1.234,56 (es-EC)' },
  { value: 'en-US', label: '1,234.56 (en-US)' },
]

export const NOTIFICATION_EVENTS = [
  { id: 'export_ready', label: 'Exportación lista', error: false },
  { id: 'export_failed', label: 'Exportación fallida', error: true },
  { id: 'sync_failed', label: 'Sincronización fallida', error: true },
  { id: 'access_expiring', label: 'Acceso a una conexión por vencer', error: true },
  { id: 'schedule_sent', label: 'Envío programado enviado', error: false },
  { id: 'schedule_failed', label: 'Envío programado fallido', error: true },
  { id: 'weekly_summary', label: 'Resumen semanal de la cuenta', error: false },
]

export const ERROR_NOTIFICATION_IDS = NOTIFICATION_EVENTS.filter((e) => e.error).map((e) => e.id)

export function defaultNotificationEvents() {
  return Object.fromEntries(NOTIFICATION_EVENTS.map((e) => [e.id, { app: e.error, email: e.error }]))
}

export function defaultNotifications() {
  return {
    email: DEMO_PROFILE.email,
    dndEnabled: true,
    dndStart: '22:00',
    dndEnd: '07:00',
    events: defaultNotificationEvents(),
  }
}

export const DEFAULT_EXPORT = {
  format: 'xlsx',
  csvSeparator: ';',
  csvEncoding: 'utf8-bom',
  headers: 'es',
  includeParamsSheet: true,
  includeTotals: false,
  filenamePattern: '{red}_{cuenta}_{nivel}_{desde}_a_{hasta}',
  retainDays: 30,
}

export const DEFAULT_APPEARANCE = {
  theme: 'system',
  density: 'comfortable',
  reduceMotion: false,
}

export function defaultUserSettings() {
  return {
    profile: { ...DEMO_PROFILE },
    export: { ...DEFAULT_EXPORT },
    notifications: defaultNotifications(),
    appearance: { ...DEFAULT_APPEARANCE },
  }
}

const PROFILE_KEYS = Object.keys(DEMO_PROFILE)
const EXPORT_KEYS = Object.keys(DEFAULT_EXPORT)
const APPEARANCE_KEYS = Object.keys(DEFAULT_APPEARANCE)
const EVENT_IDS = new Set(NOTIFICATION_EVENTS.map((e) => e.id))
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const bad = (message) => Object.assign(new Error(message), { status: 400 })
const pick = (src, keys, fallback) => {
  const out = { ...fallback }
  if (!src || typeof src !== 'object') return out
  for (const key of keys) if (src[key] !== undefined) out[key] = src[key]
  return out
}

function channels(value, fallback) {
  const src = value && typeof value === 'object' ? value : {}
  return {
    app: typeof src.app === 'boolean' ? src.app : fallback.app,
    email: typeof src.email === 'boolean' ? src.email : fallback.email,
  }
}

export function mergeNotifications(input) {
  const d = defaultNotifications()
  const src = input && typeof input === 'object' ? input : {}
  const events = defaultNotificationEvents()
  const incoming = src.events && typeof src.events === 'object' ? src.events : {}
  for (const id of EVENT_IDS) events[id] = channels(incoming[id], events[id])
  const email = typeof src.email === 'string' ? src.email.trim().toLowerCase() : d.email
  const dndStart = typeof src.dndStart === 'string' ? src.dndStart : d.dndStart
  const dndEnd = typeof src.dndEnd === 'string' ? src.dndEnd : d.dndEnd
  return {
    email,
    dndEnabled: typeof src.dndEnabled === 'boolean' ? src.dndEnabled : d.dndEnabled,
    dndStart,
    dndEnd,
    events,
  }
}

export function mergeUserSettings(input) {
  const d = defaultUserSettings()
  const src = input && typeof input === 'object' ? input : {}
  return {
    profile: pick(src.profile, PROFILE_KEYS, d.profile),
    export: pick(src.export, EXPORT_KEYS, d.export),
    notifications: mergeNotifications(src.notifications),
    appearance: pick(src.appearance, APPEARANCE_KEYS, d.appearance),
  }
}

export function validateUserSettings(input) {
  const s = mergeUserSettings(input)
  if (!s.profile.name.trim()) throw bad('Escribe el nombre.')
  if (s.profile.name.length > 80) throw bad('El nombre admite hasta 80 caracteres.')
  if (!MAIL.test(s.profile.email) || s.profile.email.length > 200) throw bad('Escribe un correo válido.')
  if (!LANGUAGES.some((l) => l.value === s.profile.language)) throw bad('Idioma desconocido.')
  if (!TIME_ZONES.some((z) => z.value === s.profile.timeZone)) throw bad('Zona horaria desconocida.')
  if (!CURRENCIES.some((c) => c.value === s.profile.currency)) throw bad('Moneda desconocida.')
  if (!DATE_FORMATS.some((f) => f.value === s.profile.dateFormat)) throw bad('Formato de fecha desconocido.')
  if (!NUMBER_FORMATS.some((f) => f.value === s.profile.numberFormat)) throw bad('Formato de números desconocido.')
  if (!['monday', 'sunday'].includes(s.profile.weekStart)) throw bad('El primer día de la semana debe ser lunes o domingo.')
  if (!['xlsx', 'csv'].includes(s.export.format)) throw bad('Formato de exportación desconocido.')
  if (![';', ',', '\t'].includes(s.export.csvSeparator)) throw bad('Separador de CSV desconocido.')
  if (!['utf8-bom', 'utf8'].includes(s.export.csvEncoding)) throw bad('Codificación de CSV desconocida.')
  if (!['es', 'tech', 'both'].includes(s.export.headers)) throw bad('Encabezados de columna desconocidos.')
  if (typeof s.export.filenamePattern !== 'string' || !s.export.filenamePattern.trim() || s.export.filenamePattern.length > 120) {
    throw bad('El patrón de nombre de archivo es obligatorio (hasta 120 caracteres).')
  }
  if (![7, 30, 90].includes(Number(s.export.retainDays))) throw bad('El historial se conserva 7, 30 o 90 días.')
  if (!MAIL.test(s.notifications.email) || s.notifications.email.length > 200) throw bad('Escribe un correo de notificaciones válido.')
  if (!TIME.test(s.notifications.dndStart) || !TIME.test(s.notifications.dndEnd)) throw bad('El horario de no molestar usa HH:MM.')
  if (!['light', 'dark', 'system'].includes(s.appearance.theme)) throw bad('Tema desconocido.')
  if (!['comfortable', 'compact'].includes(s.appearance.density)) throw bad('Densidad desconocida.')
  if (typeof s.appearance.reduceMotion !== 'boolean') throw bad('Reducir animaciones debe ser sí o no.')
  s.export.includeParamsSheet = Boolean(s.export.includeParamsSheet)
  s.export.includeTotals = Boolean(s.export.includeTotals)
  s.export.retainDays = Number(s.export.retainDays)
  s.profile.name = s.profile.name.trim()
  s.profile.company = String(s.profile.company ?? '').trim().slice(0, 80)
  s.profile.title = String(s.profile.title ?? '').trim().slice(0, 80)
  s.profile.email = s.profile.email.trim().toLowerCase()
  s.notifications.email = s.notifications.email.trim().toLowerCase()
  s.export.filenamePattern = s.export.filenamePattern.trim()
  return s
}

export function formatPreview(profile, sampleDate = '2026-11-16', sampleNumber = 1234.56) {
  const loc = profile.numberFormat === 'en-US' ? 'en-US' : 'es-EC'
  const number = sampleNumber.toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })
  const date = profile.dateFormat === 'iso'
    ? sampleDate
    : profile.dateFormat === 'dmy'
      ? sampleDate.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1')
      : new Date(`${sampleDate}T12:00:00-05:00`).toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil', day: 'numeric', month: 'short', year: 'numeric' })
  const money = `${profile.currency === 'USD' ? 'US$' : profile.currency} ${number}`
  return { number, date, money }
}

export function previewExportFilename(pattern, {
  format = 'xlsx', red = 'meta-ads', cuenta = 'oderbiz', nivel = 'por-campaña',
  desde = '2026-10-17', hasta = '2026-11-16', fecha = '2026-11-16',
} = {}) {
  const tokens = { red, cuenta, nivel, desde, hasta, fecha }
  const raw = String(pattern || DEFAULT_EXPORT.filenamePattern).replace(/\{(red|cuenta|nivel|desde|hasta|fecha)\}/g, (_, key) => tokens[key])
  const slug = raw.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')
  return `${slug}.${format === 'csv' ? 'csv' : 'xlsx'}`
}

export function resolveDark(theme, mediaDark) {
  return theme === 'dark' || (theme === 'system' && mediaDark)
}

export function applyAppearance(appearance) {
  if (typeof document === 'undefined') return
  const next = { ...DEFAULT_APPEARANCE, ...appearance }
  const dark = resolveDark(next.theme, window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.dataset.density = next.density === 'compact' ? 'compact' : 'comfortable'
  if (next.reduceMotion) document.documentElement.dataset.reduceMotion = '1'
  else delete document.documentElement.dataset.reduceMotion
}
