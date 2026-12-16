// Ola 0: la base común. Periodos, formato, rutas, contrato /api/overview y /api/sources, permisos.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const dir = mkdtempSync(join(tmpdir(), 'bi-w0-'))
process.env.BI_APP_DB = ':memory:'
process.env.BI_SQLITE_PATH = join(dir, 'bi.sqlite')
process.env.BI_AUTH = '1'

const { seedDatabase } = await import('../src/lib/database.mjs')
const { runWithAccess } = await import('../src/lib/access.mjs')
const { resolvePeriod, previousPeriod, addDays, ecuadorToday } = await import('../src/lib/period.mjs')
const { money, count, percent } = await import('../src/lib/format.mjs')
const { AREAS, canonicalHash, keptAfter, parseHash, blockedReason, periodQuery } = await import('../src/lib/model.mjs')
const { overview, crmSummary } = await import('../src/lib/crmSummary.mjs')
const { listSources, recordSync } = await import('../src/lib/syncState.mjs')
const auth = await import('../src/lib/auth.mjs')

seedDatabase(process.env.BI_SQLITE_PATH)
test.after(() => rmSync(dir, { recursive: true, force: true }))

const near = (a, b, label) => assert.ok(Math.abs(a - b) < 0.01, `${label}: ${a} != ${b}`)
const sum = (rows, key) => rows.reduce((s, r) => s + (r[key] ?? 0), 0)

test('periodos: días cerrados hasta ayer en Guayaquil y anterior del mismo largo', () => {
  const now = new Date('2026-03-11T04:59:00Z') // todavía es 10 de marzo en Ecuador
  assert.deepEqual(resolvePeriod(undefined, {}, now), { preset: 'last_30d', since: '2026-02-08', until: '2026-03-09', days: 30 })
  assert.deepEqual(resolvePeriod('this_month', {}, now), { preset: 'this_month', since: '2026-03-01', until: '2026-03-09', days: 9 })
  assert.deepEqual(resolvePeriod('last_month', {}, now), { preset: 'last_month', since: '2026-02-01', until: '2026-02-28', days: 28 })
  assert.deepEqual(resolvePeriod('custom', { since: '2026-03-08', until: '2026-03-31' }, now), { preset: 'custom', since: '2026-03-08', until: '2026-03-09', days: 2 })
  assert.deepEqual(previousPeriod({ since: '2026-03-01', until: '2026-03-09', days: 9 }), { since: '2026-02-20', until: '2026-02-28' })
  assert.throws(() => resolvePeriod('custom', { since: '2026-03-10', until: '2026-03-12' }, now), /días cerrados/)
  assert.throws(() => resolvePeriod('this_month', {}, new Date('2026-03-01T12:00:00Z')), /días cerrados/)
  for (const bad of ['today', 'maximum', 'ayer']) assert.throws(() => resolvePeriod(bad, {}, now), /Periodo/)
})

test('formato: una sola forma de dinero, conteos y porcentajes', () => {
  assert.equal(money(1234.5), 'US$ 1.234,50')
  assert.equal(money(1234.5, 0), 'US$ 1.235')
  assert.equal(count(12345.4), '12.345')
  assert.equal(percent(1, 3), '33,3 %')
  assert.deepEqual([money(null), count(undefined), percent(1, 0)], ['—', '—', '—'])
})

test('rutas: cinco áreas más Ajustes y las antiguas redirigen conservando la consulta', () => {
  const to = {
    '': '#/panel?periodo=academic', '#/inicio': '#/panel?periodo=academic', '#/informe': '#/panel/informe?periodo=academic', '#/alertas': '#/campanas/alertas?periodo=last_90d',
    '#/reportes/meta': '#/campanas?red=meta&periodo=last_90d', '#/reportes/whatsapp': '#/campanas?periodo=last_90d', '#/comparativa': '#/campanas?periodo=last_90d',
    '#/crm': '#/campanas/embudo?periodo=last_90d', '#/agente': '#/asistente', '#/conexiones/wa-oderbiz': '#/datos/fuentes', '#/sincronizacion': '#/datos/fuentes',
    '#/exportar': '#/datos/exportar', '#/integraciones': '#/datos/exportar/integraciones', '#/envios/nuevo': '#/datos/envios/nuevo',
    '#/configuracion/apariencia': '#/ajustes/apariencia', '#/configuracion/conexiones': '#/datos/fuentes',
    '#/agente-config/reglas': '#/ajustes/agente/reglas', '#/memorias': '#/ajustes/memorias', '#/usuarios': '#/ajustes/usuarios',
    '#/nada': '#/panel?periodo=academic', '#/panel': '#/panel?periodo=academic', '#/datos': '#/datos', '#/ajustes/perfil': '#/ajustes/perfil',
  }
  for (const [from, expected] of Object.entries(to)) assert.equal(canonicalHash(from), expected, from)
  // El periodo sigue en la URL aunque el enlace no lo traiga; si lo trae, manda el enlace.
  assert.equal(canonicalHash('#/crm', { periodo: 'last_7d' }), '#/campanas/embudo?periodo=last_7d')
  assert.equal(canonicalHash('#/reportes/x?periodo=last_90d', { periodo: 'last_7d' }), '#/campanas?periodo=last_90d&red=x')
  assert.deepEqual(parseHash('#/datos/envios/nuevo?periodo=custom&since=2026-01-01&until=2026-01-31'),
    { area: 'datos', section: 'envios', sub: 'nuevo', query: { periodo: 'custom', since: '2026-01-01', until: '2026-01-31' } })
  assert.equal(periodQuery({ periodo: 'last_7d', red: 'meta' }), '?periodo=last_7d')
  assert.equal(periodQuery({}), '?periodo=last_30d')
})

test('un viewer no entra a más pantallas que antes', () => {
  const viewer = { role: 'viewer', scopes: [{ network: 'tiktok', account: '*' }] }
  const blocked = (hash) => Boolean(blockedReason(viewer, parseHash(canonicalHash(hash))))
  for (const hash of ['#/conexiones', '#/sincronizacion', '#/integraciones', '#/envios', '#/agente-config', '#/usuarios', '#/reportes/meta']) assert.ok(blocked(hash), hash)
  for (const hash of ['#/inicio', '#/reportes/tiktok', '#/comparativa', '#/crm', '#/exportar', '#/agente', '#/memorias', '#/configuracion']) assert.ok(!blocked(hash), hash)
  assert.equal(blockedReason({ role: 'admin', scopes: [] }, parseHash('#/datos/fuentes')), false)
  assert.equal(blockedReason(null, parseHash('#/datos/fuentes')), false)
})

test('/api/overview concilia con /api/crm y sus partes suman el total', () => {
  const o = overview({ periodo: 'last_90d' })
  const crm = crmSummary({ preset: 'custom', since: o.period.since, until: o.period.until })
  assert.deepEqual(o.funnel, crm.stages)
  near(o.coverage.spendMatched, crm.totals.spend, 'gasto cruzado')
  near(o.coverage.spendTotal - o.coverage.spendMatched, crm.unmatched.soloPauta.spend, 'gasto sin cruce')
  assert.equal(o.coverage.leadsTotal, crm.stages.leads)
  assert.equal(o.coverage.leadsTotal - o.coverage.leadsMatched, crm.unmatched.soloCrm.crm_leads)
  near(o.totals.costPerEnrollment, crm.totals.costPerEnrollment, 'costo por matrícula')
  near(o.totals.costPerCrmLead, crm.totals.costPerCrmLead, 'costo por lead CRM')
  assert.equal(o.totals.enrolled, o.funnel.enrolled)
  near(sum(o.byNetwork, 'spend'), o.totals.spend, 'redes')
  near(sum(o.campaigns, 'spend'), o.totals.spend, 'campañas')
  near(sum(o.trend, 'spend'), o.totals.spend, 'tendencia')
  assert.equal(sum(o.trend, 'crmLeads'), o.totals.crmLeads)
  assert.equal(sum(o.trend, 'enrolled'), o.totals.enrolled)
  for (const c of o.campaigns.filter((c) => c.adsets.length)) {
    near(sum(c.adsets, 'spend'), c.spend, c.name)
    near(sum(c.adsets.flatMap((a) => a.ads), 'spend'), c.spend, c.name)
  }
  assert.equal(o.campaigns.find((c) => c.name === 'MKT MAD 2026-1 MARCA').match, 'solo_pauta')
  assert.equal(o.byNetwork.find((n) => n.network === 'x').platformLeads, null, 'X no reporta leads: no es cero')
  assert.equal(o.previous.until, addDays(o.period.since, -1))
  assert.ok(o.previousTotals.spend > 0)
  assert.equal(o.demo, true)
})

test('filtro de red: solo campañas de esas redes, sin las que existen solo en el CRM', () => {
  const o = overview({ periodo: 'last_30d', red: 'meta,x' })
  assert.deepEqual([...new Set(o.campaigns.map((c) => c.network))].sort(), ['meta', 'x'])
  assert.equal(o.totals.crmLeads, o.coverage.leadsMatched)
  near(sum(o.trend, 'spend'), o.totals.spend, 'tendencia filtrada')
  assert.throws(() => overview({ red: 'meta,instagram' }), /Red desconocida/)
})

test('una campaña presente en varias redes va a «varias redes» y no se duplica', () => {
  const day = addDays(ecuadorToday(), -2)
  const db = new DatabaseSync(process.env.BI_SQLITE_PATH)
  db.prepare("INSERT INTO pauta_redes (date, network, account_name, campaign_name, adset_name, ad_name, spend, impressions, clicks, leads, objective, campaign_id, adset_id, ad_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'c1', 's1', 'a1')").run(day, 'tiktok', 'demo', 'MKT MAD 2026-1 PREGRADO', 'conjunto', 'anuncio', 100, 1000, 10, 1, null)
  db.close()
  try {
    const o = overview({ periodo: 'last_30d' })
    const rows = o.campaigns.filter((c) => c.name === 'MKT MAD 2026-1 PREGRADO')
    assert.equal(rows.length, 1)
    assert.equal(rows[0].network, 'varias')
    assert.deepEqual(rows[0].networks, ['meta', 'tiktok'])
    const several = o.byNetwork.find((n) => n.network === 'varias')
    assert.equal(several.name, 'Varias redes')
    near(several.spend, rows[0].spend, 'varias redes')
    near(sum(o.byNetwork, 'spend'), o.totals.spend, 'sin duplicar')
    assert.equal(sum(o.byNetwork, 'crmLeads'), o.coverage.leadsMatched)
    // Con filtro, la campaña compartida entra entera: el CRM no permite repartir sus leads por red.
    near(overview({ periodo: 'last_30d', red: 'meta' }).campaigns.find((c) => c.name === rows[0].name).spend, rows[0].spend, 'filtrada')
  } finally {
    seedDatabase(process.env.BI_SQLITE_PATH)
  }
})

test('/api/sources: estado, antigüedad de más de 24 h, error y fuentes sin conectar', () => {
  const by = (list) => Object.fromEntries(list.map((s) => [s.id, s]))
  const now = Date.now()
  const fresh = by(listSources({ now }))
  assert.deepEqual(Object.keys(fresh), ['meta', 'google', 'tiktok', 'linkedin', 'x', 'instagram', 'crm', 'whatsapp'])
  assert.deepEqual(Object.keys(fresh.meta), ['id', 'name', 'kind', 'status', 'demo', 'dataThrough', 'error', 'usedIn'])
  assert.equal(fresh.meta.status, 'ok')
  assert.deepEqual([fresh.whatsapp.status, fresh.whatsapp.dataThrough, fresh.whatsapp.usedIn], ['not_connected', null, []])
  assert.equal(by(listSources({ now: now + 25 * 3600_000 })).crm.status, 'stale')
  recordSync({ source: 'meta', status: 'error', error: 'sin acceso' })
  const failed = by(listSources()).meta
  assert.deepEqual([failed.status, failed.error], ['error', 'sin acceso'])
  assert.ok(failed.dataThrough, 'conserva la última fecha buena')
})

test('permisos de las dos APIs: un viewer solo recibe lo suyo', async () => {
  // Contraseñas solo de esta base en memoria.
  const password = 'clave-de-prueba-123'
  await auth.createFirstAdmin({ email: 'a@example.com', name: 'A', password })
  const scopes = [{ network: 'tiktok', account: '*' }]
  const viewer = await auth.createUser({ email: 'v@example.com', name: 'V', role: 'viewer', password, scopes })
  const token = auth.createSession(viewer.id)
  for (const pathname of ['/api/overview', '/api/sources']) {
    assert.equal(auth.authorize({ method: 'GET', pathname, token }).status, undefined, pathname)
    assert.equal(auth.authorize({ method: 'GET', pathname }).status, 401, pathname)
    assert.equal(auth.authorize({ method: 'POST', pathname, token }).status, 403, pathname)
  }
  runWithAccess({ scopes }, () => {
    const o = overview({ periodo: 'last_90d' })
    assert.deepEqual(o.byNetwork.map((n) => n.network), ['tiktok'])
    assert.ok(o.campaigns.every((c) => c.network === 'tiktok'))
    assert.deepEqual(overview({ periodo: 'last_90d', red: 'meta' }).campaigns, [])
    assert.deepEqual(listSources({ access: { scopes } }).map((s) => s.id), ['tiktok', 'crm'])
  })
})

test('el Panel abre en su periodo aunque otra área haya elegido uno; el enlace explícito manda', () => {
  assert.equal(canonicalHash('#/panel', { periodo: 'last_7d' }), '#/panel?periodo=academic')
  assert.equal(canonicalHash('#/panel?periodo=last_30d', { periodo: 'last_7d' }), '#/panel?periodo=last_30d')
  assert.equal(canonicalHash('#/campanas', { periodo: 'last_7d' }), '#/campanas?periodo=last_7d')
})

test('Orgánico es un área oculta: Campañas con Instagram y las rutas antiguas redirigen a #/organico', () => {
  assert.equal(canonicalHash('#/campanas/organico?periodo=last_7d'), '#/organico?periodo=last_7d')
  assert.equal(canonicalHash('#/reportes/instagram?periodo=last_7d'), '#/organico?periodo=last_7d')
  assert.equal(canonicalHash('#/campanas/audiencia?red=instagram&periodo=last_7d'), '#/organico/audiencia?periodo=last_7d')
  assert.ok(!AREAS.some((a) => a.id === 'organico'))
})

test('el periodo por defecto de un área no se arrastra a las demás', () => {
  const tras = (...hashes) => hashes.reduce((kept, hash) => keptAfter(kept, canonicalHash(hash, kept)), {})
  // La app lee dos veces la misma URL al cargar: la segunda ya trae el periodo escrito.
  assert.equal(canonicalHash('#/campanas', tras('#/panel', '#/panel?periodo=academic')), '#/campanas?periodo=last_90d')
  assert.equal(canonicalHash('#/campanas', tras('#/panel?periodo=last_7d')), '#/campanas?periodo=last_7d')
  assert.equal(canonicalHash('#/campanas', tras('#/campanas?periodo=last_7d', '#/panel')), '#/campanas?periodo=last_7d')
  assert.equal(canonicalHash('#/campanas', tras('#/campanas?periodo=last_7d', '#/campanas?periodo=last_90d')), '#/campanas?periodo=last_90d')
})
