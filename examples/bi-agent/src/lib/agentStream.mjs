import { splitPlanAndConclusion } from './report.mjs'

const labels = {
  search_bi_catalog: 'Consultando catálogo BI',
  run_bi_query: 'Ejecutando consulta',
}

export function stepLabel(name) {
  return labels[name] ?? name
}

export function initialAgentState() {
  return { raw: '', plan: '', conclusion: '', report: null, steps: [], error: '', done: false, awaitingApproval: false }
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
      return { ...state, raw, ...splitPlanAndConclusion(raw) }
    }
    case 'step_start':
      return { ...state, steps: [...state.steps, { id: event.id, name: event.name, status: 'running' }] }
    case 'step_end':
      return { ...state, steps: state.steps.map((step) => (step.id === event.id ? { ...step, status: event.isError ? 'error' : 'done' } : step)) }
    case 'report':
      return { ...state, report: event.report }
    case 'awaiting_approval':
      return { ...state, awaitingApproval: true }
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
