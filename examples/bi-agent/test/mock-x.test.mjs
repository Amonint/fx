import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { createXMock, deriveXMetrics, X_METRIC_GROUPS } from '../src/lib/mock/x-ads.mjs'

const fresh = () => createXMock()
const ok = (r) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body }
const code = (r, status, c) => { assert.equal(r.status, status, JSON.stringify(r.body)); assert.equal(r.body.errors[0].code, c); return r }
const ACC_FIELDS = ['name', 'business_name', 'timezone', 'timezone_switch_at', 'id', 'created_at', 'updated_at', 'business_id', 'approval_status', 'deleted']
const CAMPAIGN_FIELDS = ['name', 'budget_optimization', 'reasons_not_servable', 'servable', 'purchase_order_number', 'effective_status', 'daily_budget_amount_local_micro', 'funding_instrument_id', 'duration_in_days', 'standard_delivery', 'total_budget_amount_local_micro', 'id', 'entity_status', 'frequency_cap', 'currency', 'created_at', 'updated_at', 'deleted']
const LI_FIELDS = ['advertiser_user_id', 'name', 'placements', 'start_time', 'end_time', 'bid_amount_local_micro', 'bid_strategy', 'pay_by', 'advertiser_domain', 'target_cpa_local_micro', 'primary_web_event_tag', 'goal', 'objective', 'product_type', 'daily_budget_amount_local_micro', 'total_budget_amount_local_micro', 'funding_instrument_id', 'campaign_id', 'duration_in_days', 'standard_delivery', 'id', 'entity_status', 'automatic_tweet_promotion', 'frequency_cap', 'android_app_store_identifier', 'ios_app_store_identifier', 'categories', 'currency', 'creative_source', 'created_at', 'updated_at', 'deleted']
const PT_FIELDS = ['line_item_id', 'id', 'entity_status', 'created_at', 'updated_at', 'approval_status', 'tweet_id', 'deleted']
const FI_FIELDS = ['start_time', 'end_time', 'description', 'credit_limit_local_micro', 'credit_remaining_local_micro', 'funded_amount_local_micro', 'id', 'entity_status', 'account_id', 'reasons_not_able_to_fund', 'io_header', 'currency', 'type', 'able_to_fund', 'created_at', 'updated_at', 'deleted']

function setup(m) {
  const accs = ok(m.handleX({ method: 'GET', path: '/12/accounts' })).data
  return accs[0]
}
const list = (m, acc, what, query = {}) => ok(m.handleX({ method: 'GET', path: `/12/accounts/${acc.id}/${what}`, query }))

test('entidades: campos obligatorios, tipos y nulabilidad', () => {
  const m = fresh()
  const acc = setup(m)
  assert.deepEqual(Object.keys(acc).sort(), [...ACC_FIELDS].sort())
  const one = ok(m.handleX({ method: 'GET', path: `accounts/${acc.id}` })).data
  assert.equal(typeof one.industry_type, 'string')
  assert.equal(typeof acc.timezone, 'string'); assert.equal(typeof acc.deleted, 'boolean')
  assert.ok(acc.business_id === null)

  const shapes = [['campaigns', CAMPAIGN_FIELDS], ['line_items', LI_FIELDS], ['promoted_tweets', PT_FIELDS], ['funding_instruments', FI_FIELDS]]
  for (const [what, fields] of shapes) {
    const { data } = list(m, acc, what)
    assert.ok(data.length > 0, what)
    for (const row of data) {
      assert.deepEqual(Object.keys(row).sort(), [...fields].sort(), what)
      assert.match(row.id, /^[a-z0-9]+$/)
      assert.equal(typeof row.deleted, 'boolean')
      assert.match(row.created_at, /^\d{4}-\d\d-\d\dT/)
    }
  }
  const c = list(m, acc, 'campaigns').data[0]
  assert.equal(typeof c.daily_budget_amount_local_micro, 'number')
  assert.equal(c.total_budget_amount_local_micro, null)
  assert.equal(c.frequency_cap, null)
  assert.ok(Array.isArray(c.reasons_not_servable))
  const li = list(m, acc, 'line_items').data[0]
  assert.equal(li.product_type, 'PROMOTED_TWEETS')
  assert.equal(li.end_time, null)
  assert.ok(Array.isArray(li.placements) && Array.isArray(li.categories))
  const fi = list(m, acc, 'funding_instruments').data
  assert.ok(fi.some((f) => f.credit_limit_local_micro === null) && fi.some((f) => typeof f.credit_limit_local_micro === 'number'))
  assert.match(list(m, acc, 'promoted_tweets').data[0].tweet_id, /^\d{18}$/)
})

test('integridad jerarquica: account > campaign > line_item > promoted_tweet y funding_instrument', () => {
  const m = fresh()
  for (const acc of ok(m.handleX({ method: 'GET', path: 'accounts', query: { with_deleted: 'true' } })).data) {
    // GET accounts esta limitado a 5/15min: usamos el mundo interno solo para ids de cuenta.
    if (acc.deleted) continue
    const q = { with_deleted: 'true' }
    const fi = new Set(list(m, acc, 'funding_instruments', q).data.map((x) => x.id))
    const camps = list(m, acc, 'campaigns', q).data
    const campIds = new Set(camps.map((x) => x.id))
    const lis = list(m, acc, 'line_items', q).data
    const liIds = new Set(lis.map((x) => x.id))
    for (const c of camps) assert.ok(fi.has(c.funding_instrument_id))
    for (const l of lis) { assert.ok(campIds.has(l.campaign_id)); assert.ok(fi.has(l.funding_instrument_id)) }
    for (const p of list(m, acc, 'promoted_tweets', q).data) assert.ok(liIds.has(p.line_item_id))
    for (const f of list(m, acc, 'funding_instruments', q).data) assert.equal(f.account_id, acc.id)
  }
})

test('no aparecen campos ni jerarquia de Meta', () => {
  const m = fresh()
  const acc = setup(m)
  const dump = JSON.stringify([
    m.world, list(m, acc, 'campaigns'), list(m, acc, 'line_items'), list(m, acc, 'promoted_tweets'),
    ok(m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: statsQuery(m, acc) })),
  ])
  assert.ok(!dump.includes('adset_id'))
  assert.ok(!dump.includes('act_'))
  assert.ok(!dump.includes('"actions"'))
  assert.ok(!/"(adset|ad_id|adset_id)"/.test(dump))
})

test('paginacion por cursor: next_cursor, count, with_total_count, deleted', () => {
  const m = fresh()
  const acc = setup(m)
  const all = list(m, acc, 'promoted_tweets', { count: 1000 })
  assert.equal(all.next_cursor, null)
  const seen = []
  let cursor
  let guard = 0
  for (;;) {
    const page = list(m, acc, 'promoted_tweets', { count: 5, ...(cursor ? { cursor } : {}) })
    assert.ok(page.data.length <= 5)
    seen.push(...page.data.map((x) => x.id))
    cursor = page.next_cursor
    if (cursor === null) break
    assert.equal(typeof cursor, 'string')
    assert.ok(++guard < 20)
  }
  assert.deepEqual(seen, all.data.map((x) => x.id))
  assert.equal(new Set(seen).size, seen.length)

  const withTotal = list(m, acc, 'promoted_tweets', { count: 5, with_total_count: 'true' })
  assert.equal(withTotal.total_count, all.data.length)
  assert.equal(typeof withTotal.next_cursor, 'string')
  assert.equal(all.total_count, undefined)
  code(m.handleX({ method: 'GET', path: `accounts/${acc.id}/promoted_tweets`, query: { with_total_count: 'true', cursor: withTotal.next_cursor } }), 400, 'EXCLUSIVE_PARAMETERS')
  code(m.handleX({ method: 'GET', path: `accounts/${acc.id}/promoted_tweets`, query: { count: 0 } }), 400, 'INVALID_PARAMETER')
  code(m.handleX({ method: 'GET', path: `accounts/${acc.id}/promoted_tweets`, query: { count: 1001 } }), 400, 'INVALID_PARAMETER')
  code(m.handleX({ method: 'GET', path: `accounts/${acc.id}/promoted_tweets`, query: { cursor: 'zzz' } }), 400, 'INVALID_PARAMETER')

  const withDel = list(m, acc, 'promoted_tweets', { with_deleted: 'true', count: 1000 }).data
  assert.ok(withDel.length === all.data.length + 1 && withDel.some((x) => x.deleted))
  assert.ok(all.data.every((x) => !x.deleted))
})

function statsQuery(m, acc, over = {}) {
  const li = m.world.by[acc.id].line_items
  return {
    entity: 'LINE_ITEM', entity_ids: li[0].id, granularity: 'TOTAL', placement: 'ALL_ON_TWITTER', metric_groups: 'ENGAGEMENT',
    start_time: '2026-05-19T07:00:00Z', end_time: '2026-05-26T07:00:00Z', ...over,
  }
}

test('stats sincronos: forma, series, nulos y roll-up', () => {
  const m = fresh()
  const acc = setup(m)
  const b = m.world.by[acc.id]
  const body = ok(m.handleX({ method: 'GET', path: `/12/stats/accounts/${acc.id}`, query: statsQuery(m, acc, { granularity: 'HOUR', end_time: '2026-05-19T10:00:00Z' }) }))
  assert.equal(body.data_type, 'stats')
  assert.equal(body.time_series_length, 3)
  const idData = body.data[0].id_data[0]
  assert.equal(idData.segment, null)
  assert.deepEqual(Object.keys(idData.metrics).sort(), [...X_METRIC_GROUPS.ENGAGEMENT.metrics].sort())
  assert.ok(idData.metrics.impressions.every(Number.isInteger) && idData.metrics.impressions.length === 3)
  assert.equal(idData.metrics.app_clicks, null)
  assert.equal(body.request.params.entity, 'LINE_ITEM')

  // Roll-up: line items de una campaign suman la campaign; campaigns suman la cuenta.
  const tot = (entity, ids) => ok(m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: statsQuery(m, acc, { entity, entity_ids: ids.join(','), metric_groups: 'ENGAGEMENT,BILLING' }) }))
  const camp = b.campaigns[0]
  const lis = b.line_items.filter((l) => l.campaign_id === camp.id).map((l) => l.id)
  const campRes = tot('CAMPAIGN', [camp.id]).data[0].id_data[0].metrics
  const liRes = tot('LINE_ITEM', lis).data.map((d) => d.id_data[0].metrics)
  for (const k of ['impressions', 'engagements', 'billed_charge_local_micro']) {
    assert.equal(campRes[k][0], liRes.reduce((s, x) => s + x[k][0], 0), k)
  }
})

test('stats: ACCOUNT solo subset ENGAGEMENT y suma de campaigns', () => {
  const m = fresh()
  const acc = setup(m)
  const b = m.world.by[acc.id]
  const a = ok(m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: statsQuery(m, acc, { entity: 'ACCOUNT', entity_ids: acc.id }) })).data[0].id_data[0].metrics
  assert.deepEqual(Object.keys(a).sort(), [...X_METRIC_GROUPS.ENGAGEMENT.acct].sort())
  const c = ok(m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: statsQuery(m, acc, { entity: 'CAMPAIGN', entity_ids: b.campaigns.map((x) => x.id).join(',') }) })).data
  assert.equal(a.impressions[0], c.reduce((s, d) => s + d.id_data[0].metrics.impressions[0], 0))
  code(m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: statsQuery(m, acc, { entity: 'ACCOUNT', entity_ids: acc.id, metric_groups: 'BILLING' }) }), 400, 'INVALID_PARAMETER')
  const v = ok(m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: statsQuery(m, acc, { metric_groups: 'VIDEO' }) })).data[0].id_data[0].metrics
  assert.ok(v.video_views_25[0] >= v.video_views_50[0] && v.video_views_50[0] >= v.video_views_75[0] && v.video_views_75[0] >= v.video_views_100[0])
})

test('stats: validaciones de parametros, ventanas y DAY por zona horaria', () => {
  const m = fresh()
  const acc = setup(m) // America/Mexico_City (UTC-6, sin DST)
  const req = (over) => m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: statsQuery(m, acc, over) })
  code(req({ entity: undefined }), 400, 'MISSING_PARAMETER')
  code(req({ entity: 'AD' }), 400, 'INVALID_PARAMETER')
  code(req({ granularity: 'WEEK' }), 400, 'INVALID_PARAMETER')
  code(req({ placement: 'ALL_ON_TWITTER,TREND' }), 400, 'INVALID_PARAMETER')
  code(req({ start_time: '2026-05-19T07:30:00Z' }), 400, 'INVALID_PARAMETER')
  code(req({ end_time: '2026-05-19T07:00:00Z' }), 400, 'INVALID_PARAMETER')
  code(req({ end_time: '2026-05-27T07:00:00Z' }), 400, 'INVALID_TIME_WINDOW') // > 7 dias
  code(req({ segmentation_type: 'AGE' }), 400, 'INVALID_PARAMETER') // solo async
  code(req({ metric_groups: 'WEB_CONVERSION' }), 400, 'INVALID_PARAMETER')
  code(req({ entity_ids: Array.from({ length: 21 }, (_, i) => `x${i}`).join(',') }), 400, 'INVALID_PARAMETER')
  code(req({ entity_ids: 'nope1' }), 404, 'LINE_ITEM_NOT_FOUND')
  code(m.handleX({ method: 'GET', path: 'stats/accounts/nope', query: statsQuery(m, acc) }), 403, 'ACCOUNT_NOT_FOUND')
  code(req({ granularity: 'DAY' }), 400, 'INVALID_PARAMETER') // 07:00Z no es medianoche en Mexico_City
  const day = ok(req({ granularity: 'DAY', start_time: '2026-05-19T06:00:00Z', end_time: '2026-05-22T06:00:00Z' }))
  assert.equal(day.time_series_length, 3)
})

test('analytics asincronos: POST -> PROCESSING -> SUCCESS -> descarga gzip', () => {
  const m = fresh()
  const acc = setup(m)
  const create = m.handleX({ method: 'POST', path: `stats/jobs/accounts/${acc.id}`, body: statsQuery(m, acc, { granularity: 'HOUR', start_time: '2026-04-01T00:00:00Z', end_time: '2026-04-30T00:00:00Z' }) })
  const job = ok(create).data
  assert.equal(job.status, 'PROCESSING')
  assert.equal(job.url, null); assert.equal(job.expires_at, null)
  assert.equal(job.id, job.id_str)
  for (const k of ['start_time', 'segmentation_type', 'url', 'id_str', 'entity_ids', 'end_time', 'country', 'placement', 'id', 'expires_at', 'account_id', 'status', 'granularity', 'entity', 'created_at', 'platform', 'updated_at', 'metric_groups']) assert.ok(k in job, k)
  assert.equal(job.segmentation_type, null)

  const poll1 = ok(m.handleX({ method: 'GET', path: `stats/jobs/accounts/${acc.id}`, query: { job_ids: job.id } }))
  assert.equal(poll1.data[0].status, 'PROCESSING')
  assert.equal(poll1.next_cursor, null)
  // La descarga aun no existe.
  code(m.handleX({ method: 'GET', path: `download/${job.id}.json.gz` }), 404, 'NOT_FOUND')
  const poll2 = ok(m.handleX({ method: 'GET', path: `stats/jobs/accounts/${acc.id}`, query: { job_ids: job.id } })).data[0]
  assert.equal(poll2.status, 'SUCCESS')
  assert.match(poll2.url, /\.json\.gz$/)
  assert.ok(poll2.expires_at)

  const dl = m.handleX({ method: 'GET', path: poll2.url })
  assert.equal(dl.status, 200)
  const file = JSON.parse(gunzipSync(dl.body).toString())
  assert.equal(file.data_type, 'stats')
  assert.equal(file.time_series_length, 29 * 24)
  assert.equal(file.data[0].id_data[0].metrics.impressions.length, 29 * 24)

  // Mismo esquema y valores que el sincrono para la misma ventana.
  const sync = ok(m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: statsQuery(m, acc, { granularity: 'HOUR', start_time: '2026-04-01T00:00:00Z', end_time: '2026-04-02T00:00:00Z' }) }))
  assert.deepEqual(sync.data[0].id_data[0].metrics.impressions, file.data[0].id_data[0].metrics.impressions.slice(0, 24))

  // Listado de todos los jobs de la cuenta.
  assert.equal(ok(m.handleX({ method: 'GET', path: `stats/jobs/accounts/${acc.id}` })).data.length, 1)
})

test('async: ventanas 90/45 dias, segmentation_type y country', () => {
  const m = fresh()
  const acc = setup(m) // Mexico_City
  const post = (over) => m.handleX({ method: 'POST', path: `stats/jobs/accounts/${acc.id}`, body: statsQuery(m, acc, over) })
  assert.equal(post({ start_time: '2026-02-01T00:00:00Z', end_time: '2026-05-02T00:00:00Z' }).status, 200) // 90 dias
  code(post({ start_time: '2026-02-01T00:00:00Z', end_time: '2026-05-03T00:00:00Z' }), 400, 'INVALID_TIME_WINDOW')
  const seg = (extra) => post({ start_time: '2026-03-01T00:00:00Z', end_time: '2026-04-15T00:00:00Z', ...extra }) // 45 dias
  const s = ok(seg({ segmentation_type: 'AGE' })).data
  assert.equal(s.segmentation_type, 'AGE')
  code(post({ start_time: '2026-03-01T00:00:00Z', end_time: '2026-04-16T00:00:00Z', segmentation_type: 'AGE' }), 400, 'INVALID_TIME_WINDOW')
  code(seg({ segmentation_type: 'METROS' }), 400, 'MISSING_PARAMETER')
  const met = ok(seg({ segmentation_type: 'METROS', country: '96683cc9126741d1' })).data
  assert.equal(met.country, '96683cc9126741d1')
  code(seg({ segmentation_type: 'CONVERSION_TAGS' }), 400, 'INVALID_PARAMETER')
  code(seg({ segmentation_type: 'INTEREST' }), 400, 'INVALID_PARAMETER')
  code(m.handleX({ method: 'PUT', path: `stats/jobs/accounts/${acc.id}` }), 405, 'METHOD_NOT_ALLOWED')
  code(m.handleX({ method: 'GET', path: 'nada' }), 404, 'ROUTE_NOT_FOUND')
  code(m.handleX({ method: 'GET', path: '/11/accounts' }), 404, 'ROUTE_NOT_FOUND')
})

test('rate limit: cabeceras x-rate-limit-* y 429', () => {
  const m = fresh()
  const acc = setup(m)
  // GET accounts: limite 5 por ventana (ya consumido 1 por setup).
  let last
  for (let i = 0; i < 4; i++) last = m.handleX({ method: 'GET', path: 'accounts' })
  assert.equal(last.status, 200)
  assert.equal(last.headers['x-rate-limit-limit'], '5')
  assert.equal(last.headers['x-rate-limit-remaining'], '0')
  const limited = code(m.handleX({ method: 'GET', path: 'accounts' }), 429, 'TOO_MANY_REQUESTS')
  assert.equal(limited.headers['x-rate-limit-remaining'], '0')
  assert.equal(Number(limited.headers['x-rate-limit-reset']), Math.floor(m.state.nowMs / 1000) + 900)
  // Tras la ventana se restablece.
  m.setNow(m.state.nowMs + 901_000)
  assert.equal(m.handleX({ method: 'GET', path: 'accounts' }).status, 200)

  // Stats sincronos: 250 / 15 min.
  const q = statsQuery(m, acc)
  const first = m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: q })
  assert.equal(first.headers['x-rate-limit-limit'], '250')
  assert.equal(first.headers['x-rate-limit-remaining'], '249')
  for (let i = 1; i < 250; i++) assert.equal(m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: q }).status, 200)
  code(m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: q }), 429, 'TOO_MANY_REQUESTS')

  // Lecturas de cuenta incluyen cabeceras a nivel de cuenta.
  const c = m.handleX({ method: 'GET', path: `accounts/${acc.id}/campaigns` })
  assert.equal(c.headers['x-account-rate-limit-limit'], '10000')
})

test('determinismo: mismo seed, mismas respuestas; distinto seed, distintas', () => {
  const run = (seed) => {
    const m = createXMock({ seed })
    const acc = m.world.accounts[0]
    const s = m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: statsQuery(m, acc, { granularity: 'HOUR', end_time: '2026-05-20T07:00:00Z' }) })
    return JSON.stringify([m.world, s.body])
  }
  assert.equal(run(1), run(1))
  assert.notEqual(run(1), run(2))
})

test('derived: ctr/cpm calculados por la app, nunca devueltos por la API', () => {
  const m = fresh()
  const acc = setup(m)
  const body = ok(m.handleX({ method: 'GET', path: `stats/accounts/${acc.id}`, query: statsQuery(m, acc, { metric_groups: 'ENGAGEMENT,BILLING' }) }))
  const metrics = body.data[0].id_data[0].metrics
  assert.ok(!('ctr' in metrics) && !('cpm_local_micro' in metrics))
  const flat = Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, v ? v[0] : null]))
  const d = deriveXMetrics(flat)
  assert.equal(d.ctr, flat.clicks / flat.impressions)
  assert.equal(deriveXMetrics({ clicks: 1, impressions: 0 }).ctr, null)
})
