import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { buildMetaAdsMock } from '../src/lib/mock/meta-ads.mjs'
import { loadMetaAds } from '../src/lib/mock/load-meta-ads.mjs'
import { handleGraph } from '../src/lib/graph/router.mjs'

let file
const today = new Date()
before(() => {
  file = join(mkdtempSync(join(tmpdir(), 'graph-')), 'g.sqlite')
  const db = new DatabaseSync(file)
  loadMetaAds(db, buildMetaAdsMock({ days: 40, today }))
  db.close()
})
const call = (path, query = {}, method = 'GET', body = {}) => handleGraph({ method, path, query, body }, { openDb: () => new DatabaseSync(file, { readOnly: true }) })
const ACT = 'v27.0/act_1234567890'

test('insights: envelope Graph con números como string y fechas', () => {
  const { status, body } = call(`${ACT}/insights`, { level: 'campaign', fields: 'campaign_name,impressions,spend,ctr,actions', date_preset: 'last_7d' })
  assert.equal(status, 200)
  assert.equal(body.data.length, 3)
  const row = body.data[0]
  assert.equal(typeof row.impressions, 'string')
  assert.ok(row.date_start <= row.date_stop)
  const lead = row.actions.find((a) => a.action_type === 'lead')
  assert.equal(Number(lead['7d_click']) + Number(lead['1d_view']), Number(lead.value))
})

test('insights: suma de campañas == cuenta; summary == suma de filas', () => {
  const q = { fields: 'spend,impressions,clicks', date_preset: 'last_30d' }
  const camp = call(`${ACT}/insights`, { ...q, level: 'campaign', summary: 'spend,impressions,clicks' }).body
  const acct = call(`${ACT}/insights`, { ...q, level: 'account' }).body.data[0]
  for (const f of ['impressions', 'clicks']) assert.equal(camp.data.reduce((s, r) => s + Number(r[f]), 0), Number(acct[f]))
  assert.equal(camp.summary.impressions, acct.impressions)
  assert.ok(Math.abs(camp.data.reduce((s, r) => s + Number(r.spend), 0) - Number(acct.spend)) < 0.05)
})

test('breakdowns suman el total de la cuenta (age,gender y country)', () => {
  const q = { fields: 'impressions,spend', level: 'account', date_preset: 'last_14d' }
  const total = Number(call(`${ACT}/insights`, q).body.data[0].impressions)
  for (const breakdowns of ['age,gender', 'country', 'publisher_platform,platform_position', 'device_platform']) {
    const rows = call(`${ACT}/insights`, { ...q, breakdowns, limit: '500' }).body.data
    assert.equal(rows.reduce((s, r) => s + Number(r.impressions), 0), total, breakdowns)
  }
})

test('time_increment=1 devuelve un registro por día', () => {
  const { body } = call(`${ACT}/insights`, { level: 'account', fields: 'spend', time_increment: '1', date_preset: 'last_7d', limit: '50' })
  assert.equal(body.data.length, 7)
  assert.ok(body.data.every((r) => r.date_start === r.date_stop))
})

test('paginación por cursor recorre todas las filas', () => {
  const q = { level: 'ad', fields: 'ad_id,spend', date_preset: 'last_7d', limit: '4' }
  let res = call(`${ACT}/insights`, q).body
  const ids = res.data.map((r) => r.ad_id)
  while (res.paging?.next) {
    res = call(`${ACT}/insights`, { ...q, after: new URL(res.paging.next, 'http://x').searchParams.get('after') }).body
    ids.push(...res.data.map((r) => r.ad_id))
  }
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(ids.length >= 12)
})

test('errores con formato Graph', () => {
  assert.equal(call(`${ACT}/insights`, { fields: 'no_existe' }).body.error.code, 100)
  assert.equal(call(`${ACT}/insights`, { breakdowns: 'city' }).body.error.code, 100)
  assert.equal(call(`${ACT}/insights`, { time_range: '{"since":"2020-01-01","until":"2020-02-01"}' }).body.error.code, 3018)
  const rl = call(`${ACT}/insights`, { mock_error: 'rate_limit' })
  assert.equal(rl.status, 429)
  assert.equal(rl.body.error.code, 4)
  assert.ok(rl.body.error.fbtrace_id)
  assert.equal(call('v27.0/999', {}).body.error.code, 803)
  assert.ok(JSON.parse(call(`${ACT}/insights`, {}).headers['x-fb-ads-insights-throttle']).app_id_util_pct >= 0)
})

test('objetos: edges, nodo y campos inexistentes', () => {
  const camps = call(`${ACT}/campaigns`, { fields: 'name,objective,daily_budget' }).body
  assert.equal(camps.data.length, 3)
  const adsets = call(`v27.0/${call(`${ACT}/campaigns`).body.data[0].id}/adsets`, { fields: 'name,targeting,optimization_goal' }).body
  assert.ok(adsets.data.length >= 2)
  assert.equal(typeof adsets.data[0].targeting, 'object')
  const adId = call(`${ACT}/ads`).body.data[0].id
  const cr = call(`v27.0/${adId}/adcreatives`, { fields: 'name,title' }).body
  assert.equal(cr.data.length, 1)
  assert.equal(call(`${ACT}/campaigns`, { fields: 'foo' }).body.error.code, 100)
  assert.equal(call(`${ACT}`, { fields: 'name,currency' }).body.currency, 'USD')
})

test('insights de campaña acotado por id y filtering', () => {
  const [c] = call(`${ACT}/campaigns`).body.data
  const rows = call(`v27.0/${c.id}/insights`, { level: 'adset', fields: 'adset_name,spend', date_preset: 'last_7d' }).body.data
  assert.ok(rows.length >= 2)
  const filtered = call(`${ACT}/insights`, { level: 'campaign', fields: 'campaign_name', filtering: JSON.stringify([{ field: 'campaign.name', operator: 'CONTAIN', value: 'Posgrados' }]) }).body.data
  assert.equal(filtered.length, 1)
})

test('POST async: report_run_id -> estados -> filas', () => {
  const { body } = call(`${ACT}/insights`, { level: 'account', fields: 'spend', date_preset: 'last_7d' }, 'POST')
  const id = body.report_run_id
  assert.match(id, /^rr_/)
  assert.equal(call(`v27.0/${id}`).body.async_status, 'Job Running')
  assert.equal(call(`v27.0/${id}`).body.async_status, 'Job Completed')
  assert.equal(call(`v27.0/${id}/insights`).body.data.length, 1)
})
