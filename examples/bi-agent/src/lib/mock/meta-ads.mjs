// Mock determinista de Meta Marketing API (contrato: meta-api-endpoints.md §4, §5, §7).
// Columnas con el nombre técnico de la API. Campos que no existen en Meta llevan prefijo x_.
import { mulberry32, allocate } from './prng.mjs'
import { ecuadorToday } from '../today.mjs'

export const ACCOUNT_ID = 'act_1234567890'
export const ACCOUNT_NUMERIC_ID = '1234567890'
export const IG_USER_ID = '17841400000000000'
export const PAGE_ID = '104000000000001'

const CAMPAIGNS = [
  { name: 'MKT MEL 2026-1 POSGRADOS', objective: 'OUTCOME_LEADS', targetCpl: 14, dailyBudget: 9000 },
  { name: 'MKT MAD 2026-1 PREGRADO', objective: 'OUTCOME_LEADS', targetCpl: 9.5, dailyBudget: 7000 },
  { name: 'MKT MEL 2026-1 HOMOLOGACION', objective: 'OUTCOME_LEADS', targetCpl: 6, dailyBudget: 4000 },
]

// Valores de dimensión y su calidad relativa para acciones de conversión.
export const AGES = { '18-24': 0.9, '25-34': 1.3, '35-44': 1.0, '45-54': 0.7, '55-64': 0.5, '65+': 0.3 }
export const GENDERS = { male: 0.95, female: 1.05, unknown: 0.4 }
// La universidad pauta en Ecuador: las provincias son las de las ciudades del CRM.
const GEO = {
  EC: { w: 1, regions: ['Pichincha', 'Guayas', 'Azuay', 'Loja', 'Manabí', 'El Oro', 'Tungurahua', 'Imbabura'] },
}
const POSITIONS = {
  facebook: { w: 1.0, positions: { feed: 1, video_feeds: 0.4, facebook_stories: 0.3, marketplace: 0.15, right_hand_column: 0.1 } },
  instagram: { w: 1.15, positions: { stream: 1, story: 0.6, reels: 0.7, explore: 0.2 } },
  messenger: { w: 0.8, positions: { messenger_inbox: 1 } },
  audience_network: { w: 0.4, positions: { classic: 1 } },
}
const IMPRESSION_DEVICES = { iphone: 1.2, android_smartphone: 1.0, desktop: 0.6, ipad: 0.5 }
const DEVICE_PLATFORMS = { mobile_app: 1.1, mobile_web: 0.8, desktop: 0.6 }

// Cada conjunto hoja lista las columnas de desglose que llena. El servidor Graph agrega
// cualquier combinación válida (§5.3) sumando sobre la hoja que la contiene.
export const BREAKDOWN_LEAVES = {
  '': [],
  'age,gender': ['age', 'gender'],
  country: ['country'],
  region: ['country', 'region'],
  'publisher_platform,platform_position': ['publisher_platform', 'platform_position'],
  'publisher_platform,impression_device': ['publisher_platform', 'impression_device'],
  'publisher_platform,device_platform': ['publisher_platform', 'device_platform'],
}

// Métricas aditivas (se reparten entre segmentos conservando la suma exacta).
export const ADDITIVE = [
  'impressions', 'clicks', 'unique_clicks', 'inline_link_clicks', 'outbound_clicks', 'spend_cents',
  'actions_link_click', 'actions_landing_page_view', 'actions_post_engagement', 'actions_page_engagement',
  'actions_post_reaction', 'actions_comment', 'actions_video_view', 'actions_lead', 'actions_purchase',
  'actions_messaging_conversation_started_7d', 'actions_messaging_first_reply',
  'actions_messaging_conversation_replied_7d', 'action_values_purchase_cents',
]
const CONVERSION_METRICS = new Set([
  'actions_lead', 'actions_purchase', 'actions_messaging_conversation_started_7d', 'actions_messaging_first_reply',
  'actions_messaging_conversation_replied_7d', 'action_values_purchase_cents',
])

const iso = (d) => d.toISOString().slice(0, 19) + '+0000'
const day = (d) => d.toISOString().slice(0, 10)

// `facts` (filas de meta_ad_insights) fija la estructura y las cifras base; así el panel de Meta, el chat y la
// exportación salen de los mismos datos. Sin `facts` el mock genera las suyas.
export function buildMetaAdsMock({ days = 243, today = new Date(), facts = null } = {}) {
  const factOf = new Map(facts?.map((f) => [`${f.adId}|${f.date}`, f]))
  const start = new Date(`${ecuadorToday(today)}T00:00:00Z`)
  start.setUTCDate(start.getUTCDate() - (days - 1))
  const dateAt = (i) => { const d = new Date(start); d.setUTCDate(d.getUTCDate() + i); return d }
  const created = iso(new Date(start.getTime() - 30 * 86400000))

  const rand = mulberry32(42)
  const objRand = mulberry32(31)

  const account = {
    id: ACCOUNT_ID, account_id: ACCOUNT_NUMERIC_ID, name: 'Oderbiz Educación (demo)', account_status: 1,
    currency: 'USD', timezone_id: 67, timezone_name: 'America/Guayaquil', timezone_offset_hours_utc: -5,
    amount_spent: '0', balance: '0', spend_cap: '0', min_daily_budget: 100, disable_reason: 0, is_personal: 0,
    business: JSON.stringify({ id: '9988776655', name: 'Oderbiz S.A.' }), created_time: created,
  }

  const campaigns = []; const adsets = []; const ads = []; const creatives = []
  let adSeq = 5000

  CAMPAIGNS.forEach((c, ci) => {
    const campaignId = `${120210000000000 + ci}`
    campaigns.push({
      id: campaignId, account_id: ACCOUNT_NUMERIC_ID, name: c.name, objective: c.objective, status: 'ACTIVE',
      configured_status: 'ACTIVE', effective_status: 'ACTIVE', buying_type: 'AUCTION',
      bid_strategy: 'LOWEST_COST_WITHOUT_CAP', daily_budget: String(c.dailyBudget), budget_remaining: String(Math.round(c.dailyBudget * 0.4)),
      special_ad_categories: '[]', start_time: created, created_time: created, updated_time: iso(dateAt(days - 1)),
      x_target_cpl: c.targetCpl,
    })
    const factAdsets = facts && new Map(facts.filter((f) => f.campaignName === c.name).map((f) => [f.adsetId, f.adsetName]))
    const adsetCount = factAdsets ? factAdsets.size : 2 + Math.floor(rand() * 2)
    for (let si = 0; si < adsetCount; si++) {
      const adsetId = `${campaignId}${si}`
      const adsetName = factAdsets?.get(adsetId) ?? `AdSet_${si + 1}_${c.name.split('_')[0]}`
      const inefficient = si === 0
      const ageMin = [18, 25][Math.floor(objRand() * 2)]
      const ageMax = Math.min(65, ageMin + 10 + Math.floor(objRand() * 20))
      const genders = objRand() < 0.3 ? [1] : objRand() < 0.6 ? [2] : [1, 2]
      const countries = ['EC']; objRand() // se conserva la secuencia del generador
      const goal = objRand() < 0.7 ? (inefficient ? 'LINK_CLICKS' : 'LEAD_GENERATION') : ['LEAD_GENERATION', 'CONVERSATIONS', 'OFFSITE_CONVERSIONS', 'LINK_CLICKS'][Math.floor(objRand() * 4)]
      const targeting = {
        age_min: ageMin, age_max: ageMax, genders, geo_locations: { countries },
        publisher_platforms: ['facebook', 'instagram'], device_platforms: ['mobile', 'desktop'],
        flexible_spec: [{ interests: ['Educación online', 'Becas y financiamiento', 'Desarrollo profesional', 'Tecnología'].slice(0, 2 + Math.floor(objRand() * 2)).map((name, k) => ({ id: `600${adsetId}${k}`, name })) }],
      }
      adsets.push({
        id: adsetId, account_id: ACCOUNT_NUMERIC_ID, campaign_id: campaignId, name: adsetName, status: 'ACTIVE',
        effective_status: 'ACTIVE', optimization_goal: goal, billing_event: goal === 'LINK_CLICKS' ? 'LINK_CLICKS' : 'IMPRESSIONS',
        bid_strategy: 'LOWEST_COST_WITHOUT_CAP', daily_budget: String(Math.round(c.dailyBudget / adsetCount)),
        targeting: JSON.stringify(targeting), destination_type: goal === 'CONVERSATIONS' ? 'MESSENGER' : 'WEBSITE',
        promoted_object: JSON.stringify({ page_id: PAGE_ID }),
        attribution_spec: JSON.stringify([{ event_type: 'CLICK_THROUGH', window_days: 7 }, { event_type: 'VIEW_THROUGH', window_days: 1 }]),
        learning_stage_info: JSON.stringify({ status: 'SUCCESS', attribution_windows: ['7d_click', '1d_view'] }),
        start_time: created, created_time: created, updated_time: iso(dateAt(days - 1)), x_inefficient: inefficient ? 1 : 0,
      })
      for (let ai = 0; ai < 2; ai++) {
        adSeq++
        const adId = `${adSeq}`
        const creativeId = `${230000000000 + adSeq}`
        creatives.push({
          id: creativeId, account_id: ACCOUNT_NUMERIC_ID, name: `Creative_${si + 1}_${ai + 1}`, status: 'ACTIVE',
          title: ['Tu posgrado, tu futuro', 'Becas disponibles', 'Admisiones abiertas'][(si + ai) % 3],
          body: 'Conoce el programa y solicita información hoy.', call_to_action_type: 'LEARN_MORE',
          object_type: 'SHARE', thumbnail_url: `https://mock.cdn/thumb/${creativeId}.jpg`,
          image_url: `https://mock.cdn/img/${creativeId}.jpg`, instagram_user_id: IG_USER_ID,
          object_story_spec: JSON.stringify({ page_id: PAGE_ID, link_data: { link: 'https://oderbiz.example/programa', message: 'Conoce el programa' } }),
        })
        ads.push({
          id: adId, account_id: ACCOUNT_NUMERIC_ID, adset_id: adsetId, campaign_id: campaignId, name: `Creative_${si + 1}_${ai + 1}`,
          status: 'ACTIVE', effective_status: 'ACTIVE', creative: JSON.stringify({ id: creativeId }),
          tracking_specs: JSON.stringify([{ 'action.type': ['offsite_conversion'], fb_pixel: ['700000000000001'] }]),
          created_time: created, updated_time: iso(dateAt(days - 1)), x_inefficient: inefficient ? 1 : 0,
        })
      }
    }
  })

  const audiences = [
    ['Visitantes web 30d', 'WEBSITE', 30, 18000, 21000], ['Lookalike 1% EC', 'LOOKALIKE', null, 120000, 140000],
    ['Lista de leads CRM', 'CUSTOM', 180, 6200, 7200], ['Seguidores IG 90d', 'ENGAGEMENT', 90, 9500, 11000],
  ].map(([name, subtype, retention, lo, hi], i) => ({
    id: `${23850000000000 + i}`, account_id: ACCOUNT_NUMERIC_ID, name, subtype, retention_days: retention,
    approximate_count_lower_bound: lo, approximate_count_upper_bound: hi,
    delivery_status: JSON.stringify({ code: 200, description: 'Ready' }), operation_status: JSON.stringify({ code: 200, description: 'Normal' }),
    time_created: created, time_updated: iso(dateAt(days - 1)), data_source: JSON.stringify({ type: 'UNKNOWN', sub_type: 'ANYTHING' }),
  }))

  // ---- Insights: nivel anuncio × día × hoja de desglose ----
  const insights = []
  const camp = Object.fromEntries(campaigns.map((c) => [c.id, c]))
  const adset = Object.fromEntries(adsets.map((a) => [a.id, a]))

  for (const ad of ads) {
    const a = adset[ad.adset_id]; const c = camp[ad.campaign_id]
    const inefficient = a.x_inefficient === 1
    for (let i = 0; i < days; i++) {
      const date = day(dateAt(i))
      const impressions = Math.round(800 + rand() * 4000)
      const reach = Math.round(impressions * (0.55 + rand() * 0.2))
      const clicks = Math.round(impressions * (0.01 + rand() * 0.02))
      const spendCents = Math.round(clicks * (0.4 + rand() * 0.5) * (inefficient ? 1.6 : 1) * 100)
      const inline = Math.round(clicks * (0.7 + rand() * 0.2))
      const leadRate = inefficient ? 0.015 + rand() * 0.01 : 0.05 + rand() * 0.05
      const lead = Math.max(0, Math.round(clicks * leadRate))
      const purchase = Math.round(lead * (0.15 + rand() * 0.15))
      const started = Math.max(0, Math.round(clicks * (0.03 + rand() * 0.04)))
      const reactions = Math.round(impressions * (0.01 + rand() * 0.02))
      const postEng = Math.round(reactions + clicks * (2 + rand() * 3))
      let base = {
        impressions, clicks, unique_clicks: Math.round(clicks * 0.88), inline_link_clicks: inline,
        outbound_clicks: Math.round(inline * 0.8), spend_cents: spendCents,
        actions_link_click: inline, actions_landing_page_view: Math.round(inline * (0.6 + rand() * 0.2)),
        actions_post_engagement: postEng, actions_page_engagement: postEng, actions_post_reaction: reactions,
        actions_comment: Math.round(reactions * (0.03 + rand() * 0.04)), actions_video_view: Math.round(impressions * (0.1 + rand() * 0.25)),
        actions_lead: lead, actions_purchase: purchase,
        actions_messaging_conversation_started_7d: started,
        actions_messaging_first_reply: Math.round(started * (0.7 + rand() * 0.25)),
        actions_messaging_conversation_replied_7d: Math.round(started * (0.5 + rand() * 0.3)),
        action_values_purchase_cents: purchase * Math.round(180 + rand() * 120) * 100,
      }
      const fact = factOf.get(`${ad.id}|${date}`)
      let baseReach = reach
      if (fact) {
        baseReach = fact.reach
        base = {
          ...base,
          impressions: fact.impressions, clicks: fact.clicks, unique_clicks: Math.round(fact.clicks * 0.88), inline_link_clicks: fact.inline,
          outbound_clicks: Math.round(fact.inline * 0.8), spend_cents: Math.round(fact.spend * 100),
          actions_link_click: fact.inline, actions_landing_page_view: Math.round(fact.inline * 0.7),
          actions_post_engagement: fact.postEngagement, actions_page_engagement: fact.postEngagement,
          actions_video_view: fact.videoViews, actions_lead: fact.leads, actions_purchase: fact.conversions,
          actions_messaging_conversation_started_7d: fact.started, actions_messaging_first_reply: fact.firstReplies,
          actions_messaging_conversation_replied_7d: fact.replied,
          action_values_purchase_cents: fact.conversions * 24000,
        }
      }
      const rankings = {
        quality_ranking: inefficient ? 'BELOW_AVERAGE_35' : (rand() < 0.6 ? 'ABOVE_AVERAGE' : 'AVERAGE'),
        engagement_rate_ranking: rand() < 0.5 ? 'AVERAGE' : 'ABOVE_AVERAGE',
        conversion_rate_ranking: inefficient ? 'BELOW_AVERAGE_20' : 'AVERAGE',
      }
      const ctx = {
        date_start: date, date_stop: date, account_id: ACCOUNT_NUMERIC_ID, account_name: account.name, account_currency: 'USD',
        campaign_id: c.id, campaign_name: c.name, adset_id: a.id, adset_name: a.name, ad_id: ad.id, ad_name: ad.name,
        objective: c.objective, optimization_goal: a.optimization_goal, buying_type: c.buying_type,
      }
      insights.push({ ...ctx, breakdown_set: '', reach: baseReach, ...base, ...rankings })
      const byPublisher = {}
      for (const [leaf, cols] of Object.entries(BREAKDOWN_LEAVES)) {
        if (!cols.length) continue
        if (leaf === 'publisher_platform,device_platform') {
          // Reparte cada plataforma entre dispositivos para que ambos desgloses sumen lo mismo por plataforma.
          const weights = Object.values(DEVICE_PLATFORMS).map((w) => w * (0.7 + rand() * 0.6))
          for (const [publisher_platform, total] of Object.entries(byPublisher)) {
            // Sin impresiones no hay nada más que repartir en ese segmento (si no, la fila se omite y las sumas no cuadran).
            const shown = allocate(total.impressions, weights)
            const parts = Object.fromEntries([...ADDITIVE, 'reach'].map((m) => [m, m === 'impressions' ? shown : allocate(total[m], weights.map((w, k) => (shown[k] ? w : 0)))]))
            Object.keys(DEVICE_PLATFORMS).forEach((device_platform, k) => {
              if (!parts.impressions[k]) return
              const row = { ...ctx, breakdown_set: leaf, publisher_platform, device_platform }
              for (const m of ADDITIVE) row[m] = parts[m][k]
              row.reach = Math.min(row.impressions, parts.reach[k])
              insights.push(row)
            })
          }
          continue
        }
        const segs = segments(leaf, rand)
        const impW = segs.map((s) => s.w * (0.6 + rand() * 0.8))
        const quality = segs.map((s, k) => impW[k] * s.q)
        const out = {}
        out.impressions = allocate(base.impressions, impW)
        const shown = (weights) => weights.map((w, k) => (out.impressions[k] ? w : 0))
        for (const m of ADDITIVE) if (m !== 'impressions') out[m] = allocate(base[m], shown(CONVERSION_METRICS.has(m) ? quality : impW))
        segs.forEach((s, k) => {
          const imp = out.impressions[k]
          if (!imp) return
          const row = { ...ctx, breakdown_set: leaf, reach: Math.min(imp, Math.round(baseReach * (impW[k] / impW.reduce((x, y) => x + y, 0)) * 1.05)), ...s.values }
          for (const m of ADDITIVE) row[m] = out[m][k]
          insights.push(row)
          if (leaf === 'publisher_platform,platform_position') {
            const total = (byPublisher[row.publisher_platform] ??= Object.fromEntries([...ADDITIVE, 'reach'].map((m) => [m, 0])))
            for (const m of [...ADDITIVE, 'reach']) total[m] += row[m]
          }
        })
      }
    }
  }

  const totalSpend = insights.filter((r) => r.breakdown_set === '').reduce((s, r) => s + r.spend_cents, 0)
  account.amount_spent = String(totalSpend)

  return { account, campaigns, adsets, ads, creatives, audiences, insights, range: { since: day(dateAt(0)), until: day(dateAt(days - 1)) } }
}

// Segmentos de cada hoja: peso de volumen, calidad de conversión y valores de las columnas de desglose.
function segments(leaf, rand) {
  const jitter = () => 0.7 + rand() * 0.6
  switch (leaf) {
    case 'age,gender':
      return Object.entries(AGES).flatMap(([age, aq]) => Object.entries(GENDERS).map(([gender, gq]) => ({
        w: (gender === 'unknown' ? 0.04 : 1) * (age === '65+' ? 0.3 : 1) * jitter(), q: aq * gq, values: { age, gender },
      })))
    case 'country':
      return Object.entries(GEO).map(([country, g]) => ({ w: (country === 'EC' ? 4 : 1) * jitter(), q: g.w, values: { country } }))
    case 'region':
      return Object.entries(GEO).flatMap(([country, g]) => g.regions.map((region) => ({ w: (country === 'EC' ? 4 : 1) * jitter() / g.regions.length, q: g.w, values: { country, region } })))
    case 'publisher_platform,platform_position':
      return Object.entries(POSITIONS).flatMap(([pp, p]) => Object.entries(p.positions).map(([platform_position, pw]) => ({ w: (pp === 'facebook' ? 3 : 1) * pw * jitter(), q: p.w, values: { publisher_platform: pp, platform_position } })))
    case 'publisher_platform,impression_device':
      return Object.entries(POSITIONS).flatMap(([pp, p]) => Object.entries(IMPRESSION_DEVICES).map(([impression_device, dq]) => ({ w: (pp === 'facebook' ? 3 : 1) * dq * jitter(), q: p.w * dq, values: { publisher_platform: pp, impression_device } })))
    default:
      return []
  }
}
