// Sincronización real de Meta vía Treg. La usan el programador y `npm run sync:meta`.
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openDatabase } from '../database.mjs'
import { addDays, ecuadorToday } from '../today.mjs'
import { graphInsightsUrl, mapMetaInsightRow, normalizeActNumeric, replaceMetaInsightRows } from './metaInsightRows.mjs'
import { requireTregConfig, tregCall } from './tregClient.mjs'

export const databasePath = () => process.env.BI_SQLITE_PATH || resolve(process.cwd(), '.data/bi.sqlite')

export function syncRange() {
  const days = Number(process.env.TREG_SYNC_DAYS || 7)
  return { since: process.env.TREG_SYNC_SINCE || addDays(ecuadorToday(), -days), until: process.env.TREG_SYNC_UNTIL || ecuadorToday() }
}

// Todas las páginas o error: una respuesta incompleta nunca debe reemplazar lo guardado.
export async function fetchMetaRows(actId, range, call = tregCall) {
  const rows = []
  let url = graphInsightsUrl(actId, range)
  while (url) {
    const page = await call(url)
    if (!Array.isArray(page?.data)) throw new Error(page?.error?.message || 'Meta devolvió una respuesta sin datos.')
    rows.push(...page.data.map((row) => mapMetaInsightRow(row, actId)).filter((r) => r.date && r.ad_id))
    url = page.paging?.next
  }
  return rows
}

export async function syncMeta({ call } = {}) {
  const { actId } = requireTregConfig({ needAct: true })
  const range = syncRange()
  const rows = await fetchMetaRows(actId, range, call)
  openDatabase(null).close() // siembra la base si todavía no existe
  const db = new DatabaseSync(databasePath())
  try {
    return { rows: replaceMetaInsightRows(db, normalizeActNumeric(actId), rows, range), ...range }
  } finally {
    db.close()
  }
}
