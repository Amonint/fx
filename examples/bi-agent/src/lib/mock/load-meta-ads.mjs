// Crea las tablas del mock Meta Ads en SQLite con los nombres de campo de la API.
const INSIGHT_DIMS = [
  'date_start', 'date_stop', 'account_id', 'account_name', 'account_currency', 'campaign_id', 'campaign_name',
  'adset_id', 'adset_name', 'ad_id', 'ad_name', 'objective', 'optimization_goal', 'buying_type', 'breakdown_set',
  'age', 'gender', 'country', 'region', 'publisher_platform', 'platform_position', 'device_platform', 'impression_device',
  'quality_ranking', 'engagement_rate_ranking', 'conversion_rate_ranking',
]
const COUNTS = [
  'impressions', 'reach', 'clicks', 'unique_clicks', 'inline_link_clicks', 'outbound_clicks',
  'actions_link_click', 'actions_landing_page_view', 'actions_post_engagement', 'actions_page_engagement',
  'actions_post_reaction', 'actions_comment', 'actions_video_view', 'actions_lead', 'actions_purchase',
  'actions_messaging_conversation_started_7d', 'actions_messaging_first_reply', 'actions_messaging_conversation_replied_7d',
]
const REALS = [
  'spend', 'action_values_purchase', 'frequency', 'cpc', 'cpm', 'cpp', 'ctr', 'inline_link_click_ctr',
  'cost_per_inline_link_click', 'cost_per_unique_click', 'cpl', 'purchase_roas',
]

const sqlType = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? 'INTEGER' : 'REAL') : 'TEXT')
const q = (s) => `"${s}"`

function createFromRows(db, table, rows, primaryKey) {
  const cols = Object.keys(rows[0])
  const types = cols.map((c) => {
    const sample = rows.find((r) => r[c] !== null && r[c] !== undefined)
    return sample ? sqlType(sample[c]) : 'TEXT'
  })
  db.exec(`CREATE TABLE ${table} (${cols.map((c, i) => `${q(c)} ${types[i]}${c === primaryKey ? ' PRIMARY KEY' : ''}`).join(', ')})`)
  const stmt = db.prepare(`INSERT INTO ${table} (${cols.map(q).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
  for (const r of rows) stmt.run(...cols.map((c) => r[c] ?? null))
}

const r2 = (n) => Math.round(n * 100) / 100
const r4 = (n) => Math.round(n * 10000) / 10000

export function loadMetaAds(db, mock) {
  createFromRows(db, 'ad_accounts', [mock.account], 'id')
  createFromRows(db, 'campaigns', mock.campaigns, 'id')
  createFromRows(db, 'adsets', mock.adsets, 'id')
  createFromRows(db, 'ads', mock.ads, 'id')
  createFromRows(db, 'ad_creatives', mock.creatives, 'id')
  createFromRows(db, 'custom_audiences', mock.audiences, 'id')

  const cols = [...INSIGHT_DIMS, ...COUNTS, ...REALS]
  const types = cols.map((c) => (INSIGHT_DIMS.includes(c) ? 'TEXT' : COUNTS.includes(c) ? 'INTEGER' : 'REAL'))
  db.exec(`CREATE TABLE ads_insights (${cols.map((c, i) => `${q(c)} ${types[i]}`).join(', ')})`)
  const stmt = db.prepare(`INSERT INTO ads_insights (${cols.map(q).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
  db.exec('BEGIN')
  for (const r of mock.insights) {
    const spend = r.spend_cents / 100
    const imp = r.impressions
    const derived = {
      spend: r2(spend),
      action_values_purchase: r2(r.action_values_purchase_cents / 100),
      frequency: r.reach ? r2(imp / r.reach) : 0,
      cpc: r.clicks ? r2(spend / r.clicks) : 0,
      cpm: imp ? r2((spend / imp) * 1000) : 0,
      cpp: r.reach ? r2((spend / r.reach) * 1000) : 0,
      ctr: imp ? r4((r.clicks / imp) * 100) : 0,
      inline_link_click_ctr: imp ? r4((r.inline_link_clicks / imp) * 100) : 0,
      cost_per_inline_link_click: r.inline_link_clicks ? r2(spend / r.inline_link_clicks) : 0,
      cost_per_unique_click: r.unique_clicks ? r2(spend / r.unique_clicks) : 0,
      cpl: r.actions_lead ? r2(spend / r.actions_lead) : null,
      purchase_roas: spend ? r4(r.action_values_purchase_cents / 100 / spend) : 0,
    }
    const row = { ...r, ...derived }
    stmt.run(...cols.map((c) => row[c] ?? null))
  }
  db.exec('COMMIT')
  db.exec('CREATE INDEX ix_ads_insights_main ON ads_insights (breakdown_set, date_start, ad_id)')
  db.exec('CREATE INDEX ix_ads_insights_campaign ON ads_insights (breakdown_set, campaign_id, adset_id)')
}
