// Extrae los bloques JSON de la sección 13 de meta-api-endpoints.md a src/lib/graph/catalog.generated.json.
// Uso: npm run gen:catalog
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const md = readFileSync(resolve(root, 'meta-api-endpoints.md'), 'utf8')
const section = md.slice(md.indexOf('## 13.'))

const catalog = {}
for (const m of section.matchAll(/### `([a-z_]+)`\s*\n+```json\n([\s\S]*?)\n```/g)) {
  catalog[m[1]] = JSON.parse(m[2])
}
if (!catalog.meta_ads_insights_common || !catalog.meta_ad_objects) throw new Error('Bloques §13 no encontrados')

const out = resolve(root, 'src/lib/graph/catalog.generated.json')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(catalog, null, 1) + '\n')
console.log(Object.entries(catalog).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.length : Object.keys(v).length}`).join('\n'))
