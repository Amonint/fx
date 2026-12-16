// Sincronización programada (hora de Ecuador) y manual. Un fallo en una fuente no detiene las demás.
import { evaluateAlerts } from './alerts.mjs'
import { appStore, getSetting, setSetting } from './appStore.mjs'
import { openDatabase } from './database.mjs'
import { syncMeta } from './sync/metaSync.mjs'
import { tregConfig } from './sync/tregClient.mjs'
import { recordSync, SOURCES } from './syncState.mjs'
import { addDays, ecuadorToday } from './today.mjs'

export const DEFAULT_SCHEDULE = { enabled: true, times: ['06:00', '12:00', '18:00'] }
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export const getSchedule = () => ({ ...DEFAULT_SCHEDULE, ...getSetting('sync_schedule', {}) })

export function saveSchedule({ enabled, times } = {}) {
  if (typeof enabled !== 'boolean' || !Array.isArray(times) || !times.length || times.length > 12 || !times.every((t) => TIME.test(t))) {
    throw new Error('Horario inválido: usa entre 1 y 12 horas con formato HH:MM.')
  }
  const schedule = { enabled, times: [...new Set(times)].sort() }
  setSetting('sync_schedule', schedule)
  return schedule
}

// Instantes programados (Ecuador es UTC-5 todo el año) alrededor de `now`, en orden.
const slots = (times, now) => [-1, 0, 1].flatMap((offset) => times.map((t) => new Date(`${addDays(ecuadorToday(now), offset)}T${t}:00-05:00`)))
export const lastSlot = (times, now = new Date()) => slots(times, now).filter((d) => d <= now).at(-1)
export const nextSlot = (times, now = new Date()) => slots(times, now).find((d) => d > now)

export function datasetRows(source) {
  const db = openDatabase(null)
  try {
    if (source === 'meta') return db.prepare('SELECT COUNT(*) AS n FROM meta_ad_insights').get().n
    if (source === 'crm') return db.prepare('SELECT COUNT(*) AS n FROM crm_leads').get().n
    return db.prepare('SELECT COUNT(*) AS n FROM pauta_redes WHERE network = ?').get(source).n
  } finally {
    db.close()
  }
}

// Solo Meta tiene conector real (cuando hay credenciales); el resto vuelve a leer los datos de demostración.
export function defaultConnectors() {
  const demo = (source) => () => ({ rows: datasetRows(source), demo: true })
  const connectors = Object.fromEntries(SOURCES.map((s) => [s, demo(s)]))
  const { token, actId } = tregConfig()
  if (token && actId) connectors.meta = () => syncMeta()
  return connectors
}

let running = null
export function syncAll({ trigger = 'manual', connectors = defaultConnectors() } = {}) {
  running ??= (async () => {
    const results = []
    for (const [source, connect] of Object.entries(connectors)) {
      const startedAt = new Date().toISOString()
      try {
        const { rows, demo = false } = await connect()
        recordSync({ source, rows, demo, trigger, startedAt })
        results.push({ source, status: 'ok', rows })
      } catch (error) {
        const message = String(error.message || error).slice(0, 300)
        recordSync({ source, status: 'error', error: message, trigger, startedAt })
        results.push({ source, status: 'error', error: message })
      }
    }
    evaluateAlerts()
    return results
  })().finally(() => { running = null })
  return running
}

export const syncHistory = (limit = 60) => appStore().prepare('SELECT * FROM sync_runs ORDER BY started_at DESC, id DESC LIMIT ?').all(limit).map((r) => ({ ...r }))

// Si la última hora programada no tiene ninguna corrida (servidor apagado a esa hora, por ejemplo), corre ahora.
export function dueNow(now = new Date()) {
  const { enabled, times } = getSchedule()
  if (!enabled) return false
  const last = appStore().prepare('SELECT MAX(started_at) AS at FROM sync_runs').get().at
  return !last || last < lastSlot(times, now).toISOString()
}

// ponytail: temporizador dentro del proceso web; arranca con la primera petición. Con varios procesos o sin tráfico
// tras un reinicio, usar un cron externo que llame a POST /api/sync/run.
export function startScheduler({ before = () => {} } = {}) {
  if (globalThis.__biScheduler) return
  const tick = () => {
    if (dueNow()) syncAll({ trigger: 'programada' }).catch((error) => console.error('Sincronización programada:', error.message))
  }
  globalThis.__biScheduler = setInterval(tick, 60_000)
  globalThis.__biScheduler.unref?.()
  try {
    before()
    tick()
  } catch (error) {
    console.error('Programador de sincronización:', error.message)
  }
}
