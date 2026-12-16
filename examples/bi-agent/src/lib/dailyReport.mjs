// Informe del día generado desde los datos. «Ayer» es el último día cerrado en Ecuador.
// openDatabase() recorta según los permisos de la petición.
import { currentAccess, runWithAccess } from './access.mjs'
import { listAlerts, NETWORK_NAMES, NON_LEAD_OBJECTIVES } from './alerts.mjs'
import { overview } from './crmSummary.mjs'
import { openDatabase } from './database.mjs'
import { unsourcedNumbers } from './facts.mjs'
import { money, percent } from './format.mjs'
import { createGeminiFetch, geminiBaseUrl, geminiModel } from './gemini.mjs'
import { PAUTA_CPL } from './metrics.mjs'
import { getLabels } from './tenant.mjs'
import { MIN_QUALIFIED } from './universidad.mjs'
import { listGoalsWithPacing } from './pacing.mjs'
import { getFreshness } from './syncState.mjs'
import { addDays, ecuadorToday } from './today.mjs'

const TOTALS = `SUM(spend) AS spend, SUM(leads) AS leads, ${PAUTA_CPL} AS cpl`
const MAX_ACTIONS = 5
const change = (current, previous) => (current === null || current === undefined || !previous ? null : (current - previous) / previous)
const versus = (d) => (d === null ? 'sin día anterior comparable' : `${d >= 0 ? '+' : ''}${percent(d, 1)}`)
const round = (n) => (n == null || Number.isNaN(Number(n)) ? null : Math.round(Number(n) * 100) / 100)
const pct = (now, before) => {
  const d = change(now, before)
  return d == null ? null : round(d * 100)
}

const BANNED = /datos sintéticos|datos de demostración|en ritmo|por encima del plan a la fecha|matri\u00edcul|universidad|admisi[o\u00f3]n|postulante|\u00bf/i

const BRIEFING_INSTRUCTIONS = `Eres el analista de pauta. Redacta el briefing del día cerrado en español corporativo.
Escribe 3 a 5 frases. Solo puedes usar las cifras del JSON de hechos y del resumen adjunto. No inventes números.
No uses las frases «datos sintéticos», «datos de demostración», «en ritmo» ni «por encima del plan a la fecha».
No hagas preguntas. No nombres el rubro educativo ni etapas ajenas al CRM genérico.
No digas que eres un modelo ni que el texto es un respaldo.
El dinero se escribe US$ 1.234,56. Responde solo el briefing, sin título ni viñetas.`

export function geminiKey() {
  return import.meta.env?.GEMINI_API_KEY || process.env.GEMINI_API_KEY || ''
}

export function composeBriefing(summary = []) {
  return (Array.isArray(summary) ? summary : [summary]).filter(Boolean).join(' ')
}

export function briefingParagraphs(text) {
  return String(text || '').split(/(?<=\.)\s+/).map((s) => s.trim()).filter(Boolean)
}

export async function writeBriefing({ summary = [], facts = [] } = {}) {
  const fallback = composeBriefing(summary)
  const apiKey = geminiKey()
  if (!apiKey) return fallback
  try {
    const fetchFn = createGeminiFetch()
    const res = await fetchFn(`${geminiBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: geminiModel(),
        temperature: 0.2,
        max_tokens: 400,
        messages: [
          { role: 'system', content: BRIEFING_INSTRUCTIONS },
          { role: 'user', content: JSON.stringify({ hechos: facts.map((f) => ({ title: f.title, query: f.query, numbers: f.numbers })), resumen: summary }) },
        ],
      }),
      signal: AbortSignal.timeout(12_000),
    })
    if (!res.ok) return fallback
    const data = await res.json()
    const text = String(data.choices?.[0]?.message?.content ?? '').trim()
    if (!text) return fallback
    const paragraphs = briefingParagraphs(text)
    if (paragraphs.length < 3 || paragraphs.length > 5) return fallback
    if (BANNED.test(text)) return fallback
    if (unsourcedNumbers(text, facts).length) return fallback
    return text
  } catch {
    return fallback
  }
}

// Máximo cinco acciones. Solo se pide presupuesto para campañas que cruzan con el CRM.
// Se decide por costo por calificado (con muestra mínima): la conversión de una cohorte reciente aún no llega.
export function panelActions({ campaigns = [], alerts = [], goals = [], nonLead = new Set() }) {
  const labels = getLabels()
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
    ...(unmatched ? [{ href: '#/datos/cruce', text: `«${unmatched.name}» gastó ${money(unmatched.spend)} sin personas en el CRM: revisa la atribución antes de invertir más.` }] : []),
    ...(worst ? [{ href: href(worst), text: worst.costPerQualified === null ? `Revisa «${worst.name}»: gastó ${money(worst.spend)} y aún no tiene ${labels.stages.qualified.toLowerCase()}.` : `Revisa «${worst.name}»: tiene el ${labels.stages.qualified.toLowerCase().replace(/s$/, '')} más caro (${money(worst.costPerQualified)}).` }] : []),
    ...(best ? [{ href: href(best), text: `«${best.name}» logra el ${labels.stages.qualified.toLowerCase().replace(/s$/, '')} más barato (${money(best.costPerQualified)}): evalúa darle más presupuesto.` }] : []),
    ...(leadless ? [{ href: '#/inicio/alertas', text: `Hay ${leadless} anuncios con gasto y sin ${labels.stages.leads.toLowerCase()} en 7 días: revisa la creatividad.` }] : []),
    ...goals.filter((g) => g.status === 'atrasado' || g.status === 'excedido').map((g) => ({ href: '#/inicio/alertas', text: `La meta de ${g.label} va ${g.status === 'atrasado' ? 'atrasada' : 'por encima del límite'}.` })),
  ].slice(0, MAX_ACTIONS)
}

export function buildDailyReport({ today = ecuadorToday(), access = currentAccess(), periodo, since, until } = {}) {
  const load = () => overview({ periodo, since, until }, new Date(`${today}T12:00:00-05:00`))
  const { period, campaigns } = access ? runWithAccess(access, load) : load()
  const date = addDays(today, -1)
  const before = addDays(date, -1)
  const monthStart = `${date.slice(0, 7)}-01`
  const db = openDatabase(access)
  let day, dayBefore, month, enrollments, crmDay, crmBefore, enrolledDay, enrolledBefore, instagram, nonLead
  try {
    const total = (from, to) => ({ ...db.prepare(`SELECT ${TOTALS} FROM pauta_diaria WHERE date BETWEEN ? AND ?`).get(from, to) })
    const crmCount = (d) => db.prepare('SELECT COUNT(*) AS n FROM crm_leads WHERE date = ?').get(d).n
    const enrolledCount = (d) => db.prepare('SELECT COUNT(*) AS n FROM crm_leads WHERE enrolled = 1 AND enrolled_date = ?').get(d).n
    day = total(date, date)
    dayBefore = total(before, before)
    month = total(monthStart, date)
    enrollments = db.prepare('SELECT COUNT(*) AS n FROM crm_leads WHERE enrolled = 1 AND date BETWEEN ? AND ?').get(monthStart, date).n
    crmDay = crmCount(date)
    crmBefore = crmCount(before)
    enrolledDay = enrolledCount(date)
    enrolledBefore = enrolledCount(before)
    const organic = { ...db.prepare('SELECT SUM(reach) AS reach, SUM(total_interactions) AS interactions FROM instagram_account_insights WHERE date = ?').get(date) }
    instagram = organic.reach === null ? null : organic
    nonLead = new Set(db.prepare('SELECT DISTINCT campaign_name FROM pauta_diaria WHERE date BETWEEN ? AND ? AND objective IN (SELECT value FROM json_each(?))').all(period.since, period.until, JSON.stringify(NON_LEAD_OBJECTIVES)).map((r) => r.campaign_name))
  } finally {
    db.close()
  }

  const alerts = listAlerts({ access, resolved: 0 }).open
  const labels = getLabels()
  const goals = access ? [] : listGoalsWithPacing({ today }).filter((g) => g.since <= date && g.until >= date)
  const goalName = (g) => `${{ spend: 'inversión', leads: labels.stages.leads.toLowerCase(), cpl: 'CPL' }[g.metric]} · ${g.campaign_name ?? (g.network ? NETWORK_NAMES[g.network] : 'todos los canales')}`
  const high = alerts.filter((a) => a.severity === 'alta').length
  const crmLine = `El CRM registró ${crmDay} ${labels.stages.leads.toLowerCase()} (${versus(change(crmDay, crmBefore))}) y ${enrolledDay} ${labels.final.plural.toLowerCase()} (${versus(change(enrolledDay, enrolledBefore))} frente al día anterior).`
  const alertLine = alerts.length ? `Hay ${alerts.length} alertas activas, ${high} de severidad alta.` : 'No hay alertas activas.'
  const monthLine = `En lo que va del mes: ${money(month.spend)} invertidos, ${month.leads ?? 0} ${labels.stages.leads.toLowerCase()} de plataforma y ${enrollments} ${labels.final.plural.toLowerCase()} de las personas que entraron este mes.`
  const summary = day.spend === null
    ? [`No hay datos de pauta para el ${date}.`, crmLine, monthLine, alertLine]
    : [
        `Ayer se invirtieron ${money(day.spend)} (${versus(change(day.spend, dayBefore.spend))} frente al día anterior) y las plataformas reportaron ${day.leads ?? 0} ${labels.stages.leads.toLowerCase()} (${versus(change(day.leads, dayBefore.leads))}).`,
        ...(day.cpl === null ? [] : [`El costo por ${labels.stages.leads.toLowerCase().replace(/s$/, '')} de plataforma fue ${money(day.cpl)} (${versus(change(day.cpl, dayBefore.cpl))}).`]),
        crmLine,
        monthLine,
        alertLine,
      ]

  const recommendations = panelActions({ campaigns, alerts, nonLead, goals: goals.map((g) => ({ ...g, label: goalName(g) })) })
  const closed = {
    spend: round(day.spend), leads: day.leads ?? 0, cpl: round(day.cpl), crmLeads: crmDay, enrolled: enrolledDay,
    spendBefore: round(dayBefore.spend), leadsBefore: dayBefore.leads ?? 0, cplBefore: round(dayBefore.cpl),
    crmLeadsBefore: crmBefore, enrolledBefore,
    spendDeltaPct: pct(day.spend, dayBefore.spend), leadsDeltaPct: pct(day.leads, dayBefore.leads),
    cplDeltaPct: pct(day.cpl, dayBefore.cpl), crmDeltaPct: pct(crmDay, crmBefore), enrolledDeltaPct: pct(enrolledDay, enrolledBefore),
    monthSpend: round(month.spend), monthLeads: month.leads ?? 0, monthEnrolled: enrollments,
    alerts: alerts.length, alertsHigh: high,
  }

  return { date, today, summary, briefing: composeBriefing(summary), recommendations, instagram, alertCount: alerts.length, lastSyncedAt: getFreshness().lastSyncedAt, closed }
}
