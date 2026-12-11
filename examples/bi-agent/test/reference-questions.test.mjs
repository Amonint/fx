// Preguntas de referencia sobre los datos de demostración. Los datos son deterministas y las fechas relativas a hoy,
// así que los resultados no cambian de un día a otro. Si cambias un generador, revisa estas cifras a propósito.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { QUESTIONS } from './reference-questions.mjs'

const dir = mkdtempSync(join(tmpdir(), 'bi-ref-'))
process.env.BI_APP_DB = ':memory:'
process.env.BI_SQLITE_PATH = join(dir, 'bi.sqlite')
const { seedDatabase, queryDatabase, validateSql, searchBiCatalog, getMetaExportRows } = await import('../src/lib/database.mjs')
const { resolveDatePreset } = await import('../src/lib/export-catalog.mjs')
const { crossPautaCrm } = await import('../src/lib/crm.mjs')
const { createBiTools } = await import('../src/lib/tools.mjs')
const { getFreshness, recordSync } = await import('../src/lib/syncState.mjs')
const { METRICS } = await import('../src/lib/metrics.mjs')
seedDatabase(process.env.BI_SQLITE_PATH)
test.after(() => rmSync(dir, { recursive: true, force: true }))

const EXPECTED = [
  [['linkedin', 18139.97], ['meta', 21964.59], ['tiktok', 7678.63], ['x', 29239.24]],
  [['linkedin', 0], ['meta', 376], ['tiktok', 216], ['x', null]],
  [[19.7288]],
  [['linkedin', 0.643], ['meta', 1.9764], ['tiktok', 1.7165], ['x', 2.8194]],
  [['linkedin', 5.3816], ['meta', 0.8031], ['tiktok', 0.3352], ['x', 0.2961]],
  [['MKT MAD 2026-1 PREGRADO', 14.8432], ['MKT MEL 2026-1 HOMOLOGACION', 18.3246], ['MKT MEL 2026-1 POSGRADOS', 15.5157]],
  [[7]],
  [['MKT MEL 2026-1 HOMOLOGACION', 18.7127]],
  [['MKT MEL 2026-1 TECNOLOGIAS', 31217.71], ['MKT MEL 2026-1 BECAS', 30128.78], ['MKT MEL 2026-1 IDIOMAS', 25014.17]],
  [[5960, 758]],
  [[1, 88], [2, 129], [3, 120], [4, 117], [5, 86], [6, 110], [7, 108]],
  [['Derecho', 280], ['Psicología', 263], ['Tecnologías de la Información', 257]],
  [['contactado', 511], ['descartado', 287], ['inscrito', 263], ['matriculado', 213], ['nuevo', 415]],
  [['MKT MAD 2026-1 PREGRADO', 127.6], ['MKT MEL 2026-1 HOMOLOGACION', 158.88], ['MKT MEL 2026-1 POSGRADOS', 138.86]],
  [['MKT MAD 2025-2 REFERIDOS'], ['MKT MEL 2026-1 FERIA LOJA'], ['MKT MEL 2026-1 HOMOLOGACIÓN']],
  [['MKT MAD 2026-1 MARCA']],
  [[1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2]],
]

const run = (sql, preset) => queryDatabase(sql, preset ? resolveDatePreset(preset) : undefined).rows

test('preguntas de referencia: al menos 15, con SQL válido y resultado esperado', () => {
  assert.ok(QUESTIONS.length >= 15)
  assert.equal(QUESTIONS.length, EXPECTED.length)
  QUESTIONS.forEach(([question, preset, sql], i) => {
    validateSql(sql)
    assert.deepEqual(run(sql, preset).map(Object.values), EXPECTED[i], question)
  })
})

test('periodos: los calcula el código y son inclusivos', () => {
  const now = new Date('2026-03-10T12:00:00Z')
  assert.deepEqual(resolveDatePreset('last_7d', {}, now), { since: '2026-03-04', until: '2026-03-10' })
  assert.deepEqual(resolveDatePreset('today', {}, now), { since: '2026-03-10', until: '2026-03-10' })
  assert.deepEqual(resolveDatePreset('last_month', {}, now), { since: '2026-02-01', until: '2026-02-28' })
  assert.throws(() => resolveDatePreset('custom', { since: '2026-02-30', until: '2026-03-01' }), /inválido/)
  assert.throws(() => resolveDatePreset('custom', { since: '2026-03-02', until: '2026-03-01' }), /inválido/)
  assert.throws(() => resolveDatePreset('last_week', {}, now), /desconocido/)
})

test('la herramienta del agente recibe el periodo y rechaza fechas calculadas en SQL', () => {
  const reports = []
  const tool = createBiTools((r) => reports.push(r)).find((t) => t.name === 'run_bi_query')
  const base = { title: 't', chart: 'table' }
  tool.execute({ ...base, sql: 'SELECT COUNT(DISTINCT date) AS dias FROM pauta_diaria WHERE date BETWEEN :since AND :until', period: { preset: 'last_7d' } })
  assert.equal(reports[0].rows[0].dias, 7)
  assert.deepEqual(reports[0].period, resolveDatePreset('last_7d'))
  assert.throws(() => tool.execute({ ...base, sql: "SELECT date FROM pauta_diaria WHERE date >= date('now','-7 day')" }), /period/)
  assert.throws(() => tool.execute({ ...base, sql: 'SELECT date FROM pauta_diaria WHERE date >= :since' }), /period/)
})

test('ratios: cociente de sumas en catálogo, consultas verificadas y exportación', () => {
  const { metrics, verifiedQueries } = searchBiCatalog('ctr cpc cpm meta', 50)
  assert.equal(metrics.find((m) => m.name === 'meta_ctr').expression_sql, METRICS.ctr)
  for (const { sql } of verifiedQueries) assert.doesNotMatch(sql, /AVG\((ctr|cpc|cpm|frequency)\)/i)
  const range = resolveDatePreset('last_30d')
  const raw = run('SELECT SUM(clicks) AS c, SUM(impressions) AS i FROM meta_ad_insights WHERE date BETWEEN :since AND :until', 'last_30d')[0]
  const { rows } = getMetaExportRows({ level: 'campaign', fields: ['ctr', 'clicks', 'impressions'], ...range })
  for (const row of rows) assert.ok(Math.abs(row.ctr - (row.clicks * 100) / row.impressions) < 1e-9)
  assert.equal(rows.reduce((s, r) => s + r.clicks, 0), raw.c)
})

test('permisos por red: el agente solo ve las filas de pauta permitidas', () => {
  const only = (domains) => (sql) => queryDatabase(sql, undefined, { domains }).rows
  assert.deepEqual(only(['tiktok'])('SELECT DISTINCT network FROM pauta_diaria'), [{ network: 'tiktok' }])
  assert.throws(() => only(['tiktok'])('SELECT * FROM main.pauta_diaria'), /Schema-qualified/)
  assert.throws(() => only(['tiktok'])('SELECT * FROM pauta_redes'), /not documented/)
  assert.throws(() => only(['instagram'])('SELECT * FROM pauta_diaria'), /not documented/)
  // El límite es de la petición: no queda pegado para la siguiente.
  assert.ok(run('SELECT DISTINCT network FROM pauta_diaria').length > 1)
})

test('cruce pauta contra CRM: marca lo que no coincide', () => {
  const rows = crossPautaCrm(resolveDatePreset('last_90d'))
  const by = Object.fromEntries(rows.map((r) => [r.campaign_name, r]))
  assert.equal(by['MKT MEL 2026-1 POSGRADOS'].match, 'ambos')
  assert.equal(by['MKT MAD 2026-1 MARCA'].match, 'solo_pauta')
  assert.equal(by['MKT MEL 2026-1 HOMOLOGACIÓN'].match, 'solo_crm')
  const posgrados = by['MKT MEL 2026-1 POSGRADOS']
  assert.ok(Math.abs(posgrados.cost_per_enrollment - posgrados.spend / posgrados.enrollments) < 1e-9)
  const restricted = crossPautaCrm({ ...resolveDatePreset('last_90d'), networks: ['meta'] })
  assert.equal(restricted.length, 3)
  assert.ok(restricted.every((r) => r.networks === 'meta'))
})

test('frescura: carga demo hasta que haya una sincronización correcta', () => {
  assert.ok(getFreshness().sources.every((s) => s.demo && s.syncedAt))
  recordSync({ source: 'meta', rows: 3 })
  recordSync({ source: 'tiktok', status: 'error', error: 'sin respuesta' })
  const by = Object.fromEntries(getFreshness().sources.map((s) => [s.source, s]))
  assert.equal(by.meta.demo, false)
  assert.equal(by.tiktok.status, 'error')
  assert.equal(by.tiktok.demo, true)
})
