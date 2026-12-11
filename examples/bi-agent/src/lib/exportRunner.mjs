import * as XLSX from 'xlsx'
import { getMetaExportRows, openDatabase } from './database.mjs'
import { resolveDatePreset } from './export-catalog.mjs'

// Un "spec" describe una exportación: { network, format, structure, ...parámetros }. Lo usan la descarga y los feeds de Power BI.
const domainOf = (network) => (network === 'meta' ? 'meta_ads' : network)

export function datasets() {
  const db = openDatabase()
  try {
    return db.prepare("SELECT name AS \"table\", domain, description FROM __bi_tables WHERE domain IN ('meta_ads','instagram','tiktok','linkedin','x') ORDER BY domain, name").all()
  } finally { db.close() }
}

export function columnsOf(table) {
  const db = openDatabase()
  try {
    return db.prepare('SELECT column_name AS key, description, business_type AS type FROM __bi_columns WHERE table_name = ?').all(table)
  } finally { db.close() }
}

export function networkTables(network) {
  return datasets().filter((d) => d.domain === domainOf(network)).map((d) => ({ ...d, columns: columnsOf(d.table) }))
}

export function toCsv(headers, rows) {
  const escape = (value) => {
    const text = String(value ?? '')
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  return [headers.join(','), ...rows.map((row) => headers.map((h) => escape(row[h])).join(','))].join('\n')
}

export function toXlsx(headers, rows) {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows, { header: headers }), 'Reporte')
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
}

// Tabla ancha -> larga (una fila por métrica), la forma que prefiere Power BI para medidas dinámicas.
export function toLong(headers, rows, metrics) {
  const ids = headers.filter((h) => !metrics.includes(h))
  return {
    headers: [...ids, 'metric', 'value'],
    rows: rows.flatMap((row) => metrics.map((metric) => ({ ...Object.fromEntries(ids.map((id) => [id, row[id]])), metric, value: row[metric] }))),
  }
}

const bad = (message) => Object.assign(new Error(message), { status: 400 })

// Ejecuta un spec y devuelve { headers, rows, filename }. Lanza errores con status 400 si el spec no es válido.
export function runExport(spec) {
  const network = spec.network ?? 'meta'
  const structure = spec.structure === 'long' ? 'long' : 'flat'
  let headers, rows, metrics, name

  if (typeof spec.dataset === 'string') {
    const found = datasets().find((d) => d.table === spec.dataset && d.domain === domainOf(network))
    if (!found) throw bad('Dataset desconocido.')
    const allowed = columnsOf(found.table).map((c) => c.key)
    const wanted = Array.isArray(spec.columns) ? spec.columns.filter((c) => typeof c === 'string') : []
    if (wanted.some((c) => !allowed.includes(c))) throw bad('Columna desconocida.')
    const picked = wanted.length ? wanted : allowed
    const db = openDatabase()
    try { rows = db.prepare(`SELECT ${picked.map((c) => `"${c}"`).join(', ')} FROM ${found.table}`).all() } finally { db.close() }
    headers = picked
    metrics = headers.filter((h) => !/(^id$|_id$|date|name)/.test(h) && rows.some((r) => typeof r[h] === 'number'))
    name = found.table
  } else {
    const fields = Array.isArray(spec.fields) ? spec.fields.filter((f) => typeof f === 'string') : []
    if (!fields.length) throw bad('Selecciona al menos un campo.')
    let since, until
    try { ({ since, until } = resolveDatePreset(spec.datePreset ?? 'last_30d', { since: spec.since, until: spec.until })) } catch (error) { throw bad(error.message) }
    try {
      ;({ headers, rows } = getMetaExportRows({ level: spec.level ?? 'campaign', fields, breakdown: spec.breakdown ?? 'none', since, until, campaignName: spec.campaignName, adsetName: spec.adsetName, adName: spec.adName }))
    } catch (error) { throw bad(error.message) }
    metrics = fields
    name = `meta-ads-${since}_a_${until}`
  }

  if (structure === 'long') ({ headers, rows } = toLong(headers, rows, metrics))
  return { headers, rows, name }
}
