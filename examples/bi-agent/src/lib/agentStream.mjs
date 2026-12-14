import { splitPlanAndConclusion } from './report.mjs'

const INSIGHT_MARKER = '---INSIGHT---'

const labels = {
  search_bi_catalog: 'Consultando catálogo BI',
  run_bi_query: 'Ejecutando consulta',
  remember_fact: 'Guardando en memoria',
}

export function stepLabel(name) {
  return labels[name] ?? name
}

export function initialAgentState() {
  return { raw: '', plan: '', conclusion: '', summary: '', insight: '', report: null, reports: [], remembered: [], steps: [], error: '', done: false, awaitingApproval: false }
}

export function parseStreamLine(line) {
  if (!line || !line.trim()) return null
  try {
    return JSON.parse(line)
  } catch {
    return null
  }
}

export function applyEvent(state, event) {
  switch (event.type) {
    case 'text_delta': {
      const raw = state.raw + event.delta
      const { plan, conclusion } = splitPlanAndConclusion(raw)
      const at = conclusion.indexOf(INSIGHT_MARKER)
      const summary = (at === -1 ? conclusion : conclusion.slice(0, at)).trim()
      const insight = at === -1 ? '' : conclusion.slice(at + INSIGHT_MARKER.length).trim()
      return { ...state, raw, plan, conclusion, summary, insight }
    }
    case 'step_start':
      return { ...state, steps: [...state.steps, { id: event.id, name: event.name, status: 'running' }] }
    case 'step_end':
      return { ...state, steps: state.steps.map((step) => (step.id === event.id ? { ...step, status: event.isError ? 'error' : 'done' } : step)) }
    case 'report':
      return { ...state, report: event.report, reports: [...state.reports, event.report] }
    case 'memory':
      return { ...state, remembered: [...state.remembered, event.content] }
    case 'awaiting_approval':
      return { ...state, awaitingApproval: true, planId: event.planId }
    case 'error':
      return { ...state, error: event.message }
    case 'done':
      return { ...state, done: true, awaitingApproval: false }
    default:
      return state
  }
}

export function isFinished(state) {
  return state.done || state.awaitingApproval
}

export function analysisLabel(state) {
  if (state.error) return 'No se pudo completar el análisis'
  if (state.awaitingApproval) return 'Plan listo'
  if (!state.done) return 'Analizando'
  // Un error de herramienta ya recuperado no marca el análisis: solo cuenta el último paso.
  return state.steps.at(-1)?.status === 'error' ? 'Análisis con errores' : 'Análisis completado'
}

const ADS = ['meta', 'google', 'tiktok', 'linkedin', 'x']
const META_TABLES = ['ad_accounts', 'campaigns', 'adsets', 'ads', 'ad_creatives', 'custom_audiences', 'ads_insights']
// Tabla consultada -> fuentes de /api/sources. Lo que no es una tabla (alias de un WITH) no cuenta.
function tableSources(table) {
  if (table === 'pauta_diaria') return ADS
  if (table === 'pauta_crm') return [...ADS, 'crm']
  if (table === 'pauta_redes') return ADS.slice(1)
  if (table === 'ritmo_cierre') return [...ADS, 'crm']
  if (table === 'crm_leads' || table === 'fact_embudo' || table === 'crm_touches' || table === 'crm_campaigns') return ['crm']
  if (table === 'dim_campaign') return ADS
  if (META_TABLES.includes(table) || table.startsWith('meta_')) return ['meta']
  return table.startsWith('instagram_') ? ['instagram'] : []
}

// Periodos y fuentes que de verdad usaron las consultas de una respuesta.
export function answerContext(reports, sources) {
  const used = new Set(reports.flatMap((report) => report.sources ?? []).flatMap(tableSources))
  const periods = new Map(reports.filter((report) => report.period).map((report) => [`${report.period.since}/${report.period.until}`, report.period]))
  return { periods: [...periods.values()], sources: sources.filter((source) => used.has(source.id)) }
}
