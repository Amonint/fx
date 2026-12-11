// Router del mock Graph API v27.0. Devuelve { status, body, headers } sin depender de Astro.
import { GraphError, rateLimit } from './errors.mjs'
import { queryInsights, encodeCursor } from './insights.mjs'
import { handleInstagram, isInstagramId } from '../mock/instagram.mjs'
import { findNode, getNode, listEdge, adCreativesOfAd, paginate, scopeFor, withParam } from './objects.mjs'

const jobs = new Map() // ponytail: en memoria del proceso; un reinicio descarta los report_run_id.
let requests = 0

function throttleHeaders() {
  requests++
  const pct = Math.min(95, 3 + (requests % 40))
  return {
    'x-fb-ads-insights-throttle': JSON.stringify({ app_id_util_pct: pct, acc_id_util_pct: pct, ads_api_access_tier: 'standard_access' }),
    'x-ad-account-usage': JSON.stringify({ acc_id_util_pct: pct, reset_time_duration: 100, ads_api_access_tier: 'standard_access' }),
  }
}

export function handleGraph({ method, path, query = {}, body = {} }, { openDb }) {
  const headers = throttleHeaders()
  try {
    const parts = path.split('/').filter(Boolean)
    if (parts[0] && /^v\d+\.\d+$/.test(parts[0])) parts.shift()
    if (!parts.length) throw new GraphError('(#100) Unsupported get request. Object does not exist', { code: 100 })
    const params = { ...query, ...(method === 'POST' ? body : {}) }
    if (params.mock_error === 'rate_limit') throw rateLimit()
    const [id, edge] = parts
    const baseUrl = `/api/graph/v27.0/${parts.join('/')}?${new URLSearchParams(Object.entries(query).filter(([, v]) => typeof v === 'string')).toString()}`

    if (id.startsWith('rr_')) return reportRun(openDb, id, edge, params, baseUrl, headers)

    const db = openDb()
    try {
      if (isInstagramId(id)) {
        if (method === 'POST') throw new GraphError('(#200) Mock is read-only for this path', { code: 200, type: 'OAuthException', status: 403 })
        return { status: 200, body: handleInstagram(db, id, edge, params, baseUrl), headers }
      }
      const node = findNode(db, id)
      if (!node) throw new GraphError(`(#803) Some of the aliases you requested do not exist: ${id}`, { code: 803, type: 'OAuthException' })

      if (edge === 'insights') {
        if (!['ad_accounts', 'campaigns', 'adsets', 'ads'].includes(node.table)) throw new GraphError('(#100) Unknown path components: /insights', { code: 2500 })
        const scope = scopeFor(node.table, node.table === 'ad_accounts' ? node.row.account_id : node.row.id)
        if (method === 'POST') {
          queryInsights(db, { scope, params }) // valida parámetros antes de crear el job
          const reportRunId = `rr_${(jobs.size + 1).toString().padStart(6, '0')}${Date.now().toString(36)}`
          jobs.set(reportRunId, { scope, params, polls: 0 })
          return { status: 200, body: { report_run_id: reportRunId }, headers }
        }
        const res = queryInsights(db, { scope, params })
        return { status: 200, body: envelope(res, baseUrl), headers }
      }
      if (method === 'POST') throw new GraphError('(#200) Mock is read-only for this path', { code: 200, type: 'OAuthException', status: 403 })
      if (!edge) return { status: 200, body: getNode(db, node, params), headers }
      if (node.table === 'ads' && edge === 'adcreatives') return { status: 200, body: adCreativesOfAd(db, node, params, baseUrl), headers }
      return { status: 200, body: listEdge(db, node, edge, params, baseUrl), headers }
    } finally {
      db.close()
    }
  } catch (err) {
    if (err instanceof GraphError) return { status: err.status, body: err.toBody(), headers }
    throw err
  }
}

function envelope(res, baseUrl) {
  const body = { data: res.rows }
  const next = res.offset + res.limit < res.total
  if (res.total) {
    body.paging = { cursors: { before: encodeCursor(res.offset), after: encodeCursor(Math.min(res.offset + res.limit, res.total)) } }
    if (next) body.paging.next = withParam(baseUrl, 'after', body.paging.cursors.after)
    if (res.offset > 0) body.paging.previous = withParam(baseUrl, 'after', encodeCursor(Math.max(0, res.offset - res.limit)))
  }
  if (res.summary) body.summary = res.summary
  return body
}

function reportRun(openDb, id, edge, params, baseUrl, headers) {
  const job = jobs.get(id)
  if (!job) throw new GraphError(`(#803) Some of the aliases you requested do not exist: ${id}`, { code: 803, type: 'OAuthException' })
  if (!edge) {
    job.polls++
    const done = job.polls >= 2
    return { status: 200, body: { id, async_status: done ? 'Job Completed' : 'Job Running', async_percent_completion: done ? 100 : 50, date_start: job.params.date_start, date_stop: job.params.date_stop }, headers }
  }
  if (edge !== 'insights') throw new GraphError('(#100) Unknown path components', { code: 2500 })
  const db = openDb()
  try {
    const res = queryInsights(db, { scope: job.scope, params: { ...job.params, after: params.after, limit: params.limit ?? job.params.limit } })
    return { status: 200, body: envelope(res, baseUrl), headers }
  } finally {
    db.close()
  }
}
