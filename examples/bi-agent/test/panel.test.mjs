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
const { buildDailyReport, panelActions } = await import('../src/lib/dailyReport.mjs')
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

test('máximo tres acciones; las campañas que no buscan leads no se señalan', () => {
  const campaigns = [campaign('ALCANCE', 'solo_pauta', 9000, null), campaign('CARA', 'ambos', 900, 40), campaign('BUENA', 'ambos', 100, 50)]
  const actions = panelActions({ campaigns, nonLead: new Set(['ALCANCE']), alerts: [{ kind: 'sin_leads' }, { kind: 'sync', network: 'x' }], goals: [{ status: 'atrasado', label: 'leads · Meta Ads' }] })
  assert.equal(actions.length, 3)
  assert.ok(!actions.some((a) => a.text.includes('ALCANCE')))
})

test('las acciones del periodo solo piden presupuesto para campañas que cruzan en ese periodo', () => {
  for (const periodo of ['last_7d', 'last_30d', 'last_90d']) {
    const { recommendations } = buildDailyReport({ periodo })
    assert.ok(recommendations.length <= 3)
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
