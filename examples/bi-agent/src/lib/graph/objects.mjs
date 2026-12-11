// Mock de nodos y edges de objetos publicitarios (§7): cuenta, campaña, conjunto, anuncio, creatividad, público.
import { OBJECT_FIELDS } from './catalog.mjs'
import { GraphError, invalidParam } from './errors.mjs'
import { parseList, encodeCursor } from './insights.mjs'

const NODE_TYPES = {
  ad_accounts: { type: 'AdAccount', level: 'account', col: 'account_id' },
  campaigns: { type: 'Campaign', level: 'campaign', col: 'campaign_id' },
  adsets: { type: 'AdSet', level: 'adset', col: 'adset_id' },
  ads: { type: 'Adgroup', level: 'ad', col: 'ad_id' },
  ad_creatives: { type: 'AdCreative' },
  custom_audiences: { type: 'CustomAudience' },
}
const JSON_COLS = new Set(['targeting', 'creative', 'promoted_object', 'attribution_spec', 'learning_stage_info', 'tracking_specs', 'special_ad_categories', 'business', 'delivery_status', 'operation_status', 'data_source', 'object_story_spec'])

// Arista -> tabla destino y cómo filtrar a partir del nodo padre.
const EDGES = {
  ad_accounts: { campaigns: ['campaigns', 'account_id'], adsets: ['adsets', 'account_id'], ads: ['ads', 'account_id'], adcreatives: ['ad_creatives', 'account_id'], customaudiences: ['custom_audiences', 'account_id'] },
  campaigns: { adsets: ['adsets', 'campaign_id'], ads: ['ads', 'campaign_id'] },
  adsets: { ads: ['ads', 'adset_id'] },
  ads: {},
}

export function findNode(db, id) {
  if (id.startsWith('act_')) {
    const row = db.prepare('SELECT * FROM ad_accounts WHERE id = ?').get(id)
    return row ? { table: 'ad_accounts', row } : null
  }
  for (const table of ['campaigns', 'adsets', 'ads', 'ad_creatives', 'custom_audiences']) {
    const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id)
    if (row) return { table, row }
  }
  return null
}

export const scopeFor = (table, id) => (table === 'ad_accounts' ? { level: 'account', col: null, id } : { level: NODE_TYPES[table].level, col: NODE_TYPES[table].col, id })

function project(row, table, fields) {
  const cols = Object.keys(row)
  const wanted = fields.length ? fields : ['id', ...(cols.includes('name') ? ['name'] : [])]
  const out = {}
  for (const f of wanted) {
    if (!cols.includes(f)) {
      if (!OBJECT_FIELDS.has(f) && !f.startsWith('x_')) throw new GraphError(`(#100) Tried accessing nonexisting field (${f}) on node type (${NODE_TYPES[table].type})`, { code: 100, type: 'GraphMethodException' })
      continue // campo válido del catálogo sin dato en el mock: Meta lo omite
    }
    let v = row[f]
    if (v === null || v === undefined) continue
    if (JSON_COLS.has(f) && typeof v === 'string') v = JSON.parse(v)
    out[f] = v
  }
  return out
}

export function getNode(db, node, params) {
  const out = project(node.row, node.table, parseList(params.fields))
  // ponytail: /act_{id} con id numérico ya viene en `account_id`; el nodo siempre incluye id.
  if (!out.id) out.id = node.row.id
  return out
}

export function listEdge(db, node, edge, params, baseUrl) {
  const spec = EDGES[node.table]?.[edge]
  if (!spec) throw new GraphError(`(#100) Unknown path components: /${edge}`, { code: 2500, type: 'GraphMethodException' })
  const [table, col] = spec
  const key = node.table === 'ad_accounts' ? node.row.account_id : node.row.id
  // La cuenta raíz representa todas las cuentas de Meta (las sincronizadas tienen su propio account_id).
  const where = node.table === 'ad_accounts' ? ['1'] : [`${col} = ?`]; const args = node.table === 'ad_accounts' ? [] : [key]
  const eff = parseList(params.effective_status)
  if (eff.length && ['campaigns', 'adsets', 'ads'].includes(table)) { where.push(`effective_status IN (${eff.map(() => '?').join(',')})`); args.push(...eff) }
  const rows = db.prepare(`SELECT * FROM ${table} WHERE ${where.join(' AND ')} ORDER BY id`).all(...args)
  return paginate(rows.map((r) => project(r, table, parseList(params.fields))), params, baseUrl)
}

export function adCreativesOfAd(db, node, params, baseUrl) {
  const id = JSON.parse(node.row.creative).id
  const rows = db.prepare('SELECT * FROM ad_creatives WHERE id = ?').all(id)
  return paginate(rows.map((r) => project(r, 'ad_creatives', parseList(params.fields))), params, baseUrl)
}

export function paginate(items, params, baseUrl, defaultLimit = 25) {
  const limit = Math.min(Math.max(Number(params.limit) || defaultLimit, 1), 5000)
  const offset = params.after ? Number(Buffer.from(String(params.after), 'base64').toString()) || 0 : 0
  const data = items.slice(offset, offset + limit)
  const body = { data }
  if (!data.length && !items.length) return { data: [], paging: undefined }
  const next = offset + limit < items.length
  body.paging = { cursors: { before: encodeCursor(offset), after: encodeCursor(Math.min(offset + limit, items.length)) } }
  if (next) body.paging.next = withParam(baseUrl, 'after', body.paging.cursors.after)
  if (offset > 0) body.paging.previous = withParam(baseUrl, 'after', encodeCursor(Math.max(0, offset - limit)))
  return body
}

export function withParam(url, key, value) {
  const u = new URL(url, 'http://mock.local')
  u.searchParams.set(key, value)
  return `${u.pathname}${u.search}`
}

export { invalidParam }
