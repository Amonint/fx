import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { buildInstagramMock, loadInstagram, IG_USER_ID } from '../src/lib/mock/instagram.mjs'
import { buildMetaAdsMock } from '../src/lib/mock/meta-ads.mjs'
import { loadMetaAds } from '../src/lib/mock/load-meta-ads.mjs'
import { handleGraph } from '../src/lib/graph/router.mjs'
import { getInstagramDashboard } from '../src/lib/graph/instagramDashboard.mjs'

const today = new Date()
let file
before(() => {
  file = join(mkdtempSync(join(tmpdir(), 'ig-')), 'g.sqlite')
  const db = new DatabaseSync(file)
  loadMetaAds(db, buildMetaAdsMock({ days: 40, today }))
  loadInstagram(db, buildInstagramMock({ days: 40, today }))
  db.close()
})
const openDb = () => new DatabaseSync(file, { readOnly: true })
const call = (path, query = {}) => handleGraph({ method: 'GET', path: `v27.0/${path}`, query }, { openDb })
const unix = (daysAgo) => String(Math.floor((Date.now() - daysAgo * 86400000) / 1000))

test('mock es determinista', () => {
  assert.deepEqual(buildInstagramMock({ days: 40, today }), buildInstagramMock({ days: 40, today }))
})

test('nodo IG User: solo campos del contrato; campo ajeno da error 100', () => {
  const ok = call(IG_USER_ID, { fields: 'id,username,followers_count,media_count' })
  assert.equal(ok.status, 200)
  assert.deepEqual(Object.keys(ok.body), ['id', 'username', 'followers_count', 'media_count'])
  assert.equal(ok.body.media_count, 24)
  const err = call(IG_USER_ID, { fields: 'impressions' })
  assert.equal(err.status, 400)
  assert.equal(err.body.error.code, 100)
})

test('insights de cuenta: reach time_series, resto total_value', () => {
  const ts = call(`${IG_USER_ID}/insights`, { metric: 'reach', period: 'day', metric_type: 'time_series', since: unix(7), until: unix(0) })
  assert.equal(ts.status, 200)
  assert.ok(ts.body.data[0].values.length >= 7)
  assert.match(ts.body.data[0].values[0].end_time, /T07:00:00\+0000$/)
  const tv = call(`${IG_USER_ID}/insights`, { metric: 'views,total_interactions', period: 'day', metric_type: 'total_value', since: unix(7), until: unix(0) })
  assert.equal(typeof tv.body.data[0].total_value.value, 'number')
  const bad = call(`${IG_USER_ID}/insights`, { metric: 'views', period: 'day', metric_type: 'time_series' })
  assert.equal(bad.status, 400)
})

test('métricas retiradas devuelven error 100, no datos', () => {
  for (const metric of ['impressions', 'profile_views', 'follower_count', 'reached_audience_demographics']) {
    const r = call(`${IG_USER_ID}/insights`, { metric, period: 'day', metric_type: 'total_value' })
    assert.equal(r.status, 400, metric)
    assert.equal(r.body.error.code, 100)
  }
  const media = call('179000000000000' + '00', { fields: 'id' })
  assert.equal(media.status, 200)
  assert.equal(call(media.body.id + '/insights', { metric: 'plays' }).status, 400)
})

test('demografía: un breakdown a la vez y cada uno suma los seguidores', () => {
  const followers = call(IG_USER_ID, { fields: 'followers_count' }).body.followers_count
  for (const breakdown of ['age', 'gender', 'country', 'city']) {
    const r = call(`${IG_USER_ID}/insights`, { metric: 'follower_demographics', period: 'lifetime', timeframe: 'this_month', breakdown, metric_type: 'total_value' })
    const results = r.body.data[0].total_value.breakdowns[0].results
    assert.deepEqual(r.body.data[0].total_value.breakdowns[0].dimension_keys, [breakdown])
    assert.equal(results.reduce((s, x) => s + x.value, 0), followers, breakdown)
  }
  const cross = call(`${IG_USER_ID}/insights`, { metric: 'follower_demographics', period: 'lifetime', timeframe: 'this_month', breakdown: 'age,gender' })
  assert.equal(cross.status, 400)
  assert.equal(call(`${IG_USER_ID}/insights`, { metric: 'follower_demographics', period: 'lifetime', breakdown: 'age' }).status, 400)
})

test('media: paginación por cursor, tipos válidos, ids únicos y sin jerarquía Meta', () => {
  const seen = []
  let res = call(`${IG_USER_ID}/media`, { fields: 'id,media_type,media_product_type,timestamp', limit: '10' }).body
  for (;;) {
    seen.push(...res.data)
    if (!res.paging?.next) break
    res = handleGraph({ method: 'GET', path: res.paging.next.split('?')[0].replace('/api/graph/', ''), query: Object.fromEntries(new URL(res.paging.next, 'http://x').searchParams) }, { openDb }).body
  }
  assert.equal(seen.length, 24)
  assert.equal(new Set(seen.map((m) => m.id)).size, 24)
  for (const m of seen) {
    assert.ok(['IMAGE', 'VIDEO', 'CAROUSEL_ALBUM'].includes(m.media_type))
    assert.ok(['FEED', 'REELS'].includes(m.media_product_type))
  }
  assert.equal(call(`${IG_USER_ID}/campaigns`).status, 400)
  assert.equal(call(`${IG_USER_ID}/media`, { fields: 'adset_id' }).status, 400)
})

test('dashboard: totales de media coherentes y engagementRate derivado', () => {
  const db = openDb()
  const d = getInstagramDashboard(db)
  db.close()
  assert.equal(d.mediaRanking.length, 24)
  assert.ok(d.mediaRanking.every((m, i, a) => !i || a[i - 1].totalInteractions >= m.totalInteractions))
  assert.equal(d.timeseries.reduce((s, r) => s + r.reach, 0), d.kpis.totalReach)
  assert.ok(d.kpis.engagementRate > 0 && d.kpis.engagementRate < 1)
  assert.equal(d.kpis.followerCount, 5120)
})

test('el mock Meta no expone campos de Instagram orgánico', () => {
  const r = call('act_1234567890/insights', { level: 'account', fields: 'spend,impressions', date_preset: 'last_7d' })
  assert.equal(r.status, 200)
  assert.ok(!('views' in r.body.data[0]) && !('followers_count' in r.body.data[0]))
})
