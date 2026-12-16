// Ola 2: el gasto no se multiplica y cada cifra es la misma en todas las áreas.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'bi-cifras-'))
process.env.BI_APP_DB = ':memory:'
process.env.BI_SQLITE_PATH = join(dir, 'bi.sqlite')
const { seedDatabase, queryDatabase, searchBiCatalog, openDatabase } = await import('../src/lib/database.mjs')
const { createBiTools } = await import('../src/lib/tools.mjs')
const { crossPautaCrm } = await import('../src/lib/crm.mjs')
const { resolvePeriod } = await import('../src/lib/period.mjs')
seedDatabase(process.env.BI_SQLITE_PATH)
test.after(() => rmSync(dir, { recursive: true, force: true }))

const near = (a, b, label) => assert.ok(Math.abs(a - b) < 0.01, `${label}: ${a} != ${b}`)
const sum = (rows, key) => rows.reduce((s, r) => s + (r[key] ?? 0), 0)
const week = resolvePeriod('last_7d')

const run = async (sql, limits) => {
  let report
  const tool = createBiTools((r) => { report = r }, limits).find((t) => t.name === 'run_bi_query')
  await tool.execute({ sql, title: 't', chart: 'table', ...(limits ? {} : { period: { preset: 'last_7d' } }) })
  return report
}
const WHERE = 'WHERE p.date BETWEEN :since AND :until'

test('run_bi_query rechaza las uniones que multiplican el gasto', async () => {
  const fanouts = [
    // La consulta que dio US$ 18 millones en una semana: el gasto se repite por cada lead.
    `SELECT p.network, SUM(p.spend) AS spend, COUNT(c.id) AS leads FROM pauta_diaria p LEFT JOIN crm_leads c ON c.campaign_name = p.campaign_name AND c.date = p.date ${WHERE} GROUP BY p.network`,
    `SELECT SUM(p.spend) AS spend FROM pauta_diaria p, crm_leads c ${WHERE} AND c.campaign_name = p.campaign_name`,
    `SELECT SUM(p.spend) AS spend FROM "crm_leads" c JOIN [pauta_diaria] p USING (campaign_name) ${WHERE}`,
    `WITH t AS (SELECT campaign_name, spend FROM pauta_diaria WHERE date BETWEEN :since AND :until) SELECT SUM(t.spend) AS spend FROM t JOIN crm_leads c USING (campaign_name)`,
    `SELECT SUM(p.spend) AS spend FROM pauta_crm p JOIN crm_leads c USING (campaign_name) ${WHERE}`,
    `SELECT SUM(p.spend) AS spend FROM pauta_diaria p JOIN pauta_diaria q USING (campaign_name) ${WHERE}`,
    `SELECT SUM(p.spend) AS spend FROM meta_ad_insights p JOIN meta_audience_breakdown a ON a.ad_id = p.ad_id ${WHERE}`,
    `SELECT SUM(p.spend) AS spend FROM meta_ad_insights p JOIN meta_geo_breakdown g ON g.ad_id = p.ad_id ${WHERE}`,
    `SELECT SUM(spend) AS spend FROM (SELECT spend FROM meta_ad_insights WHERE date BETWEEN :since AND :until UNION ALL SELECT spend FROM pauta_diaria)`,
  ]
  for (const sql of fanouts) await assert.rejects(async () => run(sql), /gasto/, sql)
})

test('las consultas legítimas siguen funcionando', async () => {
  const total = (await run('SELECT SUM(spend) AS spend FROM pauta_diaria WHERE date BETWEEN :since AND :until')).rows[0].spend
  const share = (await run('SELECT network, SUM(spend)*100.0/(SELECT SUM(spend) FROM pauta_diaria WHERE date BETWEEN :since AND :until) AS pct FROM pauta_diaria WHERE date BETWEEN :since AND :until GROUP BY network'))
  near(sum(share.rows, 'pct'), 100, 'reparto')
  await run('SELECT s.optimization_goal, SUM(i.spend) AS spend FROM meta_ad_insights i JOIN meta_adsets s ON s.adset_id = i.adset_id WHERE i.date BETWEEN :since AND :until GROUP BY 1')
  await run('SELECT c.campaign_name, SUM(g.spend) AS spend FROM meta_geo_breakdown g JOIN (SELECT DISTINCT ad_id, campaign_name FROM meta_ad_insights) c ON c.ad_id = g.ad_id WHERE g.date BETWEEN :since AND :until GROUP BY 1')
  assert.ok(total > 0)
  // Todas las consultas verificadas deben pasar por la herramienta, no solo por SQLite.
  const db = openDatabase()
  const verified = db.prepare('SELECT sql FROM __bi_verified_queries').all()
  db.close()
  assert.ok(verified.length > 15)
  for (const { sql } of verified) await run(sql, /:since|:until/.test(sql) ? { period: week } : { period: undefined })
})

test('pauta_crm da las mismas cifras que el cruce por campaña, sin multiplicar', async () => {
  const cross = crossPautaCrm(week)
  const rows = (await run('SELECT campaign_name, SUM(spend) AS spend, SUM(leads_crm) AS leads_crm, SUM(enrollments) AS enrollments FROM pauta_crm WHERE date BETWEEN :since AND :until GROUP BY campaign_name')).rows
  near(sum(rows, 'spend'), sum(cross, 'spend'), 'spend')
  near(sum(rows, 'leads_crm'), sum(cross, 'crm_leads'), 'leads')
  near(sum(rows, 'enrollments'), sum(cross, 'enrollments'), 'matrículas')
  near(sum(rows, 'spend'), (await queryDatabase('SELECT SUM(spend) AS s FROM pauta_diaria WHERE date BETWEEN :since AND :until', { since: week.since, until: week.until })).rows[0].s, 'gasto')
})

test('el periodo de la barra se usa aunque el modelo no lo pase', async () => {
  const period = resolvePeriod('last_90d')
  assert.deepEqual((await run('SELECT COUNT(DISTINCT date) AS dias FROM pauta_diaria WHERE date BETWEEN :since AND :until', { period })).rows, [{ dias: 90 }])
})

const { overview, crmSummary } = await import('../src/lib/crmSummary.mjs')
const { runUnified, cleanSpec } = await import('../src/lib/powerbiUnified.mjs')
const { evaluateAlerts, listAlerts } = await import('../src/lib/alerts.mjs')
const { buildDailyReport } = await import('../src/lib/dailyReport.mjs')
const { dashboards } = await import('../src/lib/graph/networkDashboards.mjs')
const { money } = await import('../src/lib/format.mjs')

test('inversión, leads, matrículas y costo por matrícula coinciden en todas las áreas', async () => {
  for (const periodo of ['last_7d', 'last_30d', 'last_90d']) {
    const { period, totals, campaigns, byNetwork } = overview({ periodo }) // Panel y Campañas
    const same = (got, where) => { for (const [key, value] of Object.entries(got)) near(value, totals[key], `${where} ${key} ${periodo}`) }

    // Admisiones
    const crm = crmSummary({ preset: 'custom', since: period.since, until: period.until })
    same({ crmLeads: crm.stages.leads, enrolled: crm.stages.enrolled, costPerEnrollment: crm.totals.costPerEnrollment }, 'Admisiones')

    // Asistente: la consulta verificada de totales
    const [verified] = searchBiCatalog('costo por matricula total', 50).verifiedQueries.filter((q) => q.title.startsWith('Inversión, leads, matrículas'))
    const [bot] = (await run(verified.sql, { period })).rows
    same({ spend: bot.spend, crmLeads: bot.leads_crm, enrolled: bot.matriculas, costPerEnrollment: bot.costo_por_matricula }, 'Asistente')

    // Feed de Power BI: cruce y detalle diario
    const feed = runUnified(cleanSpec({ dataset: 'cruce', datePreset: periodo })).rows
    same({ spend: sum(feed, 'spend'), crmLeads: sum(feed, 'crm_leads'), enrolled: sum(feed, 'enrollments') }, 'feed cruce')
    const matched = feed.filter((r) => r.atribuible)
    const per = (key) => (sum(matched, key) ? sum(matched, 'spend') / sum(matched, key) : 0)
    same({ costPerEnrollment: per('enrollments'), costPerQualified: per('qualified'), costPerApplicant: per('applicants') }, 'feed cruce')
    const daily = runUnified(cleanSpec({ dataset: 'diario', datePreset: periodo, fields: ['network', 'spend', 'crm_leads', 'enrollments'] })).rows
    same({ spend: sum(daily, 'spend'), crmLeads: sum(daily, 'crm_leads'), enrolled: sum(daily, 'enrollments') }, 'feed diario')

    // Por red: el panel suma el total y cada reporte de red suma lo mismo
    near(sum(byNetwork, 'spend'), totals.spend, 'redes')
    const x = dashboards.x({ since: period.since, until: period.until }).totals.spend
    assert.ok(Math.abs(x - byNetwork.find((n) => n.network === 'x').spend) < 1, `reporte de X ${periodo}`)
    assert.ok(campaigns.length)
  }
})

test('alertas: el CPL y el formato son los de Campañas', () => {
  evaluateAlerts()
  const alerts = listAlerts({ resolved: 0 }).open.filter((a) => a.kind === 'cpl')
  assert.ok(alerts.length)
  const { campaigns } = overview({ periodo: 'last_7d' })
  for (const a of alerts) {
    const campaign = campaigns.find((c) => c.name === a.campaign_name)
    if (campaign.networks.length === 1) assert.ok(a.message.startsWith(`CPL de ${money(campaign.cpl)} `), a.message)
    assert.doesNotMatch(a.message, /(?<!US)\$/)
  }
})

test('el informe del día cuenta las conversiones del mes como el Panel', async () => {
  const { getLabels } = await import('../src/lib/tenant.mjs')
  const { period, totals } = overview({ periodo: 'this_month' })
  const final = getLabels().final.plural.toLowerCase()
  assert.ok(buildDailyReport().summary.some((line) => line.includes(`${totals.enrolled} ${final}`) && line.includes(money(totals.spend))), `${period.since} ${totals.enrolled} ${final}`)
})

test('red y periodo viajan entre áreas; «todas» quita la red', async () => {
  const { canonicalHash } = await import('../src/lib/model.mjs')
  const keep = { periodo: 'last_7d', red: 'meta' }
  assert.equal(canonicalHash('#/datos/exportar', keep), '#/datos/exportar?periodo=last_7d&red=meta')
  assert.equal(canonicalHash('#/asistente?pregunta=x', keep), '#/asistente?pregunta=x&periodo=last_7d&red=meta')
  assert.equal(canonicalHash('#/campanas?red=x', keep), '#/campanas?red=x&periodo=last_7d')
  assert.equal(canonicalHash('#/campanas?red=todas', keep), '#/campanas?periodo=last_7d')
})

test('el desglose de Admisiones suma lo mismo que cada etapa', async () => {
  const { crmSummary } = await import('../src/lib/crmSummary.mjs')
  const { stages, rankings } = crmSummary({ preset: 'last_7d' })
  for (const rows of Object.values(rankings)) {
    const total = (key) => rows.reduce((sum, r) => sum + r[key], 0)
    assert.deepEqual([total('leads'), total('contacted'), total('registered'), total('enrollments')], [stages.leads, stages.contacted, stages.registered, stages.enrolled])
  }
})
