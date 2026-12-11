// Informe del día generado desde los datos. «Ayer» es el último día cerrado en Ecuador.
// openDatabase() recorta según los permisos de la petición.
import { currentAccess } from './access.mjs'
import { listAlerts, NETWORK_NAMES, NON_LEAD_OBJECTIVES } from './alerts.mjs'
import { openDatabase } from './database.mjs'
import { METRICS, PAUTA_CPL } from './metrics.mjs'
import { listGoalsWithPacing } from './pacing.mjs'
import { getFreshness } from './syncState.mjs'
import { addDays, ecuadorToday } from './today.mjs'

const TOTALS = `SUM(spend) AS spend, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(leads) AS leads, ${PAUTA_CPL} AS cpl, ${METRICS.ctr} AS ctr`
const money = (v) => `$${Number(v).toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })}`
const change = (current, previous) => (current === null || current === undefined || !previous ? null : (current - previous) / previous)
const versus = (d) => (d === null ? 'sin día anterior comparable' : `${d >= 0 ? '+' : ''}${(d * 100).toFixed(1)}%`)

// Mes anterior, mismo número de días (acotado al fin de ese mes).
export function previousMonthRange(date) {
  const [year, month, day] = date.split('-').map(Number)
  const iso = (m, d) => new Date(Date.UTC(year, m, d)).toISOString().slice(0, 10)
  const lastDay = Number(iso(month - 1, 0).slice(8))
  return { since: iso(month - 2, 1), until: iso(month - 2, Math.min(day, lastDay)) }
}

export function buildDailyReport({ today = ecuadorToday(), access = currentAccess() } = {}) {
  const date = addDays(today, -1)
  const before = addDays(date, -1)
  const month = { since: `${date.slice(0, 7)}-01`, until: date }
  const lastMonth = previousMonthRange(date)
  const week = { since: addDays(date, -6), until: date }
  const db = openDatabase(access)
  let data
  try {
    const total = ({ since, until }) => ({ ...db.prepare(`SELECT ${TOTALS} FROM pauta_diaria WHERE date BETWEEN ? AND ?`).get(since, until) })
    const byNetwork = ({ since, until }) => new Map(db.prepare(`SELECT network, ${TOTALS} FROM pauta_diaria WHERE date BETWEEN ? AND ? GROUP BY network`).all(since, until).map((r) => [r.network, { ...r }]))
    const current = byNetwork({ since: date, until: date })
    const previous = byNetwork({ since: before, until: before })
    const crm = ({ since, until }) => ({
      leads: db.prepare('SELECT COUNT(*) AS n FROM crm_leads WHERE date BETWEEN ? AND ?').get(since, until).n,
      enrollments: db.prepare('SELECT COUNT(*) AS n FROM crm_leads WHERE enrolled_date BETWEEN ? AND ?').get(since, until).n,
    })
    const instagram = (day, previousDay) => {
      const read = (d) => ({ ...db.prepare('SELECT SUM(reach) AS reach, SUM(total_interactions) AS interactions FROM instagram_account_insights WHERE date = ?').get(d) })
      const now = read(day), then = read(previousDay)
      return now.reach === null ? null : { ...now, reachChange: change(now.reach, then.reach), interactionsChange: change(now.interactions, then.interactions) }
    }
    data = {
      day: total({ since: date, until: date }), dayBefore: total({ since: before, until: before }),
      month: total(month), lastMonth: total(lastMonth),
      networks: [...current.values()].map((n) => ({ ...n, name: NETWORK_NAMES[n.network], spendChange: change(n.spend, previous.get(n.network)?.spend), leadsChange: change(n.leads, previous.get(n.network)?.leads), cplChange: change(n.cpl, previous.get(n.network)?.cpl) }))
        .sort((a, b) => b.spend - a.spend),
      campaigns: db.prepare(`SELECT network, campaign_name, MAX(objective) AS objective, EXISTS (SELECT 1 FROM crm_leads c WHERE c.campaign_name = pauta_diaria.campaign_name) AS in_crm, ${TOTALS} FROM pauta_diaria WHERE date BETWEEN ? AND ? GROUP BY network, campaign_name HAVING SUM(leads) > 0 ORDER BY cpl`).all(week.since, week.until).map((r) => ({ ...r })),
      trend: db.prepare(`SELECT date, SUM(spend) AS spend, SUM(leads) AS leads FROM pauta_diaria WHERE date BETWEEN ? AND ? GROUP BY date ORDER BY date`).all(addDays(date, -29), date).map((r) => ({ ...r })),
      instagram: instagram(date, before),
      crm: { day: crm({ since: date, until: date }), month: crm(month) },
    }
  } finally {
    db.close()
  }

  const alerts = listAlerts({ access, resolved: 0 }).open
  // Las metas son de toda la institución: a un usuario recortado le darían un avance engañoso.
  const goals = access ? [] : listGoalsWithPacing({ today }).filter((g) => g.since <= date && g.until >= date)
  const { day, dayBefore } = data
  const behind = goals.filter((g) => g.status === 'atrasado' || g.status === 'excedido')
  const goalName = (g) => `${{ spend: 'inversión', leads: 'leads', cpl: 'CPL' }[g.metric]} · ${g.campaign_name ?? (g.network ? NETWORK_NAMES[g.network] : 'todas las redes')}`
  // Solo campañas de captación; y para pedir más presupuesto, además con registros en el CRM.
  const leadCampaigns = data.campaigns.filter((c) => !NON_LEAD_OBJECTIVES.includes(c.objective))
  const best = leadCampaigns.find((c) => c.in_crm)
  const worst = leadCampaigns.length > 1 ? leadCampaigns.at(-1) : undefined

  const summary = day.spend === null
    ? [`No hay datos de pauta para el ${date}.`]
    : [
        `Ayer se invirtieron ${money(day.spend)} (${versus(change(day.spend, dayBefore.spend))} frente al día anterior) y las plataformas reportaron ${day.leads ?? 0} leads (${versus(change(day.leads, dayBefore.leads))}).`,
        ...(day.cpl === null ? [] : [`El costo por lead fue ${money(day.cpl)} (${versus(change(day.cpl, dayBefore.cpl))}).`]),
        `En lo que va del mes: ${money(data.month.spend)} invertidos, ${data.month.leads ?? 0} leads y ${data.crm.month.enrollments} matrículas registradas en el CRM.`,
        alerts.length ? `Hay ${alerts.length} alertas activas, ${alerts.filter((a) => a.severity === 'alta').length} de severidad alta.` : 'No hay alertas activas.',
      ]

  const recommendations = [
    ...alerts.filter((a) => a.kind === 'sync').map((a) => ({ href: '#/sincronizacion', text: `Revisa la sincronización de ${NETWORK_NAMES[a.network]} antes de usar sus cifras.` })),
    ...(worst ? [{ href: `#/reportes/${worst.network}`, text: `Revisa «${worst.campaign_name}» (${NETWORK_NAMES[worst.network]}): su CPL de los últimos 7 días cerrados es ${money(worst.cpl)}, el más alto.` }] : []),
    ...(best && best !== worst ? [{ href: `#/reportes/${best.network}`, text: `«${best.campaign_name}» (${NETWORK_NAMES[best.network]}) consigue el lead más barato (${money(best.cpl)}): evalúa darle más presupuesto.` }] : []),
    ...(alerts.some((a) => a.kind === 'sin_leads') ? [{ href: '#/alertas', text: `Hay ${alerts.filter((a) => a.kind === 'sin_leads').length} anuncios con gasto y sin leads en 7 días: revisa creatividad o pausa.` }] : []),
    ...behind.slice(0, 3).map((g) => ({ href: '#/alertas', text: `La meta de ${goalName(g)} va ${g.status === 'atrasado' ? 'atrasada' : 'por encima del límite'}.` })),
  ]

  const freshness = getFreshness()
  return {
    date, today, summary, recommendations, ...data,
    alerts: alerts.slice(0, 12), alertCount: alerts.length,
    goals: goals.map(({ series, ...g }) => ({ ...g, label: goalName(g) })),
    demo: freshness.sources.some((s) => s.demo), lastSyncedAt: freshness.lastSyncedAt,
  }
}
