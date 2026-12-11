// Datos de la vista CRM: embudo, rankings y cruce con la pauta. El recorte por permisos lo aplica openDatabase.
import { crossPautaCrm } from './crm.mjs'
import { openDatabase } from './database.mjs'
import { resolveDatePreset } from './export-catalog.mjs'

const DIMENSIONS = ['zona', 'ciudad', 'centro', 'carrera']
const sum = (rows, key) => rows.reduce((total, row) => total + (row[key] ?? 0), 0)

export function crmSummary({ preset = 'last_90d', since, until } = {}) {
  const period = resolveDatePreset(preset, { since, until })
  const cross = crossPautaCrm(period)
  const db = openDatabase()
  let stages, rankings
  try {
    const where = 'FROM crm_leads WHERE date BETWEEN :since AND :until'
    // Etapas acumuladas: un matriculado también pasó por contactado e inscrito.
    stages = { ...db.prepare(`SELECT COUNT(*) AS leads, COALESCE(SUM(estado IN ('contactado','inscrito','matriculado')), 0) AS contacted,
      COALESCE(SUM(estado IN ('inscrito','matriculado')), 0) AS registered, COALESCE(SUM(estado = 'matriculado'), 0) AS enrolled,
      COALESCE(SUM(estado = 'descartado'), 0) AS discarded ${where}`).get(period) }
    rankings = Object.fromEntries(DIMENSIONS.map((d) => [d, db.prepare(`SELECT ${d} AS name, COUNT(*) AS leads, SUM(estado = 'matriculado') AS enrollments ${where} GROUP BY ${d} ORDER BY enrollments DESC, leads DESC, name`).all(period).map((r) => ({ ...r }))]))
  } finally {
    db.close()
  }
  // El costo se calcula solo con campañas que cruzan: mezclar las demás lo falsearía.
  const matched = cross.filter((r) => r.match === 'ambos')
  const spend = sum(matched, 'spend'), enrollments = sum(matched, 'enrollments'), crmLeads = sum(matched, 'crm_leads')
  const side = (match, key) => ({ campaigns: cross.filter((r) => r.match === match).length, [key]: sum(cross.filter((r) => r.match === match), key) })
  return {
    period, stages, rankings, cross,
    totals: { spend, enrollments, crmLeads, costPerEnrollment: enrollments ? spend / enrollments : null, costPerCrmLead: crmLeads ? spend / crmLeads : null },
    unmatched: { soloPauta: side('solo_pauta', 'spend'), soloCrm: side('solo_crm', 'crm_leads') },
  }
}
