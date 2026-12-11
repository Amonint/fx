// Fase 1a: ninguna pantalla de la demo enseña una conclusión falsa.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const dir = mkdtempSync(join(tmpdir(), 'bi-1a-'))
process.env.BI_APP_DB = ':memory:'
process.env.BI_SQLITE_PATH = join(dir, 'bi.sqlite')
const { seedDatabase, openDatabase } = await import('../src/lib/database.mjs')
const { resolveDatePreset } = await import('../src/lib/export-catalog.mjs')
const { ecuadorToday, addDays } = await import('../src/lib/today.mjs')
const { buildDailyReport } = await import('../src/lib/dailyReport.mjs')
const { evaluateAlerts, listAlerts } = await import('../src/lib/alerts.mjs')
const { createGoal, deleteGoal } = await import('../src/lib/pacing.mjs')
const { runUnified, cleanSpec } = await import('../src/lib/powerbiUnified.mjs')
const { dashboards } = await import('../src/lib/graph/networkDashboards.mjs')
seedDatabase(process.env.BI_SQLITE_PATH)
test.after(() => rmSync(dir, { recursive: true, force: true }))

const all = (sql, ...params) => { const db = openDatabase(); try { return db.prepare(sql).all(...params).map((r) => ({ ...r })) } finally { db.close() } }
const inCrm = (campaign) => all('SELECT 1 FROM crm_leads WHERE campaign_name = ? LIMIT 1', campaign).length > 0

test('Inicio no recomienda presupuesto para una campaña sin registros en el CRM', () => {
  const budget = buildDailyReport().recommendations.filter((r) => r.text.includes('presupuesto'))
  assert.equal(budget.length, 1)
  const [, campaign] = budget[0].text.match(/«(.+?)»/)
  assert.ok(inCrm(campaign), `${campaign} no tiene registros en el CRM`)
})

test('la consulta verificada de CPL distingue los anuncios por ad_id: son 8, no 2', () => {
  const [{ sql }] = all("SELECT sql FROM __bi_verified_queries WHERE question = 'ads exceeding target cpl by 30 percent'")
  const rows = all(sql)
  assert.equal(rows.length, 8)
  assert.equal(new Set(rows.map((r) => r.ad_name)).size, 8, 'cada anuncio se identifica sin ambigüedad')
})

test('«últimos N días» son días cerrados hasta ayer en Guayaquil', () => {
  const now = new Date('2026-03-11T04:59:00Z') // todavía es 10 de marzo en Ecuador
  assert.deepEqual(resolveDatePreset('last_7d', {}, now), { since: '2026-03-03', until: '2026-03-09' })
  assert.deepEqual(resolveDatePreset('last_30d', {}, now), { since: '2026-02-08', until: '2026-03-09' })
  assert.deepEqual(resolveDatePreset('today', {}, now), { since: '2026-03-10', until: '2026-03-10' })
})

test('Inicio, feed de Power BI y reporte de X usan la misma ventana de 7 días', () => {
  const week = resolveDatePreset('last_7d')
  assert.equal(week.until, addDays(ecuadorToday(), -1))
  const [{ spend }] = all('SELECT SUM(spend) AS spend FROM pauta_diaria WHERE date BETWEEN ? AND ?', week.since, week.until)
  const near = (value) => assert.ok(Math.abs(value - spend) < 0.5, `${value} != ${spend}`)
  near(buildDailyReport().campaigns.reduce((s, c) => s + c.spend, 0) + all("SELECT SUM(spend) AS s FROM pauta_diaria WHERE date BETWEEN ? AND ? AND campaign_name IN (SELECT campaign_name FROM pauta_diaria WHERE date BETWEEN ? AND ? GROUP BY campaign_name HAVING COALESCE(SUM(leads), 0) = 0)", week.since, week.until, week.since, week.until)[0].s)
  const feed = runUnified(cleanSpec({ datePreset: 'last_7d', crm: false, fields: ['network', 'spend'] }))
  near(feed.rows.reduce((s, r) => s + r.spend, 0))
  const x = dashboards.x()
  assert.deepEqual(x.period, { from: week.since, to: week.until })
  assert.equal(x.flat[0].rows.at(-1).date, week.until)
})

test('las alertas respetan el objetivo de la campaña', () => {
  const leadless = new Set(all("SELECT DISTINCT network || '|' || campaign_name AS k FROM pauta_diaria WHERE objective IN ('BRAND_AWARENESS','REACH','VIDEO_VIEWS','ENGAGEMENT','TRAFFIC','WEBSITE_VISITS','WEBSITE_CONVERSIONS')").map((r) => r.k))
  assert.ok(leadless.size)
  const open = () => { evaluateAlerts(); return listAlerts({ resolved: 0 }).open.filter((a) => a.kind !== 'sync') }
  for (const a of open()) assert.ok(!leadless.has(`${a.network}|${a.campaign_name}`), a.message)
  // Una meta de CPL puesta a mano en esa campaña sí manda: es el objetivo que fijó el usuario.
  const today = ecuadorToday()
  const id = createGoal({ network: 'tiktok', campaign_name: 'MKT MEL 2026-1 ADMISIONES', metric: 'cpl', target: 1, since: today, until: today })
  assert.ok(open().some((a) => a.kind === 'cpl' && a.campaign_name === 'MKT MEL 2026-1 ADMISIONES'))
  deleteGoal(id)
})

test('el reporte de X abre la cuenta en USD, la misma que suma Inicio', () => {
  const x = dashboards.x()
  assert.equal(x.currency, 'USD')
  assert.deepEqual(all("SELECT DISTINCT account_name FROM pauta_diaria WHERE network = 'x'"), [{ account_name: x.account }])
})

test('Inicio trae Instagram orgánico de ayer: alcance e interacciones, sin CPL', () => {
  const report = buildDailyReport()
  const [row] = all('SELECT SUM(reach) AS reach, SUM(total_interactions) AS interactions FROM instagram_account_insights WHERE date = ?', report.date)
  assert.deepEqual({ reach: report.instagram.reach, interactions: report.instagram.interactions }, row)
  assert.ok(!('cpl' in report.instagram))
})

// Los componentes son TSX y no hay librería para montarlos: se vigila el texto fuente.
test('la pregunta al agente va tal cual y Ajustes no promete cifrado', () => {
  const source = (name) => readFileSync(new URL(`../src/components/${name}.tsx`, import.meta.url), 'utf8')
  assert.doesNotMatch(source('AppShell') + source('AgentView'), /Cuenta activa|accountChannel/)
  assert.doesNotMatch(source('SettingsView'), /cifrad/)
})

// Va al final: añade una campaña a la base.
test('Inicio no pide revisar el CPL de una campaña que no busca leads', () => {
  const db = new DatabaseSync(process.env.BI_SQLITE_PATH)
  db.prepare("INSERT INTO pauta_redes VALUES (?, 'tiktok', 'cuenta', 'SOLO ALCANCE', 'conjunto', 'anuncio', 9000, 100, 1, 1, 'REACH')").run(addDays(ecuadorToday(), -1))
  db.close()
  const { campaigns, recommendations } = buildDailyReport()
  assert.equal(campaigns.at(-1).campaign_name, 'SOLO ALCANCE', 'tiene el CPL más alto')
  assert.ok(!recommendations.some((r) => r.text.includes('SOLO ALCANCE')))
})
