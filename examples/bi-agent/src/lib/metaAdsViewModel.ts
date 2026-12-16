// Adaptador Graph API -> detalle de Meta (creatividades, audiencia y anuncio) para el periodo pedido.
// Totales, comparación y costos del CRM salen de /api/overview, no de aquí.
import { graphAll, graphGet, num, action, type GraphRow } from './graphClient.ts'

const ACT = 'act_1234567890'
const REGION_COUNTRY: Record<string, string> = {
  Pichincha: 'EC', Guayas: 'EC', Azuay: 'EC', 'Bogotá D.C.': 'CO', Antioquia: 'CO', Lima: 'PE',
  'Ciudad de México': 'MX', Jalisco: 'MX', Florida: 'US',
}

const LEAD = 'onsite_conversion.lead_grouped'
const PURCHASE = 'omni_purchase'
const STARTED = 'onsite_conversion.messaging_conversation_started_7d'
const FIRST = 'onsite_conversion.messaging_first_reply'
const REPLIED = 'onsite_conversion.messaging_conversation_replied_7d'

const METRICS = 'spend,impressions,clicks,reach,actions'
const leadsOf = (r: GraphRow) => action(r, LEAD)
const bd = (r: GraphRow) => ({ spend: num(r.spend), impressions: num(r.impressions), clicks: num(r.clicks), reach: num(r.reach), leads: leadsOf(r) })

export async function loadMetaDashboard(range: { since: string; until: string }, adId?: string) {
  const scope = { time_range: JSON.stringify({ since: range.since, until: range.until }) }
  const ins = (params: Record<string, string>) => graphAll(`${ACT}/insights`, { ...scope, ...params })

  const [ads, age, region, campaignObjs, weeklyIns, placementIns] = await Promise.all([
    ins({ level: 'ad', fields: 'ad_id,ad_name,adset_name,campaign_id,campaign_name,spend,impressions,clicks,reach,ctr,cpm,frequency,cpc,actions,inline_link_clicks,quality_ranking,engagement_rate_ranking,conversion_rate_ranking' }),
    ins({ level: 'account', fields: METRICS, breakdowns: 'age,gender' }),
    ins({ level: 'account', fields: METRICS, breakdowns: 'region' }),
    graphAll(`${ACT}/campaigns`, { fields: 'id,x_target_cpl' }),
    ins({ level: 'account', fields: 'impressions,reach,clicks,ctr,frequency', time_increment: '7' }),
    ins({ level: 'account', fields: 'spend,impressions,clicks,actions', breakdowns: 'publisher_platform,platform_position' }),
  ])

  const target = new Map(campaignObjs.map((c) => [c.id, num(c.x_target_cpl)]))
  const creativeRanking = ads.map((r) => {
    const spend = num(r.spend); const leads = leadsOf(r); const cpl = leads ? spend / leads : 0; const targetCpl = target.get(r.campaign_id) ?? 0
    return {
      adId: r.ad_id, adName: r.ad_name, adsetName: r.adset_name, campaignName: r.campaign_name,
      spend, impressions: num(r.impressions), clicks: num(r.clicks), leads, cpl, targetCpl, ctr: num(r.ctr), cpm: num(r.cpm),
      frequency: num(r.frequency), cpc: num(r.cpc), videoViews: action(r, 'video_view'), postEngagement: action(r, 'post_engagement'),
      inlineLinkClicks: num(r.inline_link_clicks), conversationsStarted: action(r, STARTED), firstReplies: action(r, FIRST),
      conversationsReplied: action(r, REPLIED),
      engagement_rate_ranking: r.engagement_rate_ranking ?? '', conversion_rate_ranking: r.conversion_rate_ranking ?? '', quality_ranking: r.quality_ranking ?? '', alert: leads > 0 && targetCpl > 0 && cpl > targetCpl * 1.3,
    }
  })
  const leads = creativeRanking.reduce((s, r) => s + r.leads, 0)
  const targetCpl = leads ? creativeRanking.reduce((s, r) => s + r.targetCpl * r.leads, 0) / leads : 0

  const weekly = weeklyIns.map((r) => ({ week: r.date_start, frequency: num(r.frequency), ctr: num(r.ctr) })).sort((a, b) => a.week.localeCompare(b.week))
  const placementBreakdown = placementIns.map((r) => {
    const spend = num(r.spend); const leads = leadsOf(r)
    return { placement: `${r.publisher_platform} · ${r.platform_position}`, spend, leads, cpl: leads ? spend / leads : 0, ctr: num(r.impressions) ? (num(r.clicks) / num(r.impressions)) * 100 : 0 }
  })
  const audienceBreakdown = age.map((r) => ({ age: r.age, gender: r.gender, ...bd(r) }))
  const geoBreakdown = region.map((r) => ({ country: REGION_COUNTRY[r.region] ?? '', region: r.region, ...bd(r) }))

  const detail = adId
    ? await loadAdDetail(adId, { ...scope, filtering: JSON.stringify([{ field: 'ad.id', operator: 'EQUAL', value: adId }]) })
    : { adTargeting: null, adAudience: [], adGeo: [], adPlatform: [], adTimeseries: [] }
  return { targetCpl, creativeRanking, audienceBreakdown, geoBreakdown, weekly, placementBreakdown, ...detail }
}

async function loadAdDetail(adId: string, scope: Record<string, string>) {
  const ad = await graphGet(adId, { fields: 'adset_id' })
  const [adset, aud, geo, device, publisher, daily] = await Promise.all([
    graphGet(ad.adset_id, { fields: 'targeting,optimization_goal,billing_event,attribution_spec' }),
    graphAll(`${ACT}/insights`, { ...scope, level: 'ad', fields: METRICS, breakdowns: 'age,gender' }),
    graphAll(`${ACT}/insights`, { ...scope, level: 'ad', fields: METRICS, breakdowns: 'region' }),
    graphAll(`${ACT}/insights`, { ...scope, level: 'ad', fields: METRICS, breakdowns: 'device_platform' }),
    graphAll(`${ACT}/insights`, { ...scope, level: 'ad', fields: METRICS, breakdowns: 'publisher_platform' }),
    graphAll(`${ACT}/insights`, { ...scope, level: 'ad', fields: 'spend,impressions,reach,clicks,inline_link_clicks,actions', time_increment: '1' }),
  ])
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
