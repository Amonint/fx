// Fase 0 del rediseño: dejar de mostrar lo que engaña (cohortes inmaduras, «Sin atribución» como campaña, motivos fijos).
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'bi-fase0-'))
process.env.BI_APP_DB = ':memory:'
process.env.BI_SQLITE_PATH = join(dir, 'bi.sqlite')
const { seedDatabase } = await import('../src/lib/database.mjs')
const { overview } = await import('../src/lib/crmSummary.mjs')
const { addDays, ecuadorToday } = await import('../src/lib/period.mjs')
seedDatabase(process.env.BI_SQLITE_PATH)
test.after(() => rmSync(dir, { recursive: true, force: true }))

test('«Sin atribución» no es una campaña: sale de la lista y queda aparte', () => {
  const data = overview({ periodo: 'last_90d' })
  assert.ok(!data.campaigns.some((c) => c.name === 'Sin atribución'))
  assert.ok(data.unattributed && data.unattributed.crmLeads > 0)
})

test('el periodo por defecto es más corto que la madurez: sus matrículas son provisionales y no hay costo maduro', () => {
  const data = overview({})
  assert.equal(data.maturity.days, 45)
  assert.equal(data.maturity.provisional, true)
  assert.equal(data.maturity.range, null)
  assert.equal(data.maturity.totals, null)
})

test('un periodo viejo cuenta solo cohortes maduras y su costo no mezcla las recientes', () => {
  const today = ecuadorToday()
  const since = addDays(today, -120), until = addDays(today, -60)
  const old = overview({ periodo: 'custom', since, until })
  assert.equal(old.maturity.provisional, false)
  assert.deepEqual(old.maturity.range, { since, until })
  const wide = overview({ periodo: 'custom', since, until: addDays(today, -1) })
  assert.equal(wide.maturity.provisional, true)
  assert.equal(wide.maturity.range.until, wide.maturity.cutoff)
  // El costo maduro es el del tramo maduro, no el del periodo entero.
  assert.equal(wide.maturity.totals.spend, overview({ periodo: 'custom', since, until: wide.maturity.cutoff }).totals.spend)
})

test('los motivos de «sin pareja» salen de los datos y no son un texto fijo', () => {
  const data = overview({ periodo: 'last_90d' })
  const solo = data.campaigns.filter((c) => c.match === 'solo_pauta' || c.match === 'solo_crm')
  assert.ok(solo.length > 0)
  assert.ok(solo.every((c) => c.reason))
  assert.match(data.campaigns.find((c) => c.name === 'MKT MAD 2026-1 MARCA').reason, /alcance|video|marca/i)
  assert.ok(new Set(solo.map((c) => c.reason)).size > 1)
})
