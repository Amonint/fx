import assert from 'node:assert/strict'
import test from 'node:test'
import { actionValue, graphInsightsUrl, mapMetaInsightRow, normalizeActNumeric } from '../src/lib/sync/metaInsightRows.mjs'
import { tregConfig } from '../src/lib/sync/tregClient.mjs'

test('normalizeActNumeric quita el prefijo act_', () => {
  assert.equal(normalizeActNumeric('act_123'), '123')
  assert.equal(normalizeActNumeric('123'), '123')
})

test('mapMetaInsightRow aplana leads desde actions', () => {
  const row = mapMetaInsightRow({
    date_start: '2026-11-01',
    campaign_id: 'c1',
    campaign_name: 'Camp',
    adset_id: 's1',
    adset_name: 'Set',
    ad_id: 'a1',
    ad_name: 'Ad',
    spend: '12.5',
    impressions: '1000',
    reach: '800',
    clicks: '40',
    actions: [{ action_type: 'onsite_conversion.lead_grouped', value: '7' }],
  }, 'act_99')
  assert.equal(row.account_id, '99')
  assert.equal(row.leads, 7)
  assert.equal(row.spend, 12.5)
})

test('actionValue devuelve 0 si falta la acción', () => {
  assert.equal(actionValue([], 'x'), 0)
  assert.equal(actionValue([{ action_type: 'link_click', value: '3' }], 'link_click'), 3)
})

test('graphInsightsUrl incluye level ad y time_range', () => {
  const url = graphInsightsUrl('act_1', { since: '2026-11-01', until: '2026-11-07' })
  assert.ok(url.includes('/act_1/insights'))
  assert.ok(url.includes('time_increment=1'))
  assert.ok(url.includes('2026-11-01'))
})

test('tregConfig respeta TREG_BASE_URL por defecto', () => {
  const base = process.env.TREG_BASE_URL
  const token = process.env.TREG_TOKEN
  delete process.env.TREG_BASE_URL
  delete process.env.TREG_TOKEN
  try {
    assert.equal(tregConfig().baseUrl, 'https://treg.to')
  } finally {
    if (base === undefined) delete process.env.TREG_BASE_URL
    else process.env.TREG_BASE_URL = base
    if (token === undefined) delete process.env.TREG_TOKEN
    else process.env.TREG_TOKEN = token
  }
})