import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const dir = mkdtempSync(join(tmpdir(), 'bi-auto-'))
process.env.BI_APP_DB = ':memory:'
process.env.BI_SQLITE_PATH = join(dir, 'bi.sqlite')
delete process.env.TREG_TOKEN
const { seedDatabase, openDatabase, getMetaExportRows } = await import('../src/lib/database.mjs')
const { handleGraph } = await import('../src/lib/graph/router.mjs')
const { resolveDatePreset } = await import('../src/lib/export-catalog.mjs')
const { ecuadorToday, addDays } = await import('../src/lib/today.mjs')
const { dashboards } = await import('../src/lib/graph/networkDashboards.mjs')
const { replaceMetaInsightRows, mapMetaInsightRow } = await import('../src/lib/sync/metaInsightRows.mjs')
const { fetchMetaRows } = await import('../src/lib/sync/metaSync.mjs')
const engine = await import('../src/lib/syncEngine.mjs')
const { evaluateAlerts, listAlerts } = await import('../src/lib/alerts.mjs')
const { paceGoal, createGoal, listGoalsWithPacing, deleteGoal } = await import('../src/lib/pacing.mjs')
const { buildDailyReport, previousMonthRange } = await import('../src/lib/dailyReport.mjs')
const { ensureDemoAutomation } = await import('../src/lib/demoAutomation.mjs')
const { appStore } = await import('../src/lib/appStore.mjs')
seedDatabase(process.env.BI_SQLITE_PATH)
test.after(() => rmSync(dir, { recursive: true, force: true }))

const near = (a, b, message) => assert.ok(Math.abs(a - b) < 0.01, `${message}: ${a} != ${b}`)
const withDb = (fn) => { const db = openDatabase(); try { return fn(db) } finally { db.close() } }

// Lo que lee el panel de Meta (Graph) frente a meta_ad_insights, que usan chat, exportación y cruce.
function assertMetaParity(range) {
  const graph = (params) => handleGraph({ method: 'GET', path: 'v27.0/act_1234567890/insights', query: { time_range: JSON.stringify(range), limit: '5000', ...params } }, { openDb: openDatabase }).body.data
  const [total] = graph({ level: 'account', fields: 'spend,impressions,clicks,reach,actions' })
  const sql = withDb((db) => ({ ...db.prepare('SELECT SUM(spend) AS spend, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(leads) AS leads FROM pauta_diaria WHERE network = \'meta\' AND date BETWEEN ? AND ?').get(range.since, range.until) }))
  near(Number(total.spend), sql.spend, 'inversión')
  assert.equal(Number(total.impressions), sql.impressions)
  assert.equal(Number(total.clicks), sql.clicks)
  assert.equal(Number(total.actions.find((a) => a.action_type === 'onsite_conversion.lead_grouped').value), sql.leads)
  const { rows } = getMetaExportRows({ level: 'campaign', fields: ['spend', 'leads'], ...range })
  near(rows.reduce((s, r) => s + r.spend, 0), sql.spend, 'exportación')
  return { graph, sql }
}

test('el panel de Meta, el chat y la exportación dan las mismas cifras, también por desglose', () => {
  const range = resolveDatePreset('last_30d')
  const { graph, sql } = assertMetaParity(range)
  for (const [breakdowns, table, column, field] of [['publisher_platform', 'meta_platform_breakdown', 'publisher_platform', 'publisher_platform'], ['device_platform', 'meta_platform_breakdown', 'device_platform', 'device_platform'], ['age,gender', 'meta_audience_breakdown', 'age', 'age'], ['region', 'meta_geo_breakdown', 'region', 'region']]) {
    const rows = graph({ level: 'account', fields: 'impressions', breakdowns })
    assert.equal(rows.reduce((s, r) => s + Number(r.impressions), 0), sql.impressions, breakdowns)
    const fromSql = withDb((db) => db.prepare(`SELECT ${column} AS k, SUM(impressions) AS n FROM ${table} WHERE date BETWEEN ? AND ? GROUP BY ${column}`).all(range.since, range.until))
    for (const { k, n } of fromSql) assert.equal(rows.filter((r) => r[field] === k).reduce((s, r) => s + Number(r.impressions), 0), n, `${breakdowns} ${k}`)
  }
})

test('una sincronización real llega al panel, al chat y a la exportación y sobrevive a la resiembra', () => {
  const range = resolveDatePreset('last_7d')
  const row = mapMetaInsightRow({ date_start: range.until, campaign_id: 'c9', campaign_name: 'CAMPAÑA REAL', adset_id: 's9', adset_name: 'Set', ad_id: 'a9', ad_name: 'Ad', spend: '100', impressions: '1000', clicks: '50', reach: '800', actions: [{ action_type: 'onsite_conversion.lead_grouped', value: '4' }] }, 'act_99')
  const write = () => {
    const db = new DatabaseSync(process.env.BI_SQLITE_PATH)
    try { return replaceMetaInsightRows(db, '99', [row], range) } finally { db.close() }
  }
  assert.equal(write(), 1)
  assert.equal(write(), 1) // repetir no duplica
  assertMetaParity(range)
  seedDatabase(process.env.BI_SQLITE_PATH)
  assertMetaParity(range)
  assert.equal(withDb((db) => db.prepare("SELECT COUNT(*) AS n FROM meta_ad_insights WHERE account_id = '99'").get().n), 1)
})

test('la descarga de Meta sigue todas las páginas y falla ante una respuesta sin datos', async () => {
  const page = (id, next) => ({ data: [{ date_start: '2026-01-01', ad_id: id }], paging: next ? { next } : {} })
  const rows = await fetchMetaRows('act_1', { since: '2026-01-01', until: '2026-01-02' }, async (url) => (url.includes('pag2') ? page('2') : page('1', 'https://graph.facebook.com/pag2')))
  assert.deepEqual(rows.map((r) => r.ad_id), ['1', '2'])
  await assert.rejects(fetchMetaRows('act_1', {}, async () => ({ error: { message: 'token vencido' } })), /token vencido/)
})

test('«hoy» es la fecha de Ecuador y los periodos de las redes terminan hoy', () => {
  assert.equal(ecuadorToday(new Date('2026-03-11T04:59:00Z')), '2026-03-10')
  assert.equal(ecuadorToday(new Date('2026-03-11T05:00:00Z')), '2026-03-11')
  assert.deepEqual(resolveDatePreset('today', {}, new Date('2026-03-11T01:00:00Z')), { since: '2026-03-10', until: '2026-03-10' })
  for (const [network, days] of [['tiktok', 30], ['linkedin', 30], ['x', 7]]) {
    const d = dashboards[network]({ today: '2027-05-20' })
    assert.deepEqual(d.period, { from: addDays('2027-05-20', 1 - days), to: '2027-05-20' }, network)
    assert.ok(d.flat[0].rows.every((r) => r.date >= d.period.from && r.date <= d.period.to), network)
  }
})

test('TikTok y LinkedIn: el panel suma lo mismo que pauta_diaria', () => {
  for (const network of ['tiktok', 'linkedin']) {
    const d = dashboards[network]()
    const sql = withDb((db) => db.prepare('SELECT SUM(spend) AS spend, SUM(clicks) AS clicks FROM pauta_diaria WHERE network = ? AND account_name = ? AND date BETWEEN ? AND ?').get(network, d.account, d.period.from, d.period.to))
    // El panel redondea por día y pauta_diaria por anuncio y día: solo difieren en céntimos.
    assert.ok(Math.abs(d.totals.spend - sql.spend) < 0.5, network)
    assert.equal(d.totals.clicks, sql.clicks, network)
  }
})

test('horario: hora de Ecuador, recupera la hora perdida y valida', () => {
  const now = new Date('2026-03-10T13:00:00Z') // 08:00 en Ecuador
  assert.equal(engine.lastSlot(['06:00', '12:00'], now).toISOString(), '2026-03-10T11:00:00.000Z')
  assert.equal(engine.nextSlot(['06:00', '12:00'], now).toISOString(), '2026-03-10T17:00:00.000Z')
  assert.equal(engine.lastSlot(['18:00'], now).toISOString(), '2026-03-09T23:00:00.000Z')
  assert.equal(engine.dueNow(now), true)
  assert.throws(() => engine.saveSchedule({ enabled: true, times: ['25:00'] }), /Horario/)
  engine.saveSchedule({ enabled: false, times: ['06:00'] })
  assert.equal(engine.dueNow(now), false)
  engine.saveSchedule(engine.DEFAULT_SCHEDULE)
})

test('un fallo de una fuente queda registrado, genera alerta y se resuelve al volver', async () => {
  await engine.syncAll({ connectors: { meta: () => ({ rows: 5 }), tiktok: () => { throw new Error('sin respuesta') } } })
  assert.deepEqual(engine.syncHistory(2).map((r) => [r.source, r.status]).sort(), [['meta', 'ok'], ['tiktok', 'error']])
  assert.ok(listAlerts().open.some((a) => a.kind === 'sync' && a.network === 'tiktok'))
  await engine.syncAll({ connectors: { tiktok: () => ({ rows: 1, demo: true }) } })
  assert.ok(!listAlerts().open.some((a) => a.kind === 'sync'))
  assert.ok(listAlerts().resolved.some((a) => a.kind === 'sync'))
})

test('alertas: no se duplican y los anuncios sin leads excluyen a X', () => {
  evaluateAlerts()
  const first = listAlerts().open
  evaluateAlerts()
  assert.equal(listAlerts().open.length, first.length)
  assert.ok(first.some((a) => a.kind === 'cpl'))
  assert.ok(!first.some((a) => a.kind === 'sin_leads' && a.network === 'x'))
})

test('ritmo: proyección lineal con los días cerrados', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ date: addDays('2026-03-01', i), spend: 10, leads: 2, lead_spend: 10 }))
  const goal = { metric: 'leads', target: 100, since: '2026-03-01', until: '2026-03-20' }
  const p = paceGoal(goal, rows, '2026-03-11')
  assert.deepEqual([p.elapsed, p.remaining, p.actual, p.expected, p.projection, p.requiredPerDay, p.neededSpend, p.status], [10, 10, 20, 50, 40, 8, 400, 'atrasado'])
  assert.equal(paceGoal({ ...goal, metric: 'spend', target: 150 }, rows, '2026-03-11').status, 'excedido')
  assert.equal(paceGoal({ ...goal, metric: 'cpl', target: 6 }, rows, '2026-03-11').status, 'en_ritmo')
  assert.equal(paceGoal(goal, rows, '2026-03-01').status, 'sin_datos')
  assert.throws(() => createGoal({ metric: 'leads', network: 'x', target: 5, since: '2026-03-01', until: '2026-03-02' }), /no reporta/)
  assert.throws(() => createGoal({ metric: 'spend', target: -1, since: '2026-03-01', until: '2026-03-02' }), /mayor/)
})

test('informe del día: las cifras salen de pauta_diaria y respetan permisos', () => {
  const report = buildDailyReport()
  const yesterday = addDays(ecuadorToday(), -1)
  assert.equal(report.date, yesterday)
  near(report.day.spend, withDb((db) => db.prepare('SELECT SUM(spend) AS s FROM pauta_diaria WHERE date = ?').get(yesterday).s), 'ayer')
  near(report.networks.reduce((s, n) => s + n.spend, 0), report.day.spend, 'redes')
  const limited = buildDailyReport({ access: { scopes: [{ network: 'tiktok', account: '*' }] } })
  assert.deepEqual(limited.networks.map((n) => n.network), ['tiktok'])
  assert.deepEqual(limited.goals, [])
  assert.ok(limited.alerts.every((a) => a.network === 'tiktok'))
  assert.deepEqual(previousMonthRange('2026-03-31'), { since: '2026-02-01', until: '2026-02-28' })
  assert.deepEqual(previousMonthRange('2026-01-10'), { since: '2025-12-01', until: '2025-12-10' })
})

test('demostración: llena una instalación nueva una sola vez y no recrea lo borrado', () => {
  appStore().exec("DELETE FROM sync_runs; DELETE FROM alerts; DELETE FROM goals; DELETE FROM settings WHERE key LIKE 'demo%'")
  ensureDemoAutomation()
  const goals = listGoalsWithPacing()
  assert.ok(goals.length >= 5 && goals.every((g) => g.demo))
  assert.ok(engine.syncHistory(500).some((r) => r.status === 'error'))
  assert.ok(listAlerts().open.length && listAlerts().resolved.length)
  assert.equal(engine.dueNow(), false)
  for (const g of goals) deleteGoal(g.id)
  ensureDemoAutomation()
  assert.equal(listGoalsWithPacing().length, 0)
})
