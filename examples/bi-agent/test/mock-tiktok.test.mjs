import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ADVERTISER_ID, ADVERTISER_FIELDS, CAMPAIGN_FIELDS, ADGROUP_FIELDS, AD_FIELDS, NUMERIC_METRICS,
  buildTikTokMock, createTikTokMock, handleTikTok, deriveReportRow,
} from '../src/lib/mock/tiktok-ads.mjs'

const P = '/open_api/v1.3'
const get = (path, query = {}, mock) => (mock ? mock.handle : handleTikTok)({ method: 'GET', path: P + path, query })
const post = (path, body = {}, mock) => (mock ? mock.handle : handleTikTok)({ method: 'POST', path: P + path, body })
const J = JSON.stringify
const report = (over = {}, mock) => get('/report/integrated/get/', {
  advertiser_id: ADVERTISER_ID, report_type: 'BASIC', data_level: 'AUCTION_CAMPAIGN',
  dimensions: J(['campaign_id', 'stat_time_day']), metrics: J(['spend', 'impressions']),
  start_date: '2026-06-01', end_date: '2026-06-30', page_size: '1000', ...over,
}, mock)
const allPages = (path, query) => {
  const out = []
  for (let page = 1; ; page++) {
    const r = get(path, { advertiser_id: ADVERTISER_ID, page: String(page), page_size: '2', ...query })
    out.push(...r.body.data.list)
    if (page >= r.body.data.page_info.total_page) return out
  }
}
const isStr = (v) => typeof v === 'string'

test('envoltorio {code,message,request_id,data} en éxito y en error', () => {
  const ok = get('/advertiser/info/', { advertiser_ids: J([ADVERTISER_ID]) })
  assert.equal(ok.status, 200)
  assert.deepEqual(Object.keys(ok.body).sort(), ['code', 'data', 'message', 'request_id'])
  assert.equal(ok.body.code, 0)
  assert.equal(ok.body.message, 'OK')
  assert.match(ok.body.request_id, /^\d{14}[0-9A-F]{20}$/)
  const err = get('/campaign/get/', {})
  assert.deepEqual(Object.keys(err.body).sort(), ['code', 'data', 'message', 'request_id'])
  assert.equal(err.body.code, 40002)
  assert.deepEqual(err.body.data, {})
})

test('advertiser/info: campos documentados, tipos y nulabilidad', () => {
  const { list } = get('/advertiser/info/', { advertiser_ids: J([ADVERTISER_ID]) }).body.data
  assert.equal(list.length, 1)
  const a = list[0]
  assert.deepEqual(Object.keys(a).sort(), [...ADVERTISER_FIELDS].sort())
  assert.equal(a.advertiser_id, ADVERTISER_ID)
  assert.equal(typeof a.balance, 'number')
  assert.ok(Number.isInteger(a.create_time))
  for (const f of ['address', 'contacter', 'email', 'cellphone_number', 'telephone_number']) assert.equal(a[f], null, f)
  for (const f of ['name', 'currency', 'timezone', 'status', 'role', 'country']) assert.ok(isStr(a[f]) && a[f], f)
  const some = get('/advertiser/info/', { advertiser_ids: J([ADVERTISER_ID]), fields: J(['name', 'currency']) }).body.data.list[0]
  assert.deepEqual(Object.keys(some).sort(), ['currency', 'name'])
})

test('objetos: campos obligatorios, tipos y jerarquía advertiser>campaign>adgroup>ad', () => {
  const mock = buildTikTokMock()
  const campaigns = allPages('/campaign/get/', {})
  const adgroups = allPages('/adgroup/get/', {})
  const ads = allPages('/ad/get/', {})
  assert.equal(campaigns.length, 3)
  assert.equal(adgroups.length, 6)
  assert.equal(ads.length, mock.ads.length - 1) // el anuncio borrado no se devuelve por defecto
  for (const c of campaigns) {
    assert.deepEqual(Object.keys(c).sort(), [...CAMPAIGN_FIELDS].sort())
    assert.ok(isStr(c.campaign_id) && isStr(c.advertiser_id) && isStr(c.campaign_name))
    assert.equal(typeof c.budget, 'number')
    assert.match(c.create_time, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    assert.ok(['ENABLE', 'DISABLE'].includes(c.operation_status))
  }
  for (const g of adgroups) {
    for (const f of ADGROUP_FIELDS) if (!['schedule_end_time'].includes(f)) assert.ok(f in g, `adgroup.${f}`)
    assert.equal('schedule_end_time' in g, g.schedule_type === 'SCHEDULE_START_END')
    assert.ok(Array.isArray(g.audience_ids) && typeof g.comment_disabled === 'boolean')
  }
  for (const a of ads) {
    assert.deepEqual(Object.keys(a).sort(), [...AD_FIELDS].sort())
    assert.ok(isStr(a.ad_id) && isStr(a.adgroup_id) && isStr(a.campaign_id))
  }
  const cIds = new Set(campaigns.map((c) => c.campaign_id))
  const gIds = new Set(adgroups.map((g) => g.adgroup_id))
  assert.ok(adgroups.every((g) => cIds.has(g.campaign_id) && g.advertiser_id === ADVERTISER_ID))
  for (const a of ads) {
    assert.ok(gIds.has(a.adgroup_id))
    const g = adgroups.find((x) => x.adgroup_id === a.adgroup_id)
    assert.equal(a.campaign_id, g.campaign_id)
    assert.equal(a.campaign_name, g.campaign_name)
    assert.equal(a.adgroup_name, g.adgroup_name)
  }
  assert.ok(new Set(ads.map((a) => a.ad_id)).size === ads.length)
})

test('objetos: orden por id descendente, filtros y borrados excluidos por defecto', () => {
  const ids = allPages('/campaign/get/', {}).map((c) => c.campaign_id)
  assert.deepEqual(ids, [...ids].sort().reverse())
  const f = (filtering) => get('/ad/get/', { advertiser_id: ADVERTISER_ID, filtering: J(filtering), page_size: '100' })
  const all = f({ primary_status: 'STATUS_ALL' }).body.data.list
  const deleted = f({ primary_status: 'STATUS_DELETE' }).body.data.list
  assert.equal(deleted.length, 1)
  assert.equal(deleted[0].secondary_status, 'AD_STATUS_DELETE')
  assert.equal(all.length, allPages('/ad/get/', {}).length + 1)
  const one = get('/campaign/get/', { advertiser_id: ADVERTISER_ID, filtering: J({ campaign_name: 'alcance' }) }).body.data
  assert.equal(one.list.length, 1)
  assert.equal(f({ ad_ids: ['no-existe'] }).body.data.page_info.total_number, 0)
})

test('paginación de objetos: page, page_size y page_info', () => {
  const r = get('/ad/get/', { advertiser_id: ADVERTISER_ID, page: '2', page_size: '5' }).body.data
  assert.equal(r.list.length, 5)
  assert.deepEqual(Object.keys(r.page_info).sort(), ['page', 'page_size', 'total_number', 'total_page'])
  assert.equal(r.page_info.page, 2)
  assert.equal(r.page_info.page_size, 5)
  assert.equal(r.page_info.total_page, Math.ceil(r.page_info.total_number / 5))
  const beyond = get('/ad/get/', { advertiser_id: ADVERTISER_ID, page: '99', page_size: '5' }).body.data
  assert.equal(beyond.list.length, 0)
  const d = get('/ad/get/', { advertiser_id: ADVERTISER_ID }).body.data.page_info
  assert.deepEqual([d.page, d.page_size], [1, 10]) // defaults documentados
  assert.equal(get('/ad/get/', { advertiser_id: ADVERTISER_ID, page_size: '1001' }).body.code, 40002)
  assert.equal(get('/ad/get/', { advertiser_id: ADVERTISER_ID, page: '0' }).body.code, 40002)
})

test('reporte síncrono: forma de fila, valores string y dimensiones solicitadas', () => {
  const r = report({ metrics: J(['campaign_name', 'spend', 'impressions', 'clicks', 'ctr', 'cpc', 'cpm', 'reach', 'frequency']) })
  assert.equal(r.body.code, 0)
  const { list, page_info } = r.body.data
  assert.ok(list.length > 0)
  assert.deepEqual(Object.keys(page_info).sort(), ['page', 'page_size', 'total_number', 'total_page'])
  for (const row of list) {
    assert.deepEqual(Object.keys(row).sort(), ['dimensions', 'metrics'])
    assert.deepEqual(Object.keys(row.dimensions), ['campaign_id', 'stat_time_day'])
    assert.match(row.dimensions.stat_time_day, /^\d{4}-\d{2}-\d{2} 00:00:00$/)
    for (const v of Object.values(row.metrics)) assert.ok(isStr(v), 'toda métrica es string')
    assert.match(row.metrics.spend, /^\d+\.\d{2}$/)
    assert.match(row.metrics.impressions, /^\d+$/)
  }
  // solo se devuelven las métricas pedidas; por defecto spend e impressions
  const def = report({ metrics: undefined }).body.data.list[0].metrics
  assert.deepEqual(Object.keys(def).sort(), ['impressions', 'spend'])
})

test('reporte: paginación page/page_size/page_info y total_metrics', () => {
  const full = report({ page_size: '1000', enable_total_metrics: 'true' }).body.data
  const total = full.page_info.total_number
  assert.equal(full.list.length, total)
  assert.equal(full.page_info.total_page, 1)
  const sumImpr = full.list.reduce((s, r) => s + Number(r.metrics.impressions), 0)
  assert.equal(full.total_metrics.impressions, String(sumImpr))
  const p2 = report({ page: '2', page_size: '7', enable_total_metrics: 'true' }).body.data
  assert.equal(p2.list.length, 7)
  assert.equal(p2.page_info.total_page, Math.ceil(total / 7))
  assert.deepEqual(p2.total_metrics, full.total_metrics) // el total cubre todas las páginas
  assert.equal(report({ page_size: '1000' }).body.data.total_metrics, undefined)
  const def = report({ page_size: undefined }).body.data
  assert.equal(def.page_info.page_size, 10)
  assert.equal(def.list.length, 10)
  assert.equal(report({ page_size: '0' }).body.code, 40002)
})

test('reporte: integridad entre niveles (suma de ads = adgroups = campaigns = advertiser)', () => {
  const sum = (level, dim) => {
    const r = report({ data_level: level, dimensions: J(dim ? [dim] : ['advertiser_id']), metrics: J(['spend', 'impressions', 'clicks', 'conversion']), filtering: J([{ field_name: 'ad_status', filter_type: 'IN', filter_value: J(['STATUS_ALL']) }].filter(() => level === 'AUCTION_AD')), start_date: '2026-03-01' })
    assert.equal(r.body.code, 0, r.body.message)
    const t = { spend: 0, impressions: 0, clicks: 0, conversion: 0 }
    for (const row of r.body.data.list) for (const k of Object.keys(t)) t[k] += Number(row.metrics[k])
    return { t, n: r.body.data.list.length }
  }
  const adv = sum('AUCTION_ADVERTISER')
  const camp = sum('AUCTION_CAMPAIGN', 'campaign_id')
  const grp = sum('AUCTION_ADGROUP', 'adgroup_id')
  const ad = sum('AUCTION_AD', 'ad_id')
  assert.equal(camp.n, 3)
  assert.equal(grp.n, 6)
  assert.equal(ad.n, 13) // incluye el anuncio borrado con STATUS_ALL
  for (const k of ['impressions', 'clicks', 'conversion']) {
    assert.equal(camp.t[k], adv.t[k], k)
    assert.equal(grp.t[k], adv.t[k], k)
    assert.equal(ad.t[k], adv.t[k], k)
  }
  assert.ok(Math.abs(camp.t.spend - adv.t.spend) < 0.05 + 3 * 0.005 * 100) // redondeo a 2 decimales por fila
  // anuncios por defecto excluyen el borrado (ad_status = STATUS_NOT_DELETE)
  const adDefault = report({ data_level: 'AUCTION_AD', dimensions: J(['ad_id']), start_date: '2026-03-01' }).body.data
  assert.equal(adDefault.page_info.total_number, 12)
  // las entidades del reporte existen en los endpoints de objetos
  const adIds = new Set(allPages('/ad/get/', { filtering: J({ primary_status: 'STATUS_ALL' }) }).map((a) => a.ad_id))
  assert.ok(report({ data_level: 'AUCTION_AD', dimensions: J(['ad_id']), filtering: undefined }).body.data.list.every((r) => adIds.has(r.dimensions.ad_id)))
})

test('reporte: métricas de atributo coherentes con los objetos y reglas por nivel', () => {
  const r = report({ data_level: 'AUCTION_AD', dimensions: J(['ad_id']), metrics: J(['ad_name', 'adgroup_id', 'adgroup_name', 'campaign_id', 'campaign_name', 'objective_type', 'currency', 'advertiser_name']), page_size: '1000' })
  assert.equal(r.body.code, 0, r.body.message)
  const ads = new Map(allPages('/ad/get/', {}).map((a) => [a.ad_id, a]))
  for (const row of r.body.data.list) {
    const ad = ads.get(row.dimensions.ad_id)
    assert.equal(row.metrics.ad_name, ad.ad_name)
    assert.equal(row.metrics.adgroup_id, ad.adgroup_id)
    assert.equal(row.metrics.campaign_name, ad.campaign_name)
    assert.equal(row.metrics.currency, 'USD')
  }
  // ad_name no es válida a nivel campaña; las métricas de atributo exigen dimensión de ID
  assert.equal(report({ metrics: J(['ad_name']) }).body.code, 40002)
  assert.equal(report({ dimensions: J(['stat_time_day']), metrics: J(['campaign_name']) }).body.code, 40002)
})

test('reporte: orden por order_field y order_type', () => {
  const desc = report({ dimensions: J(['campaign_id']), order_field: 'spend' }).body.data.list.map((r) => Number(r.metrics.spend))
  assert.deepEqual(desc, [...desc].sort((a, b) => b - a))
  const asc = report({ dimensions: J(['campaign_id']), order_field: 'spend', order_type: 'ASC' }).body.data.list.map((r) => Number(r.metrics.spend))
  assert.deepEqual(asc, [...asc].sort((a, b) => a - b))
  assert.equal(report({ order_field: 'campaign_name', metrics: J(['campaign_name']) }).body.code, 40002)
  assert.equal(report({ order_field: 'clicks' }).body.code, 40002) // no está entre las métricas pedidas
})

test('reporte: advertiser_ids añade currency, timezone y advertiser_id a las métricas', () => {
  const r = report({ advertiser_id: undefined, advertiser_ids: J([ADVERTISER_ID]) }).body.data.list[0].metrics
  assert.equal(r.currency, 'USD')
  assert.equal(r.timezone, 'Etc/GMT+5')
  assert.equal(r.advertiser_id, ADVERTISER_ID)
})

test('errores de reporte: parámetros inválidos devuelven 40002 con envoltorio', () => {
  const cases = {
    'falta report_type': { report_type: undefined },
    'report_type no soportado': { report_type: 'AUDIENCE' },
    'falta data_level': { data_level: undefined },
    'data_level reservation': { data_level: 'RESERVATION_CAMPAIGN' },
    'falta dimensions': { dimensions: undefined },
    'dimensión desconocida': { dimensions: J(['campaign_id', 'adset_id']) },
    'dos dimensiones ID': { dimensions: J(['campaign_id', 'ad_id']) },
    'nivel y dimensión no coinciden': { dimensions: J(['ad_id']) },
    'JSON roto': { dimensions: '[campaign_id' },
    'falta start_date': { start_date: undefined },
    'fecha inválida': { start_date: '2026-13-40' },
    'fin antes del inicio': { start_date: '2026-06-30', end_date: '2026-06-01' },
    'más de 30 días con stat_time_day': { start_date: '2026-05-01', end_date: '2026-06-30' },
    'métrica desconocida': { metrics: J(['actions']) },
    'lifetime con stat_time_day': { query_lifetime: 'true' },
    'CHUNK no soportado': { query_mode: 'CHUNK' },
  }
  for (const [name, over] of Object.entries(cases)) {
    const r = report(over)
    assert.equal(r.status, 200, name)
    assert.equal(r.body.code, 40002, `${name}: ${r.body.message}`)
    assert.ok(isStr(r.body.message) && r.body.message.length > 0, name)
    assert.deepEqual(r.body.data, {}, name)
  }
  // sin stat_time_day el rango puede llegar a 365 días
  assert.equal(report({ dimensions: J(['campaign_id']), start_date: '2026-04-01', end_date: '2026-06-30' }).body.code, 0)
  assert.equal(report({ dimensions: J(['campaign_id']), start_date: '2025-01-01', end_date: '2026-06-30' }).body.code, 40002)
})

test('errores de reporte: filtros y permisos', () => {
  const f = (field_name, values, level = 'AUCTION_CAMPAIGN', dims = ['campaign_id']) => report({
    data_level: level, dimensions: J(dims), filtering: J([{ field_name, filter_type: 'IN', filter_value: J(values) }]),
  })
  const r = f('ad_ids', ['1'])
  assert.equal(r.body.code, 40002)
  assert.match(r.body.message, /Invalid value for filter field: ad_ids is not supported/) // mensaje documentado
  assert.equal(f('campaign_ids', [pad19(1)]).body.code, 0)
  assert.equal(f('campaign_ids', ['1860000000000000002']).body.data.list.length > 0, true)
  assert.equal(report({ filtering: J([{ field_name: 'campaign_ids', filter_value: '[]' }]) }).body.code, 40002) // falta filter_type
  assert.equal(report({ filtering: J([{ field_name: 'campaign_ids', filter_type: 'IN', filter_value: 'no-json' }]) }).body.code, 40002)
  const perm = report({ advertiser_id: '1' })
  assert.equal(perm.body.code, 40001)
  assert.equal(get('/campaign/get/', { advertiser_id: '1' }).body.code, 40001)
})
const pad19 = (n) => '186' + String(n).padStart(16, '0')

test('reporte: filtro por campaign_ids y ad_status STATUS_ALL', () => {
  const only = report({ filtering: J([{ field_name: 'campaign_ids', filter_type: 'IN', filter_value: J(['1860000000000000002']) }]) }).body.data.list
  assert.ok(only.length > 0 && only.every((r) => r.dimensions.campaign_id === '1860000000000000002'))
  const disabled = report({ dimensions: J(['campaign_id']), filtering: J([{ field_name: 'campaign_status', filter_type: 'IN', filter_value: J(['STATUS_DISABLE']) }]), start_date: '2026-03-01' }).body.data.list
  assert.deepEqual(disabled.map((r) => r.dimensions.campaign_id), ['1860000000000000003'])
})

test('rutas y métodos desconocidos devuelven 404 con código 40008', () => {
  for (const r of [get('/adset/get/'), get('/report/task/create/'), post('/campaign/get/'), get('/insights/')]) {
    assert.equal(r.status, 404)
    assert.equal(r.body.code, 40008)
  }
})

test('autenticación: Access-Token solo se exige con requireToken (40104/40105/40102)', () => {
  const strict = createTikTokMock({ requireToken: true })
  const call = (headers) => strict.handle({ method: 'GET', path: P + '/advertiser/info/', query: { advertiser_ids: J([ADVERTISER_ID]) }, headers })
  assert.equal(call({}).body.code, 40104)
  assert.equal(call({ 'Access-Token': 'x' }).body.code, 40105)
  assert.equal(call({ 'Access-Token': 'expired' }).body.code, 40102)
  assert.equal(call({ 'Access-Token': 'mock-token' }).body.code, 0)
  assert.equal(get('/advertiser/info/', { advertiser_ids: J([ADVERTISER_ID]) }).body.code, 0)
})

test('rate limit: 40100 tras superar throttleAfter peticiones', () => {
  const m = createTikTokMock({ throttleAfter: 2 })
  const q = { advertiser_ids: J([ADVERTISER_ID]) }
  assert.equal(get('/advertiser/info/', q, m).body.code, 0)
  assert.equal(get('/advertiser/info/', q, m).body.code, 0)
  const third = get('/advertiser/info/', q, m)
  assert.equal(third.body.code, 40100)
  assert.deepEqual(third.body.data, {})
})

test('flujo asíncrono: create -> check (QUEUING, PROCESSING, SUCCESS) -> download', () => {
  const m = createTikTokMock()
  const body = {
    advertiser_id: ADVERTISER_ID, report_type: 'BASIC', data_level: 'AUCTION_AD', dimensions: ['ad_id', 'stat_time_day'],
    metrics: ['spend', 'impressions', 'clicks'], start_date: '2026-04-01', end_date: '2026-06-30', output_format: 'CSV_STRING',
  }
  const created = post('/report/task/create/', body, m)
  assert.equal(created.body.code, 0, created.body.message)
  assert.deepEqual(Object.keys(created.body.data), ['task_id'])
  const taskId = created.body.data.task_id
  assert.ok(isStr(taskId))
  const check = () => get('/report/task/check/', { advertiser_id: ADVERTISER_ID, task_id: taskId }, m).body
  assert.equal(get('/report/task/download/', { advertiser_id: ADVERTISER_ID, task_id: taskId }, m).body.code, 40002)
  assert.deepEqual(['QUEUING', 'PROCESSING', 'SUCCESS', 'SUCCESS'].map(() => check().data.status), ['QUEUING', 'PROCESSING', 'SUCCESS', 'SUCCESS'])
  assert.equal(check().data.message, '')
  const dl = get('/report/task/download/', { advertiser_id: ADVERTISER_ID, task_id: taskId }, m)
  assert.equal(dl.status, 200)
  assert.equal(typeof dl.body, 'string')
  const lines = dl.body.split('\n')
  assert.equal(lines[0], 'ad_id,stat_time_day,spend,impressions,clicks')
  assert.ok(lines.length > 1) // sin límite de 30 días en async y sin paginación
  assert.ok(lines.some((l) => l.includes('2026-04-02')))
})

test('async: descarga con URL, cancelación, fallo y errores', () => {
  const base = { advertiser_id: ADVERTISER_ID, report_type: 'BASIC', data_level: 'AUCTION_CAMPAIGN', dimensions: ['campaign_id'], start_date: '2026-06-01', end_date: '2026-06-30' }
  const m = createTikTokMock({ taskSteps: ['SUCCESS'] })
  const id = post('/report/task/create/', { ...base, output_format: 'XLSX_DOWNLOAD', file_name: 'mi_reporte' }, m).body.data.task_id
  assert.equal(get('/report/task/check/', { advertiser_id: ADVERTISER_ID, task_id: id }, m).body.data.status, 'SUCCESS')
  const dl = get('/report/task/download/', { advertiser_id: ADVERTISER_ID, task_id: id }, m).body
  assert.deepEqual(Object.keys(dl.data).sort(), ['download_url', 'file_name', 'output_format'])
  assert.equal(dl.data.file_name, 'mi_reporte.xlsx')
  assert.equal(dl.data.output_format, 'XLSX_DOWNLOAD')

  const c = createTikTokMock()
  const cid = post('/report/task/create/', base, c).body.data.task_id
  assert.equal(post('/report/task/cancel/', { task_id: cid }, c).body.data.status, 'CANCELED')
  assert.equal(get('/report/task/check/', { advertiser_id: ADVERTISER_ID, task_id: cid }, c).body.data.status, 'CANCELED')

  const failing = createTikTokMock({ taskSteps: ['PROCESSING', 'FAILED'] })
  const fid = post('/report/task/create/', base, failing).body.data.task_id
  get('/report/task/check/', { advertiser_id: ADVERTISER_ID, task_id: fid }, failing)
  const failed = get('/report/task/check/', { advertiser_id: ADVERTISER_ID, task_id: fid }, failing).body.data
  assert.equal(failed.status, 'FAILED')
  assert.ok(failed.message.length > 0)

  assert.equal(get('/report/task/check/', { advertiser_id: ADVERTISER_ID, task_id: '1' }, c).body.code, 40007)
  assert.equal(get('/report/task/check/', { advertiser_id: ADVERTISER_ID }, c).body.code, 40002)
  assert.equal(post('/report/task/create/', { ...base, report_type: undefined }, c).body.code, 40002)
  assert.equal(post('/report/task/create/', { ...base, output_format: 'PDF' }, c).body.code, 40002)
  // async solo admite filtros por campaign_ids/adgroup_ids/ad_ids
  const f = post('/report/task/create/', { ...base, filtering: [{ field_name: 'campaign_status', filter_type: 'IN', filter_value: '["STATUS_ALL"]' }] }, c)
  assert.equal(f.body.code, 40002)
})

test('determinismo: misma semilla, mismos datos y mismas respuestas; otra semilla cambia los valores', () => {
  const a = createTikTokMock()
  const b = createTikTokMock()
  assert.deepEqual(a.data, b.data)
  assert.deepEqual(report({}, a), report({}, b))
  assert.deepEqual(buildTikTokMock({ seed: 1 }).campaigns, buildTikTokMock({ seed: 2 }).campaigns) // objetos fijos
  assert.notDeepEqual(buildTikTokMock({ seed: 1 }).facts.slice(0, 20), buildTikTokMock({ seed: 2 }).facts.slice(0, 20))
  const first = handleTikTok({ method: 'GET', path: P + '/advertiser/info/', query: { advertiser_ids: J([ADVERTISER_ID]) } })
  assert.equal(typeof first.body.request_id, 'string')
  assert.equal(createTikTokMock().handle({ method: 'GET', path: P + '/advertiser/info/', query: { advertiser_ids: J([ADVERTISER_ID]) } }).body.request_id,
    createTikTokMock().handle({ method: 'GET', path: P + '/advertiser/info/', query: { advertiser_ids: J([ADVERTISER_ID]) } }).body.request_id)
})

test('integridad numérica: ratios coherentes con sus componentes y "-" sin denominador', () => {
  const rows = report({ data_level: 'AUCTION_AD', dimensions: J(['ad_id', 'stat_time_day']), metrics: J(['spend', 'impressions', 'clicks', 'ctr', 'cpc', 'cpm', 'reach', 'frequency', 'conversion', 'cost_per_conversion']), start_date: '2026-06-01', end_date: '2026-06-03' }).body.data.list
  assert.ok(rows.length > 0)
  for (const { metrics: m } of rows) {
    const [spend, impr, clicks] = [Number(m.spend), Number(m.impressions), Number(m.clicks)]
    assert.ok(Math.abs(Number(m.ctr) - (clicks / impr) * 100) < 0.01)
    assert.ok(Math.abs(Number(m.cpm) - (spend / impr) * 1000) < 0.02)
    if (clicks) assert.ok(Math.abs(Number(m.cpc) - spend / clicks) < 0.02)
    assert.ok(Number(m.reach) <= impr && Number(m.frequency) >= 1)
    if (Number(m.conversion) === 0) assert.equal(m.cost_per_conversion, '-')
  }
  assert.ok(NUMERIC_METRICS.every((k) => typeof k === 'string'))
})

test('el mock no usa campos de Meta (adset_id, act_, actions) ni jerarquía campaign/adset', () => {
  const calls = [
    get('/advertiser/info/', { advertiser_ids: J([ADVERTISER_ID]) }),
    get('/campaign/get/', { advertiser_id: ADVERTISER_ID, page_size: '100' }),
    get('/adgroup/get/', { advertiser_id: ADVERTISER_ID, page_size: '100' }),
    get('/ad/get/', { advertiser_id: ADVERTISER_ID, page_size: '100', filtering: J({ primary_status: 'STATUS_ALL' }) }),
    report({ data_level: 'AUCTION_AD', dimensions: J(['ad_id', 'stat_time_day']), metrics: J(['ad_name', 'spend']) }),
  ]
  const text = JSON.stringify(calls) + JSON.stringify(buildTikTokMock())
  assert.ok(!text.includes('adset_id'), 'adset_id')
  assert.ok(!text.includes('adset'), 'adset')
  assert.ok(!text.includes('act_'), 'act_')
  assert.ok(!text.includes('"actions'), 'actions')
  assert.ok(!text.includes('insights'), 'insights')
  assert.ok(!/"(date_start|date_stop|account_id|objective_name)"/.test(text))
  assert.ok(!/"spend_cents"|"unique_clicks"/.test(JSON.stringify(calls)))
  const adgroup = calls[2].body.data.list[0]
  assert.ok('adgroup_id' in adgroup && !('adset_id' in adgroup))
})

test('deriveReportRow (derived): fecha ISO y métricas numéricas; "-" pasa a null', () => {
  const row = { dimensions: { campaign_id: 'c1', stat_time_day: '2026-06-01 00:00:00' }, metrics: { spend: '12.50', cpc: '-', campaign_name: 'X' } }
  assert.deepEqual(deriveReportRow(row), {
    date: '2026-06-01', ids: { campaign_id: 'c1' }, metrics: { spend: 12.5, cpc: null, campaign_name: 'X' },
  })
  assert.equal(deriveReportRow({ dimensions: { campaign_id: 'c1' }, metrics: {} }).date, null)
})
