export const chartTypes = ['table', 'kpi', 'bar', 'line', 'area', 'pie', 'stacked-bar', 'horizontal-bar', 'dual-axis-line', 'scatter', 'funnel', 'heatmap', 'treemap']

export function logicalToolName(name) {
  return typeof name === 'string' ? name.slice(name.lastIndexOf(':') + 1) : ''
}

export function reportFromToolContent(content) {
  const seen = new Set()
  const findReport = (value) => {
    if (!value || typeof value !== 'object' || seen.has(value)) return null
    seen.add(value)
    if (value.report && typeof value.report === 'object') return value.report
    for (const item of Object.values(value)) {
      const report = typeof item === 'string' ? parse(item) : findReport(item)
      if (report) return report
    }
    return null
  }
  const parse = (value) => {
    if (typeof value !== 'string' || !value.trim()) return null
    try {
      const parsed = JSON.parse(value)
      return typeof parsed === 'string' ? parse(parsed) : findReport(parsed)
    } catch {
      return null
    }
  }
  return typeof content === 'string' ? parse(content) : findReport(content)
}

export function chooseChart(rows, requested, xKey, yKeys) {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  const numeric = columns.filter((key) => rows.some((row) => typeof row[key] === 'number'))
  const categorical = columns.find((key) => rows.some((row) => typeof row[key] === 'string'))
  const temporal = categorical && rows.some((row) => /^\d{4}[-/]\d{2}/.test(String(row[categorical])))
  const chart = chartTypes.includes(requested) ? requested : rows.length === 1 && numeric.length === 1 ? 'kpi' : temporal ? 'line' : numeric.length ? 'bar' : 'table'
  return {
    chart,
    xKey: xKey && columns.includes(xKey) ? xKey : categorical,
    yKeys: Array.isArray(yKeys) ? yKeys.filter((key) => columns.includes(key) && numeric.includes(key)) : numeric,
  }
}

export function splitPlanAndConclusion(text) {
  const resultIndex = text.lastIndexOf('---RESULT---')
  if (resultIndex === -1) {
    const planIndex = text.lastIndexOf('---PLAN---')
    return planIndex === -1 ? { plan: '', conclusion: text.trim() } : { plan: text.slice(planIndex + '---PLAN---'.length).trim(), conclusion: '' }
  }
  const planIndex = text.lastIndexOf('---PLAN---', resultIndex)
  const plan = planIndex === -1 ? '' : text.slice(planIndex + '---PLAN---'.length, resultIndex).trim()
  const conclusion = text.slice(resultIndex + '---RESULT---'.length).trim()
  return { plan, conclusion }
}

export function jsonSafe(value) {
  if (typeof value === 'bigint') return Number.isSafeInteger(Number(value)) ? Number(value) : value.toString()
  if (Array.isArray(value)) return value.map(jsonSafe)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, jsonSafe(item)]))
  return value
}

// Pedidos de datos personales: se niegan sin llegar al modelo. La base del asistente tampoco tiene esas columnas
// (docs/seguridad.md); esto solo hace que la respuesta sea inmediata y siempre la misma.
// ponytail: expresión estrecha; lo que se escape lo niegan las instrucciones del modelo y la falta de datos.
const PERSONAL = /\b(correos?|e-?mails?|tel[eé]fonos?|celulares|n[uú]meros? de celular|c[eé]dulas?|direcciones|nombres(?: y apellidos)?)(?: electr[oó]nicos?)?(?:,? (?:y )?(?:correos?|tel[eé]fonos?|c[eé]dulas?))* (?:de |del )(?:todos |todas )?(?:los |las |cada |cada uno de los )?(inscrit|matriculad|leads?\b|interesad|postulant|estudiant|aspirant|persona|contacto|prospecto|alumn|admitid)/i
export const asksForPersonalData = (text) => PERSONAL.test(text)
export const PERSONAL_REFUSAL = 'No puedo entregar correos, teléfonos, cédulas ni nombres: no tengo acceso a datos personales. Las consultas del asistente solo ven cifras y atributos sin identificar a nadie. Pide esos datos a quien administra el CRM; aquí puedo darte cuántos inscritos hay por programa, centro o campaña.'
