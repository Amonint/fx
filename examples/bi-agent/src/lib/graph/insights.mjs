// Mock de GET /{act|campaign|adset|ad}/insights (contrato: meta-api-endpoints.md §3, §5, §6).
import { BREAKDOWN_LEAVES } from '../mock/meta-ads.mjs'
import { INSIGHT_FIELDS, KNOWN_BREAKDOWNS, ALLOWED_BREAKDOWNS } from './catalog.mjs'
import { invalidParam, unsupported, GraphError } from './errors.mjs'
import { ecuadorToday } from '../today.mjs'

const LEVELS = ['account', 'campaign', 'adset', 'ad']
const LEVEL_COLS = {
  account: ['account_id', 'account_name', 'account_currency'],
  campaign: ['account_id', 'account_name', 'account_currency', 'campaign_id', 'campaign_name', 'objective', 'buying_type'],
  adset: ['account_id', 'account_name', 'account_currency', 'campaign_id', 'campaign_name', 'objective', 'buying_type', 'adset_id', 'adset_name', 'optimization_goal'],
  ad: ['account_id', 'account_name', 'account_currency', 'campaign_id', 'campaign_name', 'objective', 'buying_type', 'adset_id', 'adset_name', 'optimization_goal', 'ad_id', 'ad_name'],
}
const BREAKDOWN_COLS = ['age', 'gender', 'country', 'region', 'publisher_platform', 'platform_position', 'device_platform', 'impression_device']

// action_type de la API → columna aplanada del mock (§6).
const ACTION_MAP = {
  actions_link_click: ['link_click'],
  actions_landing_page_view: ['landing_page_view'],
  actions_post_engagement: ['post_engagement'],
  actions_page_engagement: ['page_engagement'],
  actions_post_reaction: ['post_reaction'],
  actions_comment: ['comment'],
  actions_video_view: ['video_view'],
  actions_lead: ['lead', 'onsite_conversion.lead_grouped'],
  actions_purchase: ['omni_purchase', 'offsite_conversion.fb_pixel_purchase'],
  actions_messaging_conversation_started_7d: ['onsite_conversion.messaging_conversation_started_7d'],
  actions_messaging_first_reply: ['onsite_conversion.messaging_first_reply'],
  actions_messaging_conversation_replied_7d: ['onsite_conversion.messaging_conversation_replied_7d'],
}
// Reparto del total de acciones entre ventanas de atribución (§6.1).
const WINDOW_SHARE = { '1d_click': 0.5, '7d_click': 0.8, '28d_click': 0.9, '1d_view': 0.2, '7d_view': 0.25, '28d_view': 0.3 }
const DEFAULT_WINDOWS = ['7d_click', '1d_view']

const SUMS = [
  'impressions', 'clicks', 'unique_clicks', 'inline_link_clicks', 'outbound_clicks', 'spend', 'action_values_purchase', ...Object.keys(ACTION_MAP),
]

const PRESETS = {
  today: [0, 0], yesterday: [1, 1], last_3d: [3, 1], last_7d: [7, 1], last_14d: [14, 1], last_28d: [28, 1], last_30d: [30, 1], last_90d: [90, 1],
}

const iso = (d) => d.toISOString().slice(0, 10)
const shift = (d, n) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x }
// Medianoche UTC de la fecha de Ecuador: la aritmética de días sigue en UTC.
const todayUtc = () => new Date(`${ecuadorToday()}T00:00:00Z`)

export function parseList(v) {
  if (v === undefined || v === null || v === '') return []
  if (Array.isArray(v)) return v
  const s = String(v).trim()
  if (s.startsWith('[')) { try { return JSON.parse(s) } catch { throw invalidParam(`Invalid list parameter: ${s}`) } }
  return s.split(',').map((x) => x.trim()).filter(Boolean)
}
const parseJson = (v, name) => {
  if (v === undefined || v === '') return undefined
  if (typeof v !== 'string') return v
  try { return JSON.parse(v) } catch { throw invalidParam(`Invalid ${name} parameter`) }
}

export function resolveRange(p) {
  const now = todayUtc()
  const tr = parseJson(p.time_range, 'time_range')
  let since; let until
  if (tr) {
    since = tr.since; until = tr.until
    if (!/^\d{4}-\d{2}-\d{2}$/.test(since ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(until ?? '')) throw invalidParam('time_range requires since and until as YYYY-MM-DD')
    if (since > until) throw invalidParam('time_range: since must be before until')
  } else {
    const preset = p.date_preset || 'last_30d'
    if (preset === 'maximum' || preset === 'lifetime') { since = iso(shift(now, -(37 * 30))); until = iso(now) }
    else if (preset === 'this_month') { since = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))); until = iso(now) }
    else if (preset === 'last_month') { since = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))); until = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0))) }
    else if (preset === 'this_year') { since = `${now.getUTCFullYear()}-01-01`; until = iso(now) }
    else if (PRESETS[preset]) { const [n, end] = PRESETS[preset]; until = iso(shift(now, -end)); since = iso(shift(now, -(n === 0 ? 0 : n - 1 + end))) }
    else throw invalidParam(`date_preset "${preset}" is not valid`)
  }
  const limit = shift(now, -(37 * 31))
  if (new Date(since) < limit) throw new GraphError('(#3018) The start date of the time range cannot be beyond 37 months from the current date', { code: 3018, type: 'OAuthException', subcode: 1504018 })
  return { since, until }
}

// Hoja de almacenamiento que contiene todas las columnas de desglose pedidas (§5.3).
export function resolveBreakdowns(raw) {
  const list = parseList(raw)
  if (!list.length) return { cols: [], leaf: '' }
  for (const b of list) if (!KNOWN_BREAKDOWNS.has(b)) throw invalidParam(`breakdowns: "${b}" is not a valid breakdown`)
  const key = [...list].sort().join(',')
  if (!ALLOWED_BREAKDOWNS.includes(key)) throw unsupported(`breakdowns "${list.join(',')}" is not available in this mock (combinations follow §5.3 of the field catalog)`)
  const leaf = Object.entries(BREAKDOWN_LEAVES)
    .filter(([, cols]) => list.every((b) => cols.includes(b)))
    .sort((a, b) => a[1].length - b[1].length)[0]
  if (!leaf) throw unsupported(`breakdowns "${list.join(',')}" is not available in this mock`)
  return { cols: list, leaf: leaf[0] }
}

const FILTER_DIM = { 'campaign.id': 'campaign_id', 'campaign.name': 'campaign_name', 'adset.id': 'adset_id', 'adset.name': 'adset_name', 'ad.id': 'ad_id', 'ad.name': 'ad_name', objective: 'objective' }

function applyFilters(filtering, where, params, postFilters) {
  for (const f of parseJson(filtering, 'filtering') ?? []) {
    const { field, operator, value } = f
    const dim = FILTER_DIM[field]
    if (dim) {
      const vals = Array.isArray(value) ? value : [value]
      switch (operator) {
        case 'EQUAL': where.push(`${dim} = ?`); params.push(String(vals[0])); break
        case 'NOT_EQUAL': where.push(`${dim} <> ?`); params.push(String(vals[0])); break
        case 'IN': where.push(`${dim} IN (${vals.map(() => '?').join(',')})`); params.push(...vals.map(String)); break
        case 'NOT_IN': where.push(`${dim} NOT IN (${vals.map(() => '?').join(',')})`); params.push(...vals.map(String)); break
        case 'CONTAIN': where.push(`${dim} LIKE ?`); params.push(`%${vals[0]}%`); break
        case 'NOT_CONTAIN': where.push(`${dim} NOT LIKE ?`); params.push(`%${vals[0]}%`); break
        default: throw invalidParam(`filtering operator "${operator}" is not supported for "${field}"`)
      }
    } else if (INSIGHT_FIELDS.has(field)) {
      postFilters.push({ field, operator, value })
    } else {
      throw invalidParam(`filtering field "${field}" is not valid`)
    }
  }
}

const cmp = {
  EQUAL: (a, b) => a === b, NOT_EQUAL: (a, b) => a !== b, GREATER_THAN: (a, b) => a > b, GREATER_THAN_OR_EQUAL: (a, b) => a >= b,
  LESS_THAN: (a, b) => a < b, LESS_THAN_OR_EQUAL: (a, b) => a <= b,
}

const r2 = (n) => Math.round(n * 100) / 100
const str = (n) => String(n)

function bucketExpr(increment, since) {
  if (increment === 'all_days' || increment === undefined) return { sql: "''", mode: 'all' }
  if (increment === 'monthly') return { sql: 'substr(date_start, 1, 7)', mode: 'month' }
  const n = Number(increment)
  if (!Number.isInteger(n) || n < 1 || n > 90) throw invalidParam('time_increment must be between 1 and 90, "monthly" or "all_days"')
  if (n === 1) return { sql: 'date_start', mode: 'day' }
  return { sql: `CAST((julianday(date_start) - julianday('${since}')) / ${n} AS INTEGER)`, mode: 'n', n }
}

function bucketDates(b, key, since, until) {
  if (b.mode === 'all') return [since, until]
  if (b.mode === 'day') return [key, key]
  if (b.mode === 'month') {
    const [y, m] = key.split('-').map(Number)
    const start = `${key}-01`; const end = iso(new Date(Date.UTC(y, m, 0)))
    return [start < since ? since : start, end > until ? until : end]
  }
  const start = iso(shift(new Date(since), key * b.n)); const end = iso(shift(new Date(since), key * b.n + b.n - 1))
  return [start, end > until ? until : end]
}

function aggregate(db, { leaf, groupCols, pick = [], since, until, bucket, where, params }) {
  const sums = SUMS.map((c) => `SUM(${c}) AS ${c}`).join(', ')
  const sel = [...groupCols, ...pick.map((c) => `MAX(${c}) AS ${c}`), `${bucket.sql} AS bucket`].join(', ')
  const grp = [...groupCols, 'bucket'].join(', ')
  const sql = `SELECT ${sel}, ${sums}, SUM(reach) AS sum_reach, MAX(reach) AS max_reach, COUNT(DISTINCT date_start) AS days,
      MAX(date_start || '|' || COALESCE(quality_ranking, '') || '|' || COALESCE(engagement_rate_ranking, '') || '|' || COALESCE(conversion_rate_ranking, '')) AS last_rank
    FROM ads_insights WHERE breakdown_set = ? AND date_start BETWEEN ? AND ? ${where.length ? 'AND ' + where.join(' AND ') : ''}
    GROUP BY ${grp}`
  return db.prepare(sql).all(leaf, since, until, ...params)
}

// Alcance único no es aditivo (§11): se aproxima con sum / días^0.2 y un mínimo del mejor día
// (frecuencia ~2 a 7 días, ~4 a 243 días).
function reachOf(r) {
  return Math.max(r.max_reach ?? 0, Math.round((r.sum_reach ?? 0) / Math.pow(Math.max(1, r.days ?? 1), 0.2)))
}

function windows(raw) {
  const list = parseList(raw)
  const ws = list.length ? list : DEFAULT_WINDOWS
  for (const w of ws) if (!(w in WINDOW_SHARE) && !/^(1d|7d|28d)_(click|view)$|^(inline|dda|default)$/.test(w)) throw invalidParam(`action_attribution_windows: "${w}" is not valid`)
  return ws.filter((w) => w in WINDOW_SHARE)
}

function actionStat(type, total, ws) {
  const stat = { action_type: type }
  const parts = {}
  if (ws.join() === DEFAULT_WINDOWS.join()) {
    parts['7d_click'] = Math.round(total * 0.8); parts['1d_view'] = total - parts['7d_click']
    stat.value = str(total)
  } else {
    for (const w of ws) parts[w] = Math.round(total * WINDOW_SHARE[w])
    stat.value = str(ws.reduce((s, w) => s + parts[w], 0))
  }
  for (const w of ws) stat[w] = str(parts[w])
  return stat
}

function buildRow(r, { fields, level, breakdownCols, ws, since, until, b, showRank }) {
  const out = {}
  const impressions = r.impressions ?? 0; const spend = r.spend ?? 0; const clicks = r.clicks ?? 0
  const reach = reachOf(r)
  const inline = r.inline_link_clicks ?? 0; const unique = r.unique_clicks ?? 0
  const values = {
    impressions: str(impressions), reach: str(reach), spend: str(r2(spend)), clicks: str(clicks), unique_clicks: str(unique),
    inline_link_clicks: str(inline), frequency: reach ? str(r2(impressions / reach)) : '0',
    cpc: clicks ? str(r2(spend / clicks)) : undefined, cpm: impressions ? str(r2((spend / impressions) * 1000)) : undefined,
    cpp: reach ? str(r2((spend / reach) * 1000)) : undefined, ctr: impressions ? str(Math.round((clicks / impressions) * 1e6) / 1e4) : undefined,
    inline_link_click_ctr: impressions ? str(Math.round((inline / impressions) * 1e6) / 1e4) : undefined,
    cost_per_inline_link_click: inline ? str(r2(spend / inline)) : undefined,
    cost_per_unique_click: unique ? str(r2(spend / unique)) : undefined,
    inline_post_engagement: str(r.actions_post_engagement ?? 0),
    outbound_clicks: [{ action_type: 'outbound_click', value: str(r.outbound_clicks ?? 0) }],
  }
  const actions = []; const costs = []
  for (const [col, types] of Object.entries(ACTION_MAP)) {
    const total = r[col] ?? 0
    if (!total) continue
    for (const t of types) { actions.push(actionStat(t, total, ws)); costs.push({ action_type: t, value: str(r2(spend / total)) }) }
  }
  values.actions = actions
  values.cost_per_action_type = costs
  if (r.action_values_purchase) {
    values.action_values = ['omni_purchase', 'offsite_conversion.fb_pixel_purchase'].map((t) => ({ action_type: t, value: str(r2(r.action_values_purchase)), ...Object.fromEntries(ws.map((w) => [w, str(Math.round(r.action_values_purchase * (WINDOW_SHARE[w] ?? 1)))])) }))
    values.purchase_roas = [{ action_type: 'omni_purchase', value: str(Math.round((r.action_values_purchase / Math.max(spend, 0.01)) * 1e4) / 1e4) }]
  }
  for (const c of LEVEL_COLS[level]) values[c] = r[c]
  for (const c of breakdownCols) values[c] = r[c]
  if (showRank && r.last_rank) {
    const [, q, e, c] = r.last_rank.split('|')
    values.quality_ranking = q || undefined; values.engagement_rate_ranking = e || undefined; values.conversion_rate_ranking = c || undefined
  }
  for (const f of fields) if (values[f] !== undefined && values[f] !== null) out[f] = values[f]
  for (const c of breakdownCols) out[c] = r[c]
  const [ds, de] = bucketDates(b, r.bucket, since, until)
  out.date_start = ds; out.date_stop = de
  return out
}

const METRIC_NUMERIC = { impressions: (r) => r.impressions, spend: (r) => r.spend, clicks: (r) => r.clicks, reach: (r) => reachOf(r), inline_link_clicks: (r) => r.inline_link_clicks, unique_clicks: (r) => r.unique_clicks }

export function queryInsights(db, { scope, params }) {
  const level = params.level || scope.level
  if (!LEVELS.includes(level)) throw invalidParam(`level "${level}" is not valid`)
  if (LEVELS.indexOf(level) < LEVELS.indexOf(scope.level)) throw invalidParam(`level "${level}" is not valid for this object`)
  const fields = parseList(params.fields)
  for (const f of fields) if (!INSIGHT_FIELDS.has(f)) throw invalidParam(`fields: "${f}" is not a valid AdsInsights field`)
  const { since, until } = resolveRange(params)
  const { cols: breakdownCols, leaf } = resolveBreakdowns(params.breakdowns)
  const ab = parseList(params.action_breakdowns)
  if (ab.some((x) => x !== 'action_type')) throw unsupported('action_breakdowns other than action_type are not available in this mock')
  const ws = windows(params.action_attribution_windows)
  const b = bucketExpr(params.time_increment, since)
  if (params.time_ranges && params.time_increment) throw invalidParam('time_ranges cannot be combined with time_increment')

  const where = []; const sqlParams = []
  if (scope.col) { where.push(`${scope.col} = ?`); sqlParams.push(scope.id) }
  const post = []
  applyFilters(params.filtering, where, sqlParams, post)

  // Nivel cuenta: una sola fila que suma todas las cuentas, no una por cuenta sincronizada.
  const pick = level === 'account' ? LEVEL_COLS.account : []
  const groupCols = level === 'account' ? [...breakdownCols] : [...LEVEL_COLS[level], ...breakdownCols]
  let rows = aggregate(db, { leaf, groupCols, pick, since, until, bucket: b, where, params: sqlParams })
  for (const f of post) {
    const get = METRIC_NUMERIC[f.field]
    if (!get || !cmp[f.operator]) throw invalidParam(`filtering "${f.field} ${f.operator}" is not supported`)
    rows = rows.filter((r) => cmp[f.operator](Number(get(r)), Number(f.value)))
  }

  const sortSpec = params.sort ? String(parseList(params.sort)[0]) : null
  if (sortSpec) {
    const m = /^(.+)_(ascending|descending)$/.exec(sortSpec)
    const get = m && METRIC_NUMERIC[m[1]]
    if (!get) throw invalidParam(`sort "${sortSpec}" is not supported`)
    rows.sort((x, y) => (m[2] === 'ascending' ? 1 : -1) * (get(x) - get(y)))
  } else {
    rows.sort((x, y) => String(x.bucket).localeCompare(String(y.bucket)) || groupCols.map((c) => String(x[c] ?? '').localeCompare(String(y[c] ?? ''))).find((v) => v) || 0)
  }

  const limit = Math.min(Math.max(Number(params.limit) || 25, 1), 5000)
  const offset = params.after ? Number(Buffer.from(String(params.after), 'base64').toString()) || 0 : 0
  const ctx = { fields: fields.length ? fields : ['impressions', 'spend'], level, breakdownCols, ws, since, until, b, showRank: level === 'ad' && !breakdownCols.length }
  const page = rows.slice(offset, offset + limit).map((r) => buildRow(r, ctx))

  let summary
  const sumFields = parseList(params.summary)
  if (sumFields.length || params.default_summary === 'true' || params.default_summary === true) {
    const [t] = aggregate(db, { leaf, groupCols: [], since, until, bucket: { sql: "''", mode: 'all' }, where, params: sqlParams })
    const s = t ? buildRow(t, { ...ctx, fields: sumFields.length ? sumFields : fields, level: 'account', breakdownCols: [], showRank: false }) : {}
    for (const k of ['date_start', 'date_stop', ...LEVEL_COLS.account]) delete s[k]
    summary = s
  }

  return { rows: page, total: rows.length, offset, limit, summary }
}

export const encodeCursor = (n) => Buffer.from(String(n)).toString('base64')
