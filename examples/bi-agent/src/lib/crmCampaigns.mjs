// Campañas de HubSpot (correo, WhatsApp, asesor, eventos): sin gasto en redes. Solo cuenta lo registrado en HubSpot;
// el WhatsApp o el asesor fuera de HubSpot no se ve. Nada aquí es causal: es una comparación de grupos.
import { openDatabase } from './database.mjs'
import { NETWORK_NAMES } from './model.mjs'
import { resolvePeriod } from './period.mjs'
import { MATURITY_DAYS } from './universidad.mjs'

const SOURCES = { PAID_SOCIAL: 'Redes de pago', PAID_SEARCH: 'Búsqueda de pago', ORGANIC_SEARCH: 'Búsqueda orgánica', EMAIL_MARKETING: 'Correo', REFERRALS: 'Referidos', OFFLINE: 'Registro presencial', DIRECT_TRAFFIC: 'Tráfico directo', OTHER_CAMPAIGNS: 'Otras campañas', UNKNOWN: 'Desconocida' }
const rate = (n, d) => (d ? n / d : null)
const stats = (r) => ({
  people: r.people, qualified: r.qualified, applied: r.applied, enrolled: r.enrolled, matureEnrolled: r.matureEnrolled, mature: r.mature,
  qualifiedRate: rate(r.qualified, r.people), appliedRate: rate(r.applied, r.people), enrolledRate: rate(r.matureEnrolled, r.mature),
})
const AGG = 'COUNT(*) AS people, SUM(qualified) AS qualified, SUM(applied) AS applied, SUM(enrolled) AS enrolled, SUM(mature) AS mature, SUM(CASE WHEN mature = 1 THEN enrolled ELSE 0 END) AS matureEnrolled'

export function crmCampaigns(query = {}) {
  const period = resolvePeriod(query.periodo ?? 'last_90d', query)
  const params = { since: period.since, until: period.until }
  const db = openDatabase()
  try {
    const campaigns = db.prepare(`SELECT c.campaign_id AS id, c.name, c.channel, c.type, c.nivel,
        COUNT(DISTINCT t.person_id) AS recipients, SUM(t.delivered) AS delivered, SUM(t.opened) AS opened, SUM(t.replied) AS replied
      FROM crm_campaigns c LEFT JOIN crm_touches t ON t.campaign_id = c.campaign_id AND t.person_id IN (SELECT id FROM crm_leads WHERE date BETWEEN :since AND :until)
      GROUP BY c.campaign_id ORDER BY c.channel, c.name`).all(params)
    const result = campaigns.map((c) => {
      const recip = db.prepare(`SELECT ${AGG} FROM crm_leads WHERE date BETWEEN :since AND :until AND id IN (SELECT person_id FROM crm_touches WHERE campaign_id = :c)`).get({ ...params, c: c.id })
      // Grupo de comparación: personas del mismo nivel y periodo que no recibieron esa campaña.
      const others = db.prepare(`SELECT ${AGG} FROM crm_leads WHERE date BETWEEN :since AND :until AND (:n IS NULL OR nivel = :n) AND id NOT IN (SELECT person_id FROM crm_touches WHERE campaign_id = :c)`).get({ ...params, c: c.id, n: c.nivel })
      return { ...c, recipients: c.recipients, advanced: stats(recip), notReceived: stats(others) }
    })
    const without = db.prepare(`SELECT COALESCE(original_source, 'UNKNOWN') AS source, COUNT(*) AS people, SUM(qualified) AS qualified, SUM(enrolled) AS enrolled
      FROM crm_leads WHERE date BETWEEN :since AND :until AND network IS NULL GROUP BY source ORDER BY people DESC`).all(params)
      .map((r) => ({ ...r, label: SOURCES[r.source] ?? r.source }))
    return {
      period, maturityDays: MATURITY_DAYS, campaigns: result, withoutPaid: without.map((r) => ({ ...r })),
      warning: 'Solo se ven los toques registrados en HubSpot. El WhatsApp o el seguimiento de asesores fuera de HubSpot no aparece. Quienes recibieron una campaña pueden ser quienes ya estaban más interesados: la comparación no demuestra causa.',
    }
  } finally {
    db.close()
  }
}

// Cruce inverso: de una campaña de HubSpot a los anuncios de los que vinieron sus destinatarios.
export function crmCampaignOrigins(id, query = {}) {
  const period = resolvePeriod(query.periodo ?? 'last_90d', query)
  const db = openDatabase()
  try {
    const campaign = db.prepare('SELECT campaign_id AS id, name, channel FROM crm_campaigns WHERE campaign_id = :id').get({ id })
    if (!campaign) return null
    const rows = db.prepare(`SELECT l.network, l.campaign_name, l.ad_id, COUNT(*) AS people, SUM(l.qualified) AS qualified, SUM(l.enrolled) AS enrolled
      FROM crm_leads l WHERE l.date BETWEEN :since AND :until AND l.id IN (SELECT person_id FROM crm_touches WHERE campaign_id = :id)
      GROUP BY l.network, l.campaign_name, l.ad_id ORDER BY people DESC LIMIT 40`).all({ since: period.since, until: period.until, id })
    const ads = db.prepare('SELECT network, ad_id, MIN(ad_name) AS ad_name, MIN(adset_name) AS adset_name FROM pauta_diaria GROUP BY network, ad_id').all()
    const adName = new Map(ads.map((a) => [`${a.network}|${a.ad_id}`, a]))
    return {
      campaign, period,
      origins: rows.map((r) => ({
        network: r.network, networkName: r.network ? NETWORK_NAMES[r.network] : 'Sin pauta', campaign: r.campaign_name, adset: adName.get(`${r.network}|${r.ad_id}`)?.adset_name ?? null,
        ad: adName.get(`${r.network}|${r.ad_id}`)?.ad_name ?? null, people: r.people, qualified: r.qualified, enrolled: r.enrolled,
      })),
    }
  } finally {
    db.close()
  }
}

export function leadTouches(personId) {
  const db = openDatabase()
  try {
    return db.prepare('SELECT c.name, c.channel, t.date, t.delivered, t.opened, t.replied FROM crm_touches t JOIN crm_campaigns c USING (campaign_id) WHERE t.person_id = :id ORDER BY t.date').all({ id: personId }).map((r) => ({ ...r }))
  } finally {
    db.close()
  }
}
