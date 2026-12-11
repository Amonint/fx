import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const NETWORKS = ['meta', 'instagram', 'whatsapp', 'tiktok', 'linkedin', 'x']

test('redes consistentes entre useHashRoute, Sidebar y frontend-mapping', () => {
  const route = read('src/lib/useHashRoute.ts')
  const sidebar = read('src/components/Sidebar.tsx')
  const mapping = read('docs/api-contracts/frontend-mapping.md')
  const listed = route.match(/const networks: Network\[\] = \[(.*?)\]/)[1].match(/'(\w+)'/g).map((s) => s.slice(1, -1))
  assert.deepEqual(listed, NETWORKS)
  for (const n of NETWORKS) {
    assert.ok(sidebar.includes(`#/reportes/${n}`), `Sidebar sin ${n}`)
    assert.ok(mapping.includes(`#/reportes/${n}`), `frontend-mapping sin ${n}`)
  }
})

test('cada red con contrato tiene doc, mock y test', () => {
  const files = { meta: ['docs/api-contracts/meta.md', 'src/lib/mock/meta-ads.mjs'], instagram: ['docs/api-contracts/instagram.md', 'src/lib/mock/instagram.mjs', 'test/mock-instagram.test.mjs'], tiktok: ['docs/api-contracts/tiktok.md', 'src/lib/mock/tiktok-ads.mjs', 'test/mock-tiktok.test.mjs'], linkedin: ['docs/api-contracts/linkedin.md', 'src/lib/mock/linkedin-ads.mjs', 'test/mock-linkedin.test.mjs'], x: ['docs/api-contracts/x.md', 'src/lib/mock/x-ads.mjs', 'test/mock-x.test.mjs'] }
  for (const list of Object.values(files)) for (const f of list) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), f)
})

test('ningún mock hereda jerarquía o campos de otra red', () => {
  const src = (f) => read(`src/lib/mock/${f}`).replace(/\/\/.*$/gm, '')
  for (const f of ['tiktok-ads.mjs', 'linkedin-ads.mjs', 'x-ads.mjs', 'instagram.mjs']) {
    assert.ok(!/adset_id|\bact_\d|actions_lead|publisher_platform/.test(src(f)), `${f} usa campos de Meta`)
  }
})

test('ruta comparativa existe en useHashRoute, Sidebar y frontend-mapping', () => {
  assert.ok(read('src/lib/useHashRoute.ts').includes("'comparativa'"))
  assert.ok(read('src/components/Sidebar.tsx').includes('#/comparativa'))
  assert.ok(read('docs/api-contracts/frontend-mapping.md').includes('#/comparativa'))
})

test('Inicio reemplaza cuentas; Historial y Plantillas ya no existen', () => {
  const hash = readFileSync('src/lib/useHashRoute.ts', 'utf8')
  const side = readFileSync('src/components/Sidebar.tsx', 'utf8')
  assert.match(hash, /name: 'inicio'/)
  assert.doesNotMatch(hash + side, /historial|plantillas/)
  for (const f of ['HistoryView', 'TemplatesView']) assert.ok(!existsSync(`src/components/${f}.tsx`))
})
