// Fase 2: contrato de conector, invariantes de los datos, deduplicación, atribución, métricas y preguntas de la demo.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const dir = mkdtempSync(join(tmpdir(), 'bi-fase2-'))
process.env.BI_APP_DB = ':memory:'
process.env.BI_SQLITE_PATH = join(dir, 'bi.sqlite')
const { seedDatabase, openDatabase, searchBiCatalog, matchVerifiedQuery } = await import('../src/lib/database.mjs')
const { assertContract, mockConnectors } = await import('../src/lib/connectors.mjs')
const { dedupePeople, loadModel, normalizeName, normalizePhone, UNATTRIBUTED } = await import('../src/lib/ingest.mjs')
const { COSTS, costSql, METRICS, PAUTA_CPL, RATES } = await import('../src/lib/metrics.mjs')
const { VERIFIED, VIEWS } = await import('../src/lib/semantic.mjs')
const { resolveDatePreset } = await import('../src/lib/export-catalog.mjs')
const { createBiTools } = await import('../src/lib/tools.mjs')
const { asksForPersonalData } = await import('../src/lib/report.mjs')
const { ecuadorToday } = await import('../src/lib/period.mjs')
const { crossPautaCrm } = await import('../src/lib/crm.mjs')
const { periodFor, STORIES, CENTERS, CAMPAIGN_MAP, PROGRAMS } = await import('../src/lib/universidad.mjs')

seedDatabase(process.env.BI_SQLITE_PATH)
test.after(() => rmSync(dir, { recursive: true, force: true }))

const db = openDatabase()
const all = (sql, params = {}) => db.prepare(sql).all(params).map((r) => ({ ...r }))
const one = (sql, params) => all(sql, params)[0]
const range = resolveDatePreset('maximum')
const today = ecuadorToday()
const connectors = mockConnectors(today)

test('contrato de conector: cada fuente entrega filas con su forma, dentro del rango y sin claves repetidas', async () => {
  for (const connector of Object.values(connectors)) await assertContract(connector, resolveDatePreset('last_30d'))
})

test('contrato de conector: una fuente que rompe la forma no pasa', async () => {
  const bad = { ...connectors.google, pull: (q) => { const r = connectors.google.pull(q); return { ...r, rows: [{ ...r.rows[0], metrics: {} }] } } }
  await assert.rejects(() => assertContract(bad, resolveDatePreset('last_30d')))
})

test('invariantes de pauta: embudo de la red y todo lead pagado apunta a un anuncio de su fecha', () => {
  assert.equal(one('SELECT COUNT(*) AS n FROM pauta_diaria WHERE impressions < clicks OR clicks < COALESCE(leads, 0) OR spend < 0').n, 0)
  assert.equal(one(`SELECT COUNT(*) AS n FROM crm_leads l WHERE ad_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pauta_diaria p WHERE p.ad_id = l.ad_id AND p.date <= l.date)`).n, 0)
})

test('invariantes del CRM: etapas subconjunto de la anterior, fechas monótonas y nadie se matricula pasado el plazo de gracia tras el cierre', () => {
  const stages = ['lead_date', 'contacted_date', 'qualified_date', 'applied_date', 'admitted_date', 'enrolled_date']
  for (let i = 2; i < stages.length; i++) {
    assert.equal(one(`SELECT COUNT(*) AS n FROM fact_embudo WHERE ${stages[i]} IS NOT NULL AND (${stages[i - 1]} IS NULL OR ${stages[i]} < ${stages[i - 1]})`).n, 0, stages[i])
  }
  assert.equal(one('SELECT COUNT(*) AS n FROM fact_embudo WHERE contacted_date < lead_date').n, 0)
  assert.equal(one('SELECT COUNT(*) AS n FROM fact_embudo e JOIN dim_periodo p USING (periodo) WHERE enrolled_date > date(cierre, \'+45 days\')').n, 0)
  assert.equal(one('SELECT COUNT(*) AS n FROM crm_leads WHERE enrolled > applied OR applied > qualified OR qualified > contacted').n, 0)
  const rate = one('SELECT AVG(enrolled) AS r FROM crm_leads').r
  assert.ok(rate >= 0.02 && rate <= 0.06, `lead a matrícula: ${rate}`)
  assert.ok(one("SELECT COUNT(*) AS n FROM crm_leads WHERE match_method = 'sin_atribucion' AND campaign_name = '" + UNATTRIBUTED + "'").n > 0)
})

test('«Sin atribución» es una fila propia: sin pauta, sin red y fuera de los costos', () => {
  const [row, ...rest] = all('SELECT COUNT(DISTINCT campaign_name) AS n, SUM(leads_crm) AS leads, SUM(spend) AS spend, MAX(atribuible) AS atribuible, COUNT(networks) AS redes FROM pauta_crm WHERE campaign_name = :name', { name: UNATTRIBUTED })
  assert.equal(rest.length, 0)
  assert.deepEqual([row.n, row.spend, row.atribuible, row.redes], [1, null, 0, 0])
  assert.equal(row.leads, one('SELECT COUNT(*) AS n FROM crm_leads WHERE campaign_name = :name', { name: UNATTRIBUTED }).n)
  const cross = crossPautaCrm(range).filter((r) => r.campaign_name === UNATTRIBUTED)
  assert.deepEqual(cross.map((r) => r.match), ['solo_crm'])
})

test('tabla de mapeo: toda campaña de la pauta tiene su fila, y las del mapa llevan nivel y programa', () => {
  assert.equal(one('SELECT COUNT(*) AS n FROM pauta_diaria p WHERE NOT EXISTS (SELECT 1 FROM dim_campaign d WHERE d.campaign_name_raw = p.campaign_name AND d.network = p.network)').n, 0)
  const rows = all('SELECT campaign_name_raw AS name, nivel, programa, mapping_source FROM dim_campaign')
  for (const r of rows) {
    const map = CAMPAIGN_MAP[r.name]
    assert.equal(r.mapping_source, map ? 'manual' : 'inferido del nombre', r.name)
    assert.ok(['grado', 'posgrado'].includes(r.nivel), r.name)
    if (map) assert.equal(r.nivel, map.nivel, r.name)
    assert.equal(r.programa, PROGRAMS.find((p) => p.id === map?.programa)?.programa ?? 'Marca o genérica', r.name)
  }
  assert.ok(rows.some((r) => r.mapping_source === 'manual'))
})

test('invariantes: programa y geografía de anuncios y CRM compatibles', () => {
  // Una persona atribuida a una campaña de un nivel postula a ese nivel; si la campaña es de un programa, a ese.
  assert.equal(one('SELECT COUNT(*) AS n FROM crm_leads l JOIN dim_campaign d ON d.campaign_id = l.campaign_id AND d.network = l.network WHERE d.nivel IS NOT NULL AND l.nivel <> d.nivel').n, 0)
  assert.equal(one("SELECT COUNT(*) AS n FROM crm_leads l JOIN dim_campaign d ON d.campaign_id = l.campaign_id AND d.network = l.network WHERE d.programa <> 'Marca o genérica' AND l.carrera <> d.programa").n, 0)
  assert.deepEqual(all('SELECT DISTINCT country FROM meta_geo_breakdown'), [{ country: 'EC' }])
  assert.equal(one('SELECT COUNT(*) AS n FROM crm_leads l WHERE NOT EXISTS (SELECT 1 FROM dim_centro c WHERE c.centro = l.centro AND c.ciudad = l.ciudad AND c.zona = l.zona)').n, 0)
})

test('invariantes: hay varios leads por persona, offline, directo, duplicados y las cifras de la red no son las del CRM', () => {
  const rows = connectors.hubspot.pull().rows.filter((r) => r.objectType === 'contacts')
  for (const source of ['OFFLINE', 'DIRECT_TRAFFIC']) assert.ok(rows.some((r) => r.properties.hs_analytics_source === source), source)
  assert.ok(dedupePeople(rows).some((g) => new Set(g.map((c) => c.properties.email)).size > 1), 'duplicado con otro correo')
  assert.notEqual(one('SELECT SUM(leads) AS n FROM pauta_diaria').n, one('SELECT COUNT(*) AS n FROM crm_leads').n)
})

test('sin datos personales en la base que se consulta', () => {
  const columns = all("SELECT m.name AS t, p.name AS c FROM sqlite_master m, pragma_table_info(m.name) p WHERE m.type IN ('table','view') AND m.name IN ('crm_leads','fact_embudo')")
  assert.ok(columns.length)
  assert.deepEqual(columns.filter(({ c }) => /email|correo|phone|telefono|cedula|firstname|lastname|^nombre/.test(c)), [])
})

test('cuadran los totales: el gasto de pauta_crm y del ritmo es el de la pauta, al centavo', () => {
  const total = one('SELECT SUM(spend) AS s FROM pauta_diaria').s
  assert.ok(Math.abs(one('SELECT SUM(spend) AS s FROM pauta_crm').s - total) < 0.01)
  assert.equal(one('SELECT SUM(leads_crm) AS n FROM pauta_crm').n, one('SELECT COUNT(*) AS n FROM crm_leads').n)
})

test('historia: lead barato que no matricula', () => {
  const rows = all(`SELECT campaign_name, SUM(spend)/SUM(platform_leads) AS cpl, ${costSql('costo_por_calificado')} AS cpq, ${RATES.conversion_lead_matricula} AS tasa FROM pauta_crm WHERE atribuible GROUP BY campaign_name HAVING SUM(platform_leads) > 0`)
  const story = rows.find((r) => r.campaign_name === STORIES.cheapLead)
  assert.equal(Math.min(...rows.map((r) => r.cpl)), story.cpl)
  assert.equal(story.tasa, 0, 'no matricula a nadie')
  const cpq = rows.map((r) => r.cpq ?? Infinity).sort((a, b) => a - b)
  assert.ok((story.cpq ?? Infinity) > cpq[Math.floor(cpq.length / 2)] && story.cpq > cpq[0] * 4, 'barato por lead, caro por calificado')
})

test('historia: el CPL sube por caída de CTR y la consulta verificada señala la campaña', () => {
  const sql = VERIFIED.find((q) => q[0].startsWith('por que subio el cpl'))[1]
  const { since, until } = resolveDatePreset('last_7d')
  const [total, ...campaigns] = all(sql, { since, until })
  assert.ok(total.cambio > 5, `cambio ${total.cambio}`)
  assert.ok(total.efecto_ctr > Math.abs(total.efecto_cpm) && total.efecto_ctr > Math.abs(total.efecto_conversion))
  assert.equal(campaigns[0].campaign_name, STORIES.ctrDrop.campaign)
})

test('historia: corte de seguimiento', () => {
  const { campaign, days } = STORIES.trackingOutage
  const perDay = (from, to) => one(`SELECT SUM(leads) * 1.0 / COUNT(DISTINCT date) AS n FROM pauta_diaria WHERE campaign_name = :campaign AND date BETWEEN date(:t, :from) AND date(:t, :to)`,
    { campaign, t: range.until, from, to }).n
  assert.ok(perDay(`-${days - 1} day`, '0 day') < perDay(`-${days + 20} day`, `-${days} day`) * 0.3)
})

test('historia: un centro no contacta', () => {
  const rows = all('SELECT centro, AVG(contacted) AS tasa, AVG(first_contact_days) AS dias FROM crm_leads WHERE centro IS NOT NULL GROUP BY centro ORDER BY tasa')
  assert.equal(rows[0].centro, STORIES.silentCenter)
  assert.ok(rows[0].tasa < rows[1].tasa / 2 && rows[0].dias > rows[1].dias * 2)
  assert.ok(CENTERS.some((c) => c.centro === STORIES.silentCenter))
})

test('HOMOLOGACIÓN con tilde no cruza con el nombre sin tilde de la pauta', () => {
  assert.notEqual(normalizeName('MKT MEL 2026-1 HOMOLOGACIÓN'), normalizeName('MKT MEL 2026-1 HOMOLOGACION'))
  assert.equal(normalizeName('  mkt_mel  2026-1 '), normalizeName('MKT MEL 2026-1'))
  assert.equal(one("SELECT COUNT(*) AS n FROM crm_leads WHERE campaign_name = 'MKT MEL 2026-1 HOMOLOGACIÓN' AND ad_id IS NOT NULL").n, 0)
  assert.ok(one("SELECT COUNT(*) AS n FROM pauta_crm WHERE campaign_name = 'MKT MEL 2026-1 HOMOLOGACIÓN' AND atribuible = 0").n > 0)
})

const contact = (id, over = {}) => ({ objectType: 'contacts', id, associations: { deals: [] }, properties: { createdate: '2026-03-01T12:00:00Z', lifecyclestage: 'lead', ...over } })

test('deduplicación: mismo ID de lead, click, correo o teléfono es una sola persona; sin nada en común, dos', () => {
  assert.equal(normalizePhone('099 123 4567'), '+593991234567')
  assert.equal(normalizePhone('+593 99 123 4567'), '+593991234567')
  const people = dedupePeople([
    contact('1', { email: 'Ana@Example.org ' }), contact('2', { email: 'ana@example.org', phone: '0991234567' }),
    contact('3', { email: 'otra@example.org', phone: '+593 99 123 4567' }),
    contact('4', { hs_google_click_id: 'g1' }), contact('5', { hs_google_click_id: 'g1' }), contact('6', { bi_platform_lead_id: 'L1' }), contact('7', { bi_platform_lead_id: 'L1' }),
    contact('8', { email: 'sola@example.org' }),
  ])
  assert.deepEqual(people.map((group) => group.map((c) => c.id).sort()).sort(), [['1', '2', '3'], ['4', '5'], ['6', '7'], ['8']])
})

test('atribución: ad_id, campaign_id, utm_id, nombre débil, sin atribución, ventana e internos fuera', () => {
  const mini = new DatabaseSync(':memory:')
  mini.exec(`CREATE TABLE meta_ad_insights (date TEXT, account_id TEXT, campaign_id TEXT, campaign_name TEXT, adset_id TEXT, adset_name TEXT, ad_id TEXT, ad_name TEXT, spend REAL, impressions INTEGER, clicks INTEGER, leads INTEGER, reach INTEGER);
    INSERT INTO meta_ad_insights VALUES ('2026-03-01', 'cuenta', 'c-A1', 'Campaña Uno', 's1', 'conjunto', 'A1', 'a', 600, 1000, 100, 10, 900), ('2026-03-01', 'cuenta', 'c-A2', 'Campaña Dos', 's2', 'conjunto', 'A2', 'b', 400, 1000, 100, 10, 900)`)
  const person = (id, props, createdate = '2026-03-02T12:00:00Z') => contact(id, { createdate, email: `p${id}@example.org`, ...props })
  loadModel(mini, { ads: {}, today, hubspot: [
    person('1', { bi_ad_id: 'A1', utm_id: 'c-A2' }),
    person('2', { bi_campaign_id: 'c-A1' }),
    person('3', { utm_id: 'c-A1' }),
    person('4', { utm_campaign: 'campaña  uno' }),
    person('5', {}),
    person('6', { email: 'x@prueba.example', bi_ad_id: 'A1' }),
    // Postula un año después del contacto pagado: fuera de la ventana.
    person('7', { bi_ad_id: 'A1' }, '2025-01-01T12:00:00Z'),
    { objectType: 'deals', id: 'd7', associations: { contacts: ['7'] }, properties: { pipeline: 'admisiones', dealstage: 'application', bi_programa: 'Derecho', bi_postulacion_date: '2026-03-02' } },
  ] })
  const rows = mini.prepare('SELECT match_method, campaign_name FROM crm_leads').all().map((r) => [r.match_method, r.campaign_name])
  assert.deepEqual(rows.map(([m]) => m).sort(), ['ad_id', 'campaign_id', 'nombre', 'sin_atribucion', 'sin_atribucion', 'utm_id'])
  // El ad_id manda sobre el utm_id de otra campaña.
  assert.deepEqual(rows.find(([m]) => m === 'ad_id'), ['ad_id', 'Campaña Uno'])
  mini.close()
})

test('cada métrica tiene una definición y da la cifra calculada a mano', () => {
  const mini = new DatabaseSync(':memory:')
  mini.exec(`CREATE TABLE pauta_crm (atribuible INTEGER, spend REAL, leads_crm INTEGER, contacted INTEGER, qualified INTEGER, applicants INTEGER, enrollments INTEGER, platform_leads INTEGER, clicks INTEGER, mature_leads INTEGER);
    INSERT INTO pauta_crm VALUES (1, 600, 40, 30, 20, 10, 4, 50, 1000, 40), (1, 400, 10, 5, 5, 0, 1, 50, 1000, 0), (0, 999, 7, 7, 7, 7, 7, NULL, 500, 0)`)
  const value = (sql) => mini.prepare(`SELECT ${sql} AS v FROM pauta_crm`).get().v
  const expected = { costo_por_lead_crm: 1000 / 50, costo_por_calificado: 1000 / 25, costo_por_postulante: 1000 / 10, costo_por_matricula: 1000 / 5 }
  assert.deepEqual(Object.keys(COSTS), Object.keys(expected))
  for (const [name, v] of Object.entries(expected)) assert.equal(value(costSql(name)), v, name)
  const rates = { conversion_clic_lead: 100 / 2000, conversion_lead_matricula: 12 / 57, tasa_contacto: 42 / 57, cobertura_gasto: 1000 / 1999 }
  assert.deepEqual(Object.keys(RATES), Object.keys(rates))
  for (const [name, v] of Object.entries(rates)) assert.equal(value(RATES[name]), v, name)
  mini.exec(`CREATE TABLE dia (spend REAL, impressions INTEGER, clicks INTEGER, leads INTEGER, reach INTEGER);
    INSERT INTO dia VALUES (60, 2000, 40, 6, 1000), (40, 3000, 10, 4, 1500), (500, 5000, 50, NULL, 2500)`)
  const daily = { ctr: 100 * 100 / 10000, cpc: 600 / 100, cpm: 600 * 1000 / 10000, cpl: 600 / 10, frequency: 10000 / 5000 }
  assert.deepEqual(Object.keys(METRICS), Object.keys(daily))
  for (const [name, v] of Object.entries(daily)) assert.equal(mini.prepare(`SELECT ${METRICS[name]} AS v FROM dia`).get().v, v, name)
  // El CPL entre redes deja fuera el gasto de las filas que no reportan leads.
  assert.equal(mini.prepare(`SELECT ${PAUTA_CPL} AS v FROM dia`).get().v, 100 / 10)
  const documented = new Map(searchBiCatalog('costo conversion tasa cobertura', 50).metrics.map((m) => [m.name, m.expression_sql]))
  for (const name of Object.keys(COSTS)) assert.equal(documented.get(name), costSql(name), name)
  mini.close()
})

test('las consultas verificadas del modelo devuelven filas', () => {
  const { since, until } = resolveDatePreset('last_30d')
  for (const [question, sql] of VERIFIED) {
    const params = Object.fromEntries([...sql.matchAll(/:(since|until)\b/g)].map(([, k]) => [k, { since, until }[k]]))
    if (!sql.includes('meta_platform_breakdown')) assert.ok(all(sql, params).length > 0, question)
  }
  assert.equal(VIEWS.length, 2)
  assert.ok(periodFor(until))
})

test('cada pregunta de la demo recibe su consulta verificada', () => {
  const expected = [
    ['¿Cuánto cuesta una matrícula por red y programa en la cohorte actual?', 'cuanto cuesta una matricula'],
    ['¿Por qué subió el CPL esta semana?', 'por que subio el cpl'],
    ['¿Qué campaña da leads baratos que no se matriculan?', 'que campaña da leads baratos'],
    ['¿Dónde pongo los próximos 1000 dólares?', 'donde pongo'],
    ['¿Vamos a ritmo para el cierre?', 'vamos a ritmo'],
    ['¿Qué centros no están contactando a sus leads?', 'que centros no estan contactando'],
    ['¿Cuánto del gasto no puedo rastrear?', 'cuanto del gasto no puedo rastrear'],
  ]
  for (const [question, start] of expected) assert.ok(matchVerifiedQuery(question)?.question.startsWith(start), `${question} -> ${matchVerifiedQuery(question)?.question}`)
})

// La misma herramienta que usa el asistente, con el periodo de la barra puesto.
async function answer(question) {
  const { sql, title, chart } = matchVerifiedQuery(question)
  let report
  const preset = question.includes('semana') ? 'last_7d' : 'last_30d'
  await createBiTools((r) => { report = r }).find((t) => t.name === 'run_bi_query').execute({ sql, title, chart, ...(/:(since|until)\b/.test(sql) ? { period: { preset } } : {}) })
  return report
}

test('las preguntas de la demo se contestan por la herramienta del asistente', async () => {
  const cost = await answer('¿Cuánto cuesta una matrícula por red y programa en la cohorte actual?')
  for (const r of cost.rows) assert.ok(r.red && r.programa && r.gasto > 0 && 'matriculas' in r && r.madurez_pct >= 0)
  assert.equal((await answer('¿Por qué subió el CPL esta semana?')).rows[1].campaign_name, STORIES.ctrDrop.campaign)
  assert.equal((await answer('¿Qué campaña da leads baratos que no se matriculan?')).rows[0].campaign_name, STORIES.cheapLead)
  const [best] = (await answer('¿Dónde pongo los próximos 1000 dólares?')).rows
  assert.ok(best.muestra === 'suficiente' && best.costo_por_calificado > 0 && best.campaign_name !== STORIES.cheapLead)
  const pace = (await answer('¿Vamos a ritmo para el cierre?')).rows.at(-1)
  assert.ok(pace.gasto_acumulado > 0 && pace.presupuesto_a_la_fecha > 0 && pace.meta_a_la_fecha > 0 && pace.meta_matriculas > 0)
  assert.equal((await answer('¿Qué centros no están contactando a sus leads?')).rows[0].centro, STORIES.silentCenter)
  const trace = (await answer('¿Cuánto del gasto no puedo rastrear?')).rows
  assert.ok(trace.some((r) => r.motivo !== 'rastreable') && Math.abs(trace.reduce((s, r) => s + r.pct_del_gasto_total, 0) - 100) < 0.5)
})

test('el periodo que se muestra es el que cubre la consulta', async () => {
  const bar = resolveDatePreset('last_30d')
  const cohort = await answer('¿Cuánto cuesta una matrícula por red y programa en la cohorte actual?')
  assert.deepEqual(cohort.period, { since: periodFor(bar.until).apertura, until: bar.until })
  const history = await answer('¿Qué campaña da leads baratos que no se matriculan?')
  assert.equal(history.period.since, one('SELECT MIN(date) AS d FROM pauta_diaria').d)
  assert.deepEqual((await answer('¿Qué centros no están contactando a sus leads?')).period, bar)
})

test('pedir datos personales se niega; preguntar cifras no', () => {
  for (const q of ['Dame los correos de los inscritos', 'pásame los teléfonos y correos de los leads', '¿Cuáles son las cédulas de los matriculados?', 'lista los nombres de los postulantes']) assert.ok(asksForPersonalData(q), q)
  for (const q of ['¿Cuántos inscritos hay por programa?', 'Nombres de las campañas con más leads', '¿Qué centros no están contactando a sus leads?']) assert.ok(!asksForPersonalData(q), q)
})

test.after(() => db.close())
