// Tendencia diaria de una campaña para el panel lateral de Campañas (pauta y leads del CRM).
// ponytail: conserva la ruta de la antigua comparativa porque auth.mjs ya la permite a usuarios de solo lectura; renombrar en la ola 2.
import { openDatabase } from '../../lib/database.mjs'
import { resolvePeriod } from '../../lib/period.mjs'

export async function GET({ url }: { url: URL }) {
  const [campaign, periodo, since, until] = ['campaign', 'periodo', 'since', 'until'].map((k) => url.searchParams.get(k) ?? undefined)
  let period
  try {
    if (!campaign) throw new Error('Falta la campaña.')
    period = resolvePeriod(periodo, { since, until })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
  const db = openDatabase() // recorta según los permisos de la petición
  try {
    return Response.json(db.prepare(`
      SELECT date, SUM(spend) AS spend, SUM(crmLeads) AS crmLeads FROM (
        SELECT date, spend, 0 AS crmLeads FROM pauta_diaria WHERE campaign_name = :campaign
        UNION ALL SELECT date, 0, 1 FROM crm_leads WHERE campaign_name = :campaign
      ) WHERE date BETWEEN :since AND :until GROUP BY date ORDER BY date
    `).all({ campaign: campaign!, since: period.since, until: period.until }))
  } finally {
    db.close()
  }
}
