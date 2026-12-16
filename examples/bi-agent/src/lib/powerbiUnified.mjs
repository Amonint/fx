// Feed unificado de Power BI: todas las redes y el cruce con el CRM en una sola URL.
import { openDatabase } from './database.mjs'
import { getSetting, setSetting } from './appStore.mjs'
import { crossPautaCrm } from './crm.mjs'
import { resolveDatePreset, DATE_PRESETS } from './export-catalog.mjs'
import { toLong } from './exportRunner.mjs'

export const NETWORKS = [['meta', 'Meta Ads'], ['google', 'Google Ads'], ['tiktok', 'TikTok Ads'], ['linkedin', 'LinkedIn Ads'], ['x', 'X Ads']]
export const FORMATS = ['csv', 'json', 'xlsx']
export const PRESETS = DATE_PRESETS.filter((p) => p.value !== 'custom') // un feed necesita un rango relativo

const dim = (key, label) => ({ key, label, metric: false })
const metric = (key, label) => ({ key, label, metric: true })

export const DATASETS = [
  {
    value: 'diario', label: 'Detalle diario', description: 'Pauta por día y anuncio, más filas del CRM por día, campaña y zona. Las métricas se suman sin duplicar.',
    fields: [
      dim('date', 'Fecha'), dim('origen', 'Origen (pauta o crm)'), dim('network', 'Red'), dim('account_name', 'Cuenta'), dim('campaign_name', 'Campaña'),
      dim('adset_name', 'Conjunto'), dim('ad_name', 'Anuncio'), dim('zona', 'Zona (CRM)'), dim('ciudad', 'Ciudad (CRM)'), dim('centro', 'Centro (CRM)'), dim('carrera', 'Carrera (CRM)'),
      metric('spend', 'Inversión'), metric('impressions', 'Impresiones'), metric('clicks', 'Clics'), metric('leads', 'Leads de la red'),
      metric('crm_leads', 'Leads en CRM'), metric('enrollments', 'Matrículas'),
    ],
  },
  {
    value: 'cruce', label: 'Cruce por campaña', description: 'Una fila por campaña con inversión, leads, matrículas y costo por matrícula.',
    fields: [
      dim('campaign_name', 'Campaña'), dim('networks', 'Redes'), dim('match', 'Cruce'), dim('atribuible', 'Cuenta para costos (1/0)'),
      metric('spend', 'Inversión'), metric('impressions', 'Impresiones'), metric('clicks', 'Clics'), metric('platform_leads', 'Leads de la red'), metric('cpl', 'CPL'),
      metric('crm_leads', 'Leads en CRM'), metric('qualified', 'Leads calificados'), metric('applicants', 'Postulantes'), metric('enrollments', 'Matrículas'),
      metric('cost_per_crm_lead', 'Costo por lead CRM'), metric('cost_per_qualified', 'Costo por lead calificado'), metric('cost_per_applicant', 'Costo por postulante'), metric('cost_per_enrollment', 'Costo por matrícula'),
    ],
  },
]

const DEFAULTS = { dataset: 'diario', networks: NETWORKS.map(([k]) => k), crm: true, datePreset: 'last_90d', structure: 'flat', format: 'csv' }
const bad = (message) => Object.assign(new Error(message), { status: 400 })

export function cleanSpec(input = {}) {
  const spec = { ...DEFAULTS, ...input }
  const dataset = DATASETS.find((d) => d.value === spec.dataset)
  if (!dataset) throw bad('Dataset desconocido.')
  const keys = dataset.fields.map((f) => f.key)
  const fields = input.fields === undefined ? keys : input.fields
  if (!Array.isArray(fields) || !fields.length) throw bad('Selecciona al menos un campo.')
  if (fields.some((f) => !keys.includes(f))) throw bad('Campo desconocido.')
  if (!Array.isArray(spec.networks) || !spec.networks.length || spec.networks.some((n) => !NETWORKS.some(([k]) => k === n))) throw bad('Selecciona al menos una red válida.')
  if (!PRESETS.some((p) => p.value === spec.datePreset)) throw bad('Periodo no permitido para un feed.')
  if (!['flat', 'long'].includes(spec.structure)) throw bad('Estructura desconocida.')
  if (!FORMATS.includes(spec.format)) throw bad('Formato desconocido.')
  return { dataset: spec.dataset, fields: keys.filter((k) => fields.includes(k)), networks: NETWORKS.map(([k]) => k).filter((k) => spec.networks.includes(k)), crm: Boolean(spec.crm), datePreset: spec.datePreset, structure: spec.structure, format: spec.format }
}

export const getUnifiedSpec = () => cleanSpec(getSetting('powerbi_export', {}))

export function saveUnifiedSpec(input) {
  const spec = cleanSpec(input)
  setSetting('powerbi_export', spec)
  return spec
}

// Historial de consultas del feed unificado (las 10 últimas).
export const unifiedPulls = () => getSetting('powerbi_unified_pulls', [])
export function recordUnifiedPull(rows, format) {
  setSetting('powerbi_unified_pulls', [{ at: new Date().toISOString(), rows, format }, ...unifiedPulls()].slice(0, 10))
}

function dailyRows(spec, dataset, since, until) {
  const picked = dataset.fields.filter((f) => spec.fields.includes(f.key))
  const dims = picked.filter((f) => !f.metric).map((f) => f.key)
  const metrics = picked.filter((f) => f.metric).map((f) => f.key)
  const nets = spec.networks.map((n) => `'${n}'`).join(', ') // lista blanca: cleanSpec ya validó
  const parts = [`SELECT date, 'pauta' AS origen, network, account_name, campaign_name, adset_name, ad_name, NULL AS zona, NULL AS ciudad, NULL AS centro, NULL AS carrera,
    spend, impressions, clicks, leads, NULL AS crm_leads, NULL AS enrollments FROM pauta_diaria WHERE network IN (${nets}) AND date BETWEEN :since AND :until`]
  // Sin red en el CRM: sus filas van aparte para no repetir las cifras en cada anuncio. Solo agregados, sin datos de personas.
  if (spec.crm) {
    const onlySelected = spec.networks.length < NETWORKS.length ? `AND campaign_name IN (SELECT campaign_name FROM pauta_diaria WHERE network IN (${nets}))` : ''
    parts.push(`SELECT date, 'crm', NULL, NULL, campaign_name, NULL, NULL, zona, ciudad, centro, carrera,
      NULL, NULL, NULL, NULL, 1, enrolled FROM crm_leads WHERE date BETWEEN :since AND :until ${onlySelected}`)
  }
  const select = [...dims, ...metrics.map((m) => `ROUND(SUM(${m}), 2) AS ${m}`)].join(', ')
  const group = dims.length ? `GROUP BY ${dims.join(', ')}` : ''
  // Una fila sin ninguna de las métricas elegidas (p. ej. filas CRM cuando solo se pide inversión) no aporta nada.
  const having = dims.length && metrics.length ? `HAVING ${metrics.map((m) => `SUM(${m}) IS NOT NULL`).join(' OR ')}` : ''
  // Lo más reciente primero y la pauta antes que el CRM: así la vista previa muestra lo útil.
  const order = dims.length ? `ORDER BY ${dims.map((d) => (d === 'date' || d === 'origen' ? `${d} DESC` : d)).join(', ')}` : ''
  const db = openDatabase()
  try {
    return db.prepare(`SELECT ${select} FROM (${parts.join(' UNION ALL ')}) ${group} ${having} ${order}`).all({ since, until }).map((r) => ({ ...r }))
  } finally { db.close() }
}

export function runUnified(spec, now) {
  const dataset = DATASETS.find((d) => d.value === spec.dataset)
  const { since, until } = resolveDatePreset(spec.datePreset, {}, now)
  let rows
  if (spec.dataset === 'diario') rows = dailyRows(spec, dataset, since, until)
  else {
    // Con todas las redes se incluyen las campañas que solo están en el CRM.
    const all = spec.networks.length === NETWORKS.length
    rows = crossPautaCrm({ since, until, networks: all ? undefined : spec.networks })
      .filter((r) => spec.crm || r.match !== 'solo_crm')
      .map((r) => Object.fromEntries(spec.fields.map((f) => [f, spec.crm || !/crm|enrol|qualified|applicant|atribuible/.test(f) ? r[f] : null])))
  }
  let headers = spec.fields
  if (spec.structure === 'long') {
    const metrics = headers.filter((h) => dataset.fields.find((f) => f.key === h).metric)
    ;({ headers, rows } = toLong(headers, rows, metrics))
    rows = rows.filter((r) => r.value != null)
  }
  return { headers, rows, since, until, name: `pauta-unificada-${since}_a_${until}` }
}
