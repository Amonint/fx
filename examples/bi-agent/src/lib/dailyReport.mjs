// Informe del día generado desde los datos. «Ayer» es el último día cerrado en Ecuador.
// openDatabase() recorta según los permisos de la petición.
import { currentAccess, runWithAccess } from './access.mjs'
import { listAlerts, NETWORK_NAMES, NON_LEAD_OBJECTIVES } from './alerts.mjs'
import { overview } from './crmSummary.mjs'
import { openDatabase } from './database.mjs'
import { money, percent } from './format.mjs'
import { PAUTA_CPL } from './metrics.mjs'
import { MIN_QUALIFIED } from './universidad.mjs'
import { listGoalsWithPacing } from './pacing.mjs'
import { getFreshness } from './syncState.mjs'
import { addDays, ecuadorToday } from './today.mjs'

const TOTALS = `SUM(spend) AS spend, SUM(leads) AS leads, ${PAUTA_CPL} AS cpl`
const change = (current, previous) => (current === null || current === undefined || !previous ? null : (current - previous) / previous)
const versus = (d) => (d === null ? 'sin día anterior comparable' : `${d >= 0 ? '+' : ''}${percent(d, 1)}`)

// Máximo tres acciones. `campaigns` son las de /api/overview: solo se pide presupuesto para las que cruzan con el CRM.
// Se decide por costo por lead calificado (con muestra mínima): las matrículas de una cohorte reciente aún no llegan.
export function panelActions({ campaigns = [], alerts = [], goals = [], nonLead = new Set() }) {
  const down = new Set(alerts.filter((a) => a.kind === 'sync').map((a) => a.network))
  const cost = (c) => c.costPerQualified ?? Infinity
  const matched = campaigns.filter((c) => c.match === 'ambos' && c.spend > 0).sort((a, b) => cost(a) - cost(b) || a.spend - b.spend)
  // Hacen falta dos para hablar de «la más cara» o «la más barata».
  const worst = matched.length > 1 ? matched.at(-1) : undefined
  const best = worst && matched.find((c) => c !== worst && c.qualified >= MIN_QUALIFIED && !down.has('crm') && !c.networks.some((n) => down.has(n)))
  const unmatched = campaigns.filter((c) => c.match === 'solo_pauta' && !nonLead.has(c.name)).sort((a, b) => b.spend - a.spend)[0]
  const href = (c) => `#/campanas?red=${c.network === 'varias' ? 'todas' : c.network}`
  const leadless = alerts.filter((a) => a.kind === 'sin_leads').length
  return [
    ...[...down].map((n) => ({ href: '#/datos/fuentes', text: `Revisa la sincronización de ${NETWORK_NAMES[n]} antes de usar sus cifras.` })),
    ...(unmatched ? [{ href: '#/datos/cruce', text: `«${unmatched.name}» gastó ${money(unmatched.spend)} sin leads en el CRM: revisa el cruce antes de invertir más.` }] : []),
    ...(worst ? [{ href: href(worst), text: worst.costPerQualified === null ? `Revisa «${worst.name}»: gastó ${money(worst.spend)} y aún no tiene leads calificados.` : `Revisa «${worst.name}»: tiene el lead calificado más caro (${money(worst.costPerQualified)}).` }] : []),
    ...(best ? [{ href: href(best), text: `«${best.name}» logra el lead calificado más barato (${money(best.costPerQualified)}): evalúa darle más presupuesto.` }] : []),
    ...(leadless ? [{ href: '#/campanas/alertas', text: `Hay ${leadless} anuncios con gasto y sin leads en 7 días: revisa la creatividad o páusalos.` }] : []),
    ...goals.filter((g) => g.status === 'atrasado' || g.status === 'excedido').map((g) => ({ href: '#/campanas/alertas', text: `La meta de ${g.label} va ${g.status === 'atrasado' ? 'atrasada' : 'por encima del límite'}.` })),
  ].slice(0, 3)
}

export function buildDailyReport({ today = ecuadorToday(), access = currentAccess(), periodo, since, until } = {}) {
  const load = () => overview({ periodo, since, until }, new Date(`${today}T12:00:00-05:00`))
  const { period, campaigns } = access ? runWithAccess(access, load) : load()
  const date = addDays(today, -1)
  const before = addDays(date, -1)
  const monthStart = `${date.slice(0, 7)}-01`
  const db = openDatabase(access)
  let day, dayBefore, month, enrollments, instagram, nonLead
  try {
    const total = (since, until) => ({ ...db.prepare(`SELECT ${TOTALS} FROM pauta_diaria WHERE date BETWEEN ? AND ?`).get(since, until) })
    day = total(date, date)
    dayBefore = total(before, before)
    month = total(monthStart, date)
    // Matrículas por cohorte (fecha del lead), como en Panel, Campañas y Admisiones.
    enrollments = db.prepare("SELECT COUNT(*) AS n FROM crm_leads WHERE enrolled = 1 AND date BETWEEN ? AND ?").get(monthStart, date).n
    const organic = { ...db.prepare('SELECT SUM(reach) AS reach, SUM(total_interactions) AS interactions FROM instagram_account_insights WHERE date = ?').get(date) }
    instagram = organic.reach === null ? null : organic
    nonLead = new Set(db.prepare('SELECT DISTINCT campaign_name FROM pauta_diaria WHERE date BETWEEN ? AND ? AND objective IN (SELECT value FROM json_each(?))').all(period.since, period.until, JSON.stringify(NON_LEAD_OBJECTIVES)).map((r) => r.campaign_name))
  } finally {
    db.close()
  }

  const alerts = listAlerts({ access, resolved: 0 }).open
  // Las metas son de toda la institución: a un usuario recortado le darían un avance engañoso.
  const goals = access ? [] : listGoalsWithPacing({ today }).filter((g) => g.since <= date && g.until >= date)
  const goalName = (g) => `${{ spend: 'inversión', leads: 'leads', cpl: 'CPL' }[g.metric]} · ${g.campaign_name ?? (g.network ? NETWORK_NAMES[g.network] : 'todas las redes')}`
  const summary = day.spend === null
    ? [`No hay datos de pauta para el ${date}.`]
    : [
        `Ayer se invirtieron ${money(day.spend)} (${versus(change(day.spend, dayBefore.spend))} frente al día anterior) y las plataformas reportaron ${day.leads ?? 0} leads (${versus(change(day.leads, dayBefore.leads))}).`,
        ...(day.cpl === null ? [] : [`El costo por lead fue ${money(day.cpl)} (${versus(change(day.cpl, dayBefore.cpl))}).`]),
        `En lo que va del mes: ${money(month.spend)} invertidos, ${month.leads ?? 0} leads y ${enrollments} matrículas de los leads de este mes en el CRM.`,
        alerts.length ? `Hay ${alerts.length} alertas activas, ${alerts.filter((a) => a.severity === 'alta').length} de severidad alta.` : 'No hay alertas activas.',
      ]

  const recommendations = panelActions({ campaigns, alerts, nonLead, goals: goals.map((g) => ({ ...g, label: goalName(g) })) })

  return { date, today, summary, recommendations, instagram, alertCount: alerts.length, lastSyncedAt: getFreshness().lastSyncedAt }
}
