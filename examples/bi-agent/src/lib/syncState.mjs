// Frescura de los datos: última sincronización por fuente.
import { appStore } from './appStore.mjs'
import { openDatabase } from './database.mjs'

export const SOURCES = ['meta', 'google', 'tiktok', 'linkedin', 'x', 'crm']

export function recordSync({ source, status = 'ok', rows = null, error = null, startedAt = new Date().toISOString(), demo = false, trigger = 'manual' }) {
  if (!SOURCES.includes(source)) throw new Error(`Fuente desconocida: ${source}`)
  appStore().prepare('INSERT INTO sync_runs (source, started_at, finished_at, status, rows, error, demo, trigger_kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(source, startedAt, new Date().toISOString(), status, rows, error, demo ? 1 : 0, trigger)
}

// Sin corridas registradas, la fecha es la de la carga de los datos de demostración (demo: true).
export function getFreshness() {
  const db = openDatabase()
  let seededAt
  try { seededAt = db.prepare("SELECT value FROM __seed WHERE key = 'synced_at'").get()?.value ?? null } finally { db.close() }
  const lastOk = appStore().prepare("SELECT finished_at, demo FROM sync_runs WHERE source = ? AND status = 'ok' ORDER BY finished_at DESC LIMIT 1")
  const lastRun = appStore().prepare('SELECT status, error FROM sync_runs WHERE source = ? ORDER BY id DESC LIMIT 1')
  const sources = SOURCES.map((source) => {
    const ok = lastOk.get(source)
    const syncedAt = ok?.finished_at
    const run = lastRun.get(source)
    return { source, syncedAt: syncedAt ?? seededAt, demo: !ok || Boolean(ok.demo), status: run?.status ?? 'ok', error: run?.error ?? null }
  })
  return { sources, lastSyncedAt: sources.map((s) => s.syncedAt).filter(Boolean).sort().at(-1) ?? null }
}

// ---- Contrato /api/sources (tipos en model.d.ts). ----
const ADS = ['inicio', 'tablero', 'campanas']
const CATALOG = [
  ['meta', 'Meta Ads', 'ads', ADS], ['google', 'Google Ads', 'ads', ADS], ['tiktok', 'TikTok Ads', 'ads', ADS], ['linkedin', 'LinkedIn Ads', 'ads', ADS], ['x', 'X Ads', 'ads', ADS],
  ['instagram', 'Instagram (orgánico)', 'organic', ADS], ['crm', 'CRM (HubSpot sintético)', 'crm', ['inicio', 'tablero', 'campanas']],
  // Sin conector todavía: se muestran como «No conectado», nunca simulados.
  ['whatsapp', 'WhatsApp', 'messaging', null],
]
export const STALE_MS = 24 * 3600_000

export function listSources({ access = null, now = Date.now() } = {}) {
  const { sources } = getFreshness()
  const synced = new Map(sources.map((s) => [s.source, s]))
  // Instagram no tiene sincronización propia: sus datos son los de la carga de demostración.
  const db = openDatabase()
  let seededAt
  try { seededAt = db.prepare("SELECT value FROM main.__seed WHERE key = 'synced_at'").get()?.value ?? null } finally { db.close() }
  synced.set('instagram', { syncedAt: seededAt, demo: true, status: 'ok', error: null })
  // Un usuario recortado ve sus redes y el CRM de sus campañas.
  const visible = (id) => !access || access.scopes.some((s) => s.network === id) || (id === 'crm' && access.scopes.some((s) => s.network !== 'instagram'))

  return CATALOG.filter(([id]) => visible(id)).map(([id, name, kind, usedIn]) => {
    if (!usedIn) return { id, name, kind, status: 'not_connected', demo: false, dataThrough: null, error: null, usedIn: [] }
    const s = synced.get(id)
    const status = s.status === 'error' ? 'error' : !s.syncedAt || now - Date.parse(s.syncedAt) > STALE_MS ? 'stale' : 'ok'
    return { id, name, kind, status, demo: s.demo, dataThrough: s.syncedAt ?? null, error: status === 'error' ? s.error : null, usedIn: [...usedIn] }
  })
}
