// Fila C: centro Datos. Exportación por red (lo que usan Exportar y «Nuevo envío»).
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'bi-datos-'))
process.env.BI_APP_DB = ':memory:'
process.env.BI_SQLITE_PATH = join(dir, 'bi.sqlite')

const { seedDatabase } = await import('../src/lib/database.mjs')
const { GET } = await import('../src/pages/api/export.ts')
const { runExport } = await import('../src/lib/exportRunner.mjs')

seedDatabase(process.env.BI_SQLITE_PATH)
test.after(() => rmSync(dir, { recursive: true, force: true }))

const get = async (query) => (await GET({ url: new URL(`http://x/api/export${query}`) })).json()

test('/api/export?network=… devuelve tablas exportables en las cinco redes, Meta incluida', async () => {
  for (const network of ['meta', 'instagram', 'tiktok', 'linkedin', 'x']) {
    const { tables } = await get(`?network=${network}`)
    assert.ok(tables?.length, network)
    const { headers, rows } = runExport({ network, dataset: tables[0].table })
    assert.ok(headers.length && rows.length, `${network}: ${tables[0].table}`)
  }
})

test('sin red, /api/export sigue devolviendo el catálogo de Meta que usa ExportDialog', async () => {
  const catalog = await get('')
  assert.ok(catalog.fields.length && catalog.levels.length && catalog.datePresets.length)
})

test('no quedan conexiones simuladas', () => {
  for (const file of ['components/ConnectionsView.tsx', 'components/ConnectionDetailView.tsx', 'components/ConnectDialog.tsx', 'lib/connectionsStore.ts'])
    assert.ok(!existsSync(new URL(`../src/${file}`, import.meta.url)), file)
})
