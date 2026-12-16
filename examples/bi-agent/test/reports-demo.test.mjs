import test from 'node:test'
import assert from 'node:assert/strict'

test('plantillas y envíos seed en SQLite de la app', async () => {
  process.env.BI_APP_DB = ':memory:'
  const { listTemplates, listSchedules, REPORT_TZ } = await import('../src/lib/reports.mjs')
  const templates = listTemplates()
  const schedules = listSchedules()
  assert.ok(templates.length >= 5)
  assert.ok(templates.some((t) => /CPL semanal/i.test(t.name)))
  assert.ok(templates.some((t) => t.network === 'instagram'))
  assert.ok(templates.some((t) => t.network === 'whatsapp'))
  assert.ok(schedules.length >= 5)
  assert.equal(REPORT_TZ, 'America/Guayaquil')
  assert.ok(schedules.some((s) => s.lastRunStatus === 'Enviado'))
  assert.ok(schedules.some((s) => s.lastRunStatus === 'Fallido'))
  assert.ok(schedules.some((s) => s.lastRunStatus === 'Pausado' || !s.active))
  assert.ok(schedules.every((s) => s.recipients.some((e) => e.includes('@oderbiz.com'))))
})
