import { strict as assert } from 'node:assert'
import test from 'node:test'
import { parseConclusion } from '../src/lib/parseConclusion.mjs'

const sample = `### Conclusión Ejecutiva

* **Resumen:** Se analizó el CPL por país (\`meta_geo_breakdown\`). **Ecuador (EC)** tiene el CPL más bajo.
* **Cifras Clave:**
 - **Colombia (CO):** Inversión de $18,694.76 USD, 579 leads, CPL de **$32.29 USD**
 - **Perú (PE):** Inversión de $18,284.37 USD, 915 leads
* **Fuentes:** Tabla \`meta_geo_breakdown\`.`

test('parseConclusion extrae resumen sin marcas markdown', () => {
  const { summary } = parseConclusion(sample)
  assert.equal(summary, 'Se analizó el CPL por país (meta_geo_breakdown). Ecuador (EC) tiene el CPL más bajo.')
  assert.ok(!/[*`#]/.test(summary))
})

test('parseConclusion arma secciones con ítems etiquetados', () => {
  const { sections } = parseConclusion(sample)
  assert.deepEqual(sections.map((s) => s.title), ['Cifras Clave', 'Fuentes'])
  assert.deepEqual(sections[0].items[0], { label: 'Colombia (CO)', text: 'Inversión de $18,694.76 USD, 579 leads, CPL de $32.29 USD' })
  assert.equal(sections[1].text, 'Tabla meta_geo_breakdown.')
})

test('parseConclusion tolera texto plano y vacío', () => {
  assert.deepEqual(parseConclusion('').sections, [])
  assert.equal(parseConclusion('Solo un párrafo **claro**.').summary, 'Solo un párrafo claro.')
})

test('parseConclusion usa encabezados ### como secciones', () => {
  const { summary, sections } = parseConclusion('### Resumen\nTodo bien.\n\n### Advertencias\n- Sin filas en 2025')
  assert.equal(summary, 'Todo bien.')
  assert.deepEqual(sections, [{ title: 'Advertencias', text: '', items: [{ label: '', text: 'Sin filas en 2025' }] }])
})

test('viñetas con etiqueta bajo un encabezado real son ítems, no secciones', () => {
  const { summary, sections } = parseConclusion('### Resumen\nEC lidera.\n\n### Cifras clave\n* **Colombia (CO):** $32.29\n* **México (MX):** $32.13\n\n### Fuentes y filtros\nTabla meta_geo_breakdown.')
  assert.equal(summary, 'EC lidera.')
  assert.deepEqual(sections.map((s) => s.title), ['Cifras clave', 'Fuentes y filtros'])
  assert.deepEqual(sections[0].items, [{ label: 'Colombia (CO)', text: '$32.29' }, { label: 'México (MX)', text: '$32.13' }])
})
