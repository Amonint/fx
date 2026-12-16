// Vocabulario del cliente. Los ids del embudo son fijos; las etiquetas cambian por rubro.
// El paquete de demostración trae datos de educación; Inicio y Tablero no deben nombrar ese rubro.

export const PRODUCT_NAME = 'Analista de pauta'

export const LOCALE = {
  timeZone: 'America/Guayaquil',
  currency: 'USD',
  language: 'es',
  phoneCountry: 'EC',
}

export const FUNNEL_STAGES = [
  { id: 'lead', crm: 'primer registro en el CRM', cost: true },
  { id: 'contacted', crm: 'hubo contacto', cost: false },
  { id: 'qualified', crm: 'cumple criterio de calificación', cost: true },
  { id: 'opportunity', crm: 'oportunidad abierta', cost: true },
  { id: 'committed', crm: 'compromiso previo a la conversión', cost: false },
  { id: 'converted', crm: 'conversión (closed-won o equivalente)', cost: true, maturityDays: 45, valueField: 'amount' },
  { id: 'lost', crm: 'perdido', cost: false, valueField: 'motivo' },
]

const defaultLabels = () => ({
  lead: 'Contacto',
  contacted: 'Contactado',
  qualified: 'Calificado',
  opportunity: 'Oportunidad',
  committed: 'Compromiso',
  converted: 'Conversión',
  lost: 'Perdido',
})

let stageLabels = defaultLabels()

export function pluralize(word) {
  const w = String(word)
  if (/ión$/i.test(w)) return `${w.slice(0, -3)}iones`
  if (/[aeiouáéíóú]$/i.test(w)) return `${w}s`
  return `${w}s`
}

export function getStageLabels() {
  return { ...stageLabels }
}

export function setStageLabels(next) {
  stageLabels = { ...defaultLabels(), ...next }
  return getStageLabels()
}

export function resetStageLabels() {
  stageLabels = defaultLabels()
}

export function getLabels() {
  const s = getStageLabels()
  return {
    final: {
      plural: pluralize(s.converted),
      singular: s.converted.toLowerCase(),
      perPerson: `Costo por ${s.converted.toLowerCase()}`,
    },
    stages: {
      leads: pluralize(s.lead),
      contacted: pluralize(s.contacted),
      qualified: pluralize(s.qualified),
      applied: pluralize(s.opportunity),
      admitted: pluralize(s.committed),
      enrolled: pluralize(s.converted),
    },
  }
}
