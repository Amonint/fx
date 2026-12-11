import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { BREAKDOWN_FIELDS, EXPORT_FIELDS } from './export-catalog.mjs'
import { METRICS, PAUTA_CPL, metricSql } from './metrics.mjs'
import { addDays, ecuadorToday } from './today.mjs'
import { currentAccess } from './access.mjs'
import { loadPautaCrm } from './mock/pauta-crm.mjs'
import { buildMetaAdsMock } from './mock/meta-ads.mjs'
import { loadMetaAds } from './mock/load-meta-ads.mjs'
import { insertMetaRows as replaceMetaRows } from './sync/metaInsightRows.mjs'
import { loadNetworkTables } from './graph/networkDashboards.mjs'
import { buildInstagramMock, loadInstagram } from './mock/instagram.mjs'
import { runSandboxed } from './sandbox.mjs'

const EXPORT_FIELD_BY_KEY = Object.fromEntries(EXPORT_FIELDS.map((f) => [f.key, f]))
const maxRows = 500
const NETWORK_BY_DOMAIN = { meta_ads: 'meta', tiktok: 'tiktok', linkedin: 'linkedin', x: 'x' }
const AD_NETWORKS = Object.values(NETWORK_BY_DOMAIN)

// Límites del agente para UNA petición (dominios del panel y filas de vista previa). Nada de estado global.
const agentDomains = (domains) => (Array.isArray(domains) && domains.length ? domains : null)
// pauta_diaria (dominio 'pauta') es visible si se permite alguna red de pauta; sus filas se recortan en scopePauta.
const domainFilter = (column, allowed) => {
  if (!allowed) return ''
  const pauta = allowed.some((d) => NETWORK_BY_DOMAIN[d]) ? `${column} = 'pauta' OR ` : ''
  return ` AND (${pauta}${column} IN (${allowed.map(() => '?').join(', ')}))`
}

const quote = (value) => `'${String(value).replaceAll("'", "''")}'`
const metaId = (column) => `replace(${column}, 'act_', '')`

// Condición SQL de las filas visibles de una red.
function accountCondition(access, network, column) {
  const accounts = access.scopes.filter((s) => s.network === network).map((s) => s.account)
  if (accounts.includes('*')) return '1'
  if (!accounts.length) return '0'
  if (network === 'meta') return `${metaId(column)} IN (${accounts.map((a) => quote(a.replace('act_', ''))).join(', ')})`
  return `${column} IN (${accounts.map(quote).join(', ')})`
}

// Tapa cada tabla de negocio con una vista temporal que solo tiene lo permitido. Lo que no está aquí queda vacío.
function applyAccess(db, access) {
  const pauta = AD_NETWORKS.map((n) => `(network = '${n}' AND ${accountCondition(access, n, 'account_name')})`).join(' OR ')
  const ownAds = 'ad_id IN (SELECT ad_id FROM temp.meta_ad_insights)'
  const rules = {
    meta_ad_insights: accountCondition(access, 'meta', 'account_id'),
    meta_audience_breakdown: ownAds,
    meta_geo_breakdown: ownAds,
    meta_platform_breakdown: ownAds,
    meta_adsets: 'adset_id IN (SELECT adset_id FROM temp.meta_ad_insights)',
    pauta_redes: pauta,
    pauta_diaria: pauta,
    // El CRM no tiene red: se ve lo de las campañas propias. Las que solo están en el CRM, solo el administrador.
    crm_leads: `campaign_name IN (SELECT campaign_name FROM main.pauta_diaria WHERE ${pauta})`,
  }
  for (const name of ['ad_accounts', 'campaigns', 'adsets', 'ads', 'ad_creatives', 'custom_audiences', 'ads_insights']) rules[name] = accountCondition(access, 'meta', 'account_id')
  const wholeNetwork = (network) => (access.scopes.some((s) => s.network === network && s.account === '*') ? '1' : '0')
  const objects = db.prepare("SELECT name FROM main.sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite!_%' ESCAPE '!' AND name NOT LIKE '!_!_%' ESCAPE '!'").all()
  // Primero meta_ad_insights: los desgloses se apoyan en su vista.
  objects.sort((a, b) => (b.name === 'meta_ad_insights') - (a.name === 'meta_ad_insights'))
  for (const { name } of objects) {
    const network = /^(instagram|tiktok|linkedin|x)_/.exec(name)?.[1]
    db.exec(`CREATE TEMP VIEW "${name}" AS SELECT * FROM main."${name}" WHERE ${rules[name] ?? (network ? wholeNetwork(network) : '0')}`)
  }
}

// Recorta pauta_diaria a las redes dadas (además del recorte por usuario, si lo hay).
export function scopePauta(db, networks, access = currentAccess()) {
  const list = AD_NETWORKS.filter((n) => networks.includes(n)).map(quote).join(', ')
  const own = access ? ` AND (${AD_NETWORKS.map((n) => `(network = '${n}' AND ${accountCondition(access, n, 'account_name')})`).join(' OR ')})` : ''
  db.exec(`DROP VIEW IF EXISTS temp.pauta_diaria; CREATE TEMP VIEW pauta_diaria AS SELECT * FROM main.pauta_diaria WHERE network IN (${list || 'NULL'})${own}`)
}
// Pauta y CRM ya agregados por día y campaña: el único cruce que no repite el gasto. Es una vista temporal sin esquema,
// así lee las vistas recortadas por permisos y dominios de la petición. El CRM no tiene red: `networks` es la de la campaña.
const PAUTA_CRM_VIEW = `CREATE TEMP VIEW pauta_crm AS
  WITH n AS (SELECT campaign_name, group_concat(DISTINCT network) AS networks FROM pauta_diaria GROUP BY campaign_name),
  p AS (SELECT date, campaign_name, SUM(spend) AS spend, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(leads) AS platform_leads
    FROM pauta_diaria GROUP BY date, campaign_name),
  c AS (SELECT date, campaign_name, COUNT(*) AS leads_crm, SUM(estado IN ('contactado','inscrito','matriculado')) AS contacted,
    SUM(estado IN ('inscrito','matriculado')) AS registered, SUM(estado = 'matriculado') AS enrollments
    FROM crm_leads GROUP BY date, campaign_name)
  SELECT date, campaign_name, n.networks, p.spend, p.impressions, p.clicks, p.platform_leads, c.leads_crm, c.contacted, c.registered, c.enrollments
  FROM p FULL OUTER JOIN c USING (date, campaign_name) LEFT JOIN n USING (campaign_name)`

// Tablas con gasto: unirlas fila a fila con otra tabla repite el importe.
const SPEND_TABLES = new Set(['pauta_crm', 'pauta_diaria', 'pauta_redes', 'meta_ad_insights', 'meta_geo_breakdown', 'meta_platform_breakdown', 'tiktok_ads_daily', 'linkedin_ads_daily', 'x_ads_daily'])
// Un `SELECT DISTINCT` solo de nombres e ids del anuncio tiene una fila por anuncio: unirlo no repite nada.
const AD_DIMENSIONS = /\(\s*select\s+distinct\s+(?:(?:ad_id|ad_name|adset_id|adset_name|campaign_id|campaign_name)\s*,?\s*)+from\s+meta_ad_insights\s*\)/g
const CLAUSE_END = new Set(['where', 'group', 'order', 'limit', 'having', 'union', 'intersect', 'except', 'select', 'window'])

// Se miran las palabras de la consulta y no su forma: así no se escapan comas, comillas ni CTE.
export function assertNoSpendFanout(sql) {
  const text = sql.toLowerCase().replace(/'(?:[^']|'')*'/g, "''").replace(/["`[\]]/g, ' ').replace(AD_DIMENSIONS, ' ad_dimensions ')
  const words = text.match(/[a-z_]\w*|[(),]/g) ?? []
  const spend = new Set(words.filter((word) => SPEND_TABLES.has(word)))
  if (!spend.size) return
  const inFrom = [false]
  let joins = false
  words.forEach((word, i) => {
    if (word === '(') inFrom.push(false)
    else if (word === ')') inFrom.pop()
    else if (word === 'from') inFrom[inFrom.length - 1] = true
    else if (CLAUSE_END.has(word)) inFrom[inFrom.length - 1] = false
    else if (word === ',' && inFrom.at(-1)) joins = true
    else if (word === 'join' && words[i + 1] !== 'meta_adsets' && words[i + 1] !== 'ad_dimensions') joins = true
  })
  if (joins || spend.size > 1 || words.includes('crm_leads')) {
    throw new Error('Esta consulta puede multiplicar el gasto. Para cruzar pauta con CRM usa solo pauta_crm (ya agregada por día y campaña), sin unirla con otra tabla (su columna de leads del CRM es leads_crm). Para varias redes usa pauta_diaria; para comparar periodos usa SUM(CASE WHEN ...) sin JOIN.')
  }
}

const mutation = /\b(insert|update|delete|drop|alter|create|attach|detach|pragma|vacuum|reindex|replace|truncate)\b/i

// ponytail: deterministic PRNG so the simulated dataset is stable across restarts/tests.
function mulberry32(seed) {
  let a = seed
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const metaAccountId = 'act_1234567890'
const metaCampaigns = ['MKT MEL 2026-1 POSGRADOS', 'MKT MAD 2026-1 PREGRADO', 'MKT MEL 2026-1 HOMOLOGACION']
// ponytail: real campaigns negotiate different CPL goals with the marketing team — a flat 12.5 made every "CPL vs. objetivo" comparison meaningless.
const targetCplByCampaign = { 'MKT MEL 2026-1 POSGRADOS': 14, 'MKT MAD 2026-1 PREGRADO': 9.5, 'MKT MEL 2026-1 HOMOLOGACION': 6 }
const ages = ['18-24', '25-34', '35-44', '45-54']
const genders = ['male', 'female', 'unknown']
// ponytail: rolling window ending today so relative date presets (last_7d/last_30d/...) always have data, instead of a fixed 2026 range.
const daySpan = 243

// ponytail: real Meta Ads Insights shape (spend/impressions/reach/clicks/frequency/cpc/cpm/ctr/actions),
// leads/conversions flattened from `actions` at seed-time the same way any ETL would when landing the API response.
function buildMetaAdInsights() {
  const rand = mulberry32(42)
  const rows = []
  let adId = 5000
  for (const campaignName of metaCampaigns) {
    const campaignId = `${120210000000000 + metaCampaigns.indexOf(campaignName)}`
    const adsetCount = 2 + Math.floor(rand() * 2)
    for (let adsetIndex = 0; adsetIndex < adsetCount; adsetIndex++) {
      const adsetId = `${campaignId}${adsetIndex}`
      const adsetName = `AdSet_${adsetIndex + 1}_${campaignName.split(' ').at(-1)}`
      const inefficient = adsetIndex === 0
      for (let adIndex = 0; adIndex < 2; adIndex++) {
        adId++
        const adName = `Creative_${adsetIndex + 1}_${adIndex + 1}`
        for (let day = 0; day < daySpan; day++) {
          const date = addDays(today(), day - (daySpan - 1))
          const impressions = Math.round(800 + rand() * 4000)
          const reach = Math.round(impressions * (0.55 + rand() * 0.2))
          const frequency = Number((impressions / Math.max(reach, 1)).toFixed(2))
          const ctr = 0.01 + rand() * 0.02
          const clicks = Math.round(impressions * ctr)
          const spendPerClick = 0.4 + rand() * 0.5
          const spend = Number((clicks * spendPerClick * (inefficient ? 1.6 : 1)).toFixed(2))
          const cpc = Number((spend / Math.max(clicks, 1)).toFixed(2))
          const cpm = Number((spend / Math.max(impressions, 1) * 1000).toFixed(2))
          const leadRate = inefficient ? 0.015 + rand() * 0.01 : 0.05 + rand() * 0.05
          const leads = Math.max(0, Math.round(clicks * leadRate))
          const conversions = Math.round(leads * (0.15 + rand() * 0.15))
          const conversationsStarted = Math.max(0, Math.round(clicks * (0.03 + rand() * 0.04)))
          const firstReplies = Math.round(conversationsStarted * (0.7 + rand() * 0.25))
          const conversationsReplied = Math.round(conversationsStarted * (0.5 + rand() * 0.3))
          const inlineLinkClicks = Math.round(clicks * (0.7 + rand() * 0.2))
          const postReactions = Math.round(impressions * (0.01 + rand() * 0.02))
          const postEngagement = Math.round(postReactions + clicks * (2 + rand() * 3))
          const videoViews = Math.round(impressions * (0.1 + rand() * 0.25))
          const actions = [
            { action_type: 'onsite_conversion.lead_grouped', value: leads },
            { action_type: 'offsite_conversion.fb_pixel_purchase', value: conversions },
            { action_type: 'onsite_conversion.messaging_conversation_started_7d', value: conversationsStarted },
            { action_type: 'onsite_conversion.messaging_first_reply', value: firstReplies },
            { action_type: 'onsite_conversion.messaging_conversation_replied_7d', value: conversationsReplied },
            { action_type: 'link_click', value: inlineLinkClicks },
            { action_type: 'post_reaction', value: postReactions },
            { action_type: 'post_engagement', value: postEngagement },
            { action_type: 'page_engagement', value: postEngagement },
            { action_type: 'video_view', value: videoViews },
          ]
          rows.push([
            date, metaAccountId, campaignId, campaignName, adsetId, adsetName, `${adId}`, adName,
            spend, impressions, reach, clicks, frequency, cpc, cpm, Number((ctr * 100).toFixed(2)),
            JSON.stringify(actions), leads, conversions, targetCplByCampaign[campaignName],
            conversationsStarted, firstReplies, conversationsReplied,
            inlineLinkClicks, postEngagement, videoViews,
          ])
        }
      }
    }
  }
  return rows
}

function createDemoDatabase() {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE meta_ad_insights (
      id INTEGER PRIMARY KEY,
      date TEXT NOT NULL,
      account_id TEXT NOT NULL,
      campaign_id TEXT NOT NULL,
      campaign_name TEXT NOT NULL,
      adset_id TEXT NOT NULL,
      adset_name TEXT NOT NULL,
      ad_id TEXT NOT NULL,
      ad_name TEXT NOT NULL,
      spend REAL NOT NULL,
      impressions INTEGER NOT NULL,
      reach INTEGER NOT NULL,
      clicks INTEGER NOT NULL,
      frequency REAL NOT NULL,
      cpc REAL NOT NULL,
      cpm REAL NOT NULL,
      ctr REAL NOT NULL,
      actions_json TEXT NOT NULL,
      leads INTEGER NOT NULL,
      conversions INTEGER NOT NULL,
      target_cpl REAL NOT NULL,
      conversations_started INTEGER NOT NULL,
      first_replies INTEGER NOT NULL,
      conversations_replied INTEGER NOT NULL,
      inline_link_clicks INTEGER NOT NULL,
      post_engagement INTEGER NOT NULL,
      video_views INTEGER NOT NULL
    );
    CREATE TABLE meta_platform_breakdown (
      id INTEGER PRIMARY KEY,
      date TEXT NOT NULL,
      campaign_id TEXT NOT NULL,
      ad_id TEXT NOT NULL,
      device_platform TEXT NOT NULL,
      publisher_platform TEXT NOT NULL,
      impressions INTEGER NOT NULL,
      clicks INTEGER NOT NULL,
      spend REAL NOT NULL,
      leads INTEGER NOT NULL
    );
    CREATE TABLE meta_audience_breakdown (
      id INTEGER PRIMARY KEY,
      date TEXT NOT NULL,
      campaign_id TEXT NOT NULL,
      ad_id TEXT NOT NULL,
      age TEXT NOT NULL,
      gender TEXT NOT NULL,
      impressions INTEGER NOT NULL,
      clicks INTEGER NOT NULL,
      reach INTEGER NOT NULL,
      leads INTEGER NOT NULL
    );
    CREATE TABLE meta_geo_breakdown (
      id INTEGER PRIMARY KEY,
      date TEXT NOT NULL,
      campaign_id TEXT NOT NULL,
      ad_id TEXT NOT NULL,
      country TEXT NOT NULL,
      region TEXT NOT NULL,
      city TEXT NOT NULL,
      impressions INTEGER NOT NULL,
      clicks INTEGER NOT NULL,
      spend REAL NOT NULL,
      reach INTEGER NOT NULL,
      leads INTEGER NOT NULL
    );
    CREATE TABLE meta_adsets (
      id INTEGER PRIMARY KEY,
      adset_id TEXT NOT NULL UNIQUE,
      adset_name TEXT NOT NULL,
      campaign_id TEXT NOT NULL,
      age_min INTEGER NOT NULL,
      age_max INTEGER NOT NULL,
      genders_json TEXT NOT NULL,
      countries_json TEXT NOT NULL,
      interests_json TEXT NOT NULL,
      targeting_json TEXT NOT NULL,
      optimization_goal TEXT NOT NULL,
      billing_event TEXT NOT NULL,
      attribution_spec_json TEXT NOT NULL
    );
  `)
  db.exec(`
    CREATE TABLE __bi_tables (name TEXT PRIMARY KEY, description TEXT NOT NULL, domain TEXT NOT NULL);
    CREATE TABLE __bi_columns (table_name TEXT NOT NULL, column_name TEXT NOT NULL, description TEXT NOT NULL, business_type TEXT NOT NULL, role TEXT NOT NULL, synonyms TEXT NOT NULL DEFAULT '', PRIMARY KEY (table_name, column_name));
    CREATE TABLE __bi_relationships (from_table TEXT NOT NULL, from_column TEXT NOT NULL, to_table TEXT NOT NULL, to_column TEXT NOT NULL, description TEXT NOT NULL);
    CREATE TABLE __bi_metrics (name TEXT PRIMARY KEY, description TEXT NOT NULL, expression_sql TEXT NOT NULL, format TEXT NOT NULL);
    CREATE TABLE __bi_verified_queries (question TEXT NOT NULL, sql TEXT NOT NULL, title TEXT NOT NULL, chart TEXT NOT NULL);
  `)

  const adRows = buildMetaAdInsights()
  const insertAd = db.prepare('INSERT INTO meta_ad_insights (date, account_id, campaign_id, campaign_name, adset_id, adset_name, ad_id, ad_name, spend, impressions, reach, clicks, frequency, cpc, cpm, ctr, actions_json, leads, conversions, target_cpl, conversations_started, first_replies, conversations_replied, inline_link_clicks, post_engagement, video_views) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  for (const row of adRows) insertAd.run(...row)

  // Una sola fuente para Meta: el panel (mock de Graph) se construye a partir de estas filas, y las tablas de
  // desglose que usan el chat y la exportación salen de ese mismo mock.
  const facts = adRows.map((r) => ({
    date: r[0], campaignName: r[3], adsetId: r[4], adsetName: r[5], adId: r[6], spend: r[8], impressions: r[9], reach: r[10], clicks: r[11],
    leads: r[17], conversions: r[18], started: r[20], firstReplies: r[21], replied: r[22], inline: r[23], postEngagement: r[24], videoViews: r[25],
  }))
  loadMetaAds(db, buildMetaAdsMock({ days: daySpan, facts }))
  db.exec(`
    INSERT INTO meta_audience_breakdown (date, campaign_id, ad_id, age, gender, impressions, clicks, reach, leads)
      SELECT date_start, campaign_id, ad_id, age, gender, impressions, clicks, reach, actions_lead FROM ads_insights WHERE breakdown_set = 'age,gender';
    INSERT INTO meta_geo_breakdown (date, campaign_id, ad_id, country, region, city, impressions, clicks, spend, reach, leads)
      SELECT date_start, campaign_id, ad_id, country, region,
        CASE region WHEN 'Pichincha' THEN 'Quito' WHEN 'Guayas' THEN 'Guayaquil' WHEN 'Azuay' THEN 'Cuenca' WHEN 'Bogotá D.C.' THEN 'Bogotá' WHEN 'Antioquia' THEN 'Medellín' WHEN 'Jalisco' THEN 'Guadalajara' WHEN 'Florida' THEN 'Miami' ELSE region END,
        impressions, clicks, spend, reach, actions_lead FROM ads_insights WHERE breakdown_set = 'region';
    INSERT INTO meta_platform_breakdown (date, campaign_id, ad_id, device_platform, publisher_platform, impressions, clicks, spend, leads)
      SELECT date_start, campaign_id, ad_id, device_platform, publisher_platform, impressions, clicks, spend, actions_lead FROM ads_insights WHERE breakdown_set = 'publisher_platform,device_platform';
    INSERT INTO meta_adsets (adset_id, adset_name, campaign_id, age_min, age_max, genders_json, countries_json, interests_json, targeting_json, optimization_goal, billing_event, attribution_spec_json)
      SELECT id, name, campaign_id, json_extract(targeting, '$.age_min'), json_extract(targeting, '$.age_max'),
        (SELECT json_group_array(CASE value WHEN 1 THEN 'male' ELSE 'female' END) FROM json_each(targeting, '$.genders')),
        json_extract(targeting, '$.geo_locations.countries'), json_extract(targeting, '$.flexible_spec[0].interests'),
        targeting, optimization_goal, billing_event, attribution_spec FROM adsets;
  `)

  loadInstagram(db, buildInstagramMock({ days: daySpan }))

  db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)').run('meta_ad_insights', 'Daily Meta Ads Insights per ad — mirrors GET /{ad-account-id}/insights fields (spend, impressions, reach, clicks, frequency, cpc, cpm, ctr, actions).', 'meta_ads')
  db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)').run('meta_audience_breakdown', 'Meta Ads Insights with breakdowns=[age,gender] per ad/day.', 'meta_ads')
  db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)').run('meta_geo_breakdown', 'Meta Ads Insights with breakdowns=[country,region] per ad/day.', 'meta_ads')
  db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)').run('meta_platform_breakdown', 'Meta Ads Insights with breakdowns=[device_platform,publisher_platform] per ad/day.', 'meta_ads')
  db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)').run('meta_adsets', 'Meta AdSet.targeting field — the real audience configuration set by the advertiser (age range, genders, countries, interests). This is a resource field (GET /{adset_id}?fields=targeting), NOT an Ads Insights metric — it never changes with date filters.', 'meta_ads')
  db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)').run('instagram_account_insights', 'Daily Instagram account insights (organic) — GET /{ig-user-id}/insights with period=day: reach, views, accounts_engaged, likes, comments, shares, saves, total_interactions, profile_links_taps. Not Ads data.', 'instagram')
  db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)').run('instagram_media_insights', 'Per-media Instagram data (organic): IG Media node fields (media_type, media_product_type, caption, timestamp, permalink, like_count, comments_count) plus GET /{ig-media-id}/insights metrics (lifetime).', 'instagram')
  db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)').run('instagram_audience_demographics', 'Instagram follower_demographics (lifetime snapshot). One row per breakdown value; each dimension (age, gender, country, city) sums to the follower count on its own — the API does not cross them.', 'instagram')

  const column = db.prepare('INSERT INTO __bi_columns (table_name, column_name, description, business_type, role, synonyms) VALUES (?, ?, ?, ?, ?, ?)')
  column.run('meta_ad_insights', 'date', 'Calendar day of the Ads Insights record.', 'date', 'dimension', 'fecha,day')
  column.run('meta_ad_insights', 'account_id', 'Meta ad account id.', 'text', 'dimension', 'cuenta,account')
  column.run('meta_ad_insights', 'campaign_id', 'Meta campaign id.', 'text', 'dimension', 'id de campaña')
  column.run('meta_ad_insights', 'campaign_name', 'Meta campaign name.', 'text', 'dimension', 'campaña,campaign')
  column.run('meta_ad_insights', 'adset_id', 'Meta ad set id.', 'text', 'dimension', 'id de conjunto')
  column.run('meta_ad_insights', 'adset_name', 'Meta ad set name.', 'text', 'dimension', 'conjunto de anuncios,adset')
  column.run('meta_ad_insights', 'ad_id', 'Meta ad id.', 'text', 'dimension', 'id de anuncio')
  column.run('meta_ad_insights', 'ad_name', 'Meta ad creative name. Repeats across ad sets: group by ad_id, never by ad_name alone.', 'text', 'dimension', 'arte,creativo,anuncio,ad,creative')
  column.run('meta_ad_insights', 'spend', 'Amount spent in USD (real Ads Insights field `spend`).', 'currency', 'measure', 'gasto,inversión,spend,costo')
  column.run('meta_ad_insights', 'impressions', 'Number of impressions.', 'number', 'measure', 'impresiones')
  column.run('meta_ad_insights', 'reach', 'Number of unique accounts reached.', 'number', 'measure', 'alcance,reach')
  column.run('meta_ad_insights', 'clicks', 'Number of clicks.', 'number', 'measure', 'clics')
  column.run('meta_ad_insights', 'frequency', 'Average times each person saw the ad (impressions/reach).', 'number', 'measure', 'frecuencia')
  column.run('meta_ad_insights', 'cpc', 'Real Ads Insights field: cost per click.', 'currency', 'measure', 'costo por clic')
  column.run('meta_ad_insights', 'cpm', 'Real Ads Insights field: cost per 1000 impressions.', 'currency', 'measure', 'costo por mil')
  column.run('meta_ad_insights', 'ctr', 'Real Ads Insights field: click-through rate, percentage.', 'number', 'measure', 'ctr,tasa de clics')
  column.run('meta_ad_insights', 'actions_json', 'Raw `actions` field as returned by Ads Insights: JSON array of {action_type, value}. leads/conversions below are flattened from this at ingestion time, same as any real ETL landing this API response.', 'text', 'measure', 'acciones,actions,conversiones detalladas')
  column.run('meta_ad_insights', 'leads', 'Derived from actions_json where action_type = onsite_conversion.lead_grouped. Not a native Ads Insights column.', 'number', 'measure', 'leads,prospectos')
  column.run('meta_ad_insights', 'conversions', 'Derived from actions_json where action_type = offsite_conversion.fb_pixel_purchase. Not a native Ads Insights column.', 'number', 'measure', 'conversiones,ventas')
  column.run('meta_ad_insights', 'conversations_started', 'Derived from actions_json where action_type = onsite_conversion.messaging_conversation_started_7d (real Messenger/WhatsApp action type). Not a native Ads Insights column.', 'number', 'measure', 'conversaciones,chats,mensajes')
  column.run('meta_ad_insights', 'first_replies', 'Derived from actions_json where action_type = onsite_conversion.messaging_first_reply (real action type). Not a native Ads Insights column.', 'number', 'measure', 'primera respuesta')
  column.run('meta_ad_insights', 'conversations_replied', 'Derived from actions_json where action_type = onsite_conversion.messaging_conversation_replied_7d (real action type). Not a native Ads Insights column.', 'number', 'measure', 'conversaciones respondidas')
  column.run('meta_ad_insights', 'target_cpl', 'Internal business goal for cost-per-lead. Not a Meta API field — set by the marketing team.', 'currency', 'measure', 'meta de cpl,cpl objetivo')
  column.run('meta_ad_insights', 'inline_link_clicks', 'Derived from actions_json where action_type = link_click (real Ads Insights field `inline_link_clicks`).', 'number', 'measure', 'clics en el enlace,link clicks')
  column.run('meta_ad_insights', 'post_engagement', 'Derived from actions_json where action_type = post_engagement / page_engagement (real Ads Insights action types).', 'number', 'measure', 'interacciones con la publicación,post engagement')
  column.run('meta_ad_insights', 'video_views', 'Derived from actions_json where action_type = video_view (real Ads Insights action type).', 'number', 'measure', 'reproducciones de video,video views')

  column.run('meta_platform_breakdown', 'date', 'Calendar day of the breakdown record.', 'date', 'dimension', 'fecha,day')
  column.run('meta_platform_breakdown', 'campaign_id', 'Campaign id, joins to meta_ad_insights.campaign_id.', 'text', 'dimension', 'id de campaña')
  column.run('meta_platform_breakdown', 'ad_id', 'Ad id, joins to meta_ad_insights.ad_id.', 'text', 'dimension', 'id de anuncio')
  column.run('meta_platform_breakdown', 'device_platform', 'Real Ads Insights breakdown value: mobile_app, desktop or mobile_web.', 'text', 'dimension', 'dispositivo,device,plataforma')
  column.run('meta_platform_breakdown', 'publisher_platform', 'Real Ads Insights breakdown value: facebook, instagram, audience_network or messenger.', 'text', 'dimension', 'red,publisher,plataforma de publicación')
  column.run('meta_platform_breakdown', 'impressions', 'Impressions for this device/platform segment.', 'number', 'measure', 'impresiones')
  column.run('meta_platform_breakdown', 'clicks', 'Clicks for this device/platform segment.', 'number', 'measure', 'clics')
  column.run('meta_platform_breakdown', 'spend', 'Spend for this device/platform segment.', 'currency', 'measure', 'gasto,inversión')
  column.run('meta_platform_breakdown', 'leads', 'Leads for this device/platform segment.', 'number', 'measure', 'leads,prospectos')

  column.run('meta_audience_breakdown', 'date', 'Calendar day of the breakdown record.', 'date', 'dimension', 'fecha,day')
  column.run('meta_audience_breakdown', 'campaign_id', 'Campaign id, joins to meta_ad_insights.campaign_id.', 'text', 'dimension', 'id de campaña')
  column.run('meta_audience_breakdown', 'ad_id', 'Ad id, joins to meta_ad_insights.ad_id.', 'text', 'dimension', 'id de anuncio')
  column.run('meta_audience_breakdown', 'age', 'Real Ads Insights breakdown value: age bracket.', 'text', 'dimension', 'edad,rango de edad,age')
  column.run('meta_audience_breakdown', 'gender', 'Real Ads Insights breakdown value: male, female or unknown.', 'text', 'dimension', 'género,sexo,gender')
  column.run('meta_audience_breakdown', 'impressions', 'Impressions for this age/gender segment.', 'number', 'measure', 'impresiones')
  column.run('meta_audience_breakdown', 'clicks', 'Clicks for this age/gender segment.', 'number', 'measure', 'clics')
  column.run('meta_audience_breakdown', 'reach', 'Reach for this age/gender segment.', 'number', 'measure', 'alcance,reach')
  column.run('meta_audience_breakdown', 'leads', 'Leads for this age/gender segment, prorated from meta_ad_insights.leads by this segment\'s share of ad impressions (Ads Insights does not natively split leads by age/gender).', 'number', 'measure', 'leads,clientes potenciales')

  column.run('meta_geo_breakdown', 'date', 'Calendar day of the breakdown record.', 'date', 'dimension', 'fecha,day')
  column.run('meta_geo_breakdown', 'campaign_id', 'Campaign id, joins to meta_ad_insights.campaign_id.', 'text', 'dimension', 'id de campaña')
  column.run('meta_geo_breakdown', 'ad_id', 'Ad id, joins to meta_ad_insights.ad_id.', 'text', 'dimension', 'id de anuncio')
  column.run('meta_geo_breakdown', 'country', 'Real Ads Insights breakdown value: country (ISO code).', 'text', 'dimension', 'país,country,pais')
  column.run('meta_geo_breakdown', 'region', 'Real Ads Insights breakdown value: region/state within the country.', 'text', 'dimension', 'región,estado,provincia,region')
  column.run('meta_geo_breakdown', 'city', 'Representative city for this region (one per region, mirrors a city-level breakdown).', 'text', 'dimension', 'ciudad,city')
  column.run('meta_geo_breakdown', 'impressions', 'Impressions for this country/region segment.', 'number', 'measure', 'impresiones')
  column.run('meta_geo_breakdown', 'clicks', 'Clicks for this country/region segment.', 'number', 'measure', 'clics')
  column.run('meta_geo_breakdown', 'spend', 'Spend for this country/region segment.', 'currency', 'measure', 'gasto,inversión')
  column.run('meta_geo_breakdown', 'reach', 'Reach for this country/region segment.', 'number', 'measure', 'alcance,reach')
  column.run('meta_geo_breakdown', 'leads', 'Leads for this country/region segment, derived from actions the same way as meta_ad_insights.leads.', 'number', 'measure', 'leads,prospectos')

  column.run('meta_adsets', 'adset_id', 'Meta ad set id, joins to meta_ad_insights.adset_id.', 'text', 'dimension', 'id de conjunto')
  column.run('meta_adsets', 'adset_name', 'Meta ad set name.', 'text', 'dimension', 'conjunto de anuncios,adset')
  column.run('meta_adsets', 'campaign_id', 'Campaign id this adset belongs to.', 'text', 'dimension', 'id de campaña')
  column.run('meta_adsets', 'age_min', 'Real AdSet.targeting field: minimum age configured by the advertiser.', 'number', 'dimension', 'edad mínima,targeting')
  column.run('meta_adsets', 'age_max', 'Real AdSet.targeting field: maximum age configured by the advertiser.', 'number', 'dimension', 'edad máxima,targeting')
  column.run('meta_adsets', 'genders_json', 'Real AdSet.targeting field `genders` flattened to a JSON array of male/female (both = no gender restriction).', 'text', 'dimension', 'género,targeting')
  column.run('meta_adsets', 'countries_json', 'Real AdSet.targeting field `geo_locations.countries` flattened to a JSON array.', 'text', 'dimension', 'país,targeting,geo_locations')
  column.run('meta_adsets', 'interests_json', 'Real AdSet.targeting field `flexible_spec[].interests` flattened to a JSON array of {id,name}.', 'text', 'dimension', 'intereses,targeting,flexible_spec')
  column.run('meta_adsets', 'targeting_json', 'The raw AdSet.targeting object exactly as the Marketing API would return it (age_min, age_max, genders, geo_locations, flexible_spec).', 'text', 'dimension', 'targeting,configuración de audiencia')
  column.run('meta_adsets', 'optimization_goal', 'Real AdSet field: what the delivery system optimizes for (LEAD_GENERATION, CONVERSATIONS, OFFSITE_CONVERSIONS, LINK_CLICKS).', 'text', 'dimension', 'objetivo de optimización,optimization goal')
  column.run('meta_adsets', 'billing_event', 'Real AdSet field: what you are charged for. Determined by optimization_goal (IMPRESSIONS for LEAD_GENERATION/CONVERSATIONS/OFFSITE_CONVERSIONS, LINK_CLICKS for the LINK_CLICKS goal).', 'text', 'dimension', 'evento de facturación,billing event')
  column.run('meta_adsets', 'attribution_spec_json', 'Real AdSet field `attribution_spec`: JSON array of {event_type, window_days} — the actual attribution window configured for this adset (not simulated).', 'text', 'dimension', 'ventana de atribución,attribution spec')

  const igc = (t, c, d, type, role, syn = '') => column.run(t, c, d, type, role, syn)
  igc('instagram_account_insights', 'date', 'Calendar day of the account insights record.', 'date', 'dimension', 'fecha,day')
  igc('instagram_account_insights', 'ig_user_id', 'Instagram business account id.', 'text', 'dimension', 'cuenta de instagram')
  igc('instagram_account_insights', 'reach', 'Instagram metric reach: unique accounts that saw content that day.', 'number', 'measure', 'alcance,reach')
  igc('instagram_account_insights', 'views', 'Instagram metric views: times content was played or displayed (replaces impressions).', 'number', 'measure', 'visualizaciones,vistas,impresiones,views')
  igc('instagram_account_insights', 'accounts_engaged', 'Instagram metric accounts_engaged.', 'number', 'measure', 'cuentas con interacción')
  igc('instagram_account_insights', 'likes', 'Instagram metric likes across content that day.', 'number', 'measure', 'me gusta,likes')
  igc('instagram_account_insights', 'comments', 'Instagram metric comments across content that day.', 'number', 'measure', 'comentarios')
  igc('instagram_account_insights', 'shares', 'Instagram metric shares across content that day.', 'number', 'measure', 'compartidos')
  igc('instagram_account_insights', 'saves', 'Instagram metric saves across content that day.', 'number', 'measure', 'guardados')
  igc('instagram_account_insights', 'total_interactions', 'Instagram metric total_interactions.', 'number', 'measure', 'interacciones totales')
  igc('instagram_account_insights', 'profile_links_taps', 'Instagram metric profile_links_taps (replaces profile_views).', 'number', 'measure', 'toques en enlaces del perfil')
  igc('instagram_media_insights', 'media_id', 'Instagram media id.', 'text', 'dimension', 'id de publicación')
  igc('instagram_media_insights', 'ig_user_id', 'Instagram business account id, joins to instagram_account_insights.ig_user_id.', 'text', 'dimension', 'cuenta de instagram')
  igc('instagram_media_insights', 'media_type', 'IG Media field media_type: IMAGE, VIDEO or CAROUSEL_ALBUM.', 'text', 'dimension', 'tipo de publicación')
  igc('instagram_media_insights', 'media_product_type', 'IG Media field media_product_type: FEED or REELS in this demo (reels are VIDEO + REELS).', 'text', 'dimension', 'formato,reel,feed')
  igc('instagram_media_insights', 'caption', 'Post caption text.', 'text', 'dimension', 'descripción,caption')
  igc('instagram_media_insights', 'timestamp', 'Post publish timestamp.', 'date', 'dimension', 'fecha de publicación')
  igc('instagram_media_insights', 'permalink', 'IG Media field permalink.', 'text', 'dimension', 'enlace')
  igc('instagram_media_insights', 'like_count', 'IG Media field like_count.', 'number', 'measure', 'me gusta')
  igc('instagram_media_insights', 'comments_count', 'IG Media field comments_count.', 'number', 'measure', 'comentarios')
  igc('instagram_media_insights', 'reach', 'Instagram media metric reach.', 'number', 'measure', 'alcance,reach')
  igc('instagram_media_insights', 'views', 'Instagram media metric views.', 'number', 'measure', 'visualizaciones,vistas,reproducciones,views')
  igc('instagram_media_insights', 'likes', 'Instagram media metric likes.', 'number', 'measure', 'me gusta,likes')
  igc('instagram_media_insights', 'comments', 'Instagram media metric comments.', 'number', 'measure', 'comentarios')
  igc('instagram_media_insights', 'shares', 'Instagram media metric shares.', 'number', 'measure', 'compartidos')
  igc('instagram_media_insights', 'saved', 'Instagram media metric saved (named saves at account level).', 'number', 'measure', 'guardados,saves')
  igc('instagram_media_insights', 'total_interactions', 'Instagram media metric total_interactions.', 'number', 'measure', 'interacciones totales')
  igc('instagram_audience_demographics', 'ig_user_id', 'Instagram business account id.', 'text', 'dimension', 'cuenta de instagram')
  igc('instagram_audience_demographics', 'dimension', 'follower_demographics breakdown: age, gender, country or city. Never filter two dimensions at once.', 'text', 'dimension', 'desglose')
  igc('instagram_audience_demographics', 'value', 'Breakdown value (age bracket, gender F/M/U, country code or city).', 'text', 'dimension', 'edad,género,país,ciudad,age,gender,country,city')
  igc('instagram_audience_demographics', 'followers', 'Followers in this breakdown value.', 'number', 'measure', 'seguidores,followers')
  loadNetworkTables(db) // TikTok, LinkedIn y X (tablas planas desde los mocks de contrato)


  db.prepare('INSERT INTO __bi_relationships (from_table, from_column, to_table, to_column, description) VALUES (?, ?, ?, ?, ?)').run(
    'meta_audience_breakdown', 'ad_id', 'meta_ad_insights', 'ad_id',
    "Each meta_audience_breakdown row is an age/gender slice of a meta_ad_insights ad/day. meta_ad_insights has exactly one row per ad/day already, so a 1:1 join on (date, ad_id) is safe — but if you need a dimension like campaign_name, resolve it first with 'SELECT DISTINCT ad_id, campaign_id, campaign_name FROM meta_ad_insights' to avoid any accidental fan-out.",
  )
  db.prepare('INSERT INTO __bi_relationships (from_table, from_column, to_table, to_column, description) VALUES (?, ?, ?, ?, ?)').run(
    'meta_geo_breakdown', 'ad_id', 'meta_ad_insights', 'ad_id',
    "Each meta_geo_breakdown row is a country/region slice of a meta_ad_insights ad/day. Resolve dimensions like campaign_name first with 'SELECT DISTINCT ad_id, campaign_id, campaign_name FROM meta_ad_insights' before joining, to avoid fan-out.",
  )
  db.prepare('INSERT INTO __bi_relationships (from_table, from_column, to_table, to_column, description) VALUES (?, ?, ?, ?, ?)').run(
    'meta_platform_breakdown', 'ad_id', 'meta_ad_insights', 'ad_id',
    "Each meta_platform_breakdown row is a device/publisher slice of a meta_ad_insights ad/day. Resolve dimensions like campaign_name first with 'SELECT DISTINCT ad_id, campaign_id, campaign_name FROM meta_ad_insights' before joining, to avoid fan-out.",
  )
  db.prepare('INSERT INTO __bi_relationships (from_table, from_column, to_table, to_column, description) VALUES (?, ?, ?, ?, ?)').run(
    'meta_adsets', 'adset_id', 'meta_ad_insights', 'adset_id',
    'meta_adsets has exactly one row per adset_id (targeting config, not time-series). Join to meta_ad_insights on adset_id to see performance for a targeting configuration — meta_ad_insights has many rows per adset_id (one per ad/day), so aggregate it first if you need per-adset totals.',
  )
  db.prepare('INSERT INTO __bi_relationships (from_table, from_column, to_table, to_column, description) VALUES (?, ?, ?, ?, ?)').run(
    'instagram_media_insights', 'ig_user_id', 'instagram_account_insights', 'ig_user_id',
    'Both tables share the same ig_user_id (single demo account) — join only if you need to compare a post date against account-level daily metrics.',
  )

  db.prepare('INSERT INTO __bi_metrics (name, description, expression_sql, format) VALUES (?, ?, ?, ?)').run('meta_spend', 'Total Meta Ads spend.', 'SUM(spend)', 'currency')
  db.prepare('INSERT INTO __bi_metrics (name, description, expression_sql, format) VALUES (?, ?, ?, ?)').run('meta_cpl', 'Meta cost per lead: spend divided by leads. Always use this exact expression.', 'SUM(spend)/NULLIF(SUM(leads),0)', 'currency')
  const metric = db.prepare('INSERT INTO __bi_metrics (name, description, expression_sql, format) VALUES (?, ?, ?, ?)')
  metric.run('meta_ctr', 'Meta click-through rate (%): total clicks over total impressions. Always use this exact expression.', METRICS.ctr, 'percent')
  metric.run('meta_cpc', 'Meta cost per click. Always use this exact expression.', METRICS.cpc, 'currency')
  metric.run('meta_cpm', 'Meta cost per 1000 impressions. Always use this exact expression.', METRICS.cpm, 'currency')
  metric.run('pauta_ctr', 'CTR (%) across ad networks, on pauta_diaria. Always use this exact expression.', METRICS.ctr, 'percent')
  metric.run('pauta_cpc', 'CPC across ad networks, on pauta_diaria. Always use this exact expression.', METRICS.cpc, 'currency')
  metric.run('pauta_cpm', 'CPM across ad networks, on pauta_diaria. Always use this exact expression.', METRICS.cpm, 'currency')
  metric.run('pauta_cpl', 'Cost per lead across ad networks, on pauta_diaria (costo por lead). Excludes spend of networks that do not report leads. Always use this exact expression.', PAUTA_CPL, 'currency')
  db.prepare('INSERT INTO __bi_metrics (name, description, expression_sql, format) VALUES (?, ?, ?, ?)').run('ig_engagement_rate', 'Instagram engagement rate (derived): total_interactions divided by reach. Always use this exact expression.', 'SUM(total_interactions)/NULLIF(SUM(reach),0)', 'number')
  for (const [name, desc] of [['tiktok_ctr', 'TikTok CTR (derived)'], ['linkedin_ctr', 'LinkedIn CTR (derived)']]) {
    db.prepare('INSERT INTO __bi_metrics (name, description, expression_sql, format) VALUES (?, ?, ?, ?)').run(name, `${desc} (%): clicks divided by impressions. Always use this exact expression.`, METRICS.ctr, 'percent')
  }
  db.prepare('INSERT INTO __bi_metrics (name, description, expression_sql, format) VALUES (?, ?, ?, ?)').run('x_engagement_rate', 'X engagement rate (derived): engagements divided by impressions. Always use this exact expression.', 'SUM(engagements)/NULLIF(SUM(impressions),0)', 'number')

  const verifiedQuery = db.prepare('INSERT INTO __bi_verified_queries (question, sql, title, chart) VALUES (?, ?, ?, ?)')

  // Meta — campaign/ad (8)
  verifiedQuery.run('cpl by campaign on meta', 'SELECT campaign_name, SUM(spend)/NULLIF(SUM(leads),0) AS cpl FROM meta_ad_insights GROUP BY campaign_name ORDER BY cpl DESC', 'CPL por campaña (Meta)', 'bar')
  verifiedQuery.run('cpl by ad on meta', "SELECT ad_name || ' (' || adset_name || ')' AS ad_name, campaign_name, SUM(spend)/NULLIF(SUM(leads),0) AS cpl FROM meta_ad_insights GROUP BY ad_id ORDER BY cpl DESC", 'CPL por anuncio (Meta)', 'bar')
  verifiedQuery.run('ads exceeding target cpl by 30 percent', "SELECT ad_name || ' (' || adset_name || ')' AS ad_name, campaign_name, SUM(spend)/NULLIF(SUM(leads),0) AS cpl, AVG(target_cpl) AS target_cpl FROM meta_ad_insights GROUP BY ad_id HAVING cpl > AVG(target_cpl) * 1.3 ORDER BY cpl DESC", 'Anuncios que superan la meta de CPL en 30%', 'table')
  verifiedQuery.run('total spend by campaign on meta', 'SELECT campaign_name, SUM(spend) AS spend FROM meta_ad_insights GROUP BY campaign_name ORDER BY spend DESC', 'Inversión total por campaña (Meta)', 'bar')
  verifiedQuery.run('ctr over time by campaign on meta', `SELECT date, campaign_name, ${METRICS.ctr} AS ctr FROM meta_ad_insights GROUP BY date, campaign_name ORDER BY date`, 'Evolución del CTR por campaña (Meta)', 'line')
  verifiedQuery.run('average cpm by adset on meta', `SELECT adset_name, ${METRICS.cpm} AS cpm FROM meta_ad_insights GROUP BY adset_name ORDER BY cpm DESC`, 'CPM promedio por conjunto de anuncios (Meta)', 'bar')
  verifiedQuery.run('best conversion to lead ratio by campaign on meta', 'SELECT campaign_name, SUM(conversions) * 1.0 / NULLIF(SUM(leads),0) AS conversion_ratio FROM meta_ad_insights GROUP BY campaign_name ORDER BY conversion_ratio DESC', 'Mejor ratio conversiones/leads por campaña (Meta)', 'bar')
  verifiedQuery.run('ads with spend and zero leads on meta', "SELECT ad_name || ' (' || adset_name || ')' AS ad_name, campaign_name, SUM(spend) AS spend, SUM(leads) AS leads FROM meta_ad_insights GROUP BY ad_id HAVING leads = 0 AND spend > 0 ORDER BY spend DESC", 'Anuncios con gasto y cero leads (Meta)', 'table')
  verifiedQuery.run('conversion rate from leads to conversions by campaign on meta', 'SELECT campaign_name, SUM(conversions) * 1.0 / NULLIF(SUM(leads),0) AS conversion_rate FROM meta_ad_insights GROUP BY campaign_name ORDER BY conversion_rate DESC', 'Tasa de conversión leads→conversiones por campaña (Meta)', 'bar')
  verifiedQuery.run('targeting configuration of an adset on meta', 'SELECT adset_name, age_min, age_max, genders_json, countries_json, interests_json FROM meta_adsets', 'Targeting configurado por conjunto de anuncios (Meta)', 'table')
  verifiedQuery.run('spend by device platform on meta', 'SELECT device_platform, SUM(spend) AS spend FROM meta_platform_breakdown GROUP BY device_platform ORDER BY spend DESC', 'Inversión por dispositivo (Meta)', 'bar')
  verifiedQuery.run('cpl by publisher platform on meta', 'SELECT publisher_platform, SUM(spend)/NULLIF(SUM(leads),0) AS cpl FROM meta_platform_breakdown GROUP BY publisher_platform ORDER BY cpl DESC', 'CPL por plataforma de publicación (Meta)', 'bar')

  // Meta — age/gender audience (5)
  verifiedQuery.run('age range with most leads on meta', "SELECT age, SUM(leads) AS leads FROM meta_audience_breakdown GROUP BY age ORDER BY leads DESC", 'Rango de edad que genera más leads (Meta, leads prorrateados por peso de impresiones del breakdown edad/género)', 'bar')
  verifiedQuery.run('gender with best ctr on meta', `SELECT gender, ${METRICS.ctr} AS ctr FROM meta_audience_breakdown GROUP BY gender ORDER BY ctr DESC`, 'Género con mejor CTR (Meta)', 'bar')
  verifiedQuery.run('impressions by age and gender on meta', 'SELECT age, gender, SUM(impressions) AS impressions FROM meta_audience_breakdown GROUP BY age, gender ORDER BY age', 'Impresiones por edad y género (Meta)', 'stacked-bar')
  verifiedQuery.run('best ctr age gender combination on meta', `SELECT age, gender, ${METRICS.ctr} AS ctr FROM meta_audience_breakdown GROUP BY age, gender ORDER BY ctr DESC`, 'Mejor combinación edad+género por CTR (Meta)', 'table')
  verifiedQuery.run('best leads age gender combination on meta', 'SELECT age, gender, SUM(leads) AS leads FROM meta_audience_breakdown GROUP BY age, gender ORDER BY leads DESC', 'Mejor combinación edad+género por leads (Meta)', 'table')
  verifiedQuery.run('average frequency by campaign on meta', 'SELECT campaign_name, SUM(impressions)*1.0/NULLIF(SUM(reach),0) AS frequency FROM meta_ad_insights GROUP BY campaign_name ORDER BY frequency DESC', 'Frecuencia por campaña (Meta)', 'bar')

  // Meta — geography (6)
  verifiedQuery.run('country with most leads on meta', 'SELECT country, SUM(leads) AS leads, SUM(reach) AS reach FROM meta_geo_breakdown GROUP BY country ORDER BY leads DESC', 'País que genera más leads y alcance (Meta)', 'bar')
  verifiedQuery.run('cpl by country on meta', 'SELECT country, SUM(spend)/NULLIF(SUM(leads),0) AS cpl FROM meta_geo_breakdown GROUP BY country ORDER BY cpl DESC', 'CPL por país (Meta)', 'bar')
  verifiedQuery.run('region with best reach on meta', 'SELECT region, country, SUM(reach) AS reach FROM meta_geo_breakdown GROUP BY region, country ORDER BY reach DESC', 'Región con mejor alcance (Meta)', 'horizontal-bar')
  verifiedQuery.run('reach by campaign and country on meta', 'SELECT campaign_id, country, SUM(reach) AS reach FROM meta_geo_breakdown GROUP BY campaign_id, country ORDER BY reach DESC', 'Alcance único por campaña y país (Meta)', 'table')
  verifiedQuery.run('top 5 countries by spend on meta', 'SELECT country, SUM(spend) AS spend FROM meta_geo_breakdown GROUP BY country ORDER BY spend DESC LIMIT 5', 'Top 5 países por inversión (Meta)', 'horizontal-bar')
  verifiedQuery.run('top regions by spend on meta', 'SELECT region, country, SUM(spend) AS spend FROM meta_geo_breakdown GROUP BY region, country ORDER BY spend DESC LIMIT 10', 'Top regiones por inversión (Meta)', 'horizontal-bar')
  verifiedQuery.run('top cities by spend on meta', 'SELECT city, country, SUM(spend) AS spend FROM meta_geo_breakdown GROUP BY city, country ORDER BY spend DESC LIMIT 10', 'Top ciudades por inversión (Meta)', 'horizontal-bar')

  // Instagram — content (6)
  verifiedQuery.run('engagement rate by media type on instagram', 'SELECT media_type, SUM(total_interactions) * 1.0 / NULLIF(SUM(reach),0) AS engagement_rate FROM instagram_media_insights GROUP BY media_type ORDER BY engagement_rate DESC', 'Tasa de engagement por tipo de publicación (Instagram)', 'bar')
  verifiedQuery.run('top instagram media by reach', 'SELECT caption, reach FROM instagram_media_insights ORDER BY reach DESC LIMIT 10', 'Top publicaciones por alcance (Instagram)', 'horizontal-bar')
  verifiedQuery.run('reach over time on instagram', 'SELECT date, reach FROM instagram_account_insights ORDER BY date', 'Alcance diario (Instagram)', 'line')
  verifiedQuery.run('average comments by media type on instagram', 'SELECT media_type, AVG(comments) AS comments FROM instagram_media_insights GROUP BY media_type ORDER BY comments DESC', 'Promedio de comentarios por tipo de contenido (Instagram)', 'bar')
  verifiedQuery.run('views vs saved on reels', "SELECT caption, views, saved FROM instagram_media_insights WHERE media_product_type = 'REELS' ORDER BY views DESC", 'Visualizaciones vs. guardados en reels (Instagram)', 'scatter')
  verifiedQuery.run('top 5 instagram posts by saved', 'SELECT caption, saved FROM instagram_media_insights ORDER BY saved DESC LIMIT 5', 'Top 5 publicaciones por guardados (Instagram)', 'horizontal-bar')

  // Instagram — audience (follower_demographics, one breakdown at a time)
  verifiedQuery.run('country with most followers on instagram', "SELECT value AS country, followers FROM instagram_audience_demographics WHERE dimension = 'country' ORDER BY followers DESC", 'País con más seguidores (Instagram)', 'bar')
  verifiedQuery.run('age range with most followers on instagram', "SELECT value AS age, followers FROM instagram_audience_demographics WHERE dimension = 'age' ORDER BY followers DESC", 'Rango de edad con más seguidores (Instagram)', 'bar')
  verifiedQuery.run('gender breakdown of followers on instagram', "SELECT value AS gender, followers FROM instagram_audience_demographics WHERE dimension = 'gender' ORDER BY followers DESC", 'Género de los seguidores (Instagram)', 'pie')
  verifiedQuery.run('city with most followers on instagram', "SELECT value AS city, followers FROM instagram_audience_demographics WHERE dimension = 'city' ORDER BY followers DESC", 'Ciudad con más seguidores (Instagram)', 'horizontal-bar')
  verifiedQuery.run('total profile links taps on instagram', 'SELECT SUM(profile_links_taps) AS profile_links_taps FROM instagram_account_insights', 'Toques en enlaces del perfil en el periodo (Instagram)', 'kpi')
  verifiedQuery.run('reach of video vs image posts on instagram', "SELECT media_type, AVG(reach) AS reach FROM instagram_media_insights WHERE media_type IN ('VIDEO','IMAGE') GROUP BY media_type", 'Alcance promedio: video vs. imagen (Instagram)', 'bar')

  loadPautaCrm(db, today())

  // Pauta entre redes y CRM
  verifiedQuery.run('inversion leads y cpl por red', `SELECT network, SUM(spend) AS spend, SUM(leads) AS leads, ${PAUTA_CPL} AS cpl FROM pauta_diaria WHERE date BETWEEN :since AND :until GROUP BY network ORDER BY spend DESC`, 'Inversión, leads y CPL por red', 'table')
  verifiedQuery.run('matriculas por zona', "SELECT zona, COUNT(*) AS leads, SUM(estado = 'matriculado') AS matriculas FROM crm_leads WHERE date BETWEEN :since AND :until GROUP BY zona ORDER BY zona", 'Leads y matrículas por zona', 'bar')
  verifiedQuery.run('costo por matricula por campaña', "SELECT campaign_name, SUM(spend) AS spend, SUM(enrollments) AS matriculas, SUM(spend) / NULLIF(SUM(enrollments),0) AS costo_por_matricula FROM pauta_crm WHERE date BETWEEN :since AND :until GROUP BY campaign_name HAVING SUM(spend) IS NOT NULL AND SUM(leads_crm) IS NOT NULL ORDER BY costo_por_matricula", 'Costo por matrícula por campaña', 'table')
  // El total usa solo campañas que cruzan, igual que el Panel.
  verifiedQuery.run('inversion, leads del CRM, matriculas y costo por matricula en total', "WITH c AS (SELECT campaign_name, SUM(spend) AS spend, SUM(leads_crm) AS leads_crm, SUM(enrollments) AS matriculas FROM pauta_crm WHERE date BETWEEN :since AND :until GROUP BY campaign_name) SELECT SUM(spend) AS spend, SUM(leads_crm) AS leads_crm, SUM(matriculas) AS matriculas, SUM(CASE WHEN leads_crm IS NOT NULL THEN spend END) / NULLIF(SUM(CASE WHEN spend IS NOT NULL THEN matriculas END),0) AS costo_por_matricula FROM c", 'Inversión, leads, matrículas y costo por matrícula', 'table')
  verifiedQuery.run('inversion leads del CRM y matriculas por red', "SELECT COALESCE(CASE WHEN instr(networks, ',') THEN 'varias' ELSE networks END, 'sin pauta') AS network, SUM(spend) AS spend, SUM(leads_crm) AS leads_crm, SUM(enrollments) AS matriculas FROM pauta_crm WHERE date BETWEEN :since AND :until GROUP BY 1 ORDER BY spend DESC", 'Inversión, leads del CRM y matrículas por red', 'table')

  return db
}

// ponytail: el demo se siembra una vez a .data/bi.sqlite y se reabre read-only; se resiembra si cambia el día
// (la ventana de datos termina "hoy"). Antes se reconstruía en memoria en cada getter.
const seededPath = resolve(process.cwd(), '.data/bi.sqlite')
const today = () => ecuadorToday()
const SCHEMA_VERSION = 6 // súbelo al cambiar tablas: fuerza a resembrar el mismo día

function seededIsFresh(path) {
  if (!existsSync(path)) return false
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    return db.prepare("SELECT value FROM __seed WHERE key = 'date'").get()?.value === `${SCHEMA_VERSION}:${today()}`
  } catch {
    return false
  } finally {
    db.close()
  }
}

// Al resembrar (cambio de día) se conservan las filas que trajo una sincronización real.
function keepSyncedRows(mem, path) {
  if (!existsSync(path)) return
  const old = new DatabaseSync(path, { readOnly: true })
  try {
    const rows = old.prepare('SELECT * FROM meta_ad_insights WHERE account_id <> ?').all(metaAccountId)
    // `id` lo asigna la base nueva.
    if (rows.length) replaceMetaRows(mem, rows.map(({ id, ...row }) => row))
  } catch (error) {
    // Una base de una versión anterior sin esas tablas no tiene nada que conservar; lo demás se avisa.
    if (!/no such table/.test(error.message)) console.error('No se conservaron las filas sincronizadas:', error.message)
  } finally {
    old.close()
  }
}

export function seedDatabase(path = seededPath) {
  const mem = createDemoDatabase()
  const tmp = `${path}.${process.pid}.tmp`
  try {
    mem.exec('CREATE TABLE __seed (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
    const seed = mem.prepare('INSERT INTO __seed VALUES (?, ?)')
    seed.run('date', `${SCHEMA_VERSION}:${today()}`)
    seed.run('synced_at', new Date().toISOString())
    mkdirSync(dirname(path), { recursive: true })
    keepSyncedRows(mem, path)
    rmSync(tmp, { force: true })
    mem.exec(`VACUUM INTO '${tmp.replaceAll("'", "''")}'`)
    renameSync(tmp, path)
  } finally {
    mem.close()
    rmSync(tmp, { force: true })
  }
  return path
}

export function openDatabase(access = currentAccess()) {
  const path = process.env.BI_SQLITE_PATH
  const custom = path && existsSync(path)
  if (!custom && !seededIsFresh(seededPath)) seedDatabase(seededPath)
  const db = new DatabaseSync(custom ? path : seededPath, { readOnly: true })
  if (access) applyAccess(db, access)
  db.exec(PAUTA_CRM_VIEW)
  return db
}

export function validateSql(sql) {
  if (typeof sql !== 'string' || !sql.trim()) throw new Error('SQL is required.')
  if (sql.includes('/*') || sql.includes('--')) throw new Error('SQL comments are not allowed.')
  const normalized = sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ').trim()
  if (!/^(select|with)\b/i.test(normalized)) throw new Error('Only SELECT queries are allowed.')
  if (normalized.includes(';')) throw new Error('Multiple SQL statements are not allowed.')
  // `main.tabla` saltaría las vistas que recortan por permisos.
  if (/\b(main|temp)["`\]']?\s*\./i.test(normalized)) throw new Error('Schema-qualified table names are not allowed.')
  if (mutation.test(normalized)) throw new Error('The query contains a write or administrative SQL operation.')
  return normalized
}

export function getSchema() {
  const db = openDatabase()
  try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__bi_%' AND name <> '__seed' ORDER BY name").all()
    return tables.map(({ name }) => ({
      name,
      columns: db.prepare(`PRAGMA table_info("${name.replaceAll('"', '""')}")`).all().map((column) => ({ name: column.name, type: column.type, nullable: !column.notnull })),
    }))
  } finally {
    db.close()
  }
}

function likeTerms(query) {
  return String(query || '').toLowerCase().split(/\s+/).map((term) => term.replace(/[^a-z0-9_áéíóúñ-]/gi, '')).filter(Boolean)
}

export function searchBiCatalog(query, limit = 10, { domains } = {}) {
  const allowedDomains = agentDomains(domains)
  const terms = likeTerms(query)
  if (!terms.length) return { tables: [], relationships: [], metrics: [], verifiedQueries: [] }
  const db = openDatabase()
  try {
    const tableMatches = terms.map(() => `(lower(t.name || ' ' || t.description || ' ' || t.domain) LIKE ? OR lower(c.column_name || ' ' || c.description || ' ' || c.synonyms) LIKE ?)`).join(' OR ')
    const tableParams = terms.flatMap((term) => [`%${term}%`, `%${term}%`])
    const matches = db.prepare(`SELECT DISTINCT t.name FROM __bi_tables t LEFT JOIN __bi_columns c ON c.table_name = t.name WHERE (${tableMatches})${domainFilter('t.domain', allowedDomains)} LIMIT ?`).all(...tableParams, ...(allowedDomains ?? []), limit).map(({ name }) => name)
    if (!matches.length) return { tables: [], relationships: [], metrics: [], verifiedQueries: [] }
    const placeholders = matches.map(() => '?').join(', ')
    const tables = db.prepare(`SELECT t.name, t.description, t.domain, json_group_array(json_object('name', c.column_name, 'description', c.description, 'type', c.business_type, 'role', c.role, 'synonyms', c.synonyms)) AS columns FROM __bi_tables t LEFT JOIN __bi_columns c ON c.table_name = t.name WHERE t.name IN (${placeholders}) GROUP BY t.name ORDER BY t.name`).all(...matches).map((table) => ({ ...table, columns: JSON.parse(table.columns).filter((column) => column.name !== null && !isPersonal(column.name)) }))
    const relationships = db.prepare(`SELECT from_table, from_column, to_table, to_column, description FROM __bi_relationships WHERE from_table IN (${placeholders}) OR to_table IN (${placeholders})`).all(...matches, ...matches)
    const metricMatches = terms.map(() => `(lower(name || ' ' || description || ' ' || expression_sql) LIKE ?)`).join(' OR ')
    const metrics = db.prepare(`SELECT name, description, expression_sql, format FROM __bi_metrics WHERE ${metricMatches} LIMIT ?`).all(...terms.map((term) => `%${term}%`), limit)
    const verifiedQueries = db.prepare(`SELECT question, sql, title, chart FROM __bi_verified_queries WHERE ${terms.map(() => 'lower(question || \' \' || sql) LIKE ?').join(' OR ')} LIMIT ?`).all(...terms.map((term) => `%${term}%`), limit)
    return { tables, relationships, metrics, verifiedQueries }
  } finally {
    db.close()
  }
}

export function getMetricDefinitions(names = []) {
  if (!Array.isArray(names) || !names.length) return []
  const db = openDatabase()
  try {
    const placeholders = names.map(() => '?').join(', ')
    return db.prepare(`SELECT name, description, expression_sql, format FROM __bi_metrics WHERE name IN (${placeholders})`).all(...names)
  } finally {
    db.close()
  }
}

// Columnas que identifican a una persona: no salen del servidor hacia el modelo, ni documentadas.
const PERSONAL = /(^|_)(nombres?|apellidos?|full_?name|first_?name|last_?name|e?_?mail|correo|tel[eé]fono|phone|celular|m[oó]vil|whatsapp|c[eé]dula|dni|pasaporte|direcci[oó]n|address|nacimiento|birth_?date)(_|$)/i
const isPersonal = (column) => PERSONAL.test(column)

// Tablas del catálogo que permite la petición y, de cada una, solo las columnas documentadas y no personales.
function agentTables(db, allowedDomains) {
  const names = db.prepare(`SELECT name FROM __bi_tables WHERE 1 = 1${domainFilter('domain', allowedDomains)}`).all(...(allowedDomains ?? []))
  const documented = db.prepare('SELECT column_name AS name FROM __bi_columns WHERE table_name = ?')
  return Object.fromEntries(names.map(({ name }) => {
    const allowed = new Set(['id', ...documented.all(name).map((c) => c.name)])
    const columns = db.prepare('SELECT name, type FROM pragma_table_info(?)').all(name).filter((c) => allowed.has(c.name) && !isPersonal(c.name))
    return [name.toLowerCase(), columns.map(({ name: column, type }) => ({ name: column, type: /^[\w ()]*$/.test(type) ? type : '' }))]
  }).filter(([, columns]) => columns.length))
}

export async function queryDatabase(sql, params, { domains, rows: previewLimit = 100, access = currentAccess(), timeoutMs } = {}) {
  const normalized = validateSql(sql)
  const allowedDomains = agentDomains(domains)
  const previewRows = Math.min(Math.max(Number(previewLimit) || 100, 10), maxRows - 1)
  const db = openDatabase(access)
  let request
  try {
    if (allowedDomains) scopePauta(db, allowedDomains.map((d) => NETWORK_BY_DOMAIN[d]), access)
    request = {
      path: db.location(),
      // Las mismas vistas recortadas de esta conexión, para rehacerlas en el proceso de la consulta.
      setup: db.prepare("SELECT sql FROM temp.sqlite_master WHERE type = 'view' ORDER BY rowid").all().map((v) => v.sql.replace(/^CREATE VIEW/i, 'CREATE TEMP VIEW')),
      tables: agentTables(db, allowedDomains),
      sql: normalized,
      bind: params ? [params] : [],
      limit: Math.min(maxRows, previewRows + 1),
    }
  } finally {
    db.close()
  }
  const { rows, rowCount } = await runSandboxed(request, timeoutMs)
  const safeRows = rows.slice(0, previewRows)
  const columns = safeRows.length ? Object.keys(safeRows[0]).map((name) => ({ name, type: typeof safeRows[0][name] })) : []
  return { rows: safeRows, previewRows: safeRows, rowCount: Number(rowCount), truncated: Number(rowCount) > previewRows, columns }
}

function buildMetaWhere(filters = {}) {
  const clauses = []
  const params = []
  if (filters?.campaignName) { clauses.push('campaign_name = ?'); params.push(filters.campaignName) }
  if (filters?.adsetName) { clauses.push('adset_name = ?'); params.push(filters.adsetName) }
  if (filters?.adName) { clauses.push('ad_name = ?'); params.push(filters.adName) }
  if (!clauses.length) return { where: '', params: [] }
  return { where: `WHERE ${clauses.join(' AND ')}`, params }
}

export function getMetaFilterOptions() {
  const db = openDatabase()
  try {
    const combos = db.prepare('SELECT DISTINCT campaign_name AS campaignName, adset_name AS adsetName, ad_name AS adName, ad_id AS adId FROM meta_ad_insights ORDER BY campaign_name, adset_name, ad_name').all()
    return {
      campaigns: [...new Set(combos.map((c) => c.campaignName))],
      combos,
    }
  } finally {
    db.close()
  }
}

export function getMetaOverview(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildMetaWhere(filters)
    const kpis = db.prepare(`
      SELECT SUM(spend) AS totalSpend, SUM(leads) AS totalLeads, SUM(spend)/NULLIF(SUM(leads),0) AS cpl,
             AVG(target_cpl) AS targetCpl, SUM(conversions) AS conversions,
             CAST(SUM(clicks) AS REAL) * 100 / NULLIF(SUM(impressions),0) AS ctr
      FROM meta_ad_insights ${where}
    `).get(...params)
    const timeseries = db.prepare(`
      SELECT date, campaign_name AS campaignName, SUM(spend) AS spend, SUM(conversions) AS conversions,
             CAST(SUM(impressions) AS REAL) / NULLIF(SUM(reach),0) AS frequency, SUM(spend) / NULLIF(SUM(clicks),0) AS cpc
      FROM meta_ad_insights ${where} GROUP BY date, campaign_name ORDER BY date
    `).all(...params)
    return {
      kpis: {
        totalSpend: kpis.totalSpend || 0,
        totalLeads: kpis.totalLeads || 0,
        cpl: kpis.cpl || 0,
        targetCpl: kpis.targetCpl || 0,
        conversions: kpis.conversions || 0,
        ctr: kpis.ctr || 0,
      },
      timeseries,
    }
  } finally {
    db.close()
  }
}

export function getMetaCreativeRanking(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildMetaWhere(filters)
    const rows = db.prepare(`
      SELECT ad_id AS adId, ad_name AS adName, adset_name AS adsetName, campaign_name AS campaignName,
             SUM(spend) AS spend, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(leads) AS leads,
             SUM(spend)/NULLIF(SUM(leads),0) AS cpl, AVG(target_cpl) AS targetCpl,
             CAST(SUM(clicks) AS REAL) * 100 / NULLIF(SUM(impressions),0) AS ctr,
             SUM(spend) * 1000 / NULLIF(SUM(impressions),0) AS cpm,
             CAST(SUM(impressions) AS REAL) / NULLIF(SUM(reach),0) AS frequency,
             SUM(spend) / NULLIF(SUM(clicks),0) AS cpc, SUM(video_views) AS videoViews, SUM(post_engagement) AS postEngagement,
             SUM(inline_link_clicks) AS inlineLinkClicks, SUM(conversations_started) AS conversationsStarted,
             SUM(first_replies) AS firstReplies, SUM(conversations_replied) AS conversationsReplied
      FROM meta_ad_insights ${where} GROUP BY ad_id ORDER BY spend DESC
    `).all(...params)
    return rows.map((row) => ({ ...row, alert: row.cpl > row.targetCpl * 1.3 }))
  } finally {
    db.close()
  }
}

function joinWhere(where, alias = 'c') {
  return where ? where.replace('campaign_name', `${alias}.campaign_name`).replace('adset_name', `${alias}.adset_name`).replace('ad_name', `${alias}.ad_name`) : ''
}

export function getMetaAudienceBreakdown(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildMetaWhere(filters)
    return db.prepare(`
      SELECT ab.age AS age, ab.gender AS gender,
             SUM(ab.impressions) AS impressions, SUM(ab.clicks) AS clicks, SUM(ab.reach) AS reach, SUM(ab.leads) AS leads
      FROM meta_audience_breakdown ab
      JOIN (SELECT DISTINCT ad_id, campaign_name, adset_name, ad_name FROM meta_ad_insights) c ON c.ad_id = ab.ad_id
      ${joinWhere(where)}
      GROUP BY ab.age, ab.gender ORDER BY ab.age, ab.gender
    `).all(...params)
  } finally {
    db.close()
  }
}

export function getMetaGeoBreakdown(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildMetaWhere(filters)
    return db.prepare(`
      SELECT gb.country AS country, gb.region AS region, gb.city AS city,
             SUM(gb.spend) AS spend, SUM(gb.leads) AS leads, SUM(gb.reach) AS reach
      FROM meta_geo_breakdown gb
      JOIN (SELECT DISTINCT ad_id, campaign_name, adset_name, ad_name FROM meta_ad_insights) c ON c.ad_id = gb.ad_id
      ${joinWhere(where)}
      GROUP BY gb.country, gb.region, gb.city ORDER BY spend DESC
    `).all(...params)
  } finally {
    db.close()
  }
}

export function getMetaPlatformBreakdown(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildMetaWhere(filters)
    return db.prepare(`
      SELECT pb.device_platform AS devicePlatform, pb.publisher_platform AS publisherPlatform,
             SUM(pb.spend) AS spend, SUM(pb.leads) AS leads, SUM(pb.impressions) AS impressions, SUM(pb.clicks) AS clicks
      FROM meta_platform_breakdown pb
      JOIN (SELECT DISTINCT ad_id, campaign_name, adset_name, ad_name FROM meta_ad_insights) c ON c.ad_id = pb.ad_id
      ${joinWhere(where)}
      GROUP BY pb.device_platform, pb.publisher_platform ORDER BY spend DESC
    `).all(...params)
  } finally {
    db.close()
  }
}

export function getMetaOptimizationPerformance(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildMetaWhere(filters)
    const prefixedWhere = joinWhere(where, 'i')
    return db.prepare(`
      SELECT ms.optimization_goal AS optimizationGoal, ms.billing_event AS billingEvent,
             SUM(i.spend) AS spend, SUM(i.leads) AS leads, SUM(i.conversions) AS conversions,
             SUM(i.spend)/NULLIF(SUM(i.leads),0) AS cpl, CAST(SUM(i.conversions) AS REAL)/NULLIF(SUM(i.leads),0) AS conversionRate
      FROM meta_ad_insights i
      JOIN meta_adsets ms ON ms.adset_id = i.adset_id
      ${prefixedWhere}
      GROUP BY ms.optimization_goal, ms.billing_event ORDER BY spend DESC
    `).all(...params)
  } finally {
    db.close()
  }
}

function clamp01(value) {
  return Math.max(0, Math.min(1, value))
}

export function getMetaCommercial(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildMetaWhere(filters)
    const rows = db.prepare(`
      SELECT campaign_name AS campaignName,
             SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(spend) AS spend,
             SUM(leads) AS leads, SUM(conversions) AS conversions, AVG(target_cpl) AS targetCpl,
             SUM(conversations_started) AS conversationsStarted, SUM(first_replies) AS firstReplies, SUM(conversations_replied) AS conversationsReplied
      FROM meta_ad_insights ${where} GROUP BY campaign_name ORDER BY spend DESC
    `).all(...params)
    const scored = rows.map((row) => {
      const cpl = row.leads > 0 ? row.spend / row.leads : 0
      const conversionRate = row.leads > 0 ? row.conversions / row.leads : 0
      const normCost = clamp01((row.targetCpl * 2 - cpl) / (row.targetCpl * 2 - row.targetCpl * 0.5))
      const normConvRate = clamp01(conversionRate / 0.3)
      const normVolume = clamp01(Math.sqrt(row.leads) / Math.sqrt(500))
      const score = Math.round((0.4 * normCost + 0.35 * normConvRate + 0.25 * normVolume) * 100)
      const action = score >= 70 ? 'escalar' : score >= 45 ? 'optimizar' : 'pausar'
      const confidence = row.leads >= 200 && row.spend >= 2000 ? 'alta' : row.leads >= 50 && row.spend >= 500 ? 'media' : 'baja'
      return { ...row, cpl, conversionRate, score, action, confidence }
    })
    const totals = rows.reduce((acc, row) => ({
      spend: acc.spend + row.spend, leads: acc.leads + row.leads, conversions: acc.conversions + row.conversions,
      conversationsStarted: acc.conversationsStarted + row.conversationsStarted, firstReplies: acc.firstReplies + row.firstReplies, conversationsReplied: acc.conversationsReplied + row.conversationsReplied,
    }), { spend: 0, leads: 0, conversions: 0, conversationsStarted: 0, firstReplies: 0, conversationsReplied: 0 })
    const funnel = rows.reduce((acc, row) => ({ impressions: acc.impressions + row.impressions, clicks: acc.clicks + row.clicks, leads: acc.leads + row.leads, conversions: acc.conversions + row.conversions }), { impressions: 0, clicks: 0, leads: 0, conversions: 0 })
    return {
      kpis: {
        totalLeads: totals.leads,
        totalSpend: totals.spend,
        cpl: totals.leads > 0 ? totals.spend / totals.leads : 0,
        conversionRate: totals.leads > 0 ? totals.conversions / totals.leads : 0,
        conversationsStarted: totals.conversationsStarted,
        firstReplies: totals.firstReplies,
        conversationsReplied: totals.conversationsReplied,
      },
      campaigns: scored,
      funnel: [
        { stage: 'Impresiones', value: funnel.impressions },
        { stage: 'Clics', value: funnel.clicks },
        { stage: 'Leads', value: funnel.leads },
        { stage: 'Conversiones', value: funnel.conversions },
      ],
    }
  } finally {
    db.close()
  }
}

export function getMetaAdTargeting(adId) {
  if (!adId) return null
  const db = openDatabase()
  try {
    const adset = db.prepare('SELECT adset_id AS adsetId FROM meta_ad_insights WHERE ad_id = ? LIMIT 1').get(adId)
    if (!adset) return null
    const row = db.prepare('SELECT age_min AS ageMin, age_max AS ageMax, genders_json AS gendersJson, countries_json AS countriesJson, interests_json AS interestsJson, targeting_json AS targetingJson, optimization_goal AS optimizationGoal, billing_event AS billingEvent, attribution_spec_json AS attributionSpecJson FROM meta_adsets WHERE adset_id = ?').get(adset.adsetId)
    if (!row) return null
    return {
      ageMin: row.ageMin,
      ageMax: row.ageMax,
      genders: JSON.parse(row.gendersJson),
      countries: JSON.parse(row.countriesJson),
      interests: JSON.parse(row.interestsJson),
      optimizationGoal: row.optimizationGoal,
      billingEvent: row.billingEvent,
      attributionSpec: JSON.parse(row.attributionSpecJson),
      raw: JSON.parse(row.targetingJson),
    }
  } finally {
    db.close()
  }
}

export function getMetaAdAudienceBreakdown(adId) {
  if (!adId) return []
  const db = openDatabase()
  try {
    return db.prepare('SELECT age, gender, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(reach) AS reach, SUM(leads) AS leads FROM meta_audience_breakdown WHERE ad_id = ? GROUP BY age, gender ORDER BY age, gender').all(adId)
  } finally {
    db.close()
  }
}

export function getMetaAdTimeseries(adId) {
  if (!adId) return []
  const db = openDatabase()
  try {
    return db.prepare(`
      SELECT date, spend, impressions, clicks, leads, conversions, frequency, cpc,
             video_views AS videoViews, post_engagement AS postEngagement, inline_link_clicks AS inlineLinkClicks
      FROM meta_ad_insights WHERE ad_id = ? ORDER BY date
    `).all(adId)
  } finally {
    db.close()
  }
}

export function getMetaAdGeoBreakdown(adId) {
  if (!adId) return []
  const db = openDatabase()
  try {
    return db.prepare('SELECT country, city, SUM(spend) AS spend, SUM(leads) AS leads, SUM(reach) AS reach FROM meta_geo_breakdown WHERE ad_id = ? GROUP BY country, city ORDER BY spend DESC').all(adId)
  } finally {
    db.close()
  }
}

export function getMetaAdPlatformBreakdown(adId) {
  if (!adId) return []
  const db = openDatabase()
  try {
    return db.prepare(`
      SELECT device_platform AS devicePlatform, publisher_platform AS publisherPlatform,
             SUM(spend) AS spend, SUM(leads) AS leads, SUM(impressions) AS impressions, SUM(clicks) AS clicks
      FROM meta_platform_breakdown WHERE ad_id = ? GROUP BY device_platform, publisher_platform ORDER BY spend DESC
    `).all(adId)
  } finally {
    db.close()
  }
}

export function getMetaPeriodComparison(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildMetaWhere(filters)
    const bounds = db.prepare(`SELECT MIN(date) AS minDate, MAX(date) AS maxDate FROM meta_ad_insights ${where}`).get(...params)
    const midpoint = bounds.minDate && bounds.maxDate
      ? new Date((new Date(bounds.minDate).getTime() + new Date(bounds.maxDate).getTime()) / 2).toISOString().slice(0, 10)
      : null
    if (!midpoint) return { midpoint: null, previous: null, current: null }
    const periodClausePrev = where ? `${where} AND date < ?` : 'WHERE date < ?'
    const periodClauseCurr = where ? `${where} AND date >= ?` : 'WHERE date >= ?'
    const previous = db.prepare(`
      SELECT SUM(spend) AS spend, SUM(leads) AS leads, SUM(spend)/NULLIF(SUM(leads),0) AS cpl, SUM(conversions) AS conversions
      FROM meta_ad_insights ${periodClausePrev}
    `).get(...params, midpoint)
    const current = db.prepare(`
      SELECT SUM(spend) AS spend, SUM(leads) AS leads, SUM(spend)/NULLIF(SUM(leads),0) AS cpl, SUM(conversions) AS conversions
      FROM meta_ad_insights ${periodClauseCurr}
    `).get(...params, midpoint)
    return { midpoint, previous: previous?.spend ? previous : null, current: current?.spend ? current : null }
  } finally {
    db.close()
  }
}

const LEVEL_GROUP_COLUMNS = {
  campaign: ['campaign_name'],
  adset: ['campaign_name', 'adset_name'],
  ad: ['campaign_name', 'adset_name', 'ad_name'],
}

export function getMetaExportRows({ level = 'campaign', fields, breakdown = 'none', since, until, campaignName, adsetName, adName }) {
  if (!LEVEL_GROUP_COLUMNS[level]) throw new Error(`Nivel de exportación desconocido: ${level}`)
  const fieldDefs = fields.map((key) => {
    const def = EXPORT_FIELD_BY_KEY[key]
    if (!def) throw new Error(`Campo de exportación desconocido: ${key}`)
    return def
  })

  const allowed = BREAKDOWN_FIELDS[breakdown]
  const missing = allowed && fieldDefs.filter((f) => !allowed.includes(f.key))
  if (missing?.length) throw new Error(`El desglose elegido no incluye: ${missing.map((f) => f.label).join(', ')}.`)

  const db = openDatabase()
  try {
    const groupCols = [...LEVEL_GROUP_COLUMNS[level]]
    const selectCols = [...groupCols]
    const params = []
    let from = 'meta_ad_insights i'
    const where = ['i.date BETWEEN ? AND ?']
    params.push(since, until)
    if (campaignName) {
      where.push('i.campaign_name = ?')
      params.push(campaignName)
    }
    if (adsetName) {
      where.push('i.adset_name = ?')
      params.push(adsetName)
    }
    if (adName) {
      where.push('i.ad_name = ?')
      params.push(adName)
    }

    if (breakdown === 'age_gender') {
      from = 'meta_ad_insights i JOIN meta_audience_breakdown b ON i.date = b.date AND i.ad_id = b.ad_id'
      groupCols.push('b.age', 'b.gender')
      selectCols.push('b.age AS age', 'b.gender AS gender')
    } else if (breakdown === 'country') {
      from = 'meta_ad_insights i JOIN meta_geo_breakdown g ON i.date = g.date AND i.ad_id = g.ad_id'
      groupCols.push('g.country')
      selectCols.push('g.country AS country')
    } else if (breakdown === 'platform') {
      from = 'meta_ad_insights i JOIN meta_platform_breakdown p ON i.date = p.date AND i.ad_id = p.ad_id'
      groupCols.push('p.device_platform', 'p.publisher_platform')
      selectCols.push('p.device_platform AS device_platform', 'p.publisher_platform AS publisher_platform')
    }

    const breakdownAlias = { age_gender: 'b', country: 'g', platform: 'p' }[breakdown]
    const groupByClause = groupCols.map((c) => (c.includes('.') ? c : `i.${c}`)).join(', ')
    const selectClause = [
      ...selectCols.map((c) => (c.includes(' AS ') || c.includes('.') ? c : `i.${c} AS ${c}`)),
      // Con desglose las métricas salen de la tabla del desglose (alias b); si no, del anuncio (alias i).
      ...fieldDefs.map((f) => (f.agg === 'RATIO'
        ? `${metricSql(f.column, 'i.')} AS ${f.key}` // los desgloses no admiten ratios (BREAKDOWN_FIELDS)
        : `${f.agg}(${breakdownAlias ? `${breakdownAlias}.` : 'i.'}${f.column}) AS ${f.key}`)),
    ].join(', ')

    const rows = db.prepare(`
      SELECT ${selectClause}
      FROM ${from}
      WHERE ${where.join(' AND ')}
      GROUP BY ${groupByClause}
      ORDER BY ${groupByClause}
    `).all(...params)

    const headers = [
      ...LEVEL_GROUP_COLUMNS[level],
      ...(breakdown === 'age_gender' ? ['age', 'gender'] : breakdown === 'country' ? ['country'] : breakdown === 'platform' ? ['device_platform', 'publisher_platform'] : []),
      ...fieldDefs.map((f) => f.key),
    ]
    return { headers, rows }
  } finally {
    db.close()
  }
}
