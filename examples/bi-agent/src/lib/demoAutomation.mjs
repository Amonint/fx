// Datos de DEMOSTRACIÓN para que sincronización, metas y alertas no abran vacías. Se siembran una sola vez:
// lo que el usuario borre o cambie después no vuelve a crearse. Las cifras salen de pauta_diaria y crm_leads.
import { evaluateAlerts } from './alerts.mjs'
import { appStore, getSetting, setSetting } from './appStore.mjs'
import { openDatabase } from './database.mjs'
import { PAUTA_CPL } from './metrics.mjs'
import { createGoal } from './pacing.mjs'
import { getSchedule } from './syncEngine.mjs'
import { SOURCES } from './syncState.mjs'
import { addDays, ecuadorToday } from './today.mjs'

const FLAG = 'demo_automation'
const isEmpty = (table) => !appStore().prepare(`SELECT 1 FROM ${table} LIMIT 1`).get()

function seedHistory(db, now) {
  const { times } = getSchedule()
  const today = ecuadorToday(now)
  const runs = []
  for (let offset = -5; offset <= 0; offset++) {
    for (const time of times) {
      const at = new Date(`${addDays(today, offset)}T${time}:00-05:00`)
      if (at <= now) runs.push(at)
    }
  }
  const count = {
    meta: db.prepare('SELECT COUNT(*) AS n FROM meta_ad_insights WHERE date BETWEEN ? AND ?'),
    crm: db.prepare('SELECT COUNT(*) AS n FROM crm_leads WHERE date BETWEEN ? AND ?'),
    network: db.prepare('SELECT COUNT(*) AS n FROM pauta_redes WHERE date BETWEEN ? AND ? AND network = ?'),
  }
  // Dos fallos antiguos, ya recuperados: la corrida más reciente de cada fuente queda correcta.
  const failures = new Map([[`tiktok|${runs.length - 3}`, 'TikTok no respondió a tiempo (simulado).'], [`linkedin|${runs.length - 7}`, 'LinkedIn devolvió 429: demasiadas peticiones (simulado).']])
  const insert = appStore().prepare("INSERT INTO sync_runs (source, started_at, finished_at, status, rows, error, demo, trigger_kind) VALUES (?, ?, ?, ?, ?, ?, 1, 'programada')")
  const alert = appStore().prepare("INSERT OR IGNORE INTO alerts (dedupe_key, kind, severity, network, message, created_at, resolved_at) VALUES (?, 'sync', 'alta', ?, ?, ?, ?)")
  runs.forEach((at, i) => {
    for (const source of SOURCES) {
      const error = failures.get(`${source}|${i}`) ?? null
      const range = [addDays(ecuadorToday(at), -7), ecuadorToday(at)]
      const rows = error ? null : (count[source] ?? count.network).get(...range, ...(count[source] ? [] : [source])).n
      insert.run(source, at.toISOString(), new Date(at.getTime() + 40_000).toISOString(), error ? 'error' : 'ok', rows, error)
      if (error) alert.run(`demo-sync|${source}|${at.toISOString()}`, source, `La sincronización de ${source === 'tiktok' ? 'TikTok Ads' : 'LinkedIn Ads'} falló: ${error}`, at.toISOString(), (runs[i + 1] ?? now).toISOString())
    }
  })
}

// Metas del mes en curso a partir del ritmo de los 30 días anteriores, con factores distintos para que haya
// campañas al día, atrasadas y pasadas.
function seedGoals(db, today) {
  const since = `${today.slice(0, 7)}-01`
  const [year, month] = today.split('-').map(Number)
  const until = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
  const days = Number(until.slice(8))
  const past = db.prepare(`SELECT network, campaign_name, SUM(spend) AS spend, SUM(leads) AS leads, ${PAUTA_CPL} AS cpl FROM pauta_diaria WHERE date BETWEEN ? AND ? GROUP BY network, campaign_name HAVING SUM(spend) > 0 ORDER BY SUM(spend) DESC`).all(addDays(today, -30), addDays(today, -1))
  const monthly = (v, factor) => Math.max(1, Math.round((v / 30) * days * factor))
  const ids = []
  const goal = (g) => ids.push(createGoal({ ...g, since, until }))
  const meta = past.filter((c) => c.network === 'meta' && c.leads > 0)
  meta.forEach((c, i) => goal({ network: 'meta', campaign_name: c.campaign_name, metric: 'leads', target: monthly(c.leads, [1.25, 1, 0.8][i % 3]) }))
  if (meta[0]) goal({ network: 'meta', campaign_name: meta[0].campaign_name, metric: 'cpl', target: Math.round(meta[0].cpl * 0.9 * 100) / 100 })
  for (const [network, factor] of [['meta', 1], ['google', 1.1], ['tiktok', 1.2], ['linkedin', 0.85]]) {
    const spend = past.filter((c) => c.network === network).reduce((s, c) => s + c.spend, 0)
    if (spend) goal({ network, metric: 'spend', target: monthly(spend, factor) })
  }
  setSetting('demo_goal_ids', ids)
}

export function ensureDemoAutomation(now = new Date()) {
  if (getSetting(FLAG)) return
  const db = openDatabase(null)
  try {
    const today = ecuadorToday(now)
    const fresh = isEmpty('alerts')
    if (isEmpty('goals')) seedGoals(db, today)
    if (isEmpty('sync_runs')) seedHistory(db, now)
    if (fresh) {
      // Primero como estaba hace dos semanas y luego hoy: lo que ya no se cumple queda como resuelto.
      evaluateAlerts({ now: new Date(now.getTime() - 14 * 86400000) })
      evaluateAlerts({ now })
    }
    setSetting(FLAG, true)
  } finally {
    db.close()
  }
}
