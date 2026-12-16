import test from 'node:test'
import assert from 'node:assert/strict'
import { getLabels, setStageLabels, resetStageLabels, PRODUCT_NAME, FUNNEL_STAGES } from '../src/lib/tenant.mjs'
import { capAlerts, buildFacts, unsourcedNumbers, MAX_DAILY_ALERTS as FACT_CAP } from '../src/lib/facts.mjs'

test.after(() => resetStageLabels())

test('cambiar la etiqueta de converted actualiza plurales sin tocar el id del embudo', () => {
  assert.equal(getLabels().final.plural, 'Conversiones')
  setStageLabels({ converted: 'Venta' })
  const labels = getLabels()
  assert.equal(labels.final.singular, 'venta')
  assert.equal(labels.final.plural, 'Ventas')
  assert.equal(labels.stages.enrolled, 'Ventas')
  assert.equal(FUNNEL_STAGES.find((s) => s.id === 'converted').id, 'converted')
  assert.match(PRODUCT_NAME, /pauta/i)
  resetStageLabels()
  assert.equal(getLabels().final.plural, 'Conversiones')
})

test('el tope diario de alertas es 5 y se priorizan las altas', () => {
  assert.equal(FACT_CAP, 5)
  const many = Array.from({ length: 8 }, (_, i) => ({ key: i, severity: i < 2 ? 'alta' : 'media', created_at: `2026-01-0${i + 1}` }))
  const capped = capAlerts(many)
  assert.equal(capped.length, 5)
  assert.equal(capped.filter((a) => a.severity === 'alta').length, 2)
})

test('el motor de hechos marca silencio y rechaza un número inventado', () => {
  const { facts, quiet } = buildFacts({
    totals: { costPerQualified: 18.4, crmLeads: 100, spend: 1000 },
    previous: { costPerQualified: 16, crmLeads: 90 },
    pace: { spend: 1000, budget: 2000, enrolled: 10, goal: 50, budgetToDate: 800, goalToDate: 20 },
    alerts: [{ key: 'a', message: 'CPL alto', severity: 'alta', network: 'meta' }],
    byNetwork: [{ network: 'meta' }, { network: 'google' }, { network: 'tiktok' }],
    sources: [],
  })
  assert.ok(facts.some((f) => f.type === 'pace' && f.query === 'q-ritmo-ciclo'))
  assert.deepEqual(quiet, ['google', 'tiktok'])
  assert.deepEqual(unsourcedNumbers('El CPL es US$ 18,40', facts), [])
  assert.ok(unsourcedNumbers('El CPL es US$ 9.999,00', facts).length > 0)
})
