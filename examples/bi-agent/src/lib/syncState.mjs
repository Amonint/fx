// Frescura de los datos: última sincronización por fuente.
import { appStore } from './appStore.mjs'
import { openDatabase } from './database.mjs'

export const SOURCES = ['meta', 'tiktok', 'linkedin', 'x', 'crm']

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
