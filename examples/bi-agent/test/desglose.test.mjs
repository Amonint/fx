// Desglose hasta el lead: los hijos suman al padre en cada nivel, las cinco redes cruzan por ID y el lead es un seudónimo.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'bi-desglose-'))
process.env.BI_APP_DB = ':memory:'
process.env.BI_SQLITE_PATH = join(dir, 'bi.sqlite')
const { seedDatabase, openDatabase } = await import('../src/lib/database.mjs')
const { breakdown, leads, leadDetail, dimension, adDetail, pseudonym, parseLeadId, SIN } = await import('../src/lib/drilldown.mjs')
const { addDays, ecuadorToday } = await import('../src/lib/period.mjs')
seedDatabase(process.env.BI_SQLITE_PATH)
test.after(() => rmSync(dir, { recursive: true, force: true }))

const P = { periodo: 'custom', since: addDays(ecuadorToday(), -200), until: addDays(ecuadorToday(), -1) }
const NETWORKS = ['meta', 'google', 'tiktok', 'linkedin', 'x']
const SUMS = [(m) => m.pauta.spend, (m) => m.pauta.impressions, (m) => m.pauta.clicks, (m) => m.crm.leads, (m) => m.crm.contacted, (m) => m.crm.qualified, (m) => m.crm.applied, (m) => m.crm.admitted, (m) => m.crm.enrolled]
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a} frente a ${b}`)
const same = (parent, children, what) => SUMS.forEach((get, i) => near(get(parent), children.reduce((t, r) => t + get(r), 0), `${what} #${i}`))

test('suma de hijos = padre: cuenta, campaña, conjunto y anuncio, con la fila «Sin … identificado»', () => {
  const accounts = breakdown('cuenta', P)
  const campaigns = breakdown('campana', P)
  same(accounts.total, campaigns.rows, 'cuentas contra campañas')
  for (const account of accounts.rows) {
    const children = breakdown('campana', { ...P, red: account.network, cuenta: account.account })
    same(account, children.rows, `cuenta ${account.label}`)
  }
  let identified = 0
  for (const campaign of campaigns.rows) {
    const q = { ...P, red: campaign.network, campana: campaign.campaignId }
    const sets = breakdown('conjunto', q)
    same(campaign, sets.rows, `campaña ${campaign.label}`)
    for (const set of sets.rows) {
      const ads = breakdown('anuncio', { ...q, conjunto: set.adsetId ?? SIN })
      same(set, ads.rows, `conjunto ${set.label}`)
      if (ads.rows.some((r) => r.unidentified)) identified++
    }
  }
  assert.ok(identified > 0, 'hay personas atribuidas solo por campaña, que caen en «Sin anuncio identificado»')
  assert.ok(breakdown('conjunto', { ...P, red: 'google', campana: campaigns.rows.find((r) => r.network === 'google').campaignId }).rows.some((r) => r.label === 'Sin conjunto identificado'))
})

test('los leads de la lista de un anuncio cuadran con su columna Leads CRM', () => {
  for (const level of ['campana', 'anuncio']) {
    for (const row of breakdown(level, P).rows.filter((r) => r.crm.leads > 0).slice(0, 8)) {
      const filters = { red: row.network, campana: row.campaignId, ...(level === 'anuncio' ? { anuncio: row.adId ?? SIN, conjunto: row.adsetId ?? undefined } : {}) }
      assert.equal(leads({ ...P, ...filters }).total, row.crm.leads, row.label)
    }
  }
})

test('las cinco redes cruzan por ID con el CRM, también X', () => {
  const db = openDatabase()
  for (const network of NETWORKS) {
    const byId = db.prepare("SELECT COUNT(*) AS n FROM crm_leads WHERE network = ? AND match_method = 'ad_id'").get(network).n
    assert.ok(byId > 100, `${network}: ${byId} personas por ID de anuncio`)
    // Cada una apunta a un anuncio que existe en la pauta de su red.
    const orphans = db.prepare("SELECT COUNT(*) AS n FROM crm_leads l WHERE l.network = ? AND l.match_method = 'ad_id' AND NOT EXISTS (SELECT 1 FROM pauta_diaria p WHERE p.network = l.network AND p.ad_id = l.ad_id)").get(network).n
    assert.equal(orphans, 0, network)
    const table = breakdown('anuncio', { ...P, red: network })
    assert.ok(table.rows.some((r) => !r.unidentified && r.pauta.spend > 0 && r.crm.leads > 0), `${network} tiene anuncios con gasto y leads`)
  }
  db.close()
  const x = breakdown('campana', { ...P, red: 'x' })
  assert.ok(x.total.crm.leads > 0 && x.total.pauta.platformLeads === null, 'X no reporta leads, pero el CRM sí los atribuye a sus anuncios')
})

test('ninguna red queda con todo el gasto sin rastrear', () => {
  for (const row of breakdown('cuenta', P).rows) assert.ok(row.crm.leads > 0, row.label)
})

test('el lead es un seudónimo: sin nombre, correo, teléfono ni cédula en ninguna respuesta', () => {
  const list = leads({ ...P, red: 'meta', limite: 20 })
  assert.ok(list.rows.length > 0)
  const detail = leadDetail(list.rows[0].code)
  const text = JSON.stringify([list, detail])
  assert.doesNotMatch(text, /@|firstname|lastname|nombre"|email|phone|tel[eé]fono|c[eé]dula/i)
  assert.match(list.rows[0].code, /^L-\d{5}$/)
  assert.equal(parseLeadId(pseudonym(42)), 42)
  assert.equal(parseLeadId('no es un lead'), null)
  assert.ok(detail.timeline.length >= 1 && detail.origin.campaign)
  assert.ok(Object.keys(detail).every((k) => !/^(email|phone|name|firstname|lastname)$/.test(k)))
  const db = openDatabase()
  const columns = db.prepare('PRAGMA table_info(crm_leads)').all().map((c) => c.name)
  db.close()
  assert.deepEqual(columns.filter((c) => /email|correo|phone|telefono|cedula|firstname|lastname|^nombre/.test(c)), [])
})

test('las cifras de matrícula de cohortes inmaduras se marcan como provisionales', () => {
  const recent = breakdown('campana', { periodo: 'custom', since: addDays(ecuadorToday(), -30), until: addDays(ecuadorToday(), -1) })
  assert.ok(recent.rows.some((r) => r.crm.leads > 0) && recent.rows.every((r) => r.crm.leads === 0 || r.crm.provisional))
  const old = breakdown('campana', { periodo: 'custom', since: addDays(ecuadorToday(), -150), until: addDays(ecuadorToday(), -100) })
  assert.ok(old.rows.some((r) => r.crm.leads > 0) && old.rows.every((r) => !r.crm.provisional))
  assert.ok(!breakdown('campana', { ...P, base: 'evento' }).rows.some((r) => r.crm.provisional), 'por evento no hay cohortes')
})

test('la base por evento cuenta cada etapa por su fecha', () => {
  const cohort = breakdown('cuenta', P).total.crm, event = breakdown('cuenta', { ...P, base: 'evento' }).total.crm
  assert.equal(event.leads, cohort.leads)
  assert.ok(event.enrolled >= cohort.enrolled, 'matrículas de leads anteriores al periodo también cuentan')
})

test('desgloses ortogonales, panel del anuncio y filtros inválidos', () => {
  assert.ok(dimension('edad', { ...P, red: 'meta' }).rows.length > 3)
  assert.throws(() => dimension('edad', { ...P, red: 'x' }), /no está disponible/)
  assert.throws(() => dimension('edad', P), /solo existe para/)
  assert.ok(dimension('centro', { ...P, red: 'x' }).rows.length > 3)
  const ad = breakdown('anuncio', { ...P, red: 'meta' }).rows.find((r) => r.adId)
  const detail = adDetail({ ...P, red: 'meta', anuncio: ad.adId })
  assert.ok(detail.series.length > 10 && detail.creative && detail.quality)
  assert.throws(() => breakdown('campana', { ...P, red: 'orkut' }), /Red desconocida/)
  assert.throws(() => breakdown('galaxia', P), /Nivel desconocido/)
})
