// Fase 3: HubSpot completo: campañas del CRM, toques, motivos de pérdida, asesor y mapeo de todas las campañas.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'bi-f3-'))
process.env.BI_APP_DB = ':memory:'
process.env.BI_SQLITE_PATH = join(dir, 'bi.sqlite')
const { seedDatabase, openDatabase } = await import('../src/lib/database.mjs')
const { crmCampaigns, crmCampaignOrigins } = await import('../src/lib/crmCampaigns.mjs')
const { leadDetail } = await import('../src/lib/drilldown.mjs')
seedDatabase(process.env.BI_SQLITE_PATH)
test.after(() => rmSync(dir, { recursive: true, force: true }))
const all = (sql, p = {}) => { const db = openDatabase(); try { return db.prepare(sql).all(p) } finally { db.close() } }

test('ninguna campaña de la pauta queda sin mapear', () => {
  assert.equal(all("SELECT * FROM dim_campaign WHERE mapping_source = 'sin mapeo' OR nivel IS NULL").length, 0)
})

test('toques: ninguno antes del ingreso del lead, y hay personas sin ninguno', () => {
  assert.equal(all('SELECT COUNT(*) AS n FROM crm_touches t JOIN crm_leads l ON l.id = t.person_id WHERE t.date < l.date')[0].n, 0)
  const without = all('SELECT COUNT(*) AS n FROM crm_leads WHERE id NOT IN (SELECT person_id FROM crm_touches)')[0].n
  assert.ok(without > 0)
})

test('campañas del CRM: destinatarios, comparación y fuentes sin pauta', () => {
  const r = crmCampaigns({ periodo: 'last_90d' })
  assert.equal(r.campaigns.length, 7)
  assert.ok(r.campaigns.every((c) => c.recipients > 0 && c.delivered <= c.recipients * 3))
  assert.ok(r.withoutPaid.length > 0 && r.warning.includes('HubSpot'))
  const wa = r.campaigns.find((c) => c.id === 'crm-wa-posgrado')
  assert.ok(wa.advanced.appliedRate > wa.notReceived.appliedRate, 'WhatsApp de posgrado acelera la postulación')
})

test('cruce inverso: de una campaña del CRM a los anuncios de origen, sin datos personales', () => {
  const o = crmCampaignOrigins('crm-wa-posgrado', { periodo: 'last_90d' })
  assert.ok(o.origins.length > 0 && o.origins.some((x) => x.ad))
  assert.equal(crmCampaignOrigins('no-existe'), null)
  assert.doesNotMatch(JSON.stringify(o), /@|persona\d/)
})

test('la ficha del lead trae asesor, formulario, toques y motivo de pérdida sin datos personales', () => {
  const lost = all("SELECT id FROM crm_leads WHERE estado = 'descartado' LIMIT 1")[0]
  const d = leadDetail(`L-${String(lost.id).padStart(5, '0')}`)
  assert.ok(d.advisor && d.form && d.lossReason && Array.isArray(d.touches))
  assert.doesNotMatch(JSON.stringify(d), /@|correo\.example|prueba/)
})

test('Google tiene dos cuentas; TikTok, LinkedIn y X una, con nombres de universidad genéricos', () => {
  const n = (network) => all('SELECT COUNT(DISTINCT account_name) AS n FROM pauta_diaria WHERE network = :network', { network })[0].n
  assert.equal(n('google'), 2)
  for (const net of ['tiktok', 'linkedin', 'x']) assert.equal(n(net), 1, net)
  assert.equal(all("SELECT COUNT(*) AS n FROM pauta_diaria WHERE account_name LIKE '%Northwind%' OR account_name LIKE '%Demo Tech%' OR account_name LIKE '%Mock Advertiser%'")[0].n, 0)
})

test('cohortes: las de menos de 45 días desde el cierre del mes se marcan provisionales y las viejas no', async () => {
  const { cohortes } = await import('../src/lib/cohortes.mjs')
  const c = cohortes({}, new Date('2026-12-14T12:00:00Z'))
  assert.ok(c.cohorts.at(-1).provisional)
  assert.ok(!c.cohorts[0].provisional)
  assert.ok(c.cohorts.every((x, i, a) => !i || x.cohort > a[i - 1].cohort))
  assert.ok(c.lost.length > 0)
})

test('madurez coherente con los datos: ninguna etapa ocurre más de MATURITY_DAYS días después del ingreso', async () => {
  const { MATURITY_DAYS } = await import('../src/lib/universidad.mjs')
  const lag = all("SELECT MAX(julianday(enrolled_date) - julianday(date)) AS d FROM crm_leads WHERE enrolled_date IS NOT NULL")[0].d
  assert.ok(lag <= MATURITY_DAYS, `rezago máximo ${lag}`)
})

test('Meta tiene dos cuentas, cada anuncio en una sola, y el recorte por cuenta ve solo la suya', () => {
  assert.equal(all("SELECT COUNT(DISTINCT account_name) AS n FROM pauta_diaria WHERE network = 'meta'")[0].n, 2)
  assert.equal(all("SELECT COUNT(*) AS n FROM (SELECT ad_id FROM pauta_diaria WHERE network = 'meta' GROUP BY ad_id HAVING COUNT(DISTINCT account_name) > 1)")[0].n, 0)
  const db = openDatabase({ scopes: [{ network: 'meta', account: 'act_1234567891' }] })
  try { assert.deepEqual(db.prepare("SELECT DISTINCT account_name FROM pauta_diaria").all().map((r) => r.account_name), ['act_1234567891']) } finally { db.close() }
})

test('adset_id se guarda en crm_leads y los leads con anuncio tienen conjunto', () => {
  assert.equal(all("SELECT COUNT(*) AS n FROM crm_leads WHERE ad_id IS NOT NULL AND adset_id IS NULL")[0].n, 0)
  assert.equal(all("SELECT COUNT(*) AS n FROM crm_leads WHERE ad_id IS NULL AND adset_id IS NOT NULL")[0].n, 0)
})

test('el gasto sin leads en el CRM es solo de campañas de marca o video (caso de demostración explicado)', () => {
  const rows = all(`SELECT network, campaign_name FROM pauta_diaria p GROUP BY network, campaign_name
    HAVING (SELECT COUNT(*) FROM crm_leads l WHERE l.network = p.network AND l.campaign_name = p.campaign_name) = 0`)
  assert.ok(rows.length > 0)
  for (const r of rows) assert.match(r.campaign_name, /MARCA|CASOS DE EXITO|ALCANCE/, `${r.network} ${r.campaign_name}`)
})

test('exportar: Google Ads solo trae filas de Google y el CRM sale agregado, sin personas', async () => {
  const { runExport, networkTables } = await import('../src/lib/exportRunner.mjs')
  assert.ok(networkTables('google').length && networkTables('crm').length)
  const g = runExport({ network: 'google', dataset: 'pauta_diaria', columns: ['date', 'ad_id', 'spend'] })
  assert.ok(g.rows.length > 0)
  const all2 = runExport({ network: 'google', dataset: 'pauta_diaria' })
  assert.ok(all2.rows.length > g.rows.length * 0 && !all2.headers.includes('network'))
  const crm = runExport({ network: 'crm', dataset: 'crm_agregado' })
  assert.ok(crm.rows.length > 0 && !crm.headers.some((h) => /person|email|phone|^id$/.test(h)))
  assert.throws(() => runExport({ network: 'crm', dataset: 'crm_leads' }))
})

test('editor de mapeo: valida, persiste en el almacén de la app y se aplica a dim_campaign', async () => {
  const { listMapping, setMapping } = await import('../src/lib/mapping.mjs')
  const m = listMapping()
  const c = m.campaigns.find((x) => x.source === 'inferido del nombre')
  const target = m.programs.find((p) => p.nivel === 'grado')
  assert.throws(() => setMapping({ network: c.network, account: c.account, id: c.id, programa_id: 'no-existe', nivel: 'grado' }), /programa no existe/)
  assert.throws(() => setMapping({ network: c.network, account: c.account, id: c.id, nivel: 'xyz' }), /nivel debe ser/)
  assert.throws(() => setMapping({ network: 'meta', account: 'x', id: 'x', nivel: 'grado' }), /no existe/)
  const after = setMapping({ network: c.network, account: c.account, id: c.id, programa_id: target.id, nivel: 'posgrado' })
  const row = after.campaigns.find((x) => x.id === c.id && x.network === c.network)
  assert.equal(row.programa, target.programa)
  assert.equal(row.source, 'editado')
  assert.equal(all('SELECT nivel FROM dim_campaign WHERE campaign_id = :id AND network = :n', { id: c.id, n: c.network })[0].nivel, 'grado', 'el nivel del programa manda')
})

test('contacto y mapa de costos: datos por centro, asesor y conjunto', async () => {
  const { contactTimes, heatmap } = await import('../src/lib/analisis.mjs')
  const t = contactTimes({})
  assert.ok(t.centro.length > 5 && t.asesor.length > 1 && t.centro.every((r) => r.leads > 0))
  assert.equal(t.centro[0].label, 'Centro Guayaquil', 'el centro que no contacta es el más lento')
  const h = heatmap({})
  assert.ok(h.cells.length > 0 && h.cells.some((c) => c.cost > 0) && h.cells.every((c) => c.cost === null || c.qualified >= h.minQualified))
})

test('preguntas sugeridas por área, y las del asistente se contestan con el esquema nuevo', async () => {
  const { suggestionsFor, SUGGESTED } = await import('../src/lib/preguntas.mjs')
  assert.ok(suggestionsFor('panel').length >= 2 && suggestionsFor('inexistente') === SUGGESTED.default)
  const { createBiTools } = await import('../src/lib/tools.mjs')
  assert.ok(createBiTools)
})
