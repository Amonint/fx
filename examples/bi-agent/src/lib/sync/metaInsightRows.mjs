/** Normaliza filas de Marketing API Insights al esquema meta_ad_insights. */

const LEAD_ACTION = 'onsite_conversion.lead_grouped'
const PURCHASE_ACTION = 'offsite_conversion.fb_pixel_purchase'
const CONV_STARTED = 'onsite_conversion.messaging_conversation_started_7d'
const FIRST_REPLY = 'onsite_conversion.messaging_first_reply'
const CONV_REPLIED = 'onsite_conversion.messaging_conversation_replied_7d'
const LINK_CLICK = 'link_click'
const POST_ENGAGEMENT = 'post_engagement'
const VIDEO_VIEW = 'video_view'

export function actionValue(actions, actionType) {
  if (!Array.isArray(actions)) return 0
  const hit = actions.find((a) => a && a.action_type === actionType)
  const v = hit?.value
  return v === undefined || v === null ? 0 : Number(v) || 0
}

/**
 * @param {Record<string, unknown>} row fila cruda de Insights (nivel ad, time_increment=1)
 * @param {string} accountId act_* sin prefijo o con prefijo, se normaliza
 */
export function normalizeActNumeric(actId) {
  return String(actId || '').replace(/^act_/, '')
}

export function mapMetaInsightRow(row, accountId) {
  const account_id = normalizeActNumeric(accountId)
  const actions = Array.isArray(row.actions) ? row.actions : []
  const spend = Number(row.spend) || 0
  const impressions = Number(row.impressions) || 0
  const clicks = Number(row.clicks) || 0
  const reach = Number(row.reach) || 0
  const frequency = row.frequency != null ? Number(row.frequency) : reach > 0 ? impressions / reach : 0
  return {
    date: String(row.date_start || row.date || '').slice(0, 10),
    account_id,
    campaign_id: String(row.campaign_id || ''),
    campaign_name: String(row.campaign_name || ''),
    adset_id: String(row.adset_id || ''),
    adset_name: String(row.adset_name || ''),
    ad_id: String(row.ad_id || ''),
    ad_name: String(row.ad_name || ''),
    spend,
    impressions,
    reach,
    clicks,
    frequency,
    cpc: Number(row.cpc) || (clicks > 0 ? spend / clicks : 0),
    cpm: Number(row.cpm) || (impressions > 0 ? (spend / impressions) * 1000 : 0),
    ctr: Number(row.ctr) || (impressions > 0 ? (clicks / impressions) * 100 : 0),
    actions_json: JSON.stringify(actions),
    leads: actionValue(actions, LEAD_ACTION),
    conversions: actionValue(actions, PURCHASE_ACTION),
    target_cpl: 0,
    conversations_started: actionValue(actions, CONV_STARTED),
    first_replies: actionValue(actions, FIRST_REPLY),
    conversations_replied: actionValue(actions, CONV_REPLIED),
    inline_link_clicks: actionValue(actions, LINK_CLICK),
    post_engagement: actionValue(actions, POST_ENGAGEMENT),
    video_views: actionValue(actions, VIDEO_VIEW),
  }
}

const INSERT_SQL = `
  INSERT INTO meta_ad_insights (
    date, account_id, campaign_id, campaign_name, adset_id, adset_name, ad_id, ad_name,
    spend, impressions, reach, clicks, frequency, cpc, cpm, ctr, actions_json,
    leads, conversions, target_cpl, conversations_started, first_replies, conversations_replied,
    inline_link_clicks, post_engagement, video_views
  ) VALUES (
    @date, @account_id, @campaign_id, @campaign_name, @adset_id, @adset_name, @ad_id, @ad_name,
    @spend, @impressions, @reach, @clicks, @frequency, @cpc, @cpm, @ctr, @actions_json,
    @leads, @conversions, @target_cpl, @conversations_started, @first_replies, @conversations_replied,
    @inline_link_clicks, @post_engagement, @video_views
  )`

// Escribe en meta_ad_insights (chat, exportación, cruce) y en ads_insights (panel de Meta): mismos datos en ambos.
export function insertMetaRows(db, rows) {
  const insert = db.prepare(INSERT_SQL)
  for (const row of rows) insert.run(row)
  const copy = db.prepare(`
    INSERT INTO ads_insights (breakdown_set, date_start, date_stop, account_id, account_name, account_currency, campaign_id, campaign_name,
      adset_id, adset_name, ad_id, ad_name, spend, impressions, reach, clicks, inline_link_clicks, frequency, cpc, cpm, ctr, cpl,
      actions_link_click, actions_lead, actions_purchase, actions_post_engagement, actions_page_engagement, actions_video_view,
      actions_messaging_conversation_started_7d, actions_messaging_first_reply, actions_messaging_conversation_replied_7d)
    SELECT '', date, date, account_id, account_id, 'USD', campaign_id, campaign_name, adset_id, adset_name, ad_id, ad_name,
      spend, impressions, reach, clicks, inline_link_clicks, frequency, cpc, cpm, ctr, spend / NULLIF(leads, 0),
      inline_link_clicks, leads, conversions, post_engagement, post_engagement, video_views,
      conversations_started, first_replies, conversations_replied
    FROM meta_ad_insights WHERE account_id = ? AND date = ? AND ad_id = ?`)
  for (const row of rows) copy.run(row.account_id, row.date, row.ad_id)
  // Para que las campañas nuevas aparezcan en los filtros del panel.
  const campaign = db.prepare('INSERT OR IGNORE INTO campaigns (id, account_id, name) VALUES (?, ?, ?)')
  const adset = db.prepare('INSERT OR IGNORE INTO adsets (id, account_id, campaign_id, name) VALUES (?, ?, ?, ?)')
  const ad = db.prepare('INSERT OR IGNORE INTO ads (id, account_id, campaign_id, adset_id, name) VALUES (?, ?, ?, ?, ?)')
  for (const r of rows) {
    campaign.run(r.campaign_id, r.account_id, r.campaign_name)
    adset.run(r.adset_id, r.account_id, r.campaign_id, r.adset_name)
    ad.run(r.ad_id, r.account_id, r.campaign_id, r.adset_id, r.ad_name)
  }
}

/** Reemplaza filas de insights para una cuenta en el rango de fechas dado, en una sola transacción. */
export function replaceMetaInsightRows(db, accountNumeric, rows, { since, until }) {
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM meta_ad_insights WHERE account_id = ? AND date >= ? AND date <= ?').run(accountNumeric, since, until)
    db.prepare('DELETE FROM ads_insights WHERE account_id = ? AND date_start >= ? AND date_start <= ?').run(accountNumeric, since, until)
    insertMetaRows(db, rows)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  return rows.length
}

export function graphInsightsUrl(actId, { since, until, limit = 500 } = {}) {
  const act = actId.startsWith('act_') ? actId : `act_${actId}`
  const fields = [
    'date_start', 'date_stop', 'campaign_id', 'campaign_name', 'adset_id', 'adset_name', 'ad_id', 'ad_name',
    'spend', 'impressions', 'reach', 'clicks', 'frequency', 'cpc', 'cpm', 'ctr', 'actions',
  ].join(',')
  const params = new URLSearchParams({
    level: 'ad',
    time_increment: '1',
    fields,
    limit: String(limit),
    time_range: JSON.stringify({ since, until }),
  })
  return `https://graph.facebook.com/v21.0/${act}/insights?${params}`
}