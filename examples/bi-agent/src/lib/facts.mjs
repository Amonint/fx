// Motor de hechos: cifras con origen. El redactor solo puede usar estos números.
import { getLabels } from './tenant.mjs'

export const MAX_DAILY_ALERTS = 5
export const FACT_TYPES = ['pace', 'metric_change', 'source_lag', 'alert', 'quiet']

const rank = { alta: 0, media: 1, info: 2 }

export function capAlerts(alerts = []) {
  return [...alerts].sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9)
    || String(a.created_at).localeCompare(String(b.created_at))).slice(0, MAX_DAILY_ALERTS)
}

const round = (n) => (n == null || Number.isNaN(n) ? null : Math.round(n * 100) / 100)
const change = (now, before) => (now == null || !before ? null : (now - before) / before)

export function buildFacts({
  totals = {}, previous = {}, pace = null, alerts = [], sources = [], byNetwork = [], labels = getLabels(), closed = null,
} = {}) {
  const facts = []
  if (closed && (closed.spend != null || closed.crmLeads != null || closed.enrolled != null)) {
    facts.push({
      id: 'f-cierre', type: 'metric_change', query: 'q-dia-cerrado',
      title: 'Día cerrado: inversión, contactos, CPL y conversiones',
      numbers: {
        spend: round(closed.spend), leads: closed.leads ?? 0, cpl: round(closed.cpl),
        crmLeads: closed.crmLeads ?? 0, enrolled: closed.enrolled ?? 0,
        spendBefore: round(closed.spendBefore), leadsBefore: closed.leadsBefore ?? 0, cplBefore: round(closed.cplBefore),
        crmLeadsBefore: closed.crmLeadsBefore ?? 0, enrolledBefore: closed.enrolledBefore ?? 0,
        spendDeltaPct: round(closed.spendDeltaPct), leadsDeltaPct: round(closed.leadsDeltaPct),
        cplDeltaPct: round(closed.cplDeltaPct), crmDeltaPct: round(closed.crmDeltaPct),
        enrolledDeltaPct: round(closed.enrolledDeltaPct),
        monthSpend: round(closed.monthSpend), monthLeads: closed.monthLeads ?? 0, monthEnrolled: closed.monthEnrolled ?? 0,
        alerts: closed.alerts ?? 0, alertsHigh: closed.alertsHigh ?? 0,
      },
    })
  }
  if (pace) {
    facts.push({
      id: 'f-pace', type: 'pace', query: 'q-ritmo-ciclo',
      title: `Inversión y ${labels.final.plural.toLowerCase()} contra el plan del ciclo`,
      numbers: { spend: round(pace.spend), budget: round(pace.budget), enrolled: pace.enrolled, goal: pace.goal, budgetToDate: round(pace.budgetToDate), goalToDate: round(pace.goalToDate) },
    })
  }
  if (totals.costPerQualified != null) {
    facts.push({
      id: 'f-cplq', type: 'metric_change', query: 'q-costo-calificado',
      title: `Costo por ${labels.stages.qualified.toLowerCase().replace(/s$/, '')}`,
      numbers: { costPerQualified: round(totals.costPerQualified), previous: round(previous.costPerQualified), delta: round(change(totals.costPerQualified, previous.costPerQualified)) },
    })
  }
  if (totals.crmLeads != null) {
    facts.push({
      id: 'f-leads', type: 'metric_change', query: 'q-leads-crm',
      title: `${labels.stages.leads} en el CRM`,
      numbers: { crmLeads: totals.crmLeads, previous: previous.crmLeads ?? null, spend: round(totals.spend) },
    })
  }
  for (const s of sources.filter((x) => x.status === 'stale' || x.status === 'error')) {
    facts.push({
      id: `f-src-${s.id}`, type: 'source_lag', query: 'q-fuentes',
      title: `Fuente ${s.name}`,
      numbers: { stale: 1 },
      source: s.id,
    })
  }
  const capped = capAlerts(alerts)
  for (const a of capped) {
    facts.push({
      id: `f-alert-${a.key ?? a.id}`, type: 'alert', query: 'q-alertas',
      title: a.message, numbers: {}, severity: a.severity, network: a.network, kind: a.kind,
    })
  }
  const noisy = new Set(capped.map((a) => a.network).filter(Boolean))
  const quiet = byNetwork.filter((n) => n.network && n.network !== 'varias' && !noisy.has(n.network)).map((n) => n.network)
  facts.push({
    id: 'f-quiet', type: 'quiet', query: 'q-silencio',
    title: quiet.length ? `Sin novedades materiales: ${quiet.join(', ')}` : 'Todas las redes tienen un movimiento material o no hay redes.',
    numbers: { quiet: quiet.length },
    networks: quiet,
  })
  return { facts, alerts: capped, quiet, labels }
}

const numberInText = /(?:US\$\s*)?\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?\s*%/g

export function extractClaimedNumbers(text) {
  return [...String(text).matchAll(numberInText)].map((m) => m[0].replace(/\s/g, ''))
}

function factTokens(facts) {
  const out = new Set()
  for (const f of facts) {
    for (const v of Object.values(f.numbers ?? {})) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        out.add(String(v))
        out.add(String(Math.round(v)))
        out.add(v.toLocaleString('es-EC'))
      }
    }
  }
  return out
}

// Rechaza un número inventado: aparece en el texto y no en ningún hecho.
export function unsourcedNumbers(text, facts) {
  const tokens = factTokens(facts)
  return extractClaimedNumbers(text).filter((raw) => {
    const n = Number(raw.replace('US$', '').replace(/%/g, '').replace(/\./g, '').replace(',', '.'))
    if (!Number.isFinite(n)) return false
    return ![...tokens].some((t) => t === String(n) || t === String(Math.round(n)) || Math.abs(Number(t) - n) < 0.02)
  })
}
