// Mock determinista de la X Ads API (sin red, sin credenciales).
//
// API:         X Ads API, base https://ads-api.x.com, version 12 (v12) en la ruta.
// Docs:        https://docs.x.com/x-ads-api/ (consultadas 2026-11-22). Contrato: docs/api-contracts/x.md
// Endpoints:   GET accounts | accounts/:account_id
//              GET accounts/:account_id/{campaigns,line_items,promoted_tweets,funding_instruments}
//              GET stats/accounts/:account_id              (analytics sincronos, max 7 dias)
//              POST|GET stats/jobs/accounts/:account_id    (analytics asincronos: PROCESSING -> SUCCESS)
//              GET <url del job>                           (descarga gzip; la URL real es opaca, aqui es del mock)
// Jerarquia:   account > funding_instrument; account > campaign > line_item > promoted_tweet.
//              NO usa campaign/adset/ad de Meta.
//
// ORIGINAL (nombres/estructura de la doc oficial): campos de entidades, parametros, `request`,
//   `data_type`, `time_series_length`, `data[].id_data[].metrics`, campos del job, `next_cursor`,
//   `total_count`, codigos de error y cabeceras x-rate-limit-*.
// MOCK (inventado, solo valores): todos los numeros, ids, nombres, fechas de creacion, URL de
//   descarga, expires_at, y la regla "PROCESSING en el 1er GET, SUCCESS desde el 2o".
// DERIVADO (calculado por la app, NUNCA devuelto por la API): ver deriveXMetrics().
//
// Limitaciones (ver "Incertidumbres" en el contrato): sin OAuth 1.0a; sin WEB_CONVERSION,
//   MOBILE_CONVERSION ni LIFE_TIME_VALUE_MOBILE_CONVERSION (forma del objeto no confirmada);
//   segmentaciones validadas pero sin filas segmentadas (forma de `segment` no documentada);
//   sin PROMOTED_ACCOUNT; `sort_by` y `with_draft` se ignoran; stats solo por entidades generadas.

import { gzipSync } from 'node:zlib'
import { mulberry32 } from './prng.mjs'

export const X_API_VERSION = '12'
export const X_DEFAULT_SEED = 20261122

const HOUR = 3600000
const DAY = 24 * HOUR
const RATE_WINDOW_S = 900 // 15 min (lecturas y analytics sincronos)

const ENTITIES = ['ACCOUNT', 'CAMPAIGN', 'FUNDING_INSTRUMENT', 'LINE_ITEM', 'PROMOTED_ACCOUNT', 'PROMOTED_TWEET']
const GRANULARITIES = ['DAY', 'HOUR', 'TOTAL']
const PLACEMENTS = ['ALL_ON_TWITTER', 'SPOTLIGHT', 'TREND']
const SEGMENTATION_TYPES = ['AGE', 'GENDER', 'METROS', 'REGIONS', 'PLATFORMS', 'CONVERSION_TAGS']
const SUPPORTED_GROUPS = ['ENGAGEMENT', 'BILLING', 'VIDEO']
const KNOWN_GROUPS = [...SUPPORTED_GROUPS, 'WEB_CONVERSION', 'MOBILE_CONVERSION', 'LIFE_TIME_VALUE_MOBILE_CONVERSION']

// Metricas por grupo segun la doc. `acct` = disponible para ACCOUNT / FUNDING_INSTRUMENT.
export const X_METRIC_GROUPS = {
  ENGAGEMENT: {
    entities: ['ACCOUNT', 'FUNDING_INSTRUMENT', 'CAMPAIGN', 'LINE_ITEM', 'PROMOTED_TWEET'],
    metrics: ['engagements', 'impressions', 'retweets', 'replies', 'likes', 'follows', 'card_engagements', 'clicks', 'app_clicks', 'url_clicks', 'qualified_impressions', 'carousel_swipes'],
    acct: ['engagements', 'impressions', 'retweets', 'replies', 'likes', 'follows'],
  },
  BILLING: {
    entities: ['FUNDING_INSTRUMENT', 'CAMPAIGN', 'LINE_ITEM', 'PROMOTED_TWEET'],
    metrics: ['billed_engagements', 'billed_charge_local_micro'],
  },
  VIDEO: {
    entities: ['CAMPAIGN', 'LINE_ITEM', 'PROMOTED_TWEET'],
    metrics: ['video_total_views', 'video_views_25', 'video_views_50', 'video_views_75', 'video_views_100', 'video_cta_clicks', 'video_content_starts', 'video_3s100pct_views', 'video_6s_views', 'video_15s_views'],
  },
}
// El mock nunca rellena estas metricas (el ejemplo oficial las devuelve null): equivale a 0 en la UI.
const ALWAYS_NULL = new Set(['card_engagements', 'app_clicks', 'qualified_impressions', 'carousel_swipes'])

// ---------------------------------------------------------------- utilidades
function hashStr(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
const iso = (ms) => new Date(ms).toISOString()
const isoSec = (ms) => iso(ms).replace('.000Z', 'Z')

const fmtCache = new Map()
function tzHour(ms, tz) {
  let f = fmtCache.get(tz)
  if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }); fmtCache.set(tz, f) }
  return Number(f.format(new Date(ms)))
}

// ---------------------------------------------------------------- mundo (entidades)
export function buildXWorld(seed = X_DEFAULT_SEED) {
  const rng = mulberry32(seed)
  const used = new Set()
  const b36 = (len) => {
    for (;;) {
      let s = ''
      for (let i = 0; i < len; i++) s += '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(rng() * 36)]
      if (/^[a-z]/.test(s) && !used.has(s)) { used.add(s); return s }
    }
  }
  const digits = (len) => { let s = String(1 + Math.floor(rng() * 9)); while (s.length < len) s += Math.floor(rng() * 10); return s }
  const pick = (a) => a[Math.floor(rng() * a.length)]
  const base = Date.UTC(2026, 0, 5, 12, 0, 0)

  const OBJECTIVES = ['ENGAGEMENTS', 'FOLLOWERS', 'VIDEO_VIEWS', 'WEBSITE_CLICKS', 'REACH']
  const INDUSTRIES = ['RETAIL', 'TECHNOLOGY', 'TRAVEL', 'MEDIA']
  const acctDefs = [
    { name: 'Demo Retail MX', tz: 'America/Mexico_City', cur: 'MXN', deleted: false },
    { name: 'Universidad Andina Demo · X', tz: 'America/Los_Angeles', cur: 'USD', deleted: false },
    { name: 'Demo Travel ES', tz: 'Europe/Madrid', cur: 'EUR', deleted: false },
    { name: 'Demo Archived', tz: 'America/New_York', cur: 'USD', deleted: true },
  ]

  const accounts = []
  const by = {}
  for (const [ai, d] of acctDefs.entries()) {
    const id = b36(11)
    const created = base + ai * DAY
    const account = {
      name: d.name,
      business_name: ai === 0 ? 'Demo Retail S.A.' : null,
      timezone: d.tz,
      timezone_switch_at: iso(Date.UTC(2026, 2, 29)),
      id,
      created_at: iso(created),
      updated_at: iso(created + DAY),
      business_id: null,
      approval_status: 'ACCEPTED',
      deleted: d.deleted,
    }
    const detail = { ...account, industry_type: INDUSTRIES[ai % INDUSTRIES.length] }
    const bucket = { account, detail, currency: d.cur, funding_instruments: [], campaigns: [], line_items: [], promoted_tweets: [] }

    for (let f = 0; f < 2; f++) {
      const card = f === 0
      bucket.funding_instruments.push({
        start_time: iso(created),
        end_time: null,
        description: card ? 'Visa ending in 0650' : 'Insertion order demo',
        credit_limit_local_micro: card ? null : 50_000_000_000,
        credit_remaining_local_micro: null,
        funded_amount_local_micro: card ? null : 50_000_000_000,
        id: b36(5),
        entity_status: 'ACTIVE',
        account_id: id,
        reasons_not_able_to_fund: [],
        io_header: null,
        currency: d.cur,
        type: card ? 'CREDIT_CARD' : 'INSERTION_ORDER',
        able_to_fund: true,
        created_at: iso(created + HOUR),
        updated_at: iso(created + 2 * HOUR),
        deleted: false,
      })
    }

    for (let c = 0; c < 4; c++) {
      const fi = bucket.funding_instruments[c % 2]
      const paused = c === 3
      const campaign = {
        name: `MKT MEL 2026-1 ${['BECAS', 'TECNOLOGIAS', 'IDIOMAS', 'CASA ABIERTA'][c]}`,
        budget_optimization: 'LINE_ITEM',
        reasons_not_servable: paused ? ['PAUSED_BY_ADVERTISER'] : [],
        servable: !paused,
        purchase_order_number: null,
        effective_status: paused ? 'UNKNOWN' : 'RUNNING',
        daily_budget_amount_local_micro: (50 + Math.floor(rng() * 450)) * 1_000_000,
        funding_instrument_id: fi.id,
        duration_in_days: null,
        standard_delivery: null,
        total_budget_amount_local_micro: null,
        id: b36(5),
        entity_status: paused ? 'PAUSED' : 'ACTIVE',
        frequency_cap: null,
        currency: d.cur,
        created_at: iso(created + DAY),
        updated_at: iso(created + 2 * DAY),
        deleted: false,
      }
      bucket.campaigns.push(campaign)
      for (let l = 0; l < 3; l++) {
        const objective = pick(OBJECTIVES)
        const li = {
          advertiser_user_id: digits(10),
          name: `${campaign.name} LI${l + 1}`,
          placements: ['ALL_ON_TWITTER'],
          start_time: iso(created + 2 * DAY),
          end_time: null,
          bid_amount_local_micro: (1 + Math.floor(rng() * 5)) * 100_000,
          bid_strategy: 'MAX',
          pay_by: 'ENGAGEMENT',
          advertiser_domain: null,
          target_cpa_local_micro: null,
          primary_web_event_tag: null,
          goal: 'ENGAGEMENT',
          objective,
          product_type: 'PROMOTED_TWEETS',
          daily_budget_amount_local_micro: null,
          total_budget_amount_local_micro: null,
          funding_instrument_id: fi.id,
          campaign_id: campaign.id,
          duration_in_days: null,
          standard_delivery: null,
          id: b36(5),
          entity_status: campaign.entity_status,
          automatic_tweet_promotion: null,
          frequency_cap: null,
          android_app_store_identifier: null,
          ios_app_store_identifier: null,
          categories: [],
          currency: d.cur,
          creative_source: 'MANUAL',
          created_at: iso(created + 3 * DAY),
          updated_at: iso(created + 4 * DAY),
          deleted: false,
        }
        bucket.line_items.push(li)
        for (let p = 0; p < 2; p++) {
          bucket.promoted_tweets.push({
            line_item_id: li.id,
            id: b36(6),
            entity_status: campaign.entity_status,
            created_at: iso(created + 4 * DAY),
            updated_at: iso(created + 5 * DAY),
            approval_status: 'ACCEPTED',
            tweet_id: digits(18),
            deleted: false,
            // peso interno (NO es campo de la API; se elimina al servir)
          })
        }
      }
    }
    // Un promoted_tweet borrado por cuenta, para probar with_deleted.
    const last = bucket.promoted_tweets[bucket.promoted_tweets.length - 1]
    last.deleted = true
    last.entity_status = 'PAUSED'

    accounts.push(account)
    by[id] = bucket
  }
  return { seed, accounts, by }
}

// ---------------------------------------------------------------- metricas deterministas
export function hourMetrics(ptId, placement, h) {
  const r = mulberry32(hashStr(`${ptId}|${placement}|${h}`))
  const w = 0.4 + (hashStr(ptId) % 100) / 100 // peso estable por promoted_tweet
  const impressions = Math.floor(r() * 600 * w)
  const engagements = Math.floor(impressions * r() * 0.12)
  const part = () => Math.floor(engagements * r())
  const clicks = part()
  const vt = Math.floor(impressions * r() * 0.3)
  const v25 = Math.floor(vt * 0.8 * r())
  const v50 = Math.floor(v25 * r())
  const v75 = Math.floor(v50 * r())
  const v100 = Math.floor(v75 * r())
  const billed = Math.floor(engagements * r())
  return {
    impressions, engagements, clicks, url_clicks: Math.floor(clicks * r()),
    likes: part(), retweets: part(), replies: part(), follows: part(),
    billed_engagements: billed, billed_charge_local_micro: billed * (100_000 + Math.floor(r() * 400_000)),
    video_total_views: vt, video_views_25: v25, video_views_50: v50, video_views_75: v75, video_views_100: v100,
    video_cta_clicks: Math.floor(vt * r() * 0.1), video_content_starts: Math.floor(vt * (0.8 + 0.2 * r())),
    video_3s100pct_views: Math.floor(vt * r()), video_6s_views: Math.floor(vt * r()), video_15s_views: Math.floor(vt * r()),
  }
}

function buildBuckets(startMs, endMs, granularity, tz) {
  if (granularity === 'TOTAL') return [{ s: startMs, e: endMs }]
  const out = []
  const step = granularity === 'HOUR' ? HOUR : DAY
  for (let cur = startMs; cur < endMs;) {
    let nxt = cur + step
    if (granularity === 'DAY') {
      if (tzHour(nxt, tz) === 23) nxt += HOUR
      else if (tzHour(nxt, tz) === 1) nxt -= HOUR
    }
    out.push({ s: cur, e: Math.min(nxt, endMs) })
    cur = nxt
  }
  return out
}

// ---------------------------------------------------------------- errores y paginacion
function err(status, code, message, parameter, params = {}, headers = {}) {
  const e = { code, message }
  if (parameter) e.parameter = parameter
  return { status, body: { errors: [e], request: { params } }, headers }
}
class ApiError extends Error { constructor(res) { super(res.body.errors[0].message); this.res = res } }
const fail = (...a) => { throw new ApiError(err(...a)) }

const asBool = (v) => v === true || v === 'true'
const asList = (v) => (v == null || v === '' ? null : Array.isArray(v) ? v.map(String) : String(v).split(',').map((s) => s.trim()).filter(Boolean))

function paginate(items, q) {
  if (asBool(q.with_total_count) && q.cursor != null) fail(400, 'EXCLUSIVE_PARAMETERS', 'with_total_count and cursor are mutually exclusive', 'with_total_count', q)
  let count = 200
  if (q.count != null) {
    count = Number(q.count)
    if (!Number.isInteger(count) || count < 1 || count > 1000) fail(400, 'INVALID_PARAMETER', 'count must be an integer between 1 and 1000', 'count', q)
  }
  let offset = 0
  if (q.cursor != null) {
    const m = /^o(\d+)$/.exec(Buffer.from(String(q.cursor), 'base64url').toString())
    if (!m) fail(400, 'INVALID_PARAMETER', 'cursor is not valid', 'cursor', q)
    offset = Number(m[1])
  }
  const data = items.slice(offset, offset + count)
  // Doc: next_cursor es null cuando se devuelven menos de `count` entidades.
  const next_cursor = data.length < count ? null : Buffer.from(`o${offset + count}`).toString('base64url')
  const body = { request: { params: { ...q } }, next_cursor, data }
  if (asBool(q.with_total_count)) body.total_count = items.length
  return body
}

// ---------------------------------------------------------------- fabrica del mock
export function createXMock({ seed = X_DEFAULT_SEED, nowMs = Date.UTC(2026, 10, 22, 0, 0, 0) } = {}) {
  const world = buildXWorld(seed)
  const state = { nowMs, buckets: new Map(), jobs: new Map(), jobSeq: 0 }

  function rate(cat, limit, scope, accountLevel) {
    const key = `${cat}|${scope}`
    let b = state.buckets.get(key)
    const nowS = Math.floor(state.nowMs / 1000)
    if (!b || nowS >= b.reset) { b = { count: 0, reset: nowS + RATE_WINDOW_S }; state.buckets.set(key, b) }
    b.count++
    const remaining = Math.max(0, limit - b.count)
    const h = { 'x-rate-limit-limit': String(limit), 'x-rate-limit-remaining': String(remaining), 'x-rate-limit-reset': String(b.reset) }
    if (accountLevel) {
      h['x-account-rate-limit-limit'] = h['x-rate-limit-limit']
      h['x-account-rate-limit-remaining'] = h['x-rate-limit-remaining']
      h['x-account-rate-limit-reset'] = h['x-rate-limit-reset']
    }
    if (b.count > limit) throw new ApiError(err(429, 'TOO_MANY_REQUESTS', 'Rate limit exceeded', null, {}, h))
    return h
  }

  const acct = (id, { allowDeleted = false } = {}) => {
    const b = world.by[id]
    if (!b || (b.account.deleted && !allowDeleted)) fail(403, 'ACCOUNT_NOT_FOUND', `Account ${id} not found`, 'account_id')
    return b
  }

  // ----- validacion de analytics (comun a sincrono y asincrono)
  function parseStats(accountId, p, { async: isAsync }) {
    const b = acct(accountId)
    for (const k of ['entity', 'entity_ids', 'granularity', 'metric_groups', 'placement', 'start_time', 'end_time']) {
      if (p[k] == null || p[k] === '') fail(400, 'MISSING_PARAMETER', `${k} is required`, k, p)
    }
    const entity = String(p.entity)
    if (!ENTITIES.includes(entity)) fail(400, 'INVALID_PARAMETER', `entity must be one of ${ENTITIES.join(', ')}`, 'entity', p)
    if (entity === 'PROMOTED_ACCOUNT') fail(400, 'INVALID_PARAMETER', 'PROMOTED_ACCOUNT is not generated by this mock', 'entity', p)
    const ids = asList(p.entity_ids)
    if (!ids || ids.length > 20) fail(400, 'INVALID_PARAMETER', 'entity_ids accepts 1 to 20 ids', 'entity_ids', p)
    const granularity = String(p.granularity)
    if (!GRANULARITIES.includes(granularity)) fail(400, 'INVALID_PARAMETER', `granularity must be one of ${GRANULARITIES.join(', ')}`, 'granularity', p)
    const placement = String(p.placement)
    if (!PLACEMENTS.includes(placement)) fail(400, 'INVALID_PARAMETER', `placement must be one of ${PLACEMENTS.join(', ')} (one value per request)`, 'placement', p)
    const groups = asList(p.metric_groups)
    for (const g of groups) {
      if (!KNOWN_GROUPS.includes(g)) fail(400, 'INVALID_PARAMETER', `unknown metric group ${g}`, 'metric_groups', p)
      if (!SUPPORTED_GROUPS.includes(g)) fail(400, 'INVALID_PARAMETER', `${g} is not supported by this mock`, 'metric_groups', p)
      if (!X_METRIC_GROUPS[g].entities.includes(entity)) fail(400, 'INVALID_PARAMETER', `metric group ${g} is not available for entity ${entity}`, 'metric_groups', p)
    }
    const t = {}
    for (const k of ['start_time', 'end_time']) {
      const ms = Date.parse(String(p[k]))
      if (!/^\d{4}-\d\d-\d\dT\d\d:00:00(\.0+)?(Z|[+-]\d\d:?\d\d)$/.test(String(p[k])) || Number.isNaN(ms)) fail(400, 'INVALID_PARAMETER', `${k} must be ISO 8601 in whole hours`, k, p)
      t[k] = ms
    }
    if (t.end_time <= t.start_time) fail(400, 'INVALID_PARAMETER', 'end_time must be after start_time', 'end_time', p)
    const segmentation = p.segmentation_type == null || p.segmentation_type === '' ? null : String(p.segmentation_type)
    if (segmentation) {
      if (!isAsync) fail(400, 'INVALID_PARAMETER', 'segmentation_type is only available through the asynchronous endpoints', 'segmentation_type', p)
      if (!SEGMENTATION_TYPES.includes(segmentation)) fail(400, 'INVALID_PARAMETER', `segmentation_type must be one of ${SEGMENTATION_TYPES.join(', ')}`, 'segmentation_type', p)
      if (segmentation === 'CONVERSION_TAGS') fail(400, 'INVALID_PARAMETER', 'CONVERSION_TAGS requires WEB_CONVERSION, not supported by this mock', 'segmentation_type', p)
      if ((segmentation === 'METROS' || segmentation === 'REGIONS') && !p.country) fail(400, 'MISSING_PARAMETER', `country is required for ${segmentation}`, 'country', p)
    }
    const maxDays = !isAsync ? 7 : segmentation ? 45 : 90
    if (t.end_time - t.start_time > maxDays * DAY) fail(400, 'INVALID_TIME_WINDOW', `The maximum time window is ${maxDays} days`, 'end_time', p)
    if (granularity === 'DAY' && (tzHour(t.start_time, b.account.timezone) !== 0 || tzHour(t.end_time, b.account.timezone) !== 0)) {
      fail(400, 'INVALID_PARAMETER', 'DAY granularity requires start_time and end_time at midnight in the account time zone', 'granularity', p)
    }
    // Existencia de las entidades en la cuenta.
    const pool = { ACCOUNT: [b.account], CAMPAIGN: b.campaigns, FUNDING_INSTRUMENT: b.funding_instruments, LINE_ITEM: b.line_items, PROMOTED_TWEET: b.promoted_tweets }[entity]
    const notFound = { ACCOUNT: 'ACCOUNT_NOT_FOUND', CAMPAIGN: 'CAMPAIGN_NOT_FOUND', FUNDING_INSTRUMENT: 'FUNDING_INSTRUMENT_NOT_FOUND', LINE_ITEM: 'LINE_ITEM_NOT_FOUND', PROMOTED_TWEET: 'PROMOTED_TWEET_NOT_FOUND' }[entity]
    for (const id of ids) if (!pool.some((e) => e.id === id)) fail(entity === 'ACCOUNT' ? 403 : 404, notFound, `${entity} ${id} not found`, 'entity_ids', p)
    return { b, entity, ids, granularity, placement, groups, startMs: t.start_time, endMs: t.end_time, segmentation }
  }

  // ----- construccion del resultado estadistico (mismo esquema sincrono y fichero async)
  function statsPayload(accountId, p, q) {
    const { b, entity, ids, granularity, placement, groups, startMs, endMs } = q
    const buckets = buildBuckets(startMs, endMs, granularity, b.account.timezone)
    const ptsOf = (id) => {
      if (entity === 'PROMOTED_TWEET') return [id]
      if (entity === 'LINE_ITEM') return b.promoted_tweets.filter((t) => t.line_item_id === id).map((t) => t.id)
      const lis = entity === 'CAMPAIGN' ? b.line_items.filter((l) => l.campaign_id === id)
        : entity === 'FUNDING_INSTRUMENT' ? b.line_items.filter((l) => l.funding_instrument_id === id) : b.line_items
      const set = new Set(lis.map((l) => l.id))
      return b.promoted_tweets.filter((t) => set.has(t.line_item_id)).map((t) => t.id)
    }
    const names = []
    for (const g of groups) {
      const def = X_METRIC_GROUPS[g]
      const list = (g === 'ENGAGEMENT' && (entity === 'ACCOUNT' || entity === 'FUNDING_INSTRUMENT')) ? def.acct : def.metrics
      for (const m of list) if (!names.includes(m)) names.push(m)
    }
    const data = ids.map((id) => {
      const pts = ptsOf(id)
      const metrics = {}
      for (const m of names) metrics[m] = ALWAYS_NULL.has(m) ? null : []
      for (const bk of buckets) {
        const sums = {}
        for (let h = Math.floor(bk.s / HOUR); h < Math.floor(bk.e / HOUR); h++) {
          for (const pt of pts) {
            const v = hourMetrics(pt, placement, h)
            for (const m of names) if (!ALWAYS_NULL.has(m)) sums[m] = (sums[m] || 0) + v[m]
          }
        }
        for (const m of names) if (!ALWAYS_NULL.has(m)) metrics[m].push(sums[m] || 0)
      }
      return { id, id_data: [{ segment: null, metrics }] }
    })
    return {
      request: { params: { account_id: accountId, entity, entity_ids: ids, granularity, metric_groups: groups, placement, start_time: isoSec(startMs), end_time: isoSec(endMs) } },
      data_type: 'stats',
      time_series_length: buckets.length,
      data,
    }
  }

  const jobView = (j, status, url) => ({
    start_time: isoSec(j.q.startMs), segmentation_type: j.q.segmentation, url, id_str: j.id, entity_ids: j.q.ids,
    end_time: isoSec(j.q.endMs), country: j.country, placement: j.q.placement, id: j.id,
    expires_at: url ? isoSec(j.createdMs + 7 * DAY) : null, account_id: j.accountId, status,
    granularity: j.q.granularity, entity: j.q.entity, created_at: isoSec(j.createdMs), platform: null,
    updated_at: isoSec(j.createdMs), metric_groups: j.q.groups,
  })

  function handle({ method = 'GET', path = '', query = {}, body = {} }) {
    try { return dispatch(String(method).toUpperCase(), path, query || {}, body || {}) }
    catch (e) { if (e instanceof ApiError) return e.res; throw e }
  }

  function dispatch(method, rawPath, query, body) {
    let pathname = rawPath
    if (/^https?:\/\//.test(pathname)) pathname = new URL(pathname).pathname
    const seg = pathname.split('?')[0].replace(/^\/+|\/+$/g, '').split('/')
    if (/^\d+$/.test(seg[0])) { if (seg[0] !== X_API_VERSION) fail(404, 'ROUTE_NOT_FOUND', `Unknown API version ${seg[0]}`); seg.shift() }
    const [a, b, c, d] = seg
    const only = (m) => { if (method !== m) fail(405, 'METHOD_NOT_ALLOWED', `${method} is not allowed on this route`) }

    // Descarga del resultado de un job (ruta del mock).
    if (a === 'download' && b) {
      only('GET')
      const id = b.replace(/\.json\.gz$/, '')
      const j = state.jobs.get(id)
      if (!j || j.polls < 2) fail(404, 'NOT_FOUND', 'Job result not found')
      const file = statsPayload(j.accountId, j.params, j.q)
      if (j.q.segmentation) { file.data = []; file.time_series_length = 0 } // forma de `segment` no documentada
      return { status: 200, body: gzipSync(Buffer.from(JSON.stringify(file))), headers: { 'content-type': 'application/gzip' } }
    }

    if (a === 'accounts' && !b) {
      only('GET')
      const h = rate('global_reads', 5, 'user', false)
      let list = world.accounts
      if (!asBool(query.with_deleted)) list = list.filter((x) => !x.deleted)
      const ids = asList(query.account_ids)
      if (ids) list = list.filter((x) => ids.includes(x.id))
      if (query.q) list = list.filter((x) => x.name.toLowerCase().startsWith(String(query.q).toLowerCase()))
      return { status: 200, body: paginate(list, query), headers: h }
    }

    if (a === 'accounts' && b && !c) {
      only('GET')
      const h = rate('account_reads', 2000, b, true)
      const bk = acct(b, { allowDeleted: asBool(query.with_deleted) })
      return { status: 200, body: { request: { params: { account_id: b, ...query } }, data: bk.detail }, headers: h }
    }

    if (a === 'accounts' && b && c && !d) {
      const lists = { campaigns: 'campaigns', line_items: 'line_items', promoted_tweets: 'promoted_tweets', funding_instruments: 'funding_instruments' }
      if (!lists[c]) fail(404, 'ROUTE_NOT_FOUND', `Unknown route ${pathname}`)
      only('GET')
      const h = rate(c === 'campaigns' || c === 'line_items' ? 'core_reads' : 'account_reads', c === 'campaigns' || c === 'line_items' ? 10000 : 2000, `${b}|${c}`, true)
      const bk = acct(b)
      let list = bk[lists[c]]
      if (!asBool(query.with_deleted)) list = list.filter((x) => !x.deleted)
      const filt = { campaign_ids: 'campaign_id', line_item_ids: 'line_item_id', funding_instrument_ids: 'funding_instrument_id' }
      const byId = { campaigns: 'campaign_ids', line_items: 'line_item_ids', promoted_tweets: 'promoted_tweet_ids', funding_instruments: 'funding_instrument_ids' }[c]
      const own = asList(query[byId]); if (own) list = list.filter((x) => own.includes(x.id))
      for (const [qk, field] of Object.entries(filt)) {
        if (qk === byId) continue
        const v = asList(query[qk]); if (v && list.length && field in list[0]) list = list.filter((x) => v.includes(x[field]))
      }
      if (query.q && (c === 'campaigns' || c === 'line_items')) list = list.filter((x) => x.name.toLowerCase().startsWith(String(query.q).toLowerCase()))
      const res = paginate(list, { account_id: b, ...query })
      return { status: 200, body: res, headers: h }
    }

    if (a === 'stats' && b === 'accounts' && c && !d) {
      only('GET')
      const h = rate('sync_stats', 250, 'user', false)
      const q = parseStats(c, query, { async: false })
      return { status: 200, body: statsPayload(c, query, q), headers: h }
    }

    if (a === 'stats' && b === 'jobs' && c === 'accounts' && d) {
      if (method === 'POST') {
        const p = { ...query, ...body }
        const q = parseStats(d, p, { async: true })
        const id = String(1120829647711653888n + BigInt(hashStr(`${seed}|${++state.jobSeq}`)) * 1000n + BigInt(state.jobSeq))
        const j = { id, accountId: d, q, params: p, country: p.country ?? null, polls: 0, createdMs: state.nowMs }
        state.jobs.set(id, j)
        return { status: 200, body: { request: { params: { account_id: d } }, data: jobView(j, 'PROCESSING', null) }, headers: {} }
      }
      only('GET')
      acct(d)
      const ids = asList(query.job_ids)
      if (ids && ids.length > 200) fail(400, 'INVALID_PARAMETER', 'job_ids accepts up to 200 ids', 'job_ids', query)
      let jobs = [...state.jobs.values()].filter((j) => j.accountId === d)
      if (ids) jobs = jobs.filter((j) => ids.includes(j.id))
      const data = jobs.map((j) => {
        j.polls++
        const ok = j.polls >= 2
        return jobView(j, ok ? 'SUCCESS' : 'PROCESSING', ok ? `https://mock.x-ads.invalid/download/${j.id}.json.gz` : null)
      })
      return { status: 200, body: { request: { params: { account_id: d, ...query } }, next_cursor: null, data }, headers: {} }
    }

    fail(404, 'ROUTE_NOT_FOUND', `Unknown route ${pathname}`)
  }

  return { handleX: handle, world, state, setNow(ms) { state.nowMs = ms } }
}

// Instancia por defecto (estado propio del modulo).
let defaultMock = createXMock()
export const handleX = (req) => defaultMock.handleX(req)
export const resetX = (opts) => { defaultMock = createXMock(opts) }

// DERIVADO: calculado por la app a partir de metricas de la API; la API NO lo devuelve.
// `m` = objeto metrics ya agregado a escalares. null si falta algun operando o el divisor es 0.
export function deriveXMetrics(m) {
  const div = (a, b) => (a == null || b == null || b === 0 ? null : a / b)
  return {
    ctr: div(m.clicks, m.impressions), // derived: clicks / impressions
    engagement_rate: div(m.engagements, m.impressions), // derived: engagements / impressions
    cpm_local_micro: div(m.billed_charge_local_micro, m.impressions) == null ? null : (m.billed_charge_local_micro / m.impressions) * 1000, // derived
    cost_per_billed_engagement_local_micro: div(m.billed_charge_local_micro, m.billed_engagements), // derived
  }
}
