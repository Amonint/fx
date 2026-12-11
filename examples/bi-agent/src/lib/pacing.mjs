// Metas y ritmo: proyección lineal simple con los días ya cerrados (hasta ayer). Sin modelos.
import { appStore, getSetting } from './appStore.mjs'
import { openDatabase } from './database.mjs'
import { addDays, daysBetween, ecuadorToday } from './today.mjs'

export const GOAL_NETWORKS = ['meta', 'google', 'tiktok', 'linkedin', 'x']
export const GOAL_METRICS = ['spend', 'leads', 'cpl']
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && addDays(s, 0) === s

export function createGoal({ network, campaign_name: campaign, metric, target, since, until } = {}) {
  const net = network || null
  const name = String(campaign ?? '').trim() || null
  const value = Number(target)
  if (net && !GOAL_NETWORKS.includes(net)) throw new Error('Red desconocida.')
  if (!GOAL_METRICS.includes(metric)) throw new Error('Métrica desconocida.')
  if (!Number.isFinite(value) || value <= 0) throw new Error('La meta debe ser un número mayor que cero.')
  if (!isDay(since) || !isDay(until) || since > until) throw new Error('Rango de fechas inválido.')
  if (net === 'x' && metric !== 'spend') throw new Error('X Ads no reporta leads: solo admite metas de inversión.')
  const { lastInsertRowid } = appStore().prepare('INSERT INTO goals (network, campaign_name, metric, target, since, until) VALUES (?, ?, ?, ?, ?, ?)').run(net, name, metric, value, since, until)
  return Number(lastInsertRowid)
}

export function deleteGoal(id) {
  return appStore().prepare('DELETE FROM goals WHERE id = ?').run(Number(id)).changes > 0
}

// `rows`: una fila por día con spend, leads y lead_spend (gasto de redes que sí reportan leads).
export function paceGoal(goal, rows, today = ecuadorToday()) {
  const yesterday = addDays(today, -1)
  const asOf = goal.until < yesterday ? goal.until : yesterday
  const totalDays = daysBetween(goal.since, goal.until) + 1
  const elapsed = Math.max(0, daysBetween(goal.since, asOf) + 1)
  const remaining = totalDays - elapsed
  const closed = rows.filter((r) => r.date >= goal.since && r.date <= asOf)
  const windowDays = Math.min(7, elapsed)
  const recent = closed.filter((r) => r.date > addDays(asOf, -windowDays))
  const sum = (list, key) => list.reduce((s, r) => s + (r[key] ?? 0), 0)
  const cpl = (list) => (sum(list, 'leads') ? sum(list, 'lead_spend') / sum(list, 'leads') : null)
  const base = { ...goal, asOf: elapsed ? asOf : null, totalDays, elapsed, remaining, windowDays }

  if (goal.metric === 'cpl') {
    const actual = cpl(closed)
    const projection = cpl(recent) ?? actual
    return { ...base, actual, expected: goal.target, projection, requiredPerDay: null, neededSpend: null, status: projection === null ? 'sin_datos' : projection <= goal.target ? 'en_ritmo' : 'excedido' }
  }
  const actual = sum(closed, goal.metric)
  if (!elapsed) return { ...base, actual, expected: 0, projection: null, requiredPerDay: goal.target / totalDays, neededSpend: null, status: 'sin_datos' }
  const projection = actual + (sum(recent, goal.metric) / windowDays) * remaining
  const missing = Math.max(0, goal.target - actual)
  const recentCpl = cpl(recent)
  const status = projection < goal.target * 0.95 ? 'atrasado' : projection > goal.target * 1.1 ? (goal.metric === 'spend' ? 'excedido' : 'adelantado') : 'en_ritmo'
  return {
    ...base, actual, expected: (goal.target * elapsed) / totalDays, projection,
    requiredPerDay: remaining ? missing / remaining : null,
    // Inversión que falta para los leads pendientes, al CPL de los últimos días.
    neededSpend: goal.metric === 'leads' && recentCpl !== null && remaining ? missing * recentCpl : null,
    status,
  }
}

export function goalRows(db, goal) {
  const where = ['date BETWEEN ? AND ?']
  const params = [goal.since, goal.until]
  if (goal.network) { where.push('network = ?'); params.push(goal.network) }
  if (goal.campaign_name) { where.push('campaign_name = ?'); params.push(goal.campaign_name) }
  return db.prepare(`SELECT date, SUM(spend) AS spend, SUM(leads) AS leads, SUM(CASE WHEN leads IS NOT NULL THEN spend END) AS lead_spend FROM pauta_diaria WHERE ${where.join(' AND ')} GROUP BY date ORDER BY date`).all(...params).map((r) => ({ ...r }))
}

export function listGoalsWithPacing({ today = ecuadorToday() } = {}) {
  const demo = new Set(getSetting('demo_goal_ids', []))
  const goals = appStore().prepare('SELECT * FROM goals ORDER BY until DESC, network, campaign_name, metric').all()
  const db = openDatabase(null)
  try {
    return goals.map((goal) => {
      const rows = goalRows(db, goal)
      let total = 0
      const series = goal.metric === 'cpl' ? [] : rows.filter((r) => r.date < today).map((r) => ({ date: r.date, value: (total += r[goal.metric] ?? 0) }))
      return { ...paceGoal({ ...goal }, rows, today), series, demo: demo.has(goal.id) }
    })
  } finally {
    db.close()
  }
}
