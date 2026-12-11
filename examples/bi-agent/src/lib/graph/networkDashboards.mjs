// Adaptadores de dashboard para TikTok, LinkedIn y X. Llaman a los mocks (handlers) y devuelven un payload
// genérico: { network, account, currency, period, notes, kpis, tabs:[{id,label,panels}] }.
// Cada panel: { title, question, chart, xKey, yKeys, rows, columns? }. Las claves de las filas son etiquetas
// en español (los builders de ECharts usan la clave como nombre de serie).
// origen: 'api' = campo devuelto tal cual; 'derived' = calculado aquí (se marca en kpi.derived / panel.derived).
import { ADVERTISER_ID, createTikTokMock, DEFAULT_END_DATE } from '../mock/tiktok-ads.mjs'
import { buildLinkedInDataset, handleLinkedIn } from '../mock/linkedin-ads.mjs'
import { createXMock } from '../mock/x-ads.mjs'
import { addDays, daysBetween, ecuadorToday } from '../today.mjs'

// Los mocks tienen fechas propias: se pide su último tramo y se desplaza para que termine hoy, igual que en
// pauta_diaria (mismo desplazamiento, así el panel y el chat muestran las mismas cifras por día).
const LAST_X_DAY = '2026-11-22'
const redate = (rows, shift) => rows.map((r) => ({ ...r, date: addDays(r.date, shift) }))
// Tramos de hasta `size` días: las APIs limitan el rango de las series diarias.
const chunks = (since, until, size) => Array.from({ length: Math.ceil((daysBetween(since, until) + 1) / size) }, (_, i) => {
  const from = addDays(since, i * size), to = addDays(from, size - 1)
  return [from, to > until ? until : to]
})
// Sin periodo: los últimos `days` días cerrados.
const closed = (today, days, since = addDays(today, -days), until = addDays(today, -1)) => ({ since, until })

const J = JSON.stringify
const n = (v) => (v === undefined || v === null || v === '-' ? 0 : Number(v))
const r2 = (v) => Math.round(v * 100) / 100
const div = (a, b) => (b ? a / b : 0)

// ------------------------------------------------------------------ TikTok
export function getTikTokDashboard({ today = ecuadorToday(), since, until } = {}) {
  const mock = createTikTokMock({ days: 243 })
  const shift = daysBetween(DEFAULT_END_DATE, today)
  const range = closed(today, 30, since, until)
  const period = { from: range.since, to: range.until }
  const [from, to] = [addDays(range.since, -shift), addDays(range.until, -shift)] // fechas del mock
  const get = (path, query) => {
    const res = mock.handle({ method: 'GET', path: `/open_api/v1.3${path}`, query: { advertiser_id: ADVERTISER_ID, ...query } })
    if (res.body.code !== 0) throw new Error(`TikTok ${path}: ${res.body.message}`)
    return res.body.data
  }
  const report = (level, dims, metrics, [start, end] = [from, to]) => get('/report/integrated/get/', {
    report_type: 'BASIC', data_level: level, dimensions: J(dims), metrics: J(metrics), start_date: start, end_date: end, page_size: '1000',
  }).list
  const M = ['spend', 'impressions', 'clicks', 'reach', 'conversion']
  // Las series por día admiten 30 días por petición.
  const daily = redate(chunks(from, to, 30).flatMap((c) => report('AUCTION_ADVERTISER', ['advertiser_id', 'stat_time_day'], M, c))
    .map((r) => ({ date: r.dimensions.stat_time_day.slice(0, 10), spend: n(r.metrics.spend), impressions: n(r.metrics.impressions), clicks: n(r.metrics.clicks), reach: n(r.metrics.reach), conversion: n(r.metrics.conversion) }))
    .sort((a, b) => a.date.localeCompare(b.date)), shift)
  const campaigns = report('AUCTION_CAMPAIGN', ['campaign_id'], [...M, 'campaign_name', 'objective_type']).map((r) => ({
    name: r.metrics.campaign_name, objective: r.metrics.objective_type, spend: n(r.metrics.spend), impressions: n(r.metrics.impressions), clicks: n(r.metrics.clicks), reach: n(r.metrics.reach), conversion: n(r.metrics.conversion),
  }))
  const ads = report('AUCTION_AD', ['ad_id'], [...M, 'ad_name', 'adgroup_name', 'campaign_name']).map((r) => ({
    name: r.metrics.ad_name, adgroup: r.metrics.adgroup_name, campaign: r.metrics.campaign_name, spend: n(r.metrics.spend), impressions: n(r.metrics.impressions), clicks: n(r.metrics.clicks), conversion: n(r.metrics.conversion),
  }))
  const adv = get('/advertiser/info/', { advertiser_ids: J([ADVERTISER_ID]) }).list?.[0] ?? {}
  const sum = (k) => daily.reduce((s, d) => s + d[k], 0)
  const spend = r2(sum('spend')), impressions = sum('impressions'), clicks = sum('clicks')
  const withCtr = (rows) => rows.map((r) => ({ ...r, ctr: r2(div(r.clicks, r.impressions) * 100), cpc: r2(div(r.spend, r.clicks)) }))
  return {
    network: 'tiktok', account: adv.name ?? 'TikTok Ads', currency: adv.currency ?? 'USD', period,
    totals: { spend, impressions, clicks, reach: sum('reach'), engagements: null },
    flat: [
      { table: 'tiktok_ads_daily', description: 'TikTok Marketing API report/integrated/get (BASIC, AUCTION_ADVERTISER, stat_time_day): daily account totals. Values are numbers here; the API returns strings.', rows: daily },
      { table: 'tiktok_ads_campaigns', description: 'TikTok report/integrated/get at AUCTION_CAMPAIGN: totals per campaign over the period. ctr and cpc are derived by the app.', rows: withCtr(campaigns), derived: ['ctr', 'cpc'] },
      { table: 'tiktok_ads_ads', description: 'TikTok report/integrated/get at AUCTION_AD: totals per ad (campaign > adgroup > ad). ctr and cpc are derived by the app.', rows: withCtr(ads), derived: ['ctr', 'cpc'] },
    ],
    notes: ['reach es aditivo en el mock (la API real deduplica usuarios).', 'CTR y CPC se calculan aquí (derived) a partir de clicks, impressions y spend.'],
    kpis: [
      { label: 'Gasto (spend)', value: spend, fmt: 'money' }, { label: 'Impresiones', value: impressions, fmt: 'int' }, { label: 'Clics', value: clicks, fmt: 'int' },
      { label: 'Conversiones', value: sum('conversion'), fmt: 'int' }, { label: 'CTR', value: r2(div(clicks, impressions) * 100), fmt: 'pct', derived: true }, { label: 'CPC', value: r2(div(spend, clicks)), fmt: 'money2', derived: true },
    ],
    tabs: [
      { id: 'resumen', label: 'Resumen', panels: [
        { title: 'Gasto diario', question: '¿Cómo evoluciona la inversión?', chart: 'area', xKey: 'date', yKeys: ['spend'], rows: daily },
        { title: 'Impresiones y clics', question: '¿Cómo se relacionan visibilidad e interacción?', chart: 'dual', xKey: 'date', yKeys: ['impressions', 'clicks'], rows: daily },
      ] },
      { id: 'campanas', label: 'Campañas', panels: [
        { title: 'Gasto por campaña', question: '¿Dónde se concentra la inversión?', chart: 'hbar', xKey: 'name', yKeys: ['spend'], rows: campaigns },
        { title: 'Campañas (campaign)', question: 'Detalle por campaña y objetivo', chart: 'table', derived: ['ctr', 'cpc'], rows: withCtr(campaigns), columns: ['name', 'objective', 'spend', 'impressions', 'clicks', 'reach', 'conversion', 'ctr', 'cpc'] },
      ] },
      { id: 'anuncios', label: 'Anuncios', panels: [
        { title: 'Clics por anuncio (ad)', question: '¿Qué anuncios generan más clics?', chart: 'hbar', xKey: 'name', yKeys: ['clicks'], rows: [...ads].sort((a, b) => b.clicks - a.clicks).slice(0, 10).reverse() },
        { title: 'Anuncios', question: 'Campaña → adgroup → ad', chart: 'table', derived: ['ctr', 'cpc'], rows: withCtr(ads), columns: ['name', 'adgroup', 'campaign', 'spend', 'impressions', 'clicks', 'conversion', 'ctr', 'cpc'] },
      ] },
    ],
  }
}

// ------------------------------------------------------------------ LinkedIn
const LI_HEADERS = { Authorization: 'Bearer mock-token', 'Linkedin-Version': '202611', 'X-Restli-Protocol-Version': '2.0.0' }
const restliDay = (iso) => { const [year, month, day] = iso.split('-').map(Number); return `(year:${year},month:${month},day:${day})` }

export function getLinkedInDashboard({ today = ecuadorToday(), since, until } = {}) {
  const lastDay = addDays('1970-01-01', Math.max(...buildLinkedInDataset().facts.map((f) => f.day)))
  const shift = daysBetween(lastDay, today)
  const range = closed(today, 30, since, until)
  const DR = `(start:${restliDay(addDays(range.since, -shift))},end:${restliDay(addDays(range.until, -shift))})`
  const period = { from: range.since, to: range.until }
  const call = (path, query) => {
    const res = handleLinkedIn({ method: 'GET', path, query, headers: LI_HEADERS })
    if (res.status !== 200) throw new Error(`LinkedIn ${path}: ${res.body.message}`)
    return res.body
  }
  const account = call('/rest/adAccounts', { q: 'search' }).elements[0]
  const urn = `List(urn%3Ali%3AsponsoredAccount%3A${account.id})`
  const analytics = (pivot, fields, granularity = 'ALL') => call('/rest/adAnalytics', { q: 'analytics', pivot, timeGranularity: granularity, dateRange: DR, accounts: urn, fields: `${fields},pivotValues,dateRange` }).elements
  const F = 'impressions,clicks,costInLocalCurrency,totalEngagements,externalWebsiteConversions,oneClickLeads'
  const idOf = (e) => e.pivotValues[0].split(':').pop()
  const metrics = (e) => ({ spend: n(e.costInLocalCurrency), impressions: n(e.impressions), clicks: n(e.clicks), engagements: n(e.totalEngagements), conversions: n(e.externalWebsiteConversions), leads: n(e.oneClickLeads) })

  const daily = redate(analytics('ACCOUNT', F, 'DAILY').map((e) => ({ date: `${e.dateRange.start.year}-${String(e.dateRange.start.month).padStart(2, '0')}-${String(e.dateRange.start.day).padStart(2, '0')}`, ...metrics(e) })).sort((a, b) => a.date.localeCompare(b.date)), shift)
  const groupName = new Map()
  const groups = call(`/rest/adAccounts/${account.id}/adCampaignGroups`, { q: 'search', search: '(status:(values:List(ACTIVE,PAUSED,DRAFT,ARCHIVED,COMPLETED,CANCELED,PENDING_DELETION,REMOVED)))' }).elements ?? []
  for (const g of groups) groupName.set(String(g.id), g.name)
  const campInfo = new Map()
  const camps = call(`/rest/adAccounts/${account.id}/adCampaigns`, { q: 'search', search: '(status:(values:List(ACTIVE,PAUSED,DRAFT,ARCHIVED,COMPLETED,CANCELED)))' }).elements ?? []
  for (const c of camps) campInfo.set(String(c.id), { name: c.name, group: groupName.get(String(c.campaignGroup ?? '').split(':').pop()) ?? '', objective: c.objectiveType })
  const campaigns = analytics('CAMPAIGN', F).map((e) => ({ name: campInfo.get(idOf(e))?.name ?? `campaña ${idOf(e)}`, group: campInfo.get(idOf(e))?.group ?? '', objective: campInfo.get(idOf(e))?.objective ?? '', ...metrics(e) }))
  const creatives = analytics('CREATIVE', F).map((e) => ({ name: `creative ${idOf(e)}`, ...metrics(e) }))
  const geo = (pivot) => analytics(pivot, 'impressions,clicks').map((e) => ({ name: `geo ${idOf(e)}`, impressions: n(e.impressions), clicks: n(e.clicks) }))
  const countries = geo('MEMBER_COUNTRY_V2'), regions = geo('MEMBER_REGION_V2')

  const sum = (k) => daily.reduce((s, d) => s + d[k], 0)
  const spend = r2(sum('spend')), impressions = sum('impressions'), clicks = sum('clicks')
  const withRates = (rows) => rows.map((r) => ({ ...r, ctr: r2(div(r.clicks, r.impressions) * 100), cpc: r2(div(r.spend, r.clicks)), cpm: r2(div(r.spend, r.impressions) * 1000) }))
  return {
    network: 'linkedin', account: account.name, currency: account.currency, period,
    totals: { spend, impressions, clicks, reach: null, engagements: sum('engagements') },
    flat: [
      { table: 'linkedin_ads_daily', description: 'LinkedIn adAnalytics q=analytics, pivot ACCOUNT, timeGranularity DAILY: daily account totals.', rows: daily },
      { table: 'linkedin_ads_campaigns', description: 'LinkedIn adAnalytics pivot CAMPAIGN joined with adCampaigns/adCampaignGroups names. ctr, cpc and cpm are derived by the app.', rows: withRates(campaigns), derived: ['ctr', 'cpc', 'cpm'] },
      { table: 'linkedin_ads_creatives', description: 'LinkedIn adAnalytics pivot CREATIVE: totals per creative. ctr, cpc and cpm are derived by the app.', rows: withRates(creatives), derived: ['ctr', 'cpc', 'cpm'] },
      { table: 'linkedin_ads_member_country', description: 'LinkedIn adAnalytics pivot MEMBER_COUNTRY_V2: impressions and clicks by member country (geo URN id, no name lookup in the mock).', rows: countries },
    ],
    notes: ['CTR, CPC y CPM se calculan aquí (derived); adAnalytics no los devuelve.', 'Pivots demográficos de cargo, función, industria y tamaño de empresa no están modelados (formato de pivotValues sin confirmar): solo país y región.', 'Los nombres de geo requieren un lookup que el mock no modela: se muestra el URN.'],
    kpis: [
      { label: 'Gasto (costInLocalCurrency)', value: spend, fmt: 'money' }, { label: 'Impresiones', value: impressions, fmt: 'int' }, { label: 'Clics', value: clicks, fmt: 'int' },
      { label: 'Interacciones (totalEngagements)', value: sum('engagements'), fmt: 'int' }, { label: 'Leads (oneClickLeads)', value: sum('leads'), fmt: 'int' }, { label: 'CTR', value: r2(div(clicks, impressions) * 100), fmt: 'pct', derived: true },
    ],
    tabs: [
      { id: 'resumen', label: 'Resumen', panels: [
        { title: 'Gasto diario', question: '¿Cómo evoluciona la inversión?', chart: 'area', xKey: 'date', yKeys: ['spend'], rows: daily },
        { title: 'Impresiones y clics', question: '¿Cómo se relacionan visibilidad e interacción?', chart: 'dual', xKey: 'date', yKeys: ['impressions', 'clicks'], rows: daily },
      ] },
      { id: 'campanas', label: 'Campañas', panels: [
        { title: 'Gasto por campaña', question: 'Campaign group → campaign', chart: 'hbar', xKey: 'name', yKeys: ['spend'], rows: campaigns },
        { title: 'Campañas', question: 'Detalle por campaña y grupo', chart: 'table', derived: ['ctr', 'cpc', 'cpm'], rows: withRates(campaigns), columns: ['name', 'group', 'objective', 'spend', 'impressions', 'clicks', 'engagements', 'conversions', 'leads', 'ctr', 'cpc', 'cpm'] },
      ] },
      { id: 'creatividades', label: 'Creatividades', panels: [
        { title: 'Clics por creative', question: '¿Qué creatividades rinden más?', chart: 'hbar', xKey: 'name', yKeys: ['clicks'], rows: [...creatives].sort((a, b) => a.clicks - b.clicks) },
        { title: 'Creatividades', question: 'Detalle por creative', chart: 'table', derived: ['ctr', 'cpc', 'cpm'], rows: withRates(creatives), columns: ['name', 'spend', 'impressions', 'clicks', 'engagements', 'ctr', 'cpc', 'cpm'] },
      ] },
      { id: 'audiencia', label: 'Audiencia', panels: [
        { title: 'Impresiones por país (MEMBER_COUNTRY_V2)', question: '¿Dónde está la audiencia alcanzada?', chart: 'bar', xKey: 'name', yKeys: ['impressions'], rows: countries },
        { title: 'Impresiones por región (MEMBER_REGION_V2)', question: '¿Qué regiones responden?', chart: 'bar', xKey: 'name', yKeys: ['impressions'], rows: regions },
      ] },
    ],
  }
}

// ------------------------------------------------------------------ X
// Mismas reglas que pauta_diaria (mock/pauta-crm.mjs): cuenta en USD, campañas activas, tweets no borrados,
// días UTC y 90 días de historia. Así el detalle de X cuadra con el resto del panel.
const X_HISTORY_DAYS = 90

export function getXDashboard({ today = ecuadorToday(), since, until } = {}) {
  const shift = daysBetween(LAST_X_DAY, today)
  const mock = createXMock()
  const get = (path, query) => {
    const res = mock.handleX({ method: 'GET', path, query })
    if (res.status && res.status >= 400) throw new Error(`X ${path}: ${JSON.stringify(res.body?.errors ?? res.body)}`)
    return res.body ?? res
  }
  const data = (path, query) => get(path, query).data
  // La cuenta en USD, la misma moneda que suman Inicio y pauta_diaria.
  const withCampaigns = data('accounts').map((a) => ({ acc: a, campaigns: data(`accounts/${a.id}/campaigns`) }))
  const { acc, campaigns: all } = withCampaigns.find((a) => a.campaigns[0]?.currency === 'USD')
  const campaigns = all.filter((c) => c.entity_status === 'ACTIVE')
  const lineItems = data(`accounts/${acc.id}/line_items`).filter((l) => campaigns.some((c) => c.id === l.campaign_id))
  const pt = data(`accounts/${acc.id}/promoted_tweets`).filter((p) => lineItems.some((l) => l.id === p.line_item_id))
  const range = closed(today, 7, since, until)
  const oldest = addDays(today, 1 - X_HISTORY_DAYS)
  const first = range.since < oldest ? oldest : range.since
  const days = first > range.until ? [] : chunks(first, range.until, 7) // la API síncrona admite 7 días
  const iso = (date) => `${addDays(date, -shift)}T00:00:00Z`
  // La API admite 1 a 20 entity_ids por petición: se trocea.
  const stats = (entity, ids, groups, granularity, [from, to]) => {
    const out = []
    for (let i = 0; i < ids.length; i += 20) out.push(...data(`stats/accounts/${acc.id}`, { entity, entity_ids: ids.slice(i, i + 20).join(','), granularity, placement: 'ALL_ON_TWITTER', metric_groups: groups, start_time: iso(from), end_time: iso(addDays(to, 1)) }))
    return out
  }
  const total = (m) => (Array.isArray(m) ? m.reduce((s, v) => s + n(v), 0) : n(m))

  const FIELDS = ['impressions', 'engagements', 'clicks', 'likes', 'retweets', 'replies', 'follows']
  const zero = () => ({ spend: 0, ...Object.fromEntries(FIELDS.map((f) => [f, 0])) })
  const byTweet = new Map(pt.map((p) => [p.id, zero()]))
  const byDay = new Map()
  for (const c of days) for (const s of stats('PROMOTED_TWEET', pt.map((p) => p.id), 'ENGAGEMENT,BILLING', 'HOUR', c)) {
    const m = s.id_data?.[0]?.metrics ?? {}, sum = byTweet.get(s.id)
    for (let h = 0; h < (m.impressions ?? []).length; h++) {
      const date = addDays(c[0], Math.floor(h / 24))
      const day = byDay.get(date) ?? { date, ...zero() }
      byDay.set(date, day)
      const spend = n(m.billed_charge_local_micro?.[h]) / 1e6
      sum.spend += spend
      day.spend += spend
      for (const f of FIELDS) { sum[f] += n(m[f]?.[h]); day[f] += n(m[f]?.[h]) }
    }
  }
  const daily = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)).map(({ date, impressions, engagements, spend }) => ({ date, impressions, engagements, spend: r2(spend) }))
  const tweetsOf = (campaign) => pt.filter((p) => lineItems.find((l) => l.id === p.line_item_id).campaign_id === campaign.id).map((p) => byTweet.get(p.id))
  const byCampaign = campaigns.map((c) => {
    const rows = tweetsOf(c)
    const sum = (k) => rows.reduce((s, r) => s + r[k], 0)
    return { name: c.name, status: c.effective_status, ...Object.fromEntries(FIELDS.map((f) => [f, sum(f)])), spend: r2(sum('spend')) }
  })
  const vStats = days.flatMap((c) => stats('LINE_ITEM', lineItems.map((l) => l.id), 'VIDEO', 'TOTAL', c))
  const vsum = (k) => vStats.reduce((s, x) => s + total(x.id_data?.[0]?.metrics?.[k]), 0)
  const funnel = [['Inicios', 'video_content_starts'], ['25%', 'video_views_25'], ['50%', 'video_views_50'], ['75%', 'video_views_75'], ['100%', 'video_views_100']].map(([stage, k]) => ({ stage, views: vsum(k) }))
  const tweets = pt.map((p) => {
    const { impressions, engagements, clicks, likes, retweets, replies } = byTweet.get(p.id)
    return { name: `tweet ${p.tweet_id}`, status: p.approval_status, impressions, engagements, clicks, likes, retweets, replies }
  })
  const withEr = (rows) => rows.map((r) => ({ ...r, engagementRate: r2(div(r.engagements, r.impressions) * 100) }))
  const sum = (k) => byCampaign.reduce((s, c) => s + c[k], 0)
  return {
    network: 'x', account: acc.name, currency: campaigns[0]?.currency ?? 'USD', period: { from: range.since, to: range.until },
    flat: [
      { table: 'x_ads_daily', description: 'X Ads API stats/accounts/:id, entity PROMOTED_TWEET, hourly stats of the last 7 days summed by UTC day, active campaigns only.', rows: daily },
      { table: 'x_ads_campaigns', description: 'X Ads API stats of the promoted tweets of each active campaign, metric groups ENGAGEMENT and BILLING (spend = billed_charge_local_micro / 1e6). engagementRate is derived by the app.', rows: withEr(byCampaign), derived: ['engagementRate'] },
      { table: 'x_ads_promoted_tweets', description: 'X Ads API stats entity PROMOTED_TWEET. engagementRate is derived by the app.', rows: withEr(tweets), derived: ['engagementRate'] },
    ],
    totals: { spend: r2(sum('spend')), impressions: sum('impressions'), clicks: sum('clicks'), reach: null, engagements: sum('engagements') },
    notes: ['Las campañas en pausa no se suman: la pauta unificada solo cuenta campañas activas, así X cuadra con Panel y Asistente.', `X guarda ${X_HISTORY_DAYS} días de historia en esta demo.`, 'La tasa de engagement se calcula aquí (derived): engagements / impressions.', 'Sin audiencia: la segmentación existe solo en jobs asíncronos y el mock no genera filas segmentadas (forma de `segment` no documentada).'],
    kpis: [
      { label: 'Gasto (billed_charge)', value: r2(sum('spend')), fmt: 'money' }, { label: 'Impresiones', value: sum('impressions'), fmt: 'int' }, { label: 'Interacciones (engagements)', value: sum('engagements'), fmt: 'int' },
      { label: 'Clics', value: sum('clicks'), fmt: 'int' }, { label: 'Seguidores ganados (follows)', value: sum('follows'), fmt: 'int' }, { label: 'Tasa de engagement', value: r2(div(sum('engagements'), sum('impressions')) * 100), fmt: 'pct', derived: true },
    ],
    tabs: [
      { id: 'resumen', label: 'Resumen', panels: [
        { title: 'Impresiones e interacciones por día', question: '¿Cómo evoluciona el alcance pagado?', chart: 'dual', xKey: 'date', yKeys: ['impressions', 'engagements'], rows: daily },
        { title: 'Gasto por campaña', question: '¿Dónde se concentra la inversión?', chart: 'hbar', xKey: 'name', yKeys: ['spend'], rows: byCampaign },
        { title: 'Campañas', question: 'Detalle por campaña', chart: 'table', derived: ['engagementRate'], rows: withEr(byCampaign), columns: ['name', 'status', 'spend', 'impressions', 'engagements', 'clicks', 'likes', 'retweets', 'replies', 'follows', 'engagementRate'] },
      ] },
      { id: 'tweets', label: 'Promoted tweets', panels: [
        { title: 'Interacciones por promoted tweet', question: '¿Qué tweets promocionados funcionan?', chart: 'hbar', xKey: 'name', yKeys: ['engagements'], rows: [...tweets].sort((a, b) => a.engagements - b.engagements).slice(-10) },
        { title: 'Promoted tweets', question: 'Detalle por tweet', chart: 'table', derived: ['engagementRate'], rows: withEr(tweets), columns: ['name', 'status', 'impressions', 'engagements', 'clicks', 'likes', 'retweets', 'replies', 'engagementRate'] },
      ] },
      { id: 'video', label: 'Video', panels: [
        { title: 'Embudo de reproducción', question: '¿Cuántos usuarios llegan a cada hito del video?', chart: 'funnel', xKey: 'stage', yKeys: ['views'], rows: funnel },
      ] },
    ],
  }
}

export const dashboards = { tiktok: getTikTokDashboard, linkedin: getLinkedInDashboard, x: getXDashboard }

// Tablas planas para el agente BI: una por entrada de `flat`. Tipos inferidos de la primera fila.
export function loadNetworkTables(db) {
  const reg = { table: db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)'), column: db.prepare('INSERT INTO __bi_columns (table_name, column_name, description, business_type, role, synonyms) VALUES (?, ?, ?, ?, ?, ?)') }
  for (const [network, build] of Object.entries(dashboards)) {
    for (const { table, description, rows, derived = [] } of build().flat) {
      const cols = Object.keys(rows[0])
      const isNum = (c) => typeof rows[0][c] === 'number'
      db.exec(`CREATE TABLE ${table} (${cols.map((c) => `"${c}" ${isNum(c) ? 'REAL' : 'TEXT'} NOT NULL`).join(', ')})`)
      const ins = db.prepare(`INSERT INTO ${table} VALUES (${cols.map(() => '?').join(', ')})`)
      for (const r of rows) ins.run(...cols.map((c) => r[c]))
      reg.table.run(table, description, network)
      for (const c of cols) reg.column.run(table, c, `${network} ${derived.includes(c) ? 'derived (calculated by the app)' : 'api'} field ${c}.`, c === 'date' ? 'date' : isNum(c) ? 'number' : 'text', isNum(c) ? 'measure' : 'dimension', '')
    }
  }
}
