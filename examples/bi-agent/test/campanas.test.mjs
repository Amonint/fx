// Explorador de Campañas: el periodo común se respeta en cada red y las cifras son las de pauta_diaria y el contrato.
import test from 'node:test'
import assert from 'node:assert/strict'
import { runWithAccess } from '../src/lib/access.mjs'
import { openDatabase } from '../src/lib/database.mjs'
import { overview } from '../src/lib/crmSummary.mjs'
import { dashboards } from '../src/lib/graph/networkDashboards.mjs'
import { getInstagramDashboard } from '../src/lib/graph/instagramDashboard.mjs'
import { handleGraph } from '../src/lib/graph/router.mjs'
import { addDays, ecuadorToday } from '../src/lib/period.mjs'
import { loadMetaDashboard } from '../src/lib/metaAdsViewModel.ts'
import { GET as campaignTrend } from '../src/pages/api/networks-compare.ts'
import { GET as networkDashboard } from '../src/pages/api/network-dashboard.ts'

// Un tramo pasado y no el de por defecto, para que ignorar el periodo no pase la prueba.
const today = ecuadorToday()
const range = { since: addDays(today, -52), until: addDays(today, -41) }
const custom = { periodo: 'custom', ...range }
const inRange = (date) => date >= range.since && date <= range.until
const near = (a, b, label) => assert.ok(Math.abs(a - b) < 1, `${label}: ${a} != ${b}`)

function pauta(network, { since, until } = range) {
  const db = openDatabase()
  try { return db.prepare('SELECT COALESCE(SUM(spend), 0) AS s FROM pauta_diaria WHERE network = ? AND date BETWEEN ? AND ?').get(network, since, until).s } finally { db.close() }
}

for (const network of ['tiktok', 'linkedin', 'x']) {
  test(`${network}: respeta el periodo y su gasto es el de pauta_diaria`, () => {
    const d = dashboards[network](range)
    assert.deepEqual(d.period, { from: range.since, to: range.until })
    const daily = d.flat[0].rows
    assert.equal(daily.length, 12)
    assert.ok(daily.every((r) => inRange(r.date)))
    near(d.totals.spend, pauta(network), 'periodo elegido')
    const own = dashboards[network]()
    near(own.totals.spend, pauta(network, { since: own.period.from, until: own.period.to }), 'periodo por defecto')
  })
}

test('periodos largos: TikTok se pide por tramos y X llega hasta donde hay datos', () => {
  for (const network of ['tiktok', 'x']) {
    const long = { since: addDays(today, -182), until: addDays(today, -1) }
    near(dashboards[network](long).totals.spend, pauta(network, long), network)
  }
})

for (const network of ['meta', 'tiktok', 'linkedin', 'x']) {
  test(`contrato con red=${network}: periodo respetado y totales de esa red`, () => {
    const d = overview({ ...custom, red: network })
    assert.deepEqual([d.period.since, d.period.until], [range.since, range.until])
    assert.ok(d.trend.length > 0 && d.trend.every((r) => inRange(r.date)))
    near(d.totals.spend, pauta(network), network)
  })
}

test('Instagram orgánico respeta el periodo', () => {
  const db = openDatabase()
  try {
    const d = getInstagramDashboard(db, range)
    assert.equal(d.timeseries.length, 12)
    assert.ok(d.timeseries.every((r) => inRange(r.date)))
    assert.ok(d.mediaRanking.every((m) => inRange(m.timestamp.slice(0, 10))))
    const { reach } = db.prepare('SELECT SUM(reach) AS reach FROM instagram_account_insights WHERE date BETWEEN ? AND ?').get(range.since, range.until)
    assert.equal(d.kpis.totalReach, reach)
  } finally { db.close() }
})

test('detalle de Meta: solo el periodo pedido (sin hoy) y el mismo gasto', async (t) => {
  const asked = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = new URL(url, 'http://localhost')
    const query = Object.fromEntries(u.searchParams)
    if (query.time_range) asked.push(JSON.parse(query.time_range))
    const { body } = handleGraph({ method: 'GET', path: u.pathname.replace('/api/graph/', ''), query }, { openDb: openDatabase })
    return new Response(JSON.stringify(body))
  })
  const d = await loadMetaDashboard(range)
  assert.ok(asked.length > 0)
  for (const r of asked) assert.deepEqual(r, range)
  near(d.creativeRanking.reduce((s, r) => s + r.spend, 0), pauta('meta'), 'anuncios')
  const ad = await loadMetaDashboard(range, d.creativeRanking[0].adId)
  assert.equal(ad.adTimeseries.length, 12)
})

test('panel lateral: la tendencia de una campaña suma lo mismo que su fila', async () => {
  const row = overview(custom).campaigns.find((c) => c.match === 'ambos')
  const url = new URL(`http://localhost/api/networks-compare?${new URLSearchParams({ ...custom, campaign: row.name })}`)
  const days = await (await campaignTrend({ url })).json()
  assert.ok(days.every((r) => inRange(r.date)))
  near(days.reduce((s, r) => s + r.spend, 0), row.spend, 'gasto')
  assert.equal(days.reduce((s, r) => s + r.crmLeads, 0), row.crmLeads)
})

test('las APIs rechazan un periodo inválido', async () => {
  const bad = (path) => ({ url: new URL(`http://localhost/api/${path}`) })
  assert.equal((await networkDashboard(bad('network-dashboard?network=x&periodo=nunca'))).status, 400)
  assert.equal((await campaignTrend(bad('networks-compare?periodo=nunca&campaign=a'))).status, 400)
  assert.equal((await campaignTrend(bad('networks-compare'))).status, 400)
})

test('un usuario de solo lectura no obtiene la tendencia de una campaña de otra red', async () => {
  const row = overview({ ...custom, red: 'tiktok' }).campaigns[0]
  const url = new URL(`http://localhost/api/networks-compare?${new URLSearchParams({ ...custom, campaign: row.name })}`)
  const days = await runWithAccess({ scopes: [{ network: 'meta', account: '*' }] }, () => campaignTrend({ url }).then((r) => r.json()))
  assert.deepEqual(days, [])
})
