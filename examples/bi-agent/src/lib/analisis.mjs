// Análisis del CRM por dimensión genérica: tiempo al primer contacto y costo por calificado campaña x conjunto.
import { openDatabase } from './database.mjs'
import { resolvePeriod } from './period.mjs'

const BY = { centro: 'centro', asesor: 'advisor' }

// Horas al primer contacto por dimensión (centro, asesor): mediana, % dentro de 24 h y % nunca contactado.
export function contactTimes(query = {}) {
  const period = resolvePeriod(query.periodo ?? 'last_90d', query)
  const params = { since: period.since, until: period.until }
  const db = openDatabase()
  try {
    const out = { period }
    for (const [name, column] of Object.entries(BY)) {
      out[name] = db.prepare(`SELECT ${column} AS label, COUNT(*) AS leads, SUM(contacted) AS contacted, SUM(CASE WHEN first_contact_hours <= 24 THEN 1 ELSE 0 END) AS within24, AVG(first_contact_hours) AS avgHours
        FROM crm_leads WHERE date BETWEEN :since AND :until AND ${column} IS NOT NULL GROUP BY ${column} ORDER BY avgHours IS NULL, avgHours DESC`).all(params).map((r) => ({
        label: r.label, leads: r.leads, contactedRate: r.contacted / r.leads, within24Rate: r.within24 / r.leads, avgHours: r.avgHours,
      }))
      // Mediana aparte: SQLite no la trae.
      for (const row of out[name]) {
        const h = db.prepare(`SELECT first_contact_hours AS h FROM crm_leads WHERE date BETWEEN :since AND :until AND ${column} = :v AND first_contact_hours IS NOT NULL ORDER BY h`).all({ ...params, v: row.label }).map((r) => r.h)
        row.medianHours = h.length ? h[Math.floor(h.length / 2)] : null
      }
    }
    return out
  } finally {
    db.close()
  }
}

// Costo por lead calificado de cada conjunto dentro de cada campaña: solo celdas con muestra mínima.
export function heatmap(query = {}) {
  const period = resolvePeriod(query.periodo ?? 'last_90d', query)
  const minQualified = Math.max(1, Number(query.min) || 5)
  const params = { since: period.since, until: period.until }
  const red = query.red ? ' AND network = :red' : ''
  if (query.red) params.red = String(query.red)
  const db = openDatabase()
  try {
    const spend = db.prepare(`SELECT network, campaign_id, campaign_name, adset_id, adset_name, SUM(spend) AS spend FROM pauta_diaria WHERE date BETWEEN :since AND :until${red} GROUP BY network, campaign_id, adset_id HAVING SUM(spend) > 0`).all(params)
    const crm = db.prepare(`SELECT network, campaign_id, adset_id, SUM(qualified) AS qualified, COUNT(*) AS leads FROM crm_leads WHERE date BETWEEN :since AND :until AND adset_id IS NOT NULL${red} GROUP BY network, campaign_id, adset_id`).all(params)
    const q = new Map(crm.map((r) => [`${r.network}|${r.campaign_id}|${r.adset_id}`, r]))
    const cells = spend.map((s) => {
      const c = q.get(`${s.network}|${s.campaign_id}|${s.adset_id}`)
      const qualified = c?.qualified ?? 0
      return { network: s.network, campaign: s.campaign_name, adset: s.adset_name, spend: s.spend, qualified, leads: c?.leads ?? 0, cost: qualified >= minQualified ? s.spend / qualified : null }
    }).filter((c) => c.leads > 0)
    return { period, minQualified, cells }
  } finally {
    db.close()
  }
}
