// Un conector por fuente: {id, status(), pull({since, until, cursor}) -> {rows, cursor, pulledAt}}, con las filas
// en la forma de la fuente. El conector real (o comprado) debe pasar assertContract igual que el simulado.
import { mapMetaInsightRow } from './sync/metaInsightRows.mjs'
import { googleAdsRows, linkedinRows, META_ACCOUNT, metaAccountOf, metaInsights, tiktokRows, xRows } from './mock/ad-sources.mjs'
import { buildHubspot } from './mock/hubspot.mjs'

const number = (v) => Number(v) || 0
const iso = ({ year, month, day }) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

// Fila de la fuente -> hecho de pauta común (red, ids, día, gasto en USD, impresiones, clics, leads o null).
const fact = (network, ids, m) => ({ network, objective: null, reach: m.reach == null ? null : number(m.reach), ...ids, spend: m.spend, impressions: number(m.impressions), clicks: number(m.clicks), leads: m.leads == null ? null : number(m.leads) })

export const NORMALIZE = {
  meta: (row) => {
    const m = mapMetaInsightRow(row, META_ACCOUNT)
    return fact('meta', { date: m.date, account_name: metaAccountOf(m.campaign_name), campaign_id: m.campaign_id, campaign_name: m.campaign_name, adset_id: m.adset_id, adset_name: m.adset_name, ad_id: m.ad_id, ad_name: m.ad_name }, m)
  },
  google: ({ customer, campaign, adGroup, adGroupAd, segments, metrics }) => fact('google', {
    date: segments.date, account_name: customer.descriptiveName, campaign_id: campaign.id, campaign_name: campaign.name,
    adset_id: adGroup.id, adset_name: adGroup.name, ad_id: adGroupAd.ad.id, ad_name: adGroupAd.ad.name,
  }, { spend: number(metrics.costMicros) / 1e6, impressions: metrics.impressions, clicks: metrics.clicks, leads: Math.round(metrics.conversions) }),
  tiktok: ({ dimensions, metrics: m }) => fact('tiktok', {
    date: dimensions.stat_time_day.slice(0, 10), account_name: m.advertiser_name, campaign_id: m.campaign_id, campaign_name: m.campaign_name,
    adset_id: m.adgroup_id, adset_name: m.adgroup_name, ad_id: dimensions.ad_id, ad_name: m.ad_name, objective: m.objective_type ?? null,
  }, { spend: number(m.spend), impressions: m.impressions, clicks: m.clicks, leads: m.conversion, reach: m.reach }),
  linkedin: ({ dateRange, entity: e, costInLocalCurrency, impressions, clicks, oneClickLeads }) => fact('linkedin', {
    date: iso(dateRange.start), account_name: e.accountName, campaign_id: e.campaign.id, campaign_name: e.campaign.name,
    adset_id: e.campaignGroup.id, adset_name: e.campaignGroup.name, ad_id: e.creative.id, ad_name: e.creative.name, objective: e.campaign.objectiveType ?? null,
  }, { spend: number(costInLocalCurrency), impressions, clicks, leads: oneClickLeads }),
  x: ({ id, date, metrics: m, entity: e }) => fact('x', {
    date, account_name: e.account_name, campaign_id: e.campaign_id, campaign_name: e.campaign_name,
    adset_id: e.line_item_id, adset_name: e.line_item_name, ad_id: id, ad_name: `tweet ${id}`,
  }, { spend: number(m.billed_charge_local_micro) / 1e6, impressions: m.impressions, clicks: m.clicks, leads: null }),
}

// Qué trae cada fila de la fuente: ruta -> tipo.
export const SHAPES = {
  meta: { date_start: 'string', campaign_id: 'string', campaign_name: 'string', adset_id: 'string', ad_id: 'string', spend: 'string', impressions: 'string', clicks: 'string', actions: 'object' },
  google: { 'customer.currencyCode': 'string', 'campaign.id': 'string', 'adGroup.id': 'string', 'adGroupAd.ad.id': 'string', 'segments.date': 'string', 'metrics.costMicros': 'string', 'metrics.impressions': 'string', 'metrics.clicks': 'string', 'metrics.conversions': 'number' },
  tiktok: { 'dimensions.ad_id': 'string', 'dimensions.stat_time_day': 'string', 'metrics.campaign_id': 'string', 'metrics.spend': 'string', 'metrics.impressions': 'string', 'metrics.clicks': 'string', 'metrics.conversion': 'string' },
  linkedin: { 'dateRange.start.year': 'number', pivotValues: 'object', costInLocalCurrency: 'string', impressions: 'number', clicks: 'number', oneClickLeads: 'number', 'entity.campaign.id': 'string' },
  x: { id: 'string', date: 'string', 'metrics.billed_charge_local_micro': 'number', 'metrics.impressions': 'number', 'metrics.clicks': 'number', 'entity.campaign_id': 'string' },
  hubspot: { objectType: 'string', id: 'string', 'properties.hs_object_id': 'string', 'properties.createdate': 'string' },
}

const ADS = { meta: metaInsights, google: googleAdsRows, tiktok: tiktokRows, linkedin: linkedinRows, x: xRows }
const inRange = (date, since, until) => (!since || date >= since) && (!until || date <= until)

const mock = (id, kind, all, dateOf) => ({
  id,
  status: () => ({ id, kind, mode: 'mock', ready: true }),
  pull: ({ since, until } = {}) => ({ rows: all().filter((row) => inRange(dateOf(row), since, until)), cursor: null, pulledAt: new Date().toISOString() }),
})

// Conectores simulados que terminan en `today`. HubSpot nace de los leads que reportó la pauta.
export function mockConnectors(today) {
  const cache = {}
  const rows = (id) => (cache[id] ??= ADS[id](today))
  const ads = Object.keys(ADS).map((id) => mock(id, 'ads', () => rows(id), (row) => NORMALIZE[id](row).date))
  const hubspot = mock('hubspot', 'crm', () => (cache.hubspot ??= buildHubspot(Object.keys(ADS).flatMap((id) => rows(id).map(NORMALIZE[id])), today)),
    (row) => row.properties.createdate.slice(0, 10))
  return Object.fromEntries([...ads, hubspot].map((c) => [c.id, c]))
}

const at = (row, path) => path.split('.').reduce((value, key) => value?.[key], row)

// La prueba de contrato: la misma para el simulado y para el real. Lanza al primer incumplimiento.
export async function assertContract(connector, { since, until }) {
  const { id } = connector
  const fail = (message) => { throw new Error(`Conector ${id}: ${message}`) }
  if (!SHAPES[id]) fail('fuente desconocida')
  const status = connector.status()
  if (status.id !== id || !['ads', 'crm'].includes(status.kind)) fail('status() inválido')
  const rows = []
  let cursor = null
  do {
    const page = await connector.pull({ since, until, cursor })
    if (!Array.isArray(page?.rows) || Number.isNaN(Date.parse(page.pulledAt))) fail('pull() debe devolver {rows, cursor, pulledAt}')
    rows.push(...page.rows)
    cursor = page.cursor ?? null
  } while (cursor)
  const keys = new Set()
  for (const row of rows) {
    // Los toques de campañas de HubSpot (correo, WhatsApp, eventos) viajan junto a contactos y negocios.
    if (id === 'hubspot' && row.objectType === 'touches') { keys.add(`touches|${row.id}`); continue }
    for (const [path, type] of Object.entries(SHAPES[id])) if (typeof at(row, path) !== type) fail(`falta «${path}» (${type})`)
    if (id === 'hubspot') {
      if (!['contacts', 'deals'].includes(row.objectType)) fail('objectType debe ser contacts o deals')
      keys.add(`${row.objectType}|${row.id}`)
      continue
    }
    const f = NORMALIZE[id](row)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date) || !inRange(f.date, since, until)) fail(`fecha fuera de rango: ${f.date}`)
    if (!(f.spend >= 0) || !(f.impressions >= f.clicks) || (f.leads !== null && !(f.clicks >= f.leads))) fail(`cifras incoherentes en ${f.date} ${f.ad_id}`)
    keys.add(`${f.date}|${f.ad_id}`)
  }
  if (keys.size !== rows.length) fail('hay filas repetidas con la misma clave')
  return rows.length
}
