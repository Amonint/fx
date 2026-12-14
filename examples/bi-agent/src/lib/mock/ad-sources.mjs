// Datos SINTÉTICOS de pauta con la forma de cada fuente (lo que devolvería su conector real). Semilla fija:
// solo las fechas se desplazan para terminar «hoy».
import { buildTikTokMock, DEFAULT_END_DATE } from './tiktok-ads.mjs'
import { buildLinkedInDataset } from './linkedin-ads.mjs'
import { buildXWorld, hourMetrics } from './x-ads.mjs'
import { mulberry32 } from './prng.mjs'
import { addDays, daysBetween } from '../today.mjs'
import { STORIES } from '../universidad.mjs'

export const SPAN_DAYS = 243
export const META_ACCOUNT = 'act_1234567890'
// Segunda cuenta de Meta: partición por nivel. Posgrados vive en su propia cuenta; grado y homologación en la primera.
// El mock de la Graph API sigue sirviendo solo la primera (act_1234567890).
export const META_ACCOUNT_POSGRADO = 'act_1234567891'
export const META_ACCOUNTS = [META_ACCOUNT, META_ACCOUNT_POSGRADO]
export const metaAccountOf = (campaignName) => (/POSGRADO|MAESTR/.test(campaignName) ? META_ACCOUNT_POSGRADO : META_ACCOUNT)
export const META_CAMPAIGNS = ['MKT MEL 2026-1 POSGRADOS', 'MKT MAD 2026-1 PREGRADO', 'MKT MEL 2026-1 HOMOLOGACION']
// Objetivo de CPL que fija el equipo de marketing; no es un campo de Meta.
export const TARGET_CPL = { 'MKT MEL 2026-1 POSGRADOS': 14, 'MKT MAD 2026-1 PREGRADO': 9.5, 'MKT MEL 2026-1 HOMOLOGACION': 6 }

const r2 = (v) => Math.round(v * 100) / 100
const byId = (list, key) => new Map(list.map((e) => [e[key], e]))
// Los últimos `days` días cerrados antes de hoy.
const lately = (date, today, days) => date < today && date >= addDays(today, -days)

// Marketing API Insights, level=ad, time_increment=1: números como texto y acciones en `actions`.
export function metaInsights(today) {
  const rand = mulberry32(42)
  const rows = []
  let adId = 5000
  for (const campaignName of META_CAMPAIGNS) {
    const campaignId = `${120210000000000 + META_CAMPAIGNS.indexOf(campaignName)}`
    const adsetCount = 2 + Math.floor(rand() * 2)
    for (let adsetIndex = 0; adsetIndex < adsetCount; adsetIndex++) {
      const adsetId = `${campaignId}${adsetIndex}`
      const adsetName = `AdSet_${adsetIndex + 1}_${campaignName.split(' ').at(-1)}`
      const inefficient = adsetIndex === 0
      for (let adIndex = 0; adIndex < 2; adIndex++) {
        adId++
        for (let day = 0; day < SPAN_DAYS; day++) {
          const date = addDays(today, day - (SPAN_DAYS - 1))
          const impressions = Math.round(800 + rand() * 4000)
          const reach = Math.round(impressions * (0.55 + rand() * 0.2))
          const ctr = 0.01 + rand() * 0.02
          const usualClicks = Math.round(impressions * ctr)
          const spend = r2(usualClicks * (0.4 + rand() * 0.5) * (inefficient ? 1.6 : 1))
          // Historia 2: la misma entrega y el mismo gasto, pero el CTR cae.
          const drop = campaignName === STORIES.ctrDrop.campaign && lately(date, today, STORIES.ctrDrop.days)
          const clicks = drop ? Math.round(usualClicks * STORIES.ctrDrop.factor) : usualClicks
          const leads = Math.max(0, Math.round(clicks * (inefficient ? 0.015 + rand() * 0.01 : 0.05 + rand() * 0.05)))
          const conversions = Math.round(leads * (0.15 + rand() * 0.15))
          const started = Math.max(0, Math.round(clicks * (0.03 + rand() * 0.04)))
          const firstReplies = Math.round(started * (0.7 + rand() * 0.25))
          const replied = Math.round(started * (0.5 + rand() * 0.3))
          const inline = Math.round(clicks * (0.7 + rand() * 0.2))
          const reactions = Math.round(impressions * (0.01 + rand() * 0.02))
          const engagement = Math.round(reactions + clicks * (2 + rand() * 3))
          const views = Math.round(impressions * (0.1 + rand() * 0.25))
          const actions = Object.entries({
            'onsite_conversion.lead_grouped': leads,
            'offsite_conversion.fb_pixel_purchase': conversions,
            'onsite_conversion.messaging_conversation_started_7d': started,
            'onsite_conversion.messaging_first_reply': firstReplies,
            'onsite_conversion.messaging_conversation_replied_7d': replied,
            link_click: inline, post_reaction: reactions, post_engagement: engagement, page_engagement: engagement, video_view: views,
          }).map(([action_type, value]) => ({ action_type, value: String(value) }))
          rows.push({
            date_start: date, date_stop: date, campaign_id: campaignId, campaign_name: campaignName, adset_id: adsetId, adset_name: adsetName,
            ad_id: `${adId}`, ad_name: `Creative_${adsetIndex + 1}_${adIndex + 1}`,
            spend: String(spend), impressions: String(impressions), reach: String(reach), clicks: String(clicks),
            frequency: String(r2(impressions / Math.max(reach, 1))), cpc: String(r2(spend / Math.max(clicks, 1))),
            cpm: String(r2((spend / Math.max(impressions, 1)) * 1000)), ctr: String(r2((clicks / Math.max(impressions, 1)) * 100)),
            actions,
          })
        }
      }
    }
  }
  return rows
}

// Google Ads API (GAQL sobre ad_group_ad): costo en micros. Es pauta pagada, no una red social.
const GOOGLE = [
  // [campaña, canal, grupos, cpm, ctr, leads por clic]
  ['MKT MAD 2027-1 BUSQUEDA DERECHO', 'SEARCH', ['derecho a distancia', 'carrera de derecho'], 22, 0.052, 0.085],
  ['MKT MEL 2027-1 BUSQUEDA MAESTRIA EDUCACION', 'SEARCH', ['maestría en educación', 'posgrado docente'], 28, 0.045, 0.075],
  [STORIES.cheapLead, 'DISPLAY', ['sorteo de becas', 'audiencias amplias'], 3.2, 0.012, 0.14],
]
export function googleAdsRows(today) {
  const rand = mulberry32(77)
  const rows = []
  GOOGLE.forEach(([name, channel, groups, cpm, ctr, leadRate], c) => groups.forEach((group, g) => {
    const adId = `${900000 + c * 100 + g * 10 + 1}`
    for (let day = 0; day < SPAN_DAYS; day++) {
      const date = addDays(today, day - (SPAN_DAYS - 1))
      const impressions = Math.round((channel === 'SEARCH' ? 700 : 4000) * (0.7 + rand() * 0.6))
      const clicks = Math.round(impressions * ctr * (0.85 + rand() * 0.3))
      const cost = Math.round((impressions * cpm * (0.9 + rand() * 0.2)) / 1000 * 1e6)
      // Historia 3: el seguimiento se corta; los clics siguen igual y las conversiones casi desaparecen.
      const cut = name === STORIES.trackingOutage.campaign && lately(date, today, STORIES.trackingOutage.days)
      const conversions = Math.round(clicks * leadRate * (0.8 + rand() * 0.4) * (cut ? STORIES.trackingOutage.factor : 1))
      rows.push({
        customer: /POSGRADO|MAESTR|EDUCACION CONTINUA|WEBINAR/.test(name) ? { id: '5550002222', descriptiveName: 'Universidad Andina Demo · Posgrados', currencyCode: 'USD' } : { id: '5550001111', descriptiveName: 'Universidad Andina Demo · Grado', currencyCode: 'USD' },
        campaign: { id: `${7000 + c}`, name, advertisingChannelType: channel },
        adGroup: { id: `${8000 + c * 10 + g}`, name: group },
        adGroupAd: { ad: { id: adId, name: `${channel === 'SEARCH' ? 'Anuncio de texto' : 'Banner'} ${g + 1}` } },
        segments: { date },
        metrics: { costMicros: String(cost), impressions: String(impressions), clicks: String(clicks), conversions },
      })
    }
  }))
  return rows
}

// TikTok report/integrated/get. ponytail: se arma desde el mock de contrato; solo cambian las fechas.
export function tiktokRows(today) {
  const tt = buildTikTokMock({ days: SPAN_DAYS })
  const ads = byId(tt.ads, 'ad_id')
  const objective = new Map(tt.campaigns.map((c) => [c.campaign_name, c.objective_type]))
  const shift = daysBetween(DEFAULT_END_DATE, today)
  return tt.facts.map((f) => {
    const ad = ads.get(f.ad_id)
    return {
      dimensions: { ad_id: String(f.ad_id), stat_time_day: `${addDays(f.date, shift)} 00:00:00` },
      metrics: {
        advertiser_name: tt.advertiser.name, campaign_id: String(ad.campaign_id ?? ad.campaign_name), campaign_name: ad.campaign_name,
        adgroup_id: String(ad.adgroup_id ?? ad.adgroup_name), adgroup_name: ad.adgroup_name, ad_name: ad.ad_name, objective_type: objective.get(ad.campaign_name),
        spend: String(r2(f.spend_cents / 100)), impressions: String(f.impressions), clicks: String(f.clicks), conversion: String(f.conversion), reach: String(f.reach),
      },
    }
  })
}

const epochDay = (n) => new Date(n * 86400000).toISOString().slice(0, 10)

// LinkedIn adAnalytics por creatividad y día. ponytail: solo cuentas en USD, para no sumar monedas distintas.
export function linkedinRows(today) {
  const li = buildLinkedInDataset()
  const accounts = byId(li.accounts, 'id')
  const groups = byId(li.campaignGroups, 'id')
  const campaigns = byId(li.campaigns, 'id')
  const creatives = byId(li.creatives, 'id')
  const last = Math.max(...li.facts.map((f) => f.day))
  return li.facts.filter((f) => accounts.get(f.accountId).currency === 'USD').map((f) => {
    const date = addDays(today, f.day - last)
    const [year, month, day] = date.split('-').map(Number)
    return {
      dateRange: { start: { year, month, day }, end: { year, month, day } },
      pivotValues: [`urn:li:sponsoredCreative:${f.creativeId}`],
      costInLocalCurrency: String(r2(f.m.costInLocalCurrency / 100000)),
      impressions: f.m.impressions, clicks: f.m.clicks, oneClickLeads: f.m.oneClickLeads,
      entity: {
        accountName: accounts.get(f.accountId).name,
        campaign: { id: String(f.campaignId), name: campaigns.get(f.campaignId).name, objectiveType: campaigns.get(f.campaignId).objectiveType },
        campaignGroup: { id: String(f.groupId), name: groups.get(f.groupId).name },
        creative: { id: String(f.creativeId), name: creatives.get(f.creativeId).name },
      },
    }
  })
}

// X Ads stats por tweet promocionado y día: gasto en micros y sin leads.
export function xRows(today) {
  const x = buildXWorld()
  const end = daysBetween('1970-01-01', '2026-11-22')
  const rows = []
  for (const { account, currency, campaigns, line_items: lineItemList, promoted_tweets: tweets } of Object.values(x.by)) {
    if (currency !== 'USD' || account.deleted) continue
    const lineItems = byId(lineItemList, 'id')
    const xCampaigns = byId(campaigns, 'id')
    for (const tweet of tweets) {
      if (tweet.deleted) continue
      const lineItem = lineItems.get(tweet.line_item_id)
      const campaign = xCampaigns.get(lineItem.campaign_id)
      for (let day = end - 89; day <= end; day++) {
        let spend = 0, impressions = 0, clicks = 0
        for (let h = day * 24; h < (day + 1) * 24; h++) {
          const m = hourMetrics(tweet.id, 'ALL_ON_TWITTER', h)
          spend += m.billed_charge_local_micro
          impressions += m.impressions
          clicks += m.clicks
        }
        rows.push({
          id: String(tweet.tweet_id), date: addDays(epochDay(day), daysBetween(epochDay(end), today)),
          metrics: { billed_charge_local_micro: spend, impressions, clicks },
          entity: { account_name: account.name, campaign_id: String(campaign.id), campaign_name: campaign.name, line_item_id: String(lineItem.id), line_item_name: lineItem.name },
        })
      }
    }
  }
  return rows
}
