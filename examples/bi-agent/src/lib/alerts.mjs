// Alertas calculadas desde los datos: CPL sobre umbral, anuncio con gasto y sin leads, sincronización fallida.
// Se evalúan siempre sobre todos los datos; lo que ve cada usuario se recorta al listar.
import { currentAccess } from './access.mjs'
import { appStore, getSetting, setSetting } from './appStore.mjs'
import { openDatabase } from './database.mjs'
import { resolveDatePreset } from './export-catalog.mjs'
import { PAUTA_CPL } from './metrics.mjs'
import { ecuadorToday } from './today.mjs'

export const DEFAULT_THRESHOLDS = { cplMax: 20, minSpendNoLeads: 50 }
// Objetivos que no buscan formularios: su CPL y sus «cero leads» no dicen nada. NULL (Meta) cuenta como captación.
export const NON_LEAD_OBJECTIVES = ['BRAND_AWARENESS', 'REACH', 'VIDEO_VIEWS', 'ENGAGEMENT', 'TRAFFIC', 'WEBSITE_VISITS', 'WEBSITE_CONVERSIONS']
export const NETWORK_NAMES = { meta: 'Meta Ads', tiktok: 'TikTok Ads', linkedin: 'LinkedIn Ads', x: 'X Ads', instagram: 'Instagram', crm: 'CRM' }
const money = (v) => `$${v.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })}`

export const getThresholds = () => ({ ...DEFAULT_THRESHOLDS, ...getSetting('alert_thresholds', {}) })

export function saveThresholds({ cplMax, minSpendNoLeads } = {}) {
  const next = { cplMax: Number(cplMax), minSpendNoLeads: Number(minSpendNoLeads) }
  if (!Object.values(next).every((v) => Number.isFinite(v) && v > 0)) throw new Error('Los umbrales deben ser números mayores que cero.')
  setSetting('alert_thresholds', next)
  return next
}

// Condiciones de los últimos 7 días cerrados (hasta ayer), la misma ventana que usa el informe del día.
function conditions(now) {
  const { since, until } = resolveDatePreset('last_7d', {}, now)
  const { cplMax, minSpendNoLeads } = getThresholds()
  const today = ecuadorToday(now)
  const goals = appStore().prepare("SELECT network, campaign_name, target FROM goals WHERE metric = 'cpl' AND since <= ? AND until >= ?").all(today, today)
  const out = []
  const db = openDatabase(null)
  try {
    const metaTargets = new Map(db.prepare('SELECT campaign_name, AVG(target_cpl) AS target FROM meta_ad_insights WHERE target_cpl > 0 GROUP BY campaign_name').all().map((r) => [r.campaign_name, r.target]))
    const campaigns = db.prepare(`SELECT network, campaign_name, MAX(objective) AS objective, ${PAUTA_CPL} AS cpl FROM pauta_diaria WHERE date BETWEEN ? AND ? GROUP BY network, campaign_name HAVING SUM(leads) > 0`).all(since, until)
    for (const c of campaigns) {
      // El umbral más específico gana: meta de la campaña, objetivo fijado en Meta, meta de la red, umbral general.
      const own = goals.find((g) => g.campaign_name === c.campaign_name && (!g.network || g.network === c.network))
      // Una meta de CPL puesta a mano en la campaña manda sobre su objetivo.
      if (!own && NON_LEAD_OBJECTIVES.includes(c.objective)) continue
      const meta = c.network === 'meta' ? metaTargets.get(c.campaign_name) : undefined
      const network = goals.find((g) => !g.campaign_name && g.network === c.network)
      const [limit, source] = own ? [own.target, 'meta de la campaña'] : meta ? [meta, 'objetivo de la campaña'] : network ? [network.target, 'meta de la red'] : [cplMax, 'umbral general']
      if (c.cpl <= limit) continue
      out.push({
        key: `cpl|${c.network}|${c.campaign_name}`, kind: 'cpl', severity: c.cpl > limit * 1.3 ? 'alta' : 'media', network: c.network, campaign: c.campaign_name,
        message: `CPL de ${money(c.cpl)} en «${c.campaign_name}» (${NETWORK_NAMES[c.network]}), sobre ${money(limit)} (${source}), últimos 7 días cerrados.`,
      })
    }
    // SUM(leads) = 0 deja fuera a las redes que no reportan leads (NULL).
    const ads = db.prepare('SELECT network, campaign_name, adset_name, ad_name, SUM(spend) AS spend FROM pauta_diaria WHERE date BETWEEN ? AND ? AND (objective IS NULL OR objective NOT IN (SELECT value FROM json_each(?))) GROUP BY network, campaign_name, adset_name, ad_name HAVING SUM(leads) = 0 AND SUM(spend) >= ?').all(since, until, JSON.stringify(NON_LEAD_OBJECTIVES), minSpendNoLeads)
    for (const a of ads) {
      out.push({
        key: `sin_leads|${a.network}|${a.campaign_name}|${a.adset_name}|${a.ad_name}`, kind: 'sin_leads', severity: 'media', network: a.network, campaign: a.campaign_name,
        message: `«${a.ad_name}» (${a.adset_name}, ${NETWORK_NAMES[a.network]}) gastó ${money(a.spend)} sin generar leads en los últimos 7 días cerrados.`,
      })
    }
  } finally {
    db.close()
  }
  for (const run of appStore().prepare('SELECT source, status, error FROM sync_runs WHERE id IN (SELECT MAX(id) FROM sync_runs GROUP BY source)').all()) {
    if (run.status === 'error') out.push({ key: `sync|${run.source}`, kind: 'sync', severity: 'alta', network: run.source, campaign: null, message: `La sincronización de ${NETWORK_NAMES[run.source]} falló: ${run.error}` })
  }
  return out
}

// Abre las alertas nuevas, actualiza las vigentes y marca como resueltas las que dejaron de cumplirse.
export function evaluateAlerts({ now = new Date() } = {}) {
  const found = conditions(now)
  const db = appStore()
  const stamp = now.toISOString()
  const upsert = db.prepare(`INSERT INTO alerts (dedupe_key, kind, severity, network, campaign_name, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(dedupe_key) DO UPDATE SET severity = excluded.severity, message = excluded.message,
      created_at = CASE WHEN resolved_at IS NULL THEN created_at ELSE excluded.created_at END, resolved_at = NULL`)
  db.exec('BEGIN')
  try {
    for (const a of found) upsert.run(a.key, a.kind, a.severity, a.network, a.campaign, a.message, stamp)
    db.prepare('UPDATE alerts SET resolved_at = ? WHERE resolved_at IS NULL AND dedupe_key NOT IN (SELECT value FROM json_each(?))').run(stamp, JSON.stringify(found.map((a) => a.key)))
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

// Un usuario restringido solo ve alertas de campañas presentes en su recorte (openDatabase ya lo aplica).
export function listAlerts({ access = currentAccess(), resolved = 20 } = {}) {
  const db = appStore()
  const open = db.prepare("SELECT * FROM alerts WHERE resolved_at IS NULL ORDER BY CASE severity WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, created_at DESC, id").all()
  const closed = db.prepare('SELECT * FROM alerts WHERE resolved_at IS NOT NULL ORDER BY resolved_at DESC LIMIT ?').all(resolved)
  let visible = () => true
  if (access) {
    const pauta = openDatabase(access)
    try {
      const keys = new Set(pauta.prepare('SELECT DISTINCT network, campaign_name FROM pauta_diaria').all().map((r) => `${r.network}|${r.campaign_name}`))
      visible = (a) => keys.has(`${a.network}|${a.campaign_name}`)
    } finally {
      pauta.close()
    }
  }
  const clean = (rows) => rows.filter(visible).map((r) => ({ ...r }))
  return { open: clean(open), resolved: clean(closed) }
}
