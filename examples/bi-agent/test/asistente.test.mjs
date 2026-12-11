import { strict as assert } from 'node:assert'
import test from 'node:test'
import { analysisLabel, answerContext, applyEvent, initialAgentState } from '../src/lib/agentStream.mjs'

const apply = (...events) => events.reduce(applyEvent, initialAgentState())

test('un stream con error nunca se rotula como análisis completado', () => {
  const noKey = apply({ type: 'error', message: 'Configura la clave del modelo.' }, { type: 'done' })
  assert.equal(analysisLabel(noKey), 'No se pudo completar el análisis')
  const midway = apply({ type: 'step_start', id: '1', name: 'run_bi_query' }, { type: 'step_end', id: '1' }, { type: 'error', message: 'corte' }, { type: 'done' })
  assert.equal(analysisLabel(midway), 'No se pudo completar el análisis')
})

test('etiquetas del análisis: trabajando, plan pendiente, con errores y completado', () => {
  assert.equal(analysisLabel(initialAgentState()), 'Analizando')
  assert.equal(analysisLabel(apply({ type: 'awaiting_approval' })), 'Plan listo')
  assert.equal(analysisLabel(apply({ type: 'step_start', id: '1', name: 'x' }, { type: 'step_end', id: '1', isError: true }, { type: 'done' })), 'Análisis con errores')
  assert.equal(analysisLabel(apply({ type: 'done' })), 'Análisis completado')
})

test('la respuesta declara el periodo consultado y las fuentes usadas', () => {
  const sources = [{ id: 'meta', name: 'Meta Ads', dataThrough: 'A' }, { id: 'tiktok', name: 'TikTok Ads', dataThrough: 'B' }, { id: 'crm', name: 'CRM', dataThrough: 'C' }, { id: 'whatsapp', name: 'WhatsApp', status: 'not_connected' }]
  const period = { since: '2026-12-03', until: '2026-12-09' }
  const context = answerContext([{ sources: ['meta_ad_insights', 'crm_leads'], period }, { sources: ['crm_leads'], period }], sources)
  assert.deepEqual(context.periods, [period])
  assert.deepEqual(context.sources.map((s) => s.name), ['Meta Ads', 'CRM'])
  assert.deepEqual(answerContext([{ sources: ['pauta_diaria'] }], sources).sources.map((s) => s.id), ['meta', 'tiktok'])
  // Los alias de un WITH no son fuentes.
  assert.deepEqual(answerContext([{ sources: ['por_mes', 'campaigns'] }], sources), { periods: [], sources: [sources[0]] })
})
