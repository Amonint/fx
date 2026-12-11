import { DATE_PRESETS, BREAKDOWN_FIELDS, EXPORT_BREAKDOWNS, EXPORT_FIELDS, EXPORT_LEVELS } from '../../lib/export-catalog.mjs'
import { datasets, networkTables, runExport, toCsv, toXlsx } from '../../lib/exportRunner.mjs'

export async function GET({ url }: { url: URL }) {
  const network = url.searchParams.get('network')
  // Con ?network=… devuelve las tablas de esa red (Meta incluida); sin él, el catálogo por campos de Meta.
  if (network) {
    const tables = networkTables(network)
    if (!tables.length) return Response.json({ error: 'Red desconocida.' }, { status: 400 })
    return Response.json({ tables })
  }
  if (url.searchParams.has('datasets')) return Response.json({ datasets: datasets() })
  return Response.json({ levels: EXPORT_LEVELS, fields: EXPORT_FIELDS, breakdowns: EXPORT_BREAKDOWNS, breakdownFields: BREAKDOWN_FIELDS, datePresets: DATE_PRESETS })
}

export async function POST({ request }: { request: Request }) {
  const body = await request.json().catch(() => ({}))
  const format = body?.format === 'xlsx' ? 'xlsx' : 'csv'
  let result
  try { result = runExport(body ?? {}) } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: (error as { status?: number }).status ?? 500 })
  }
  const filename = `${result.name}.${format}`
  if (format === 'csv') return new Response(toCsv(result.headers, result.rows), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${filename}"` } })
  return new Response(toXlsx(result.headers, result.rows), { headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': `attachment; filename="${filename}"` } })
}
