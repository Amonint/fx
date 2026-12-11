import { strict as assert } from 'node:assert'
import test from 'node:test'
import { analysisLabel, answerContext, applyEvent, initialAgentState, promptWithPeriod, withoutPeriod } from '../src/lib/agentStream.mjs'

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

test('la pregunta lleva el periodo de la barra como fechas cerradas y respeta el límite del servidor', () => {
  const now = new Date('2026-12-10T12:00:00-05:00')
  assert.match(promptWithPeriod('¿CPL?', { periodo: 'last_7d' }, now), /^¿CPL\?\n.*since=2026-12-03, until=2026-12-09/s)
  assert.match(promptWithPeriod('¿CPL?', { periodo: 'this_month' }, now), /since=2026-12-01, until=2026-12-09/)
  assert.equal(promptWithPeriod('¿CPL?', { periodo: 'nada' }, now), '¿CPL?')
  assert.equal(promptWithPeriod('a'.repeat(1990), {}, now).length, 1990)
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

test('el historial muestra la pregunta sin el periodo añadido', () => {
  const sent = promptWithPeriod('¿CPL?', {}, new Date('2026-12-10T12:00:00-05:00'))
  assert.equal(withoutPeriod(sent), '¿CPL?')
  assert.equal(withoutPeriod('¿CPL?\n(Periodo de la bar'), '¿CPL?')
  assert.equal(withoutPeriod('Dos líneas\n(con paréntesis)'), 'Dos líneas\n(con paréntesis)')
})
