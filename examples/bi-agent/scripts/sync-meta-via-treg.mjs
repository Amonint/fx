#!/usr/bin/env node
/**
 * Sincroniza Meta Ads Insights vía Treg → meta_ad_insights.
 * Uso: set -a && . ./.env.local && set +a && npm run sync:meta
 *      npm run sync:meta -- --dry-run
 */
import { databasePath, syncMeta, syncRange } from '../src/lib/sync/metaSync.mjs'
import { requireTregConfig, tregCall } from '../src/lib/sync/tregClient.mjs'
import { recordSync } from '../src/lib/syncState.mjs'

async function main() {
  const cfg = requireTregConfig({ needAct: true })
  if (process.argv.includes('--dry-run')) {
    const act = cfg.actId.startsWith('act_') ? cfg.actId : `act_${cfg.actId}`
    const account = await tregCall(`https://graph.facebook.com/v21.0/${act}?fields=name,account_status,currency`)
    console.log(JSON.stringify({ dryRun: true, account, ...syncRange(), dbPath: databasePath() }, null, 2))
    return
  }
  const result = await syncMeta()
  recordSync({ source: 'meta', rows: result.rows, trigger: 'script' })
  console.log(JSON.stringify({ ok: true, ...result, path: databasePath() }, null, 2))
}

main().catch((err) => {
  console.error(err.message || err)
  if (err.detail) console.error(String(err.detail).slice(0, 500))
  recordSync({ source: 'meta', status: 'error', error: String(err.message || err), trigger: 'script' })
  process.exitCode = 1
})
