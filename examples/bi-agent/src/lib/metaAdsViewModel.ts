// Adaptador Graph API -> payload que consumen las vistas de Meta Ads.
import { graphAll, graphGet, num, action, type GraphRow } from './graphClient'

export type MetaFilters = { campaignName?: string; adsetName?: string; adName?: string }
export type Combo = { campaignName: string; adsetName: string; adName: string; adId: string }

export const ACT = 'act_1234567890'
const DAYS = 243
const REGION_COUNTRY: Record<string, string> = {
  Pichincha: 'EC', Guayas: 'EC', Azuay: 'EC', 'Bogotá D.C.': 'CO', Antioquia: 'CO', Lima: 'PE',
  'Ciudad de México': 'MX', Jalisco: 'MX', Florida: 'US',
}
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const iso = (d: Date) => d.toISOString().slice(0, 10)
const shift = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d }
const range = (fromDaysAgo: number, toDaysAgo = 0) => JSON.stringify({ since: iso(shift(-fromDaysAgo)), until: iso(shift(-toDaysAgo)) })

const LEAD = 'onsite_conversion.lead_grouped'
const PURCHASE = 'omni_purchase'
const STARTED = 'onsite_conversion.messaging_conversation_started_7d'
const FIRST = 'onsite_conversion.messaging_first_reply'
const REPLIED = 'onsite_conversion.messaging_conversation_replied_7d'

function filtering(f: MetaFilters, adId?: string) {
  const list: GraphRow[] = []
  if (f.campaignName) list.push({ field: 'campaign.name', operator: 'EQUAL', value: f.campaignName })
  if (f.adsetName) list.push({ field: 'adset.name', operator: 'EQUAL', value: f.adsetName })
  if (f.adName) list.push({ field: 'ad.name', operator: 'EQUAL', value: f.adName })
  if (adId) list.push({ field: 'ad.id', operator: 'EQUAL', value: adId })
  return list.length ? JSON.stringify(list) : undefined
}

export async function loadFilterOptions(): Promise<{ campaigns: string[]; combos: Combo[] }> {
  const [campaigns, adsets, ads] = await Promise.all([
    graphAll(`${ACT}/campaigns`, { fields: 'id,name' }),
    graphAll(`${ACT}/adsets`, { fields: 'id,name,campaign_id' }),
    graphAll(`${ACT}/ads`, { fields: 'id,name,adset_id' }),
  ])
  const campaignName = new Map(campaigns.map((c) => [c.id, c.name]))
  const adset = new Map(adsets.map((a) => [a.id, a]))
  return {
    campaigns: campaigns.map((c) => c.name),
    combos: ads.map((ad) => ({ campaignName: campaignName.get(adset.get(ad.adset_id)?.campaign_id) ?? '', adsetName: adset.get(ad.adset_id)?.name ?? '', adName: ad.name, adId: ad.id })),
  }
}

const METRICS = 'spend,impressions,clicks,reach,actions'
const leadsOf = (r: GraphRow) => action(r, LEAD)

export async function loadMetaDashboard(filters: MetaFilters, adId?: string) {
  const base = { time_range: range(DAYS - 1), filtering: filtering(filters) }
  const adBase = { time_range: range(DAYS - 1), filtering: filtering(filters, adId) }
  const ins = (params: Record<string, string | undefined>, scope = base) => graphAll(`${ACT}/insights`, { ...scope, ...params })

  const [total, series, ads, camps, age, region, device, publisher, adsetsIns, campaignObjs, adsetObjs, last30, prev30, weeklyIns, placementIns] = await Promise.all([
    ins({ level: 'account', fields: 'spend,impressions,clicks,ctr,actions' }),
    ins({ level: 'campaign', fields: 'campaign_name,spend,impressions,reach,clicks,actions', time_increment: '1' }),
    ins({ level: 'ad', fields: 'ad_id,ad_name,adset_name,campaign_id,campaign_name,spend,impressions,clicks,reach,ctr,cpm,frequency,cpc,actions,inline_link_clicks,quality_ranking,engagement_rate_ranking,conversion_rate_ranking' }),
    ins({ level: 'campaign', fields: 'campaign_id,campaign_name,spend,impressions,clicks,actions,purchase_roas' }),
    ins({ level: 'account', fields: METRICS, breakdowns: 'age,gender' }),
    ins({ level: 'account', fields: METRICS, breakdowns: 'region' }),
    ins({ level: 'account', fields: METRICS, breakdowns: 'device_platform' }),
    ins({ level: 'account', fields: METRICS, breakdowns: 'publisher_platform' }),
    ins({ level: 'adset', fields: 'adset_id,optimization_goal,spend,clicks,actions' }),
    graphAll(`${ACT}/campaigns`, { fields: 'id,x_target_cpl' }),
    graphAll(`${ACT}/adsets`, { fields: 'id,billing_event' }),
    graphAll(`${ACT}/insights`, { level: 'account', fields: 'spend,actions', time_range: range(29), filtering: filtering(filters) }),
    graphAll(`${ACT}/insights`, { level: 'account', fields: 'spend,actions', time_range: range(59, 30), filtering: filtering(filters) }),
    ins({ level: 'account', fields: 'impressions,reach,clicks,ctr,frequency', time_increment: '7' }),
    ins({ level: 'account', fields: 'spend,impressions,clicks,actions', breakdowns: 'publisher_platform,platform_position' }),
  ])

  const target = new Map(campaignObjs.map((c) => [c.id, num(c.x_target_cpl)]))
  const t = total[0] ?? {}
  const rankingRows = ads.map((r) => {
    const spend = num(r.spend); const leads = leadsOf(r); const cpl = leads ? spend / leads : 0; const targetCpl = target.get(r.campaign_id) ?? 0
    return {
      adId: r.ad_id, adName: r.ad_name, adsetName: r.adset_name, campaignName: r.campaign_name,
      spend, impressions: num(r.impressions), clicks: num(r.clicks), leads, cpl, targetCpl, ctr: num(r.ctr), cpm: num(r.cpm),
      frequency: num(r.frequency), cpc: num(r.cpc), videoViews: action(r, 'video_view'), postEngagement: action(r, 'post_engagement'),
      inlineLinkClicks: num(r.inline_link_clicks), conversationsStarted: action(r, STARTED), firstReplies: action(r, FIRST),
      conversationsReplied: action(r, REPLIED),
      engagement_rate_ranking: r.engagement_rate_ranking ?? '', conversion_rate_ranking: r.conversion_rate_ranking ?? '', quality_ranking: r.quality_ranking ?? '', alert: leads > 0 && cpl > targetCpl * 1.3,
    }
  })
  const leadWeighted = rankingRows.reduce((s, r) => s + r.targetCpl * r.leads, 0)
  const totalLeads = leadsOf(t)
  const kpis = {
    totalSpend: num(t.spend), totalLeads, cpl: totalLeads ? num(t.spend) / totalLeads : 0,
    targetCpl: totalLeads ? leadWeighted / rankingRows.reduce((s, r) => s + r.leads, 0) : 0,
    conversions: action(t, PURCHASE), ctr: num(t.ctr),
  }
  const timeseries = series.map((r) => ({
    date: r.date_start, campaignName: r.campaign_name, spend: num(r.spend), conversions: action(r, PURCHASE), leads: leadsOf(r), clicks: num(r.clicks), impressions: num(r.impressions),
    frequency: num(r.reach) ? num(r.impressions) / num(r.reach) : 0, cpc: num(r.clicks) ? num(r.spend) / num(r.clicks) : 0,
  }))

  const bd = (r: GraphRow) => ({ spend: num(r.spend), impressions: num(r.impressions), clicks: num(r.clicks), reach: num(r.reach), leads: leadsOf(r) })
  const audienceBreakdown = age.map((r) => ({ age: r.age, gender: r.gender, ...bd(r) }))
  const geoBreakdown = region.map((r) => ({ country: REGION_COUNTRY[r.region] ?? '', region: r.region, ...bd(r) }))
  const platformBreakdown = [
    ...device.map((r) => ({ devicePlatform: r.device_platform, publisherPlatform: '', ...bd(r) })),
    ...publisher.map((r) => ({ devicePlatform: '', publisherPlatform: r.publisher_platform, ...bd(r) })),
  ]

  const billing = new Map(adsetObjs.map((a) => [a.id, a.billing_event]))
  const byGoal = new Map<string, { optimizationGoal: string; billingEvent: string; spend: number; leads: number; conversions: number }>()
  for (const r of adsetsIns) {
    const key = `${r.optimization_goal}|${billing.get(r.adset_id)}`
    const e = byGoal.get(key) ?? { optimizationGoal: r.optimization_goal, billingEvent: billing.get(r.adset_id), spend: 0, leads: 0, conversions: 0 }
    e.spend += num(r.spend); e.leads += leadsOf(r); e.conversions += action(r, PURCHASE)
    byGoal.set(key, e)
  }
  const optimizationPerformance = [...byGoal.values()].map((e) => ({ ...e, cpl: e.leads ? e.spend / e.leads : 0, conversionRate: e.leads ? e.conversions / e.leads : 0 }))

  const scored = camps.map((r) => {
    const spend = num(r.spend); const leads = leadsOf(r); const conversions = action(r, PURCHASE); const targetCpl = target.get(r.campaign_id) ?? 1
    const cpl = leads ? spend / leads : 0; const conversionRate = leads ? conversions / leads : 0
    const normCost = clamp01((targetCpl * 2 - cpl) / (targetCpl * 2 - targetCpl * 0.5))
    const score = Math.round((0.4 * normCost + 0.35 * clamp01(conversionRate / 0.3) + 0.25 * clamp01(Math.sqrt(leads) / Math.sqrt(500))) * 100)
    return {
      campaignName: r.campaign_name, impressions: num(r.impressions), clicks: num(r.clicks), spend, leads, conversions, targetCpl,
      conversationsStarted: action(r, STARTED), firstReplies: action(r, FIRST), conversationsReplied: action(r, REPLIED),
      cpl, conversionRate, roas: num(r.purchase_roas?.[0]?.value), score, action: score >= 70 ? 'escalar' : score >= 45 ? 'optimizar' : 'pausar',
      confidence: leads >= 200 && spend >= 2000 ? 'alta' : leads >= 50 && spend >= 500 ? 'media' : 'baja',
    }
  }).sort((a, b) => b.spend - a.spend)
  const sum = (k: keyof (typeof scored)[number]) => scored.reduce((s, r) => s + (r[k] as number), 0)
  const commercial = {
    kpis: {
      totalLeads: sum('leads'), totalSpend: sum('spend'), cpl: sum('leads') ? sum('spend') / sum('leads') : 0,
      conversionRate: sum('leads') ? sum('conversions') / sum('leads') : 0, conversationsStarted: sum('conversationsStarted'),
      firstReplies: sum('firstReplies'), conversationsReplied: sum('conversationsReplied'),
    },
    campaigns: scored,
    funnel: [
      { stage: 'Impresiones', value: sum('impressions') }, { stage: 'Clics', value: sum('clicks') },
      { stage: 'Leads', value: sum('leads') }, { stage: 'Conversiones', value: sum('conversions') },
    ],
  }

  const weekly = weeklyIns.map((r) => ({ week: r.date_start, frequency: num(r.frequency), ctr: num(r.ctr) })).sort((a, b) => a.week.localeCompare(b.week))
  const placementBreakdown = placementIns.map((r) => {
    const spend = num(r.spend); const leads = leadsOf(r)
    return { placement: `${r.publisher_platform} · ${r.platform_position}`, spend, leads, cpl: leads ? spend / leads : 0, ctr: num(r.impressions) ? (num(r.clicks) / num(r.impressions)) * 100 : 0 }
  })

  const period = (r?: GraphRow) => {
    if (!r || !num(r.spend)) return null
    const leads = leadsOf(r)
    return { spend: num(r.spend), leads, cpl: leads ? num(r.spend) / leads : 0, conversions: action(r, PURCHASE) }
  }
  const periodComparison = { midpoint: null, previous: period(prev30[0]), current: period(last30[0]) }

  const detail = adId ? await loadAdDetail(adId, adBase) : { adTargeting: null, adAudience: [], adGeo: [], adPlatform: [], adTimeseries: [] }
  return { kpis, timeseries, creativeRanking: rankingRows, audienceBreakdown, geoBreakdown, platformBreakdown, optimizationPerformance, commercial, periodComparison, weekly, placementBreakdown, ...detail }
}

async function loadAdDetail(adId: string, scope: Record<string, string | undefined>) {
  const ad = await graphGet(adId, { fields: 'adset_id' })
  const [adset, aud, geo, device, publisher, daily] = await Promise.all([
    graphGet(ad.adset_id, { fields: 'targeting,optimization_goal,billing_event,attribution_spec' }),
    graphAll(`${ACT}/insights`, { ...scope, level: 'ad', fields: METRICS, breakdowns: 'age,gender' }),
    graphAll(`${ACT}/insights`, { ...scope, level: 'ad', fields: METRICS, breakdowns: 'region' }),
    graphAll(`${ACT}/insights`, { ...scope, level: 'ad', fields: METRICS, breakdowns: 'device_platform' }),
    graphAll(`${ACT}/insights`, { ...scope, level: 'ad', fields: METRICS, breakdowns: 'publisher_platform' }),
    graphAll(`${ACT}/insights`, { ...scope, level: 'ad', fields: 'spend,impressions,reach,clicks,inline_link_clicks,actions', time_increment: '1' }),
  ])
  const bd = (r: GraphRow) => ({ spend: num(r.spend), impressions: num(r.impressions), clicks: num(r.clicks), reach: num(r.reach), leads: leadsOf(r) })
  const tg = adset.targeting ?? {}
  const genderName: Record<number, string> = { 1: 'male', 2: 'female' }
  return {
    adTargeting: {
      ageMin: tg.age_min, ageMax: tg.age_max, genders: (tg.genders ?? []).map((g: number) => genderName[g]).filter(Boolean),
      countries: tg.geo_locations?.countries ?? [], interests: tg.flexible_spec?.[0]?.interests ?? [],
      optimizationGoal: adset.optimization_goal, billingEvent: adset.billing_event,
      attributionSpec: adset.attribution_spec ?? [], raw: tg,
    },
    adAudience: aud.map((r) => ({ age: r.age, gender: r.gender, ...bd(r) })),
    adGeo: geo.map((r) => ({ country: REGION_COUNTRY[r.region] ?? '', region: r.region, ...bd(r) })),
    adPlatform: [
      ...device.map((r) => ({ devicePlatform: r.device_platform, publisherPlatform: '', ...bd(r) })),
      ...publisher.map((r) => ({ devicePlatform: '', publisherPlatform: r.publisher_platform, ...bd(r) })),
    ],
    adTimeseries: daily.map((r) => ({
      date: r.date_start, spend: num(r.spend), impressions: num(r.impressions), clicks: num(r.clicks), leads: leadsOf(r),
      conversions: action(r, PURCHASE), frequency: num(r.reach) ? num(r.impressions) / num(r.reach) : 0,
      cpc: num(r.clicks) ? num(r.spend) / num(r.clicks) : 0, videoViews: action(r, 'video_view'),
      postEngagement: action(r, 'post_engagement'), inlineLinkClicks: num(r.inline_link_clicks),
    })),
  }
}

// Resumen para la lista de cuentas.
export async function loadMetaSummary() {
  const [r] = await graphAll(`${ACT}/insights`, { level: 'account', fields: 'spend,actions', time_range: range(DAYS - 1) })
  const leads = leadsOf(r ?? {})
  return { totalSpend: num(r?.spend), cpl: leads ? num(r.spend) / leads : 0 }
}
