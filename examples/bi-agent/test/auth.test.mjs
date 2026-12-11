import test from 'node:test'
import assert from 'node:assert/strict'

process.env.BI_APP_DB = ':memory:'
process.env.BI_AUTH = '1'
const { openDatabase, queryDatabase } = await import('../src/lib/database.mjs')
const { runWithAccess } = await import('../src/lib/access.mjs')
const { runExport } = await import('../src/lib/exportRunner.mjs')
const { createBiTools } = await import('../src/lib/tools.mjs')
const { crmSummary } = await import('../src/lib/crmSummary.mjs')
const auth = await import('../src/lib/auth.mjs')

const count = (access, table) => {
  const db = openDatabase(access)
  try { return db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n } finally { db.close() }
}
const tiktok = { scopes: [{ network: 'tiktok', account: '*' }] }
const meta = { scopes: [{ network: 'meta', account: 'act_1234567890' }] }
// Contraseñas solo de esta base en memoria.
const password = 'clave-de-prueba-123'

test('alta inicial, sesión y reglas por rol', async () => {
  assert.equal(auth.hasUsers(), false)
  assert.equal(auth.authorize({ method: 'GET', pathname: '/api/export' }).status, 401)
  const admin = await auth.createFirstAdmin({ email: 'Admin@Example.com', name: 'Admin', password })
  assert.equal(admin.email, 'admin@example.com')
  await assert.rejects(auth.createFirstAdmin({ email: 'otro@example.com', name: 'Otro', password }), /ya existe/)
  await assert.rejects(auth.createUser({ email: 'c@example.com', name: 'C', role: 'viewer', password: 'corta' }), /8 y 200/)
  await assert.rejects(auth.login('admin@example.com', 'mala-clave'), /incorrectos/)

  const viewer = await auth.createUser({ email: 'v@example.com', name: 'V', role: 'viewer', password, scopes: tiktok.scopes })
  const token = auth.createSession((await auth.login('v@example.com', password)).id)
  const can = (method, pathname, t = token) => auth.authorize({ method, pathname, token: t })
  assert.deepEqual(can('GET', '/api/export').access, tiktok)
  assert.deepEqual(can('POST', '/api/report').access, tiktok)
  for (const [method, pathname] of [['GET', '/api/users'], ['PUT', '/api/agent-config'], ['POST', '/api/feeds'], ['DELETE', '/api/feeds/abc'], ['GET', '/api/feeds/abc/preview'], ['POST', '/api/integrations/powerbi'], ['GET', '/api/ruta-nueva'], ['GET', '/api/instagram-dashboard']]) {
    assert.equal(can(method, pathname).status, 403, `${method} ${pathname}`)
  }
  assert.equal(can('GET', '/api/feeds/abc', undefined).access, null, 'el feed se protege con su token')
  assert.equal(can('GET', '/api/users', auth.createSession(admin.id)).access, null)

  await assert.rejects(auth.updateUser(admin.id, { role: 'viewer' }), /al menos un administrador/)
  assert.throws(() => auth.deleteUser(admin.id), /al menos un administrador/)
  await auth.updateUser(viewer.id, { password: `${password}-nueva` })
  assert.equal(can('GET', '/api/export').status, 401, 'cambiar la contraseña cierra las sesiones')
})

test('usuarios de ejemplo: sin contraseña, no cuentan como alta y no vuelven al borrarlos', async () => {
  const demo = auth.listUsers().filter((u) => u.demo)
  assert.equal(demo.length, 4)
  assert.equal(auth.listUsers().filter((u) => u.demo).length, 4, 'sembrar es idempotente')
  await assert.rejects(auth.login(demo[0].email, ''), /incorrectos/)
  for (const user of demo) auth.deleteUser(user.id)
  assert.equal(auth.listUsers().filter((u) => u.demo).length, 0)
})

test('bloquea tras cinco contraseñas erradas', async () => {
  for (let i = 0; i < 5; i++) await assert.rejects(auth.login('nadie@example.com', 'x'), /incorrectos/)
  await assert.rejects(auth.login('nadie@example.com', 'x'), /Demasiados/)
})

test('recorte por red y cuenta en todas las tablas', () => {
  assert.equal(count(tiktok, 'meta_ad_insights'), 0)
  assert.equal(count(tiktok, 'meta_audience_breakdown'), 0)
  assert.equal(count(tiktok, 'ads_insights'), 0)
  assert.equal(count(tiktok, 'instagram_media_insights'), 0)
  assert.equal(count(tiktok, 'linkedin_ads_daily'), 0)
  assert.ok(count(tiktok, 'tiktok_ads_daily') > 0)
  assert.ok(count(meta, 'meta_geo_breakdown') > 0)
  assert.ok(count(meta, 'ads_insights') > 0)
  assert.equal(count({ scopes: [{ network: 'meta', account: 'act_999' }] }, 'pauta_diaria'), 0)
  assert.equal(count({ scopes: [] }, 'crm_leads'), 0)
  assert.ok(count(null, 'crm_leads') > count(tiktok, 'crm_leads'))
})

test('el recorte llega al agente, a la exportación y al CRM', async () => {
  const [, query] = createBiTools(null, { access: tiktok })
  const run = async (sql) => JSON.parse(await query.execute({ sql, title: 't', chart: 'table' })).report.rows
  assert.deepEqual((await run('SELECT DISTINCT network FROM pauta_diaria')), [{ network: 'tiktok' }])
  assert.deepEqual((await queryDatabase('SELECT COUNT(*) AS n FROM pauta_diaria, meta_ad_insights', undefined, { access: tiktok })).rows, [{ n: 0 }], 'ni con un join por comas')
  assert.deepEqual((await run('SELECT DISTINCT networks FROM pauta_crm WHERE spend IS NOT NULL')), [{ networks: 'tiktok' }], 'el cruce usa las mismas vistas recortadas')
  assert.deepEqual((await run("SELECT COUNT(*) AS n FROM crm_leads WHERE campaign_name LIKE '%POSGRADOS'")), [{ n: 0 }])
  await assert.rejects(async () => queryDatabase('SELECT * FROM main . pauta_diaria', undefined, { access: tiktok }), /Schema-qualified/)
  await assert.rejects(async () => queryDatabase('SELECT * FROM "main".pauta_diaria', undefined, { access: tiktok }), /Schema-qualified/)

  runWithAccess(tiktok, () => {
    assert.equal(runExport({ network: 'meta', fields: ['spend'], datePreset: 'maximum' }).rows.length, 0)
    const crm = crmSummary()
    assert.ok(crm.stages.leads > 0)
    assert.ok(crm.cross.every((row) => row.networks === 'tiktok'), 'sin campañas de otras redes ni solo del CRM')
  })
  const all = crmSummary()
  assert.ok(all.unmatched.soloPauta.campaigns > 0 && all.unmatched.soloCrm.campaigns > 0)
  assert.equal(all.rankings.zona.reduce((s, r) => s + r.leads, 0), all.stages.leads)
})

test('con solo usuarios de ejemplo sigue haciendo falta el alta inicial', async () => {
  const { appStore } = await import('../src/lib/appStore.mjs')
  appStore().exec("DELETE FROM users; DELETE FROM settings WHERE key = 'demo_users_seeded'")
  assert.ok(auth.listUsers().length > 0)
  assert.equal(auth.hasUsers(), false)
  assert.equal((await auth.createFirstAdmin({ email: 'a@example.com', name: 'A', password })).demo, false)
})

test('sin BI_AUTH=1 no hay login: acceso completo', () => {
  delete process.env.BI_AUTH
  assert.deepEqual(auth.authorize({ method: 'GET', pathname: '/api/users' }), { user: null, access: null })
  process.env.BI_AUTH = '1'
  assert.equal(auth.authorize({ method: 'GET', pathname: '/api/users' }).status, 401)
})
