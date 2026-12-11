#!/usr/bin/env node
/**
 * Sincroniza Meta Ads Insights vía Treg → meta_ad_insights.
 * Uso: set -a && . ./.env.local && set +a && npm run sync:meta
 *      npm run sync:meta -- --dry-run
 */
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { seedDatabase } from '../src/lib/database.mjs'
import { graphInsightsUrl, mapMetaInsightRow, normalizeActNumeric, replaceMetaInsightRows } from '../src/lib/sync/metaInsightRows.mjs'
import { requireTregConfig, tregCall } from '../src/lib/sync/tregClient.mjs'
import { recordSync } from '../src/lib/syncState.mjs'

const dryRun = process.argv.includes('--dry-run')
const days = Number(process.env.TREG_SYNC_DAYS || 7)
const dbPath = process.env.BI_SQLITE_PATH || resolve(process.cwd(), '.data/bi.sqlite')

function dateOffset(d) {
  const x = new Date()
  x.setUTCDate(x.getUTCDate() - d)
  return x.toISOString().slice(0, 10)
}

const since = process.env.TREG_SYNC_SINCE || dateOffset(days)
const until = process.env.TREG_SYNC_UNTIL || dateOffset(0)

async function main() {
  const cfg = requireTregConfig({ needAct: true })
  const act = cfg.actId.startsWith('act_') ? cfg.actId : `act_${cfg.actId}`
  const accountNumeric = normalizeActNumeric(cfg.actId)

  if (dryRun) {
    const probe = `https://graph.facebook.com/v21.0/${act}?fields=name,account_status,currency`
    const account = await tregCall(probe)
    console.log(JSON.stringify({ dryRun: true, account, since, until, dbPath }, null, 2))
    return
  }

  if (!existsSync(dbPath)) {
    seedDatabase(dbPath)
    console.log(`Base sembrada en ${dbPath}`)
  }

  const url = graphInsightsUrl(cfg.actId, { since, until })
  const payload = await tregCall(url)
  const data = Array.isArray(payload?.data) ? payload.data : []
  const rows = data.map((row) => mapMetaInsightRow(row, cfg.actId)).filter((r) => r.date && r.ad_id)

  const db = new DatabaseSync(dbPath)
  try {
    const written = replaceMetaInsightRows(db, accountNumeric, rows, { since, until })
    recordSync({ source: 'meta', rows: written })
    console.log(JSON.stringify({ ok: true, account_id: accountNumeric, since, until, rows: written, path: dbPath }, null, 2))
  } finally {
    db.close()
  }
}

main().catch((err) => {
  console.error(err.message || err)
  if (err.detail) console.error(String(err.detail).slice(0, 500))
  process.exitCode = 1
})