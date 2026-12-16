import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const { AREAS, NETWORK_NAMES, canonicalHash } = await import('../src/lib/model.mjs')
const NETWORKS = ['meta', 'google', 'instagram', 'tiktok', 'linkedin', 'x']

test('redes consistentes entre model y frontend-mapping; la red es un filtro de Campañas', () => {
  const mapping = read('docs/api-contracts/frontend-mapping.md')
  assert.deepEqual(Object.keys(NETWORK_NAMES), NETWORKS)
  for (const n of NETWORKS) {
    // Instagram es orgánico: vive en #/organico y no es un filtro de la pauta.
    const target = n === 'instagram' ? '#/organico' : `#/campanas?red=${n}`
    assert.equal(canonicalHash(`#/reportes/${n}`), n === 'instagram' ? '#/organico' : `${target}&periodo=last_90d`)
    assert.ok(mapping.includes(target), `frontend-mapping sin ${n}`)
  }
})

test('cada red con contrato tiene doc, mock y test', () => {
  const files = { google: ['docs/api-contracts/google.md', 'src/lib/mock/ad-sources.mjs'], meta: ['docs/api-contracts/meta.md', 'src/lib/mock/meta-ads.mjs'], instagram: ['docs/api-contracts/instagram.md', 'src/lib/mock/instagram.mjs', 'test/mock-instagram.test.mjs'], tiktok: ['docs/api-contracts/tiktok.md', 'src/lib/mock/tiktok-ads.mjs', 'test/mock-tiktok.test.mjs'], linkedin: ['docs/api-contracts/linkedin.md', 'src/lib/mock/linkedin-ads.mjs', 'test/mock-linkedin.test.mjs'], x: ['docs/api-contracts/x.md', 'src/lib/mock/x-ads.mjs', 'test/mock-x.test.mjs'] }
  for (const list of Object.values(files)) for (const f of list) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), f)
})

test('ningún mock hereda jerarquía o campos de otra red', () => {
  const src = (f) => read(`src/lib/mock/${f}`).replace(/\/\/.*$/gm, '')
  for (const f of ['tiktok-ads.mjs', 'linkedin-ads.mjs', 'x-ads.mjs', 'instagram.mjs']) {
    assert.ok(!/adset_id|\bact_\d|actions_lead|publisher_platform/.test(src(f)), `${f} usa campos de Meta`)
  }
})

test('siete áreas; Historial no existe; plantillas viven bajo Informes', async () => {
  const { INFORMES_SECTIONS, canonicalHash: canon } = await import('../src/lib/model.mjs')
  assert.deepEqual(AREAS.map((area) => area.id), ['inicio', 'tablero', 'campanas', 'informes', 'asistente', 'datos', 'configuracion'])
  assert.doesNotMatch(read('src/lib/model.mjs'), /historial/)
  assert.ok(existsSync(new URL('../src/components/TemplatesView.tsx', import.meta.url)))
  assert.ok(!existsSync(new URL('../src/components/HistoryView.tsx', import.meta.url)))
  assert.deepEqual(INFORMES_SECTIONS.map((s) => s.id), ['biblioteca', 'plantillas', 'programados'])
  assert.equal(canon('#/plantillas'), '#/informes/plantillas')
  assert.equal(canon('#/informes/plantillas/tpl-cpl'), '#/informes/plantillas/tpl-cpl')
})
