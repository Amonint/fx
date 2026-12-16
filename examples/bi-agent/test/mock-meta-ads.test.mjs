import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { buildMetaAdsMock, ADDITIVE, BREAKDOWN_LEAVES } from '../src/lib/mock/meta-ads.mjs'
import { loadMetaAds } from '../src/lib/mock/load-meta-ads.mjs'
import { allocate } from '../src/lib/mock/prng.mjs'

const mock = buildMetaAdsMock({ days: 20, today: new Date('2026-06-30T00:00:00Z') })

test('allocate conserva la suma exacta', () => {
  assert.deepEqual(allocate(10, [1, 1, 1]).reduce((a, b) => a + b), 10)
  assert.deepEqual(allocate(0, [1, 2]), [0, 0])
})

test('mock es determinista', () => {
  const again = buildMetaAdsMock({ days: 20, today: new Date('2026-06-30T00:00:00Z') })
  assert.deepEqual(again.insights.slice(0, 50), mock.insights.slice(0, 50))
})

test('jerarquía de objetos coherente', () => {
  const campaignIds = new Set(mock.campaigns.map((c) => c.id))
  const adsetIds = new Set(mock.adsets.map((a) => a.id))
  assert.ok(mock.adsets.every((a) => campaignIds.has(a.campaign_id)))
  assert.ok(mock.ads.every((a) => adsetIds.has(a.adset_id) && campaignIds.has(a.campaign_id)))
  assert.equal(mock.creatives.length, mock.ads.length)
})

test('cada hoja de desglose suma exactamente la fila sin desglose (métricas aditivas)', () => {
  const sums = {}
  for (const r of mock.insights) {
    const k = `${r.breakdown_set}|${r.ad_id}|${r.date_start}`
    sums[k] ??= {}
    for (const m of ADDITIVE) sums[k][m] = (sums[k][m] ?? 0) + r[m]
  }
  for (const leaf of Object.keys(BREAKDOWN_LEAVES).filter(Boolean)) {
    for (const key of Object.keys(sums).filter((k) => k.startsWith(`${leaf}|`))) {
      const base = sums[`|${key.slice(leaf.length + 1)}`]
      for (const m of ADDITIVE) assert.equal(sums[key][m], base[m], `${leaf} ${m} ${key}`)
    }
  }
})

test('SQLite: métricas derivadas coherentes y reach acotado', () => {
  const db = new DatabaseSync(':memory:')
  loadMetaAds(db, mock)
  const bad = db.prepare("SELECT COUNT(*) AS n FROM ads_insights WHERE breakdown_set = '' AND ABS(ctr - clicks * 100.0 / impressions) > 0.001").get()
  assert.equal(bad.n, 0)
  const reach = db.prepare('SELECT COUNT(*) AS n FROM ads_insights WHERE reach > impressions').get()
  assert.equal(reach.n, 0)
  const spend = db.prepare("SELECT ROUND(SUM(spend), 2) AS s FROM ads_insights WHERE breakdown_set = ''").get().s
  const acct = Number(db.prepare('SELECT amount_spent FROM ad_accounts').get().amount_spent) / 100
  assert.ok(Math.abs(spend - acct) < 1)
  for (const t of ['ad_accounts', 'campaigns', 'adsets', 'ads', 'ad_creatives', 'custom_audiences']) {
    assert.ok(db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n > 0, t)
  }
})
