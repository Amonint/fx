import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { runExport } from './exportRunner.mjs'
import { appStore, getSetting, setSetting } from './appStore.mjs'

const hash = (token) => createHash('sha256').update(token).digest('hex')
const bad = (message, status = 400) => Object.assign(new Error(message), { status })

// --- Integración Power BI: un token por instalación; se guarda solo su hash y se muestra una vez.
export function powerbiStatus() {
  const s = getSetting('powerbi', { enabled: false })
  return { enabled: !!s.enabled, tokenHint: s.hint ?? null, tokenCreatedAt: s.createdAt ?? null }
}

export function powerbiSet(action) {
  if (action === 'disable') { setSetting('powerbi', { enabled: false }); return { ...powerbiStatus() } }
  if (action !== 'enable' && action !== 'rotate') throw bad('Acción desconocida.')
  const token = randomBytes(24).toString('hex')
  setSetting('powerbi', { enabled: true, hash: hash(token), hint: `…${token.slice(-4)}`, createdAt: new Date().toISOString() })
  return { ...powerbiStatus(), token } // el token completo solo se devuelve aquí
}

export function verifyToken(token) {
  const s = getSetting('powerbi', { enabled: false })
  if (!s.enabled || !token) return false
  const a = Buffer.from(hash(token)), b = Buffer.from(s.hash)
  return a.length === b.length && timingSafeEqual(a, b)
}

// --- Feeds: un spec de exportación guardado. Las fechas son relativas, así que cada consulta trae datos al día.
const row = (r) => ({ id: r.id, name: r.name, spec: JSON.parse(r.spec_json), createdAt: r.created_at, lastPulledAt: r.last_pulled_at, pulls: r.pulls, lastRows: r.last_rows })

export function listFeeds() {
  return appStore().prepare('SELECT * FROM feeds ORDER BY created_at DESC').all().map(row)
}

export function getFeed(id) {
  const r = appStore().prepare('SELECT * FROM feeds WHERE id = ?').get(id)
  return r ? row(r) : null
}

export function createFeed({ name, spec }) {
  const clean = typeof name === 'string' ? name.trim().slice(0, 80) : ''
  if (!clean) throw bad('Ponle un nombre al feed.')
  if (!spec || typeof spec !== 'object') throw bad('Falta la configuración del feed.')
  if (spec.datePreset === 'custom') throw bad('Un feed necesita un rango relativo (ej. Último mes), no fechas fijas.')
  const { rows } = runExport(spec) // valida el spec ejecutándolo
  const id = randomBytes(6).toString('hex')
  appStore().prepare('INSERT INTO feeds (id, name, spec_json, created_at, last_rows) VALUES (?, ?, ?, ?, ?)').run(id, clean, JSON.stringify(spec), new Date().toISOString(), rows.length)
  return getFeed(id)
}

export function deleteFeed(id) {
  return appStore().prepare('DELETE FROM feeds WHERE id = ?').run(id).changes > 0
}

export function pullFeed(id, { record = true } = {}) {
  const feed = getFeed(id)
  if (!feed) throw bad('Feed no encontrado.', 404)
  const result = runExport(feed.spec)
  if (record) appStore().prepare('UPDATE feeds SET last_pulled_at = ?, pulls = pulls + 1, last_rows = ? WHERE id = ?').run(new Date().toISOString(), result.rows.length, id)
  return result
}
