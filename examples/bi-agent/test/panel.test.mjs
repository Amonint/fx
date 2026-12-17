// Fila A de la ola 1: Panel y Admisiones.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'bi-panel-'))
process.env.BI_APP_DB = ':memory:'
process.env.BI_SQLITE_PATH = join(dir, 'bi.sqlite')
const { seedDatabase } = await import('../src/lib/database.mjs')
const { overview } = await import('../src/lib/crmSummary.mjs')
const { buildDailyReport, panelActions, composeBriefing, writeBriefing, briefingParagraphs } = await import('../src/lib/dailyReport.mjs')
const { buildFacts } = await import('../src/lib/facts.mjs')
seedDatabase(process.env.BI_SQLITE_PATH)
test.after(() => rmSync(dir, { recursive: true, force: true }))

const campaign = (name, match, spend, qualified, network = 'meta') => ({
  name, match, spend, qualified, network, networks: [network], costPerQualified: match === 'ambos' && qualified ? spend / qualified : null,
})
const budget = (actions) => actions.filter((a) => a.text.includes('presupuesto'))

test('ninguna acción de presupuesto sin cruce, aunque sea la más barata o la única', () => {
  const unmatched = [campaign('SIN CRUCE', 'solo_pauta', 10, null), campaign('SOLO CRM', 'solo_crm', null, 900)]
  assert.deepEqual(budget(panelActions({ campaigns: unmatched })), [])
  const mixed = [...unmatched, campaign('CARA', 'ambos', 9000, 40), campaign('BUENA', 'ambos', 100, 50)]
  const [only, ...rest] = budget(panelActions({ campaigns: mixed }))
  assert.equal(rest.length, 0)
  assert.match(only.text, /«BUENA»/)
})

test('sin muestra suficiente, sin con quién comparar o con la sincronización caída, no se pide presupuesto', () => {
  const pair = [campaign('CARA', 'ambos', 9000, 40), campaign('BUENA', 'ambos', 100, 50, 'tiktok')]
  assert.deepEqual(budget(panelActions({ campaigns: [pair[1]] })), [])
  assert.deepEqual(budget(panelActions({ campaigns: [pair[0], campaign('POCAS', 'ambos', 10, 2)] })), [])
  const actions = panelActions({ campaigns: pair, alerts: [{ kind: 'sync', network: 'tiktok' }] })
  assert.deepEqual(budget(actions), [])
  assert.match(actions[0].text, /sincronización de TikTok/)
})

test('máximo cinco acciones; las campañas que no buscan leads no se señalan', () => {
  const campaigns = [campaign('ALCANCE', 'solo_pauta', 9000, null), campaign('CARA', 'ambos', 900, 40), campaign('BUENA', 'ambos', 100, 50)]
  const actions = panelActions({ campaigns, nonLead: new Set(['ALCANCE']), alerts: [{ kind: 'sin_leads' }, { kind: 'sync', network: 'x' }], goals: [{ status: 'atrasado', label: 'leads · Meta Ads' }] })
  assert.ok(actions.length >= 3 && actions.length <= 5)
  assert.ok(!actions.some((a) => a.text.includes('ALCANCE')))
})

test('las acciones del periodo solo piden presupuesto para campañas que cruzan en ese periodo', () => {
  for (const periodo of ['last_7d', 'last_30d', 'last_90d']) {
    const { recommendations } = buildDailyReport({ periodo })
    assert.ok(recommendations.length <= 5)
    const matched = new Set(overview({ periodo }).campaigns.filter((c) => c.match === 'ambos').map((c) => c.name))
    for (const r of budget(recommendations)) assert.ok(matched.has(r.text.match(/«(.+?)»/)[1]), `${periodo}: ${r.text}`)
  }
  assert.throws(() => buildDailyReport({ periodo: 'ayer' }), /Periodo/)
})

// Los componentes son TSX y no hay librería para montarlos: se vigila el texto fuente.
test('Panel y Admisiones leen el periodo; zona, programa y centro ya no se rotulan como reparto al azar', () => {
  const source = (name) => readFileSync(new URL(`../src/components/${name}.tsx`, import.meta.url), 'utf8')
  assert.doesNotMatch(source('PanelView') + source('EmbudoView'), /PeriodPending/)
  assert.doesNotMatch(source('EmbudoView'), /Reparto de demostración|al azar/)
})

const FORBIDDEN_COPY = /datos sintéticos|datos de demostración|en ritmo|por encima del plan a la fecha|matrícul|universidad|postulante|admitid|cobertura del cruce|Admisiones|programa académico/i

test('Inicio y Tablero no queman vocabulario de un rubro ni copy prohibido', () => {
  const source = (name) => readFileSync(new URL(`../src/components/${name}.tsx`, import.meta.url), 'utf8')
  const ui = source('PanelView') + source('HomeView')
  const reportSrc = readFileSync(new URL('../src/lib/dailyReport.mjs', import.meta.url), 'utf8')
  // El Tablero usa vocabulario de admisiones universitarias a pedido; Inicio lo sigue sin ese vocabulario.
  assert.doesNotMatch(ui, /datos sintéticos|datos de demostración|en ritmo|por encima del plan a la fecha|cobertura del cruce/i)
  assert.doesNotMatch(source('HomeView'), FORBIDDEN_COPY)
  assert.doesNotMatch(reportSrc, /matrícul/i)
  assert.doesNotMatch(ui, /¿Por qué|¿Vamos a ritmo|¿Qué campaña|¿Dónde rinde/)
  assert.match(source('HomeView'), /Buenos días, este es tu cierre de pauta/)
  assert.match(source('HomeView'), /Lo que hizo el agente hoy/)
  assert.match(source('HomeView'), /Acciones recomendadas/)
  assert.match(source('HomeView'), /Alertas/)
  assert.match(source('HomeView'), /Redes sociales/)
  assert.doesNotMatch(source('HomeView'), /Sin movimiento material/)
  assert.doesNotMatch(source('HomeView'), />Hechos</)
  assert.doesNotMatch(source('HomeView'), /Actualizado hace minutos|actualizado hace minutos|Generado por el agente/)
  assert.match(source('HomeView'), /href=\{SOURCE_HREF\}[^>]*>Fuente: hechos del periodo<\/a>/)
  assert.match(source('HomeView'), /const SOURCE_HREF = '#\/datos\/fuentes'/)
  assert.match(source('HomeView'), /SaffraMoneyRiver/)
  assert.match(source('HomeView'), /Seguimientos/)
  assert.doesNotMatch(source('HomeView'), /animation|StreamingText/)
  assert.doesNotMatch(source('HomeView'), /\/api\/briefing/)
  assert.doesNotMatch(source('HomeView'), /SectionNav/)
  assert.match(source('PanelView'), /Admisiones: \{nf\(enrolled\)\} matrículas de 550 · inversión/)
  assert.match(source('PanelView'), /\['metas', 'Metas'\]/)
  assert.doesNotMatch(source('PanelView'), /<details|<summary[^>]*>Editar metas/)
  assert.match(source('HomeView') + source('PanelView'), /ops-console/)
  assert.match(source('HomeView') + source('PanelView'), /rounded-\[4px\]/)
  assert.doesNotMatch(source('HomeView') + source('PanelView'), /orb|glow|shadow-lg|DemoBadge/)
})

const restoreKey = (prev) => {
  if (prev === undefined) delete process.env.GEMINI_API_KEY
  else process.env.GEMINI_API_KEY = prev
}

test('el briefing del día cerrado sale de SQL y no se presenta como respaldo', async () => {
  const prev = process.env.GEMINI_API_KEY
  delete process.env.GEMINI_API_KEY
  try {
    const report = buildDailyReport()
    const packed = buildFacts({ closed: report.closed, labels: { final: { plural: 'Conversiones' }, stages: { leads: 'Contactos', qualified: 'Calificados' } } })
    assert.ok(report.summary.length >= 3 && report.summary.length <= 5)
    assert.match(report.summary[0], /^Ayer se invirtieron US\$ /)
    assert.ok(report.summary.some((line) => /CRM registró/.test(line) && /frente al día anterior/.test(line)))
    assert.ok(report.summary.some((line) => /alertas/.test(line)))
    assert.equal(await writeBriefing({ summary: report.summary, facts: packed.facts }), composeBriefing(report.summary))
    assert.doesNotMatch(report.briefing, /fallback|respaldo|sintétic|demostración|en ritmo|por encima del plan a la fecha/i)
    assert.equal(briefingParagraphs(report.briefing).length, report.summary.length)
    assert.ok(packed.facts.some((f) => f.query === 'q-dia-cerrado' && f.numbers.spend != null))
  } finally {
    restoreKey(prev)
  }
})

test('con clave, un número inventado del modelo no entra al briefing', async () => {
  const prev = process.env.GEMINI_API_KEY
  process.env.GEMINI_API_KEY = 'test-key'
  const orig = globalThis.fetch
  const report = buildDailyReport()
  const facts = [{ title: 'Día cerrado', query: 'q-dia-cerrado', numbers: { spend: 10, leads: 2, enrolled: 1, alerts: 0 } }]
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: 'Ayer se invirtieron US$ 9.999,00. Hubo 2 contactos. Hubo 1 conversión. No hay alertas activas.' } }] }), { headers: { 'content-type': 'application/json' } })
  try {
    assert.equal(await writeBriefing({ summary: report.summary, facts }), composeBriefing(report.summary))
  } finally {
    globalThis.fetch = orig
    restoreKey(prev)
  }
})

test('con clave, el briefing del modelo se usa si las cifras salen de los hechos', async () => {
  const prev = process.env.GEMINI_API_KEY
  process.env.GEMINI_API_KEY = 'test-key'
  const orig = globalThis.fetch
  const facts = [{ title: 'Día cerrado', query: 'q-dia-cerrado', numbers: { spend: 100, leads: 8, enrolled: 2, alerts: 1, alertsHigh: 0 } }]
  const text = 'La inversión del día cerrado fue US$ 100. Llegaron 8 contactos. Hubo 2 conversiones. Hay 1 alerta activa.'
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { headers: { 'content-type': 'application/json' } })
  try {
    assert.equal(await writeBriefing({ summary: ['Ayer se invirtieron US$ 100.'], facts }), text)
  } finally {
    globalThis.fetch = orig
    restoreKey(prev)
  }
})

test('Panel del directivo: ritmo del periodo con meta y presupuesto, y por nivel; Admisiones ya no es un área', async () => {
  const { canonicalHash, AREAS } = await import('../src/lib/model.mjs')
  const o = overview({ periodo: 'academic' })
  assert.ok(o.pace && o.pace.goal > 0 && o.pace.budget > 0)
  const last = o.pace.weeks.at(-1)
  assert.equal(last.enrolled, o.pace.enrolled)
  assert.ok(o.pace.weeks.every((w, i, a) => !i || (w.spend >= a[i - 1].spend && w.enrolled >= a[i - 1].enrolled)), 'acumulados no decrecen')
  assert.ok(o.goals.length > 0 && o.goals.every((g) => g.objetivo > 0 && g.label))
  const nivel = o.goals.filter((g) => g.dimension === 'nivel')
  assert.ok(Math.abs(nivel.reduce((t, g) => t + g.objetivo, 0) - o.pace.goal) < 1, 'las metas por nivel suman la meta del periodo')
  assert.equal(o.labels.final.plural.length > 0, true)
  assert.ok(!AREAS.some((a) => a.id === 'admisiones'))
  assert.match(canonicalHash('#/admisiones'), /^#\/campanas\/embudo/)
})
