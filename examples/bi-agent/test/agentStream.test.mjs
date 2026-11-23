import { strict as assert } from 'node:assert'
import test from 'node:test'
import { applyEvent, initialAgentState, isFinished, parseStreamLine, stepLabel } from '../src/lib/agentStream.mjs'

test('parseStreamLine ignora líneas vacías o con JSON inválido', () => {
  assert.equal(parseStreamLine(''), null)
  assert.equal(parseStreamLine('   '), null)
  assert.equal(parseStreamLine('{bad'), null)
  assert.deepEqual(parseStreamLine('{"type":"done"}'), { type: 'done' })
})

test('step_start agrega un paso running y step_end lo cierra', () => {
  let state = applyEvent(initialAgentState(), { type: 'step_start', id: '1', name: 'run_bi_query' })
  assert.deepEqual(state.steps, [{ id: '1', name: 'run_bi_query', status: 'running' }])
  assert.equal(applyEvent(state, { type: 'step_end', id: '1' }).steps[0].status, 'done')
  assert.equal(applyEvent(state, { type: 'step_end', id: '1', isError: true }).steps[0].status, 'error')
})

test('text_delta acumula y separa plan y conclusión', () => {
  let state = applyEvent(initialAgentState(), { type: 'text_delta', delta: '---PLAN--- Usar bar' })
  state = applyEvent(state, { type: 'text_delta', delta: ' ---RESULT--- Listo' })
  assert.equal(state.plan, 'Usar bar')
  assert.equal(state.conclusion, 'Listo')
})

test('report, awaiting_approval, done y error actualizan el estado', () => {
  let state = applyEvent(initialAgentState(), { type: 'report', report: { title: 'x' } })
  assert.deepEqual(state.report, { title: 'x' })
  state = applyEvent(state, { type: 'awaiting_approval' })
  assert.equal(state.awaitingApproval, true)
  state = applyEvent(state, { type: 'done' })
  assert.equal(state.awaitingApproval, false)
  assert.equal(state.done, true)
  assert.equal(applyEvent(initialAgentState(), { type: 'error', message: 'fallo' }).error, 'fallo')
})

test('stepLabel traduce herramientas conocidas', () => {
  assert.equal(stepLabel('search_bi_catalog'), 'Consultando catálogo BI')
  assert.equal(stepLabel('run_bi_query'), 'Ejecutando consulta')
  assert.equal(stepLabel('otra'), 'otra')
})

test('isFinished: done o awaiting_approval terminan el stream; sin ninguno es corte', () => {
  assert.equal(isFinished(initialAgentState()), false)
  assert.equal(isFinished(applyEvent(initialAgentState(), { type: 'awaiting_approval' })), true)
  assert.equal(isFinished(applyEvent(initialAgentState(), { type: 'done' })), true)
})

test('conclusión se divide en resumen corto e insight completo con ---INSIGHT---', () => {
  let state = applyEvent(initialAgentState(), { type: 'text_delta', delta: '---PLAN--- p ---RESULT--- Ecuador tiene el CPL más bajo.' })
  assert.equal(state.summary, 'Ecuador tiene el CPL más bajo.')
  assert.equal(state.insight, '')
  state = applyEvent(state, { type: 'text_delta', delta: '\n---INSIGHT---\n### Cifras\n* **EC:** 16.87' })
  assert.equal(state.summary, 'Ecuador tiene el CPL más bajo.')
  assert.equal(state.insight, '### Cifras\n* **EC:** 16.87')
})

test('varios eventos report acumulan gráficas y report apunta a la última', () => {
  let state = applyEvent(initialAgentState(), { type: 'report', report: { title: 'a' } })
  state = applyEvent(state, { type: 'report', report: { title: 'b' } })
  assert.deepEqual(state.reports.map((r) => r.title), ['a', 'b'])
  assert.equal(state.report.title, 'b')
})
