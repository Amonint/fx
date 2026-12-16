// Cruce pauta contra CRM por campaña ya atribuida (ver ingest.mjs). La usan la vista CRM y el feed de Power BI.
import { openDatabase, scopePauta } from './database.mjs'
import { PAUTA_CPL } from './metrics.mjs'

// Devuelve una fila por campaña. `atribuible` es el mismo criterio de pauta_crm. match: 'ambos' | 'solo_pauta' | 'solo_crm'.
// El CRM se atribuye por fecha de ingreso del lead (cohorte); las matrículas son las de esos leads.
// Con `networks` (permisos) no se devuelven campañas solo del CRM, porque no tienen red.
export function crossPautaCrm({ since, until, networks } = {}) {
  const db = openDatabase()
  try {
    if (networks) scopePauta(db, networks)
    return db.prepare(`
      WITH p AS (
        SELECT campaign_name, group_concat(DISTINCT network) AS networks, SUM(spend) AS spend, SUM(impressions) AS impressions,
               SUM(clicks) AS clicks, SUM(leads) AS platform_leads, ${PAUTA_CPL} AS cpl
        FROM pauta_diaria WHERE date BETWEEN :since AND :until GROUP BY campaign_name
      ), c AS (
        SELECT campaign_name, COUNT(*) AS crm_leads, SUM(enrolled) AS enrollments, SUM(contacted) AS contacted, SUM(qualified) AS qualified,
               SUM(applied) AS applicants, SUM(estado = 'descartado') AS discarded, SUM(match_method = 'nombre') AS weak_matches,
               SUM(match_method = 'sin_atribucion') AS unattributed
        FROM crm_leads WHERE date BETWEEN :since AND :until GROUP BY campaign_name
      ), k AS (SELECT DISTINCT campaign_name FROM crm_leads)
      SELECT campaign_name, p.networks, p.spend, p.impressions, p.clicks, p.platform_leads, p.cpl, c.crm_leads, c.enrollments,
             c.contacted, c.qualified, c.applicants, c.discarded, c.weak_matches, c.unattributed,
             p.spend IS NOT NULL AND campaign_name IN (SELECT campaign_name FROM k) AS atribuible,
             p.spend / NULLIF(c.crm_leads, 0) AS cost_per_crm_lead, p.spend / NULLIF(c.qualified, 0) AS cost_per_qualified,
             p.spend / NULLIF(c.applicants, 0) AS cost_per_applicant, p.spend / NULLIF(c.enrollments, 0) AS cost_per_enrollment,
             CASE WHEN p.spend IS NULL THEN 'solo_crm' WHEN c.crm_leads IS NULL THEN 'solo_pauta' ELSE 'ambos' END AS match
      FROM p ${networks ? 'LEFT' : 'FULL OUTER'} JOIN c USING (campaign_name)
      ORDER BY p.spend DESC, campaign_name
    `).all({ since, until }).map((row) => ({ ...row }))
  } finally {
    db.close()
  }
}
