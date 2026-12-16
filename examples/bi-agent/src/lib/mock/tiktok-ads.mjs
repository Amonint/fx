// Mock determinista de TikTok API for Business (Marketing API).
//
// API:        TikTok API for Business, Marketing API. Base: https://business-api.tiktok.com/open_api/v1.3
// Versión:    v1.3 (documentación consultada el 2026-11-22; contrato completo en docs/api-contracts/tiktok.md)
// Endpoints:  GET  /advertiser/info/        GET /campaign/get/   GET /adgroup/get/   GET /ad/get/
//             GET  /report/integrated/get/  (reporte síncrono, report_type=BASIC, service_type=AUCTION)
//             POST /report/task/create/     GET /report/task/check/
//             GET  /report/task/download/   POST /report/task/cancel/   (flujo asíncrono)
// Jerarquía:  advertiser -> campaign -> adgroup -> ad. Nombres técnicos originales de la API
//             (advertiser_id, campaign_id, adgroup_id, ad_id, stat_time_day, data_level AUCTION_*).
//             No hay adset ni act_: TikTok no usa esa jerarquía.
//
// ORIGINAL vs DERIVADO
//   Todo lo que devuelve handleTikTok() reproduce la forma documentada de la API (envoltorio
//   {code, message, request_id, data}, page_info, valores de métricas como string). Los VALORES
//   son sintéticos (PRNG con semilla), no reales.
//   Lo que calcula la app y NO la API se marca derived y vive solo en deriveReportRow() más abajo.
//
// LIMITACIONES (todo lo no confirmado en la documentación oficial queda fuera; ver "Incertidumbres"
// del contrato)
//   - Solo report_type=BASIC, service_type=AUCTION, data_level AUCTION_ADVERTISER|CAMPAIGN|ADGROUP|AD.
//     No hay AUDIENCE, PLAYABLE_MATERIAL, CATALOG, BC, TT_SHOP, RESERVATION_*, stat_time_hour,
//     query_mode=CHUNK, ad_id_v2 ni Smart+.
//   - Un solo advertiser. Un solo "advertiser_ids" válido; sin Business Center.
//   - reach es ADITIVO en el mock (la API real deduplica usuarios); frequency y
//     cost_per_1000_reached se calculan a partir de ese reach.
//   - El formato numérico de ctr/conversion_rate_v2 (porcentaje con 2 decimales) es una elección del mock.
//   - Los textos de "message" de los errores son del mock salvo el de filtro inválido y el de token vacío.
//   - Sin credenciales ni red: Access-Token es solo un valor de prueba (opción requireToken).
import { mulberry32 } from './prng.mjs'

export const API_VERSION = 'v1.3'
export const BASE_PATH = '/open_api/v1.3'
export const ADVERTISER_ID = '7312345678901234567'
export const DEFAULT_END_DATE = '2026-06-30'

export const DATA_LEVELS = ['AUCTION_ADVERTISER', 'AUCTION_CAMPAIGN', 'AUCTION_ADGROUP', 'AUCTION_AD']
const LEVEL_DIM = { AUCTION_ADVERTISER: 'advertiser_id', AUCTION_CAMPAIGN: 'campaign_id', AUCTION_ADGROUP: 'adgroup_id', AUCTION_AD: 'ad_id' }
const LEVEL_RANK = { AUCTION_ADVERTISER: 0, AUCTION_CAMPAIGN: 1, AUCTION_ADGROUP: 2, AUCTION_AD: 3 }
const ID_DIMS = ['advertiser_id', 'campaign_id', 'adgroup_id', 'ad_id']
export const REPORT_DIMENSIONS = [...ID_DIMS, 'stat_time_day']

// Métricas numéricas (valores string en la respuesta, como documenta la API).
export const NUMERIC_METRICS = [
  'spend', 'impressions', 'clicks', 'ctr', 'cpc', 'cpm', 'reach', 'cost_per_1000_reached',
  'frequency', 'conversion', 'cost_per_conversion', 'conversion_rate_v2',
]
const COST_METRICS = new Set(['spend', 'cpc', 'cpm', 'cost_per_1000_reached', 'cost_per_conversion'])
// Métricas de atributo: nivel mínimo en que son válidas (doc "Attribute metrics").
export const ATTRIBUTE_METRICS = {
  advertiser_name: 0, advertiser_id: 0, campaign_name: 1, objective_type: 1,
  campaign_id: 2, adgroup_name: 2, adgroup_id: 3, ad_name: 3, ad_id: 3, currency: 0,
}
export const REPORT_METRICS = [...NUMERIC_METRICS, ...Object.keys(ATTRIBUTE_METRICS)]
const REPORT_FILTERS = {
  campaign_ids: 1, adgroup_ids: 2, ad_ids: 3, campaign_status: 1, adgroup_status: 2, ad_status: 3, objective_type: 1,
}
const ASYNC_FILTERS = new Set(['campaign_ids', 'adgroup_ids', 'ad_ids'])
const PRIMARY_STATUSES = new Set([
  'STATUS_DELETE', 'STATUS_DELIVERY_OK', 'STATUS_DISABLE', 'STATUS_NOT_DELIVERY', 'STATUS_TIME_DONE',
  'STATUS_RF_CLOSED', 'STATUS_FROZEN', 'STATUS_ALL', 'STATUS_NOT_DELETE',
])

export const ADVERTISER_FIELDS = [
  'advertiser_id', 'status', 'role', 'rejection_reason', 'name', 'timezone', 'display_timezone', 'company',
  'industry', 'address', 'country', 'advertiser_account_type', 'currency', 'contacter', 'email',
  'cellphone_number', 'telephone_number', 'language', 'license_no', 'license_url', 'description', 'balance', 'create_time',
]
export const CAMPAIGN_FIELDS = [
  'advertiser_id', 'campaign_id', 'campaign_name', 'create_time', 'modify_time', 'objective_type', 'campaign_type',
  'campaign_automation_type', 'is_smart_performance_campaign', 'is_search_campaign', 'budget_mode', 'budget',
  'operation_status', 'secondary_status',
]
export const ADGROUP_FIELDS = [
  'advertiser_id', 'campaign_id', 'campaign_name', 'adgroup_id', 'adgroup_name', 'create_time', 'modify_time',
  'promotion_type', 'placement_type', 'comment_disabled', 'audience_ids', 'budget_mode', 'budget', 'schedule_type',
  'schedule_start_time', 'schedule_end_time', 'optimization_goal', 'bid_type', 'billing_event', 'pacing',
  'operation_status', 'secondary_status', 'is_hfss',
]
export const AD_FIELDS = [
  'advertiser_id', 'campaign_id', 'campaign_name', 'adgroup_id', 'adgroup_name', 'ad_id', 'ad_name', 'create_time',
  'modify_time', 'ad_format', 'video_id', 'ad_text', 'call_to_action', 'landing_page_url', 'operation_status',
  'secondary_status', 'display_name', 'is_aco', 'identity_type', 'identity_id', 'is_new_structure',
]
const CAMPAIGN_FILTERS = ['campaign_ids', 'campaign_name', 'primary_status', 'secondary_status', 'objective_type']
const ADGROUP_FILTERS = ['adgroup_ids', 'campaign_ids', 'adgroup_name', 'primary_status', 'secondary_status', 'objective_type', 'optimization_goal']
const AD_FILTERS = ['ad_ids', 'adgroup_ids', 'campaign_ids', 'primary_status', 'secondary_status', 'objective_type', 'optimization_goal']

class ApiError extends Error {
  constructor(code, message, status = 200) {
    super(message)
    this.code = code
    this.status = status
  }
}
const bad = (message) => new ApiError(40002, message)

const pad = (prefix, n) => prefix + String(n).padStart(19 - prefix.length, '0')
const dayMs = 86400000
const parseDay = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s ? Date.parse(s + 'T00:00:00Z') : null)
const fmtDay = (ms) => new Date(ms).toISOString().slice(0, 10)
const fmtTime = (ms, hh = 8) => `${fmtDay(ms)} ${String(hh).padStart(2, '0')}:00:00`

const CAMPAIGN_DEFS = [
  { name: 'MKT MEL 2026-1 ADMISIONES', objective: 'TRAFFIC', budget: 150, goal: 'CLICK', billing: 'CPC', disabled: false },
  { name: 'MKT MAD 2026-1 MARCA', objective: 'VIDEO_VIEWS', budget: 80, goal: 'ENGAGED_VIEW', billing: 'CPV', disabled: false },
  { name: 'MKT MEL 2026-1 ALCANCE', objective: 'REACH', budget: 60, goal: 'REACH', billing: 'CPM', disabled: true },
]

// Construye el universo de objetos y los hechos diarios por anuncio. Determinista: mismo seed, mismos datos.
export function buildTikTokMock({ seed = 20260630, endDate = DEFAULT_END_DATE, days = 90 } = {}) {
  const endMs = parseDay(endDate)
  if (endMs === null) throw new Error('endDate inválido')
  const startMs = endMs - (days - 1) * dayMs
  const advertiser = {
    advertiser_id: ADVERTISER_ID, status: 'STATUS_ENABLE', role: 'ROLE_ADVERTISER', rejection_reason: '',
    name: 'Universidad Andina Demo · TikTok', timezone: 'Etc/GMT+5', display_timezone: 'America/Guayaquil',
    company: 'Mock Company S.A.', industry: '290303', address: null, country: 'EC', advertiser_account_type: 'AUCTION',
    currency: 'USD', contacter: null, email: null, cellphone_number: null, telephone_number: null, language: 'es',
    license_no: 'MOCK-0001', license_url: 'https://example.invalid/license.png', description: 'Cuenta de prueba (mock)',
    balance: 5325.43, create_time: Math.floor((startMs - 30 * dayMs) / 1000),
  }
  const campaigns = []
  const adgroups = []
  const ads = []
  CAMPAIGN_DEFS.forEach((cd, ci) => {
    const campaignId = pad('186', ci + 1)
    const createMs = startMs - 3 * dayMs
    campaigns.push({
      advertiser_id: ADVERTISER_ID, campaign_id: campaignId, campaign_name: cd.name,
      create_time: fmtTime(createMs), modify_time: fmtTime(createMs + 2 * dayMs, 10),
      objective_type: cd.objective, campaign_type: 'REGULAR_CAMPAIGN', campaign_automation_type: 'MANUAL',
      is_smart_performance_campaign: false, is_search_campaign: false, budget_mode: 'BUDGET_MODE_DAY', budget: cd.budget,
      operation_status: cd.disabled ? 'DISABLE' : 'ENABLE',
      secondary_status: cd.disabled ? 'CAMPAIGN_STATUS_DISABLE' : 'CAMPAIGN_STATUS_ENABLE',
      _primary: cd.disabled ? 'STATUS_DISABLE' : 'STATUS_DELIVERY_OK',
    })
    for (let gi = 0; gi < 2; gi++) {
      const adgroupId = pad('187', (ci + 1) * 10 + gi + 1)
      const fromNow = gi === 0
      adgroups.push({
        advertiser_id: ADVERTISER_ID, campaign_id: campaignId, campaign_name: cd.name, adgroup_id: adgroupId,
        adgroup_name: `${cd.name}_AG${gi + 1}`, create_time: fmtTime(createMs, 9), modify_time: fmtTime(createMs + 2 * dayMs, 11),
        promotion_type: 'WEBSITE', placement_type: 'PLACEMENT_TYPE_AUTOMATIC', comment_disabled: false, audience_ids: [],
        budget_mode: 'BUDGET_MODE_DAY', budget: Math.round(cd.budget / 2),
        schedule_type: fromNow ? 'SCHEDULE_FROM_NOW' : 'SCHEDULE_START_END',
        schedule_start_time: fmtTime(startMs, 0),
        ...(fromNow ? {} : { schedule_end_time: fmtTime(endMs + 60 * dayMs, 0) }),
        optimization_goal: cd.goal, bid_type: 'BID_TYPE_NO_BID', billing_event: cd.billing, pacing: 'PACING_MODE_SMOOTH',
        operation_status: 'ENABLE', secondary_status: cd.disabled ? 'ADGROUP_STATUS_CAMPAIGN_DISABLE' : 'ADGROUP_STATUS_DELIVERY_OK',
        is_hfss: false, _primary: cd.disabled ? 'STATUS_DISABLE' : 'STATUS_DELIVERY_OK', _objective: cd.objective,
      })
      const adCount = ci === 0 && gi === 0 ? 3 : 2 // el tercero (borrado) solo en el primer adgroup
      for (let ai = 0; ai < adCount; ai++) {
        const deleted = ai === 2
        ads.push({
          advertiser_id: ADVERTISER_ID, campaign_id: campaignId, campaign_name: cd.name, adgroup_id: adgroupId,
          adgroup_name: `${cd.name}_AG${gi + 1}`, ad_id: pad('188', (ci + 1) * 100 + (gi + 1) * 10 + ai + 1),
          ad_name: `${cd.name}_AG${gi + 1}_AD${ai + 1}`, create_time: fmtTime(createMs, 10), modify_time: fmtTime(createMs + 2 * dayMs, 12),
          ad_format: 'SINGLE_VIDEO', video_id: `v10033g50000mock${ci}${gi}${ai}`, ad_text: `Oferta ${cd.name} #${ai + 1}`,
          call_to_action: 'LEARN_MORE', landing_page_url: 'https://example.invalid/landing',
          operation_status: deleted ? 'DISABLE' : 'ENABLE',
          secondary_status: deleted ? 'AD_STATUS_DELETE' : cd.disabled ? 'AD_STATUS_CAMPAIGN_DISABLE' : 'AD_STATUS_DELIVERY_OK',
          display_name: 'mock_brand', is_aco: false, identity_type: 'CUSTOMIZED_USER', identity_id: `mock-identity-${ci + 1}`,
          is_new_structure: true,
          _primary: deleted ? 'STATUS_DELETE' : cd.disabled ? 'STATUS_DISABLE' : 'STATUS_DELIVERY_OK',
          _objective: cd.objective, _goal: cd.goal,
        })
      }
    }
  })

  // Hechos diarios por anuncio (enteros: spend en centavos).
  const facts = []
  ads.forEach((ad, idx) => {
    const rng = mulberry32(seed + idx * 7919)
    const base = 1500 + Math.floor(rng() * 6000)
    const cpm = 3 + rng() * 5
    const ctr = 0.008 + rng() * 0.017
    const cvr = 0.02 + rng() * 0.04
    const campaignIdx = campaigns.findIndex((c) => c.campaign_id === ad.campaign_id)
    const activeDays = CAMPAIGN_DEFS[campaignIdx].disabled ? days - 30 : days
    for (let d = 0; d < days; d++) {
      const ms = startMs + d * dayMs
      const noise = 0.7 + rng() * 0.6
      const freq = 1.1 + rng() * 0.8
      if (d >= activeDays) continue
      const impressions = Math.round(base * noise * (new Date(ms).getUTCDay() % 6 === 0 ? 1.15 : 1))
      const clicks = Math.round(impressions * ctr * (0.85 + rng() * 0.3))
      facts.push({
        date: fmtDay(ms), ad_id: ad.ad_id, adgroup_id: ad.adgroup_id, campaign_id: ad.campaign_id,
        impressions, clicks, spend_cents: Math.round((impressions * cpm) / 10),
        conversion: Math.round(clicks * cvr), reach: Math.max(1, Math.round(impressions / freq)),
      })
    }
  })
  return { advertiser, campaigns, adgroups, ads, facts, range: { start: fmtDay(startMs), end: fmtDay(endMs) }, seed }
}

const publicEntity = (e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('_')))
const pick = (obj, fields) => Object.fromEntries(fields.filter((f) => f in obj).map((f) => [f, obj[f]]))

// ---- parámetros ----
function jsonish(v, name) {
  if (typeof v !== 'string') return v
  const t = v.trim()
  if (t.startsWith('[') || t.startsWith('{')) {
    try { return JSON.parse(t) } catch { throw bad(`Invalid JSON in parameter: ${name}`) }
  }
  return v
}
function makeParams(req) {
  const q = req.query || {}
  const b = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
  const has = (name) => (q[name] !== undefined ? true : b[name] !== undefined)
  const raw = (name) => jsonish(q[name] !== undefined ? q[name] : b[name], name)
  return {
    has,
    str(name, { required = false } = {}) {
      if (!has(name)) { if (required) throw bad(`Missing required parameter: ${name}`); return undefined }
      const v = raw(name)
      if (typeof v === 'number') return String(v)
      if (typeof v !== 'string' || v === '') throw bad(`Invalid type for parameter: ${name} must be a string`)
      return v
    },
    bool(name) {
      if (!has(name)) return undefined
      const v = raw(name)
      if (v === true || v === 'true') return true
      if (v === false || v === 'false') return false
      throw bad(`Invalid type for parameter: ${name} must be a boolean`)
    },
    int(name, def, min, max) {
      if (!has(name)) return def
      const v = raw(name)
      const n = typeof v === 'number' ? v : /^\d+$/.test(String(v)) ? Number(v) : NaN
      if (!Number.isInteger(n) || n < min || (max !== undefined && n > max)) {
        throw bad(`Invalid value for parameter: ${name} must be an integer in range ${min}-${max ?? 'unbounded'}`)
      }
      return n
    },
    list(name, { required = false } = {}) {
      if (!has(name)) { if (required) throw bad(`Missing required parameter: ${name}`); return undefined }
      const v = raw(name)
      if (!Array.isArray(v) || v.some((x) => typeof x !== 'string' && typeof x !== 'number')) throw bad(`Invalid type for parameter: ${name} must be a list of strings`)
      return v.map(String)
    },
    obj(name) {
      if (!has(name)) return undefined
      const v = raw(name)
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw bad(`Invalid type for parameter: ${name} must be an object`)
      return v
    },
    any(name) { return has(name) ? raw(name) : undefined },
  }
}

// ---- métricas ----
const f2 = (n) => n.toFixed(2)
function aggregate(rows) {
  const a = { impressions: 0, clicks: 0, spend_cents: 0, conversion: 0, reach: 0 }
  for (const r of rows) for (const k of Object.keys(a)) a[k] += r[k]
  return a
}
function numericMetric(name, a) {
  const spend = a.spend_cents / 100
  switch (name) {
    case 'spend': return f2(spend)
    case 'impressions': return String(a.impressions)
    case 'clicks': return String(a.clicks)
    case 'reach': return String(a.reach)
    case 'conversion': return String(a.conversion)
    case 'ctr': return a.impressions ? f2((a.clicks / a.impressions) * 100) : '-'
    case 'cpc': return a.clicks ? f2(spend / a.clicks) : '-'
    case 'cpm': return a.impressions ? f2((spend / a.impressions) * 1000) : '-'
    case 'frequency': return a.reach ? f2(a.impressions / a.reach) : '-'
    case 'cost_per_1000_reached': return a.reach ? f2((spend / a.reach) * 1000) : '-'
    case 'cost_per_conversion': return a.conversion ? f2(spend / a.conversion) : '-'
    case 'conversion_rate_v2': return a.impressions ? f2((a.conversion / a.impressions) * 100) : '-'
    default: return '-'
  }
}

// ---- reportes ----
function parseFilters(params, { asyncMode, level }) {
  const raw = params.any('filtering')
  const out = {}
  if (raw === undefined) return out
  if (!Array.isArray(raw)) throw bad('Invalid type for parameter: filtering must be a list of objects')
  for (const f of raw) {
    if (!f || typeof f !== 'object' || !f.field_name || !f.filter_type || f.filter_value === undefined) {
      throw bad('When you pass in filtering, field_name, filter_type and filter_value must be specified together')
    }
    const minRank = REPORT_FILTERS[f.field_name]
    if (minRank === undefined || (asyncMode && !ASYNC_FILTERS.has(f.field_name))) {
      throw bad(`Invalid value for filter field: ${f.field_name} is not supported`)
    }
    // Un filtro de estado solo aplica a su propio nivel; los ids, a su nivel o inferiores.
    const isStatus = f.field_name.endsWith('_status')
    const rank = LEVEL_RANK[level]
    if ((isStatus && rank !== minRank) || (!isStatus && rank < minRank)) {
      throw bad(`Invalid value for filter field: ${f.field_name} is not supported`)
    }
    if (f.filter_type !== 'IN') throw bad(`Invalid value for filter_type: ${f.filter_type} is not supported for ${f.field_name}`)
    let values
    try { values = JSON.parse(f.filter_value) } catch { values = null }
    if (!Array.isArray(values)) throw bad('filter_value must be a valid JSON array string when filter_type is IN')
    values = values.map(String)
    if (f.field_name.endsWith('_ids') && values.length > 100) throw bad(`Too many values for ${f.field_name}: max 100`)
    if (isStatus && values.some((v) => !PRIMARY_STATUSES.has(v))) throw bad(`Invalid value for ${f.field_name}`)
    out[f.field_name] = values
  }
  return out
}

function statusAllowed(entity, filterValues) {
  const vals = filterValues || ['STATUS_NOT_DELETE']
  if (vals.includes('STATUS_ALL')) return true
  if (vals.includes('STATUS_NOT_DELETE') && entity._primary !== 'STATUS_DELETE') return true
  return vals.includes(entity._primary)
}

function normalizeReportRequest(params, data, { asyncMode }) {
  const reportType = params.str('report_type', { required: true })
  if (reportType !== 'BASIC') throw bad(`report_type ${reportType} is not supported by this mock (only BASIC)`)
  const serviceType = params.str('service_type') ?? 'AUCTION'
  if (serviceType !== 'AUCTION') throw bad(`service_type ${serviceType} is not supported by this mock (only AUCTION)`)
  if (params.has('query_mode') && params.str('query_mode') !== 'REGULAR') throw bad('query_mode CHUNK is not supported by this mock')

  const idList = params.list('advertiser_ids')
  let advertiserId = params.str('advertiser_id')
  let useIds = false
  if (idList) {
    if (!idList.length || idList.length > 5) throw bad('advertiser_ids: size must be 1-5')
    useIds = true
    advertiserId = idList[0]
    if (idList.some((i) => i !== ADVERTISER_ID)) throw new ApiError(40001, 'No permission to operate one or more advertisers in advertiser_ids')
  } else if (!advertiserId) {
    throw bad('Missing required parameter: advertiser_id or advertiser_ids')
  }
  if (advertiserId !== ADVERTISER_ID) throw new ApiError(40001, `No permission to operate advertiser ${advertiserId}`)

  const level = params.str('data_level', { required: true })
  if (!DATA_LEVELS.includes(level)) throw bad(`Invalid value for data_level: ${level} is not supported by this mock`)
  const dimensions = params.list('dimensions', { required: true })
  if (!dimensions.length) throw bad('dimensions must not be empty')
  for (const d of dimensions) if (!REPORT_DIMENSIONS.includes(d)) throw bad(`Invalid value for dimensions: ${d} is not supported`)
  if (new Set(dimensions).size !== dimensions.length) throw bad('dimensions must not contain duplicates')
  const nonAdv = dimensions.filter((d) => ID_DIMS.includes(d) && d !== 'advertiser_id')
  if (nonAdv.length > 1) throw bad('In each request you can only have one ID dimension and (or) one time dimension')
  if (nonAdv.length === 1 && nonAdv[0] !== LEVEL_DIM[level]) throw bad(`The data_level ${level} must match the ID dimension (${LEVEL_DIM[level]})`)
  if (nonAdv.length === 1 && dimensions.includes('advertiser_id') && !useIds) throw bad('advertiser_id can only be combined with another ID dimension when advertiser_ids is used')
  const hasDay = dimensions.includes('stat_time_day')
  const gran = dimensions.includes(LEVEL_DIM[level]) && level !== 'AUCTION_ADVERTISER' ? LEVEL_RANK[level] : dimensions.includes('advertiser_id') ? 0 : -1

  const lifetime = params.bool('query_lifetime') ?? false
  let start = null
  let end = null
  if (lifetime) {
    if (hasDay) throw bad('Breakdown by time is not supported when querying for lifetime metrics')
  } else {
    const s = params.str('start_date', { required: true })
    const e = params.str('end_date', { required: true })
    start = parseDay(s)
    end = parseDay(e)
    if (start === null || end === null) throw bad('start_date and end_date must be valid dates in YYYY-MM-DD format')
    if (end < start) throw bad('end_date must not be earlier than start_date')
    const span = (end - start) / dayMs + 1
    if (!asyncMode && hasDay && span > 30) throw bad('When dimensions contains stat_time_day, the query time range cannot exceed 30 days')
    if (!asyncMode && !hasDay && span > 365) throw bad('The query time range cannot exceed 365 days')
  }

  const metrics = params.list('metrics') ?? ['spend', 'impressions']
  for (const m of metrics) {
    if (!REPORT_METRICS.includes(m)) throw bad(`Invalid value for metrics: ${m} is not supported`)
    if (m in ATTRIBUTE_METRICS && !useIds && (gran < 0 || ATTRIBUTE_METRICS[m] > gran)) {
      throw bad(`Attribute metric ${m} is not supported at this granularity: it requires an ID dimension of its level or lower`)
    }
  }
  const filters = parseFilters(params, { asyncMode, level })
  const orderField = params.str('order_field')
  if (orderField && !NUMERIC_METRICS.includes(orderField)) throw bad(`order_field ${orderField} is not a sortable metric`)
  if (orderField && !metrics.includes(orderField)) throw bad('order_field must be one of the requested metrics')
  const orderType = params.str('order_type') ?? 'DESC'
  if (orderType !== 'ASC' && orderType !== 'DESC') throw bad('order_type must be ASC or DESC')
  return { level, dimensions, metrics, filters, start, end, lifetime, useIds, gran, orderField, orderType, hasDay }
}

function reportRows(req, data) {
  const { level, dimensions, metrics, filters, start, end, lifetime, useIds, gran, orderField, orderType } = req
  // El filtro de estado por defecto (STATUS_NOT_DELETE) solo se aplica al propio nivel de datos:
  // AUCTION_CAMPAIGN incluye todos los anuncios de campañas no borradas, etc. (doc de data_level).
  const own = (entity, lvl, key) => (level === lvl ? statusAllowed(entity, filters[key]) : true)
  const campaignsOk = new Set(data.campaigns.filter((c) => own(c, 'AUCTION_CAMPAIGN', 'campaign_status')
    && (!filters.campaign_ids || filters.campaign_ids.includes(c.campaign_id))
    && (!filters.objective_type || filters.objective_type.includes(c.objective_type))).map((c) => c.campaign_id))
  const adgroupsOk = new Set(data.adgroups.filter((g) => campaignsOk.has(g.campaign_id)
    && own(g, 'AUCTION_ADGROUP', 'adgroup_status')
    && (!filters.adgroup_ids || filters.adgroup_ids.includes(g.adgroup_id))).map((g) => g.adgroup_id))
  const adsOk = new Set(data.ads.filter((a) => adgroupsOk.has(a.adgroup_id)
    && own(a, 'AUCTION_AD', 'ad_status')
    && (!filters.ad_ids || filters.ad_ids.includes(a.ad_id))).map((a) => a.ad_id))
  const facts = data.facts.filter((f) => adsOk.has(f.ad_id) && (lifetime || (f.date >= fmtDay(start) && f.date <= fmtDay(end))) && f.impressions > 0)
  const idDim = dimensions.find((d) => ['campaign_id', 'adgroup_id', 'ad_id'].includes(d))
  const hasDay = dimensions.includes('stat_time_day')
  const groups = new Map()
  for (const f of facts) {
    const key = `${idDim ? f[idDim] : ''}|${hasDay ? f.date : ''}`
    if (!groups.has(key)) groups.set(key, { id: idDim ? f[idDim] : null, date: hasDay ? f.date : null, facts: [] })
    groups.get(key).facts.push(f)
  }
  const byId = {
    campaign_id: new Map(data.campaigns.map((x) => [x.campaign_id, x])),
    adgroup_id: new Map(data.adgroups.map((x) => [x.adgroup_id, x])),
    ad_id: new Map(data.ads.map((x) => [x.ad_id, x])),
  }
  const costDash = useIds && gran < 0
  const list = [...groups.values()].map((g) => {
    const agg = aggregate(g.facts)
    const ent = idDim ? byId[idDim].get(g.id) : null
    const dims = {}
    for (const d of dimensions) {
      if (d === 'advertiser_id') dims[d] = ADVERTISER_ID
      else if (d === 'stat_time_day') dims[d] = `${g.date} 00:00:00`
      else dims[d] = g.id
    }
    const m = {}
    for (const name of metrics) {
      if (NUMERIC_METRICS.includes(name)) m[name] = costDash && COST_METRICS.has(name) ? '-' : numericMetric(name, agg)
      else if (name === 'advertiser_id') m[name] = costDash ? '0' : ADVERTISER_ID
      else if (name === 'advertiser_name') m[name] = data.advertiser.name
      else if (name === 'currency') m[name] = costDash ? '0' : data.advertiser.currency
      else if (name === 'objective_type') m[name] = ent.objective_type ?? ent._objective
      else m[name] = ent[name] // campaign_name, campaign_id, adgroup_name, adgroup_id, ad_name, ad_id
    }
    if (useIds) {
      m.currency = costDash ? '0' : data.advertiser.currency
      m.timezone = costDash ? '0' : data.advertiser.timezone
      m.advertiser_id = costDash ? '0' : ADVERTISER_ID
    }
    return { dimensions: dims, metrics: m, _agg: agg, _id: g.id, _date: g.date }
  })
  if (orderField) {
    const val = (r) => (r.metrics[orderField] === '-' ? null : Number(r.metrics[orderField]))
    list.sort((a, b) => {
      const va = val(a)
      const vb = val(b)
      if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1
      return orderType === 'ASC' ? va - vb : vb - va
    })
  } else {
    list.sort((a, b) => (a._id === b._id ? (a._date < b._date ? -1 : 1) : a._id > b._id ? -1 : 1))
  }
  return list
}

function totalMetrics(req, rows) {
  const agg = aggregate(rows.map((r) => r._agg))
  const m = {}
  for (const name of req.metrics) m[name] = NUMERIC_METRICS.includes(name) ? numericMetric(name, agg) : '-'
  if (req.useIds) { m.currency = '-'; m.timezone = '-'; m.advertiser_id = '-' }
  return m
}
const strip = (r) => ({ dimensions: r.dimensions, metrics: r.metrics })

function toCsv(req, rows) {
  const header = [...req.dimensions, ...Object.keys(rows[0]?.metrics ?? Object.fromEntries(req.metrics.map((x) => [x, 1])))]
  const lines = [header.join(',')]
  for (const r of rows) lines.push([...req.dimensions.map((d) => r.dimensions[d]), ...Object.values(r.metrics)].join(','))
  return lines.join('\n')
}

// ---- servidor ----
export function createTikTokMock({
  seed = 20260630, endDate = DEFAULT_END_DATE, days = 90,
  requireToken = false, throttleAfter = Infinity, taskSteps = ['QUEUING', 'PROCESSING', 'SUCCESS'],
} = {}) {
  const data = buildTikTokMock({ seed, endDate, days })
  const tasks = new Map()
  let counter = 0
  let taskCounter = 0
  const rid = () => {
    const r = mulberry32(seed + counter)
    const hex = Array.from({ length: 20 }, () => Math.floor(r() * 16).toString(16)).join('').toUpperCase()
    return `${endDate.replaceAll('-', '')}000000${hex}`
  }
  const ok = (requestId, d) => ({ status: 200, body: { code: 0, message: 'OK', request_id: requestId, data: d } })

  function listEndpoint(params, { source, fields, filterNames, filterFn }) {
    const advertiserId = params.str('advertiser_id', { required: true })
    if (advertiserId !== ADVERTISER_ID) throw new ApiError(40001, `No permission to operate advertiser ${advertiserId}`)
    const wanted = params.list('fields')
    if (wanted) for (const f of wanted) if (!fields.includes(f)) throw bad(`Invalid value for fields: ${f} is not supported`)
    const filtering = params.obj('filtering') ?? {}
    for (const k of Object.keys(filtering)) if (!filterNames.includes(k)) throw bad(`Invalid value for filtering: ${k} is not supported`)
    for (const k of ['campaign_ids', 'adgroup_ids', 'ad_ids']) {
      if (filtering[k] !== undefined && (!Array.isArray(filtering[k]) || filtering[k].length > 100)) throw bad(`filtering.${k} must be a list with at most 100 ids`)
    }
    if (filtering.primary_status !== undefined && !PRIMARY_STATUSES.has(filtering.primary_status)) throw bad('Invalid value for filtering.primary_status')
    const page = params.int('page', 1, 1)
    const pageSize = params.int('page_size', 10, 1, 1000)
    const primary = filtering.primary_status ? [filtering.primary_status] : undefined
    const all = source
      .filter((e) => statusAllowed(e, primary) && filterFn(e, filtering))
      .sort((a, b) => (a[fields[1]] > b[fields[1]] ? -1 : 1)) // id descendente por defecto (documentado)
    const total = all.length
    const slice = all.slice((page - 1) * pageSize, page * pageSize)
    return {
      list: slice.map((e) => pick(publicEntity(e), wanted ?? fields)),
      page_info: { page, page_size: pageSize, total_number: total, total_page: Math.ceil(total / pageSize) },
    }
  }
  const idsMatch = (e, f, key, prop) => !f[key] || f[key].map(String).includes(e[prop])
  const common = (e, f) => (!f.secondary_status || e.secondary_status === f.secondary_status) && (!f.objective_type || (e.objective_type ?? e._objective) === f.objective_type)

  function route(req, requestId) {
    const params = makeParams(req)
    const path = req.path.replace(/\/+$/, '').replace(BASE_PATH, '')
    const method = (req.method || 'GET').toUpperCase()
    const table = {
      'GET /advertiser/info': () => {
        const ids = params.list('advertiser_ids', { required: true })
        if (!ids.length) throw bad('advertiser_ids must not be empty')
        if (ids.some((i) => i !== ADVERTISER_ID)) throw new ApiError(40001, 'No permission to operate one or more advertisers')
        const wanted = params.list('fields')
        if (wanted) for (const f of wanted) if (!ADVERTISER_FIELDS.includes(f)) throw bad(`Invalid value for fields: ${f} is not supported`)
        return ok(requestId, { list: [pick(data.advertiser, wanted ?? ADVERTISER_FIELDS)] })
      },
      'GET /campaign/get': () => ok(requestId, listEndpoint(params, {
        source: data.campaigns, fields: CAMPAIGN_FIELDS, filterNames: CAMPAIGN_FILTERS,
        filterFn: (e, f) => idsMatch(e, f, 'campaign_ids', 'campaign_id') && common(e, f)
          && (!f.campaign_name || e.campaign_name.toLowerCase().includes(String(f.campaign_name).toLowerCase())),
      })),
      'GET /adgroup/get': () => ok(requestId, listEndpoint(params, {
        source: data.adgroups, fields: ADGROUP_FIELDS, filterNames: ADGROUP_FILTERS,
        filterFn: (e, f) => idsMatch(e, f, 'adgroup_ids', 'adgroup_id') && idsMatch(e, f, 'campaign_ids', 'campaign_id') && common(e, f)
          && (!f.optimization_goal || e.optimization_goal === f.optimization_goal)
          && (!f.adgroup_name || e.adgroup_name.toLowerCase().includes(String(f.adgroup_name).toLowerCase())),
      })),
      'GET /ad/get': () => ok(requestId, listEndpoint(params, {
        source: data.ads, fields: AD_FIELDS, filterNames: AD_FILTERS,
        filterFn: (e, f) => idsMatch(e, f, 'ad_ids', 'ad_id') && idsMatch(e, f, 'adgroup_ids', 'adgroup_id')
          && idsMatch(e, f, 'campaign_ids', 'campaign_id') && common(e, f)
          && (!f.optimization_goal || e._goal === f.optimization_goal),
      })),
      'GET /report/integrated/get': () => {
        const r = normalizeReportRequest(params, data, { asyncMode: false })
        const page = params.int('page', 1, 1)
        const pageSize = params.int('page_size', 10, 1, 1000)
        const enableTotals = params.bool('enable_total_metrics') ?? false
        const rows = reportRows(r, data)
        const idDims = r.dimensions.filter((d) => ID_DIMS.includes(d))
        const totalsValid = idDims.length <= 1 && r.dimensions.every((d) => ID_DIMS.includes(d) || d === 'stat_time_day')
        const out = {
          page_info: { page, page_size: pageSize, total_number: rows.length, total_page: Math.ceil(rows.length / pageSize) },
          list: rows.slice((page - 1) * pageSize, page * pageSize).map(strip),
        }
        if (enableTotals && totalsValid) out.total_metrics = totalMetrics(r, rows)
        return ok(requestId, out)
      },
      'POST /report/task/create': () => {
        const r = normalizeReportRequest(params, data, { asyncMode: true })
        const format = params.str('output_format') ?? 'CSV_STRING'
        if (!['CSV_STRING', 'CSV_DOWNLOAD', 'XLSX_DOWNLOAD'].includes(format)) throw bad(`Invalid value for output_format: ${format}`)
        const rows = reportRows(r, data)
        const taskId = pad('740', ++taskCounter * 1000 + Math.floor(mulberry32(seed + taskCounter)() * 999))
        tasks.set(taskId, { id: taskId, format, file_name: params.str('file_name') ?? ' ', req: r, rows, checks: 0, canceled: false })
        return ok(requestId, { task_id: taskId })
      },
      'GET /report/task/check': () => {
        const t = taskFor(params)
        const status = t.canceled ? 'CANCELED' : taskSteps[Math.min(t.checks, taskSteps.length - 1)]
        t.checks++
        return ok(requestId, { status, message: status === 'FAILED' ? 'Task failed (mock)' : '' })
      },
      'GET /report/task/download': () => {
        const t = taskFor(params)
        const last = taskSteps[taskSteps.length - 1]
        if (t.canceled || last !== 'SUCCESS' || t.checks < taskSteps.length) throw bad('The task has not completed successfully, so it cannot be downloaded')
        if (t.format === 'CSV_STRING') return { status: 200, body: toCsv(t.req, t.rows) }
        const ext = t.format === 'XLSX_DOWNLOAD' ? 'xlsx' : 'csv'
        const base = t.file_name.trim() || `report_${t.id}`
        return ok(requestId, {
          output_format: t.format, file_name: base.endsWith(`.${ext}`) ? base : `${base}.${ext}`,
          download_url: `https://example.invalid/wsos_v2/statistics/object/${t.id}`,
        })
      },
      'POST /report/task/cancel': () => {
        const t = taskFor(params, { advertiserOptional: true })
        const current = t.canceled ? 'CANCELED' : taskSteps[Math.min(t.checks, taskSteps.length - 1)]
        if (!['QUEUING', 'PROCESSING'].includes(current)) throw bad('Only a queued or processing task can be canceled')
        t.canceled = true
        return ok(requestId, { status: 'CANCELED' })
      },
    }
    const handler = table[`${method} ${path}`]
    if (!handler) {
      throw new ApiError(40008, 'The interface has not been implemented in this mock (wrong path or method)', 404)
    }
    return handler()
  }

  function taskFor(params, { advertiserOptional = false } = {}) {
    const advertiserId = params.str('advertiser_id', { required: !advertiserOptional })
    if (advertiserId !== undefined && advertiserId !== ADVERTISER_ID) throw new ApiError(40001, `No permission to operate advertiser ${advertiserId}`)
    const taskId = params.str('task_id', { required: true })
    const t = tasks.get(taskId)
    if (!t) throw new ApiError(40007, `The task ${taskId} does not exist`)
    return t
  }

  function handle(req) {
    counter++
    const requestId = rid()
    try {
      const headers = req.headers || {}
      const token = headers['Access-Token'] ?? headers['access-token'] ?? req.query?.['Access-Token']
      if (requireToken) {
        if (!token) throw new ApiError(40104, 'Access token is null, you should set it in http header with key Access-Token.')
        if (token === 'expired') throw new ApiError(40102, 'The access token has expired')
        if (token !== 'mock-token') throw new ApiError(40105, 'Invalid or incorrect access token')
      }
      if (counter > throttleAfter) throw new ApiError(40100, 'Requests made too frequently. The rate limit for the endpoint at the developer application level has been reached.')
      return route(req, requestId)
    } catch (e) {
      if (e instanceof ApiError) return { status: e.status, body: { code: e.code, message: e.message, request_id: requestId, data: {} } }
      return { status: 200, body: { code: 50000, message: 'System error', request_id: requestId, data: {} } }
    }
  }
  return { handle, data }
}

const defaultMock = createTikTokMock()
export const tiktokData = defaultMock.data

// Punto de entrada: handleTikTok({method, path, query, body, headers?}) -> {status, body}.
// path puede incluir o no el prefijo /open_api/v1.3. Para el flujo asíncrono (estado de la tarea) use
// createTikTokMock() y su .handle para tener estado propio.
export function handleTikTok(req) {
  return defaultMock.handle(req)
}

// DERIVED: cálculos de la app, no de la API. Convierte una fila de reporte (valores string) a números y
// una fecha ISO. '-' (sin dato) se convierte en null. Campos derived: date, y cada métrica numérica.
export function deriveReportRow(row) {
  const num = (v) => (v === undefined || v === '-' ? null : Number(v))
  const day = row.dimensions?.stat_time_day
  return {
    date: day ? day.slice(0, 10) : null, // derived: de "YYYY-MM-DD 00:00:00"
    ids: Object.fromEntries(Object.entries(row.dimensions).filter(([k]) => k !== 'stat_time_day')),
    metrics: Object.fromEntries(Object.entries(row.metrics).map(([k, v]) => [k, NUMERIC_METRICS.includes(k) ? num(v) : v])), // derived: string -> number
  }
}
