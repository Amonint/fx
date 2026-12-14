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
  [["google",2870.69],["linkedin",18613.43],["meta",21776.6],["tiktok",7804.89],["x",38831.41]],
  [["google",150],["linkedin",0],["meta",282],["tiktok",215],["x",null]],
  [[16.7648]],
  [["google",2.1575],["linkedin",0.6433],["meta",1.8747],["tiktok",1.7199],["x",2.7992]],
  [["google",0.4131],["linkedin",5.3838],["meta",0.8181],["tiktok",0.335],["x",0.2962]],
  [["MKT MAD 2026-1 PREGRADO",14.734],["MKT MEL 2026-1 HOMOLOGACION",19.5156],["MKT MEL 2026-1 POSGRADOS",15.849]],
  [[7]],
  [["MKT MEL 2026-1 HOMOLOGACION",18.7353]],
  [["MKT MEL 2026-1 TECNOLOGIAS",30827.37],["MKT MEL 2026-1 BECAS",29774.26],["MKT MEL 2026-1 CASA ABIERTA",27759.8]],
  [[12908,330]],
  [[1,31],[2,78],[3,48],[4,41],[5,30],[6,36],[7,66]],
  [["Derecho",181],["Tecnologías de la Información",108],["Maestría en Educación",102]],
  [["contactado",2074],["descartado",494],["inscrito",135],["matriculado",39],["nuevo",1251]],
  [["MKT MAD 2026-1 PREGRADO",364.29],["MKT MEL 2026-1 HOMOLOGACION",722.64],["MKT MEL 2026-1 POSGRADOS",571.1]],
  [["MKT MAD 2025-2 REFERIDOS"],["MKT MEL 2026-1 FERIA LOJA"],["MKT MEL 2026-1 HOMOLOGACIÓN"],["Sin atribución"]],
  [["MKT MAD 2026-1 MARCA"]],
  [[1,2],[2,2],[3,2],[4,2],[5,2],[6,2],[7,2]],
]

const run = async (sql, preset) => (await queryDatabase(sql, preset ? resolveDatePreset(preset) : undefined)).rows

test('preguntas de referencia: al menos 15, con SQL válido y resultado esperado', async () => {
  assert.ok(QUESTIONS.length >= 15)
  assert.equal(QUESTIONS.length, EXPECTED.length)
  for (const [i, [question, preset, sql]] of QUESTIONS.entries()) {
    validateSql(sql)
    assert.deepEqual((await run(sql, preset)).map(Object.values), EXPECTED[i], question)
  }
})

test('periodos: los calcula el código y son inclusivos', () => {
  const now = new Date('2026-03-10T12:00:00Z')
  assert.deepEqual(resolveDatePreset('last_7d', {}, now), { since: '2026-03-03', until: '2026-03-09' })
  assert.deepEqual(resolveDatePreset('today', {}, now), { since: '2026-03-10', until: '2026-03-10' })
  assert.deepEqual(resolveDatePreset('last_month', {}, now), { since: '2026-02-01', until: '2026-02-28' })
  assert.throws(() => resolveDatePreset('custom', { since: '2026-02-30', until: '2026-03-01' }), /inválido/)
  assert.throws(() => resolveDatePreset('custom', { since: '2026-03-02', until: '2026-03-01' }), /inválido/)
  assert.throws(() => resolveDatePreset('last_week', {}, now), /desconocido/)
})

test('la herramienta del agente recibe el periodo y rechaza fechas calculadas en SQL', async () => {
  const reports = []
  const tool = createBiTools((r) => reports.push(r)).find((t) => t.name === 'run_bi_query')
  const base = { title: 't', chart: 'table' }
  await tool.execute({ ...base, sql: 'SELECT COUNT(DISTINCT date) AS dias FROM pauta_diaria WHERE date BETWEEN :since AND :until', period: { preset: 'last_7d' } })
  assert.equal(reports[0].rows[0].dias, 7)
  assert.deepEqual(reports[0].period, resolveDatePreset('last_7d'))
  await assert.rejects(async () => tool.execute({ ...base, sql: "SELECT date FROM pauta_diaria WHERE date >= date('now','-7 day')" }), /period/)
  await assert.rejects(async () => tool.execute({ ...base, sql: 'SELECT date FROM pauta_diaria WHERE date >= :since' }), /period/)
})

test('ratios: cociente de sumas en catálogo, consultas verificadas y exportación', async () => {
  const { metrics, verifiedQueries } = searchBiCatalog('ctr cpc cpm meta', 50)
  assert.equal(metrics.find((m) => m.name === 'meta_ctr').expression_sql, METRICS.ctr)
  for (const { sql } of verifiedQueries) assert.doesNotMatch(sql, /AVG\((ctr|cpc|cpm|frequency)\)/i)
  const range = resolveDatePreset('last_30d')
  const raw = (await run('SELECT SUM(clicks) AS c, SUM(impressions) AS i FROM meta_ad_insights WHERE date BETWEEN :since AND :until', 'last_30d'))[0]
  const { rows } = getMetaExportRows({ level: 'campaign', fields: ['ctr', 'clicks', 'impressions'], ...range })
  for (const row of rows) assert.ok(Math.abs(row.ctr - (row.clicks * 100) / row.impressions) < 1e-9)
  assert.equal(rows.reduce((s, r) => s + r.clicks, 0), raw.c)
})

test('permisos por red: el agente solo ve las filas de pauta permitidas', async () => {
  const only = (domains) => async (sql) => (await queryDatabase(sql, undefined, { domains })).rows
  assert.deepEqual((await only(['tiktok'])('SELECT DISTINCT network FROM pauta_diaria')), [{ network: 'tiktok' }])
  await assert.rejects(async () => only(['tiktok'])('SELECT * FROM main.pauta_diaria'), /Schema-qualified/)
  await assert.rejects(async () => only(['tiktok'])('SELECT * FROM pauta_redes'), /not documented/)
  await assert.rejects(async () => only(['instagram'])('SELECT * FROM pauta_diaria'), /not documented/)
  // El límite es de la petición: no queda pegado para la siguiente.
  assert.ok((await run('SELECT DISTINCT network FROM pauta_diaria')).length > 1)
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
