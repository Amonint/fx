import test from 'node:test'
import assert from 'node:assert/strict'
import { dashboards } from '../src/lib/graph/networkDashboards.mjs'

for (const [network, build] of Object.entries(dashboards)) {
  test(`dashboard ${network}: payload coherente y determinista`, () => {
    const d = build()
    assert.equal(d.network, network)
    assert.ok(d.kpis.length >= 5 && d.kpis.every((k) => Number.isFinite(k.value)))
    assert.ok(d.tabs.length >= 3)
    for (const p of d.tabs.flatMap((t) => t.panels)) {
      assert.ok(p.rows.length > 0, p.title)
      if (p.chart !== 'table') for (const k of [p.xKey, ...p.yKeys]) assert.ok(k in p.rows[0], `${p.title}: ${k}`)
    }
    assert.deepEqual(build(), d)
  })
}

test('no se mezclan campos de Meta en TikTok, LinkedIn ni X', () => {
  for (const build of Object.values(dashboards)) assert.doesNotMatch(JSON.stringify(build()), /adset|act_|x_target_cpl|publisher_platform/)
})

test('LinkedIn solo expone pivots demográficos modelados y X no inventa audiencia', () => {
  assert.deepEqual(dashboards.linkedin().tabs.find((t) => t.id === 'audiencia').panels.map((p) => p.title.match(/\((.+)\)/)[1]), ['MEMBER_COUNTRY_V2', 'MEMBER_REGION_V2'])
  assert.ok(!dashboards.x().tabs.some((t) => t.id === 'audiencia'))
})

import { openDatabase } from '../src/lib/database.mjs'

test('agente BI: tablas de TikTok, LinkedIn y X cargadas y catalogadas', () => {
  const db = openDatabase()
  try {
    for (const [table, domain] of [['tiktok_ads_daily', 'tiktok'], ['linkedin_ads_campaigns', 'linkedin'], ['x_ads_promoted_tweets', 'x']]) {
      assert.ok(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n > 0, table)
      assert.equal(db.prepare('SELECT domain FROM __bi_tables WHERE name = ?').get(table).domain, domain)
      assert.ok(db.prepare('SELECT COUNT(*) AS n FROM __bi_columns WHERE table_name = ?').get(table).n > 0)
    }
    const derived = db.prepare("SELECT description FROM __bi_columns WHERE table_name = 'tiktok_ads_campaigns' AND column_name = 'ctr'").get()
    assert.match(derived.description, /derived/)
  } finally { db.close() }
})
