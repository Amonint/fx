// Cohortes por mes de ingreso: qué porcentaje llegó a cada etapa. Una cohorte con menos de MATURITY_DAYS días desde
// el fin de su mes es provisional (celdas rayadas): todavía puede avanzar, nunca se lee como caída.
import { openDatabase } from './database.mjs'
import { addDays, ecuadorToday } from './period.mjs'
import { MATURITY_DAYS } from './universidad.mjs'

const monthEnd = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) }

export function cohortes({ meses = 8, nivel } = {}, now = new Date()) {
  const today = ecuadorToday(now)
  const cutoff = addDays(today, -MATURITY_DAYS)
  const db = openDatabase()
  try {
    const n = Math.min(24, Math.max(1, Number(meses) || 8))
    const where = nivel === 'grado' || nivel === 'posgrado' ? 'AND nivel = :nivel' : ''
    const rows = db.prepare(`SELECT substr(date, 1, 7) AS cohort, MIN(date) AS first_day, MAX(date) AS last_day, COUNT(*) AS leads, SUM(contacted) AS contacted, SUM(qualified) AS qualified, SUM(applied) AS applied, SUM(admitted) AS admitted, SUM(enrolled) AS enrolled
      FROM crm_leads WHERE 1 = 1 ${where} GROUP BY cohort ORDER BY cohort DESC LIMIT ${n}`).all(nivel ? { nivel } : {})
    const stages = ['contacted', 'qualified', 'applied', 'admitted', 'enrolled']
    const cohorts = rows.reverse().map((r) => ({
      cohort: r.cohort, leads: r.leads,
      // Madura cuando el último día del mes ya tiene MATURITY_DAYS días: hasta entonces sus matrículas son provisionales.
      provisional: monthEnd(r.cohort) > cutoff,
      stages: Object.fromEntries(stages.map((s) => [s, { count: r[s], rate: r.leads ? r[s] / r.leads : null }])),
    }))
    const lost = db.prepare(`SELECT loss_reason AS reason, COUNT(*) AS people FROM crm_leads WHERE loss_reason IS NOT NULL ${where} GROUP BY loss_reason ORDER BY people DESC`).all(nivel ? { nivel } : {}).map((r) => ({ ...r }))
    return { maturityDays: MATURITY_DAYS, cutoff, stages, cohorts, lost }
  } finally {
    db.close()
  }
}
