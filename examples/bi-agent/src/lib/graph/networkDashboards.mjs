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

const J = JSON.stringify
const n = (v) => (v === undefined || v === null || v === '-' ? 0 : Number(v))
const r2 = (v) => Math.round(v * 100) / 100
const div = (a, b) => (b ? a / b : 0)

// ------------------------------------------------------------------ TikTok
export function getTikTokDashboard({ today = ecuadorToday() } = {}) {
  const mock = createTikTokMock({ days: 243 })
  const shift = daysBetween(DEFAULT_END_DATE, today)
  const period = { from: addDays(today, -30), to: addDays(today, -1) } // días cerrados
  const get = (path, query) => {
    const res = mock.handle({ method: 'GET', path: `/open_api/v1.3${path}`, query: { advertiser_id: ADVERTISER_ID, ...query } })
    if (res.body.code !== 0) throw new Error(`TikTok ${path}: ${res.body.message}`)
    return res.body.data
  }
  const report = (level, dims, metrics) => get('/report/integrated/get/', {
    report_type: 'BASIC', data_level: level, dimensions: J(dims), metrics: J(metrics), start_date: addDays(DEFAULT_END_DATE, -30), end_date: addDays(DEFAULT_END_DATE, -1), page_size: '1000',
  }).list
  const M = ['spend', 'impressions', 'clicks', 'reach', 'conversion']
  const daily = redate(report('AUCTION_ADVERTISER', ['advertiser_id', 'stat_time_day'], M)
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

export function getLinkedInDashboard({ today = ecuadorToday() } = {}) {
  const lastDay = addDays('1970-01-01', Math.max(...buildLinkedInDataset().facts.map((f) => f.day)))
  const shift = daysBetween(lastDay, today)
  const DR = `(start:${restliDay(addDays(lastDay, -30))},end:${restliDay(addDays(lastDay, -1))})`
  const period = { from: addDays(today, -30), to: addDays(today, -1) } // días cerrados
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
const midnight = (ms, tz) => {
  // Medianoche local de la cuenta (la API exige DAY alineado a la zona horaria de la cuenta).
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
  const day = f.format(new Date(ms))
  for (let off = -14 * 60; off <= 14 * 60; off += 15) {
    const t = Date.parse(`${day}T00:00:00Z`) - off * 60000
    if (f.format(new Date(t)) === day && f.format(new Date(t - 60000)) !== day) return t
  }
  return Date.parse(`${day}T00:00:00Z`)
}

export function getXDashboard({ today = ecuadorToday() } = {}) {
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
  const { acc, campaigns } = withCampaigns.find((a) => a.campaigns[0]?.currency === 'USD')
  const lineItems = data(`accounts/${acc.id}/line_items`)
  // LAST_X_DAY se pinta como «hoy»: la ventana termina al empezar ese día.
  const end = midnight(Date.parse(`${LAST_X_DAY}T12:00:00Z`), acc.timezone), start = end - 7 * 86400000
  const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z')
  // La API admite 1 a 20 entity_ids por petición: se trocea.
  const stats = (entity, ids, groups, granularity) => {
    const out = []
    for (let i = 0; i < ids.length; i += 20) out.push(...data(`stats/accounts/${acc.id}`, { entity, entity_ids: ids.slice(i, i + 20).join(','), granularity, placement: 'ALL_ON_TWITTER', metric_groups: groups, start_time: iso(start), end_time: iso(end) }))
    return out
  }
  const total = (m) => (Array.isArray(m) ? m.reduce((s, v) => s + n(v), 0) : n(m))
  const micro = (v) => total(v) / 1e6

  const cStats = stats('CAMPAIGN', campaigns.map((c) => c.id), 'ENGAGEMENT,BILLING', 'TOTAL')
  const byCampaign = campaigns.map((c) => {
    const m = cStats.find((s) => s.id === c.id)?.id_data?.[0]?.metrics ?? {}
    return { name: c.name, status: c.effective_status, engagements: total(m.engagements), impressions: total(m.impressions), clicks: total(m.clicks), likes: total(m.likes), retweets: total(m.retweets), replies: total(m.replies), follows: total(m.follows), spend: r2(micro(m.billed_charge_local_micro)) }
  })
  const dStats = stats('CAMPAIGN', campaigns.map((c) => c.id), 'ENGAGEMENT,BILLING', 'DAY')
  const days = new Map()
  for (const s of dStats) for (const m of [s.id_data?.[0]?.metrics ?? {}]) {
    const len = (m.impressions ?? []).length
    for (let i = 0; i < len; i++) {
      const date = new Date(start + i * 86400000).toISOString().slice(0, 10)
      const e = days.get(date) ?? { date, impressions: 0, engagements: 0, spend: 0 }
      e.impressions += n(m.impressions[i]); e.engagements += n(m.engagements?.[i]); e.spend += n(m.billed_charge_local_micro?.[i]) / 1e6
      days.set(date, e)
    }
  }
  const daily = redate([...days.values()].sort((a, b) => a.date.localeCompare(b.date)), shift).map((d) => ({ ...d, spend: r2(d.spend) }))
  const vStats = stats('LINE_ITEM', lineItems.map((l) => l.id), 'VIDEO', 'TOTAL')
  const vsum = (k) => vStats.reduce((s, x) => s + total(x.id_data?.[0]?.metrics?.[k]), 0)
  const funnel = [['Inicios', 'video_content_starts'], ['25%', 'video_views_25'], ['50%', 'video_views_50'], ['75%', 'video_views_75'], ['100%', 'video_views_100']].map(([stage, k]) => ({ stage, views: vsum(k) }))
  const pt = data(`accounts/${acc.id}/promoted_tweets`)
  const ptStats = stats('PROMOTED_TWEET', pt.map((p) => p.id), 'ENGAGEMENT,BILLING', 'TOTAL')
  const tweets = pt.map((p) => {
    const m = ptStats.find((s) => s.id === p.id)?.id_data?.[0]?.metrics ?? {}
    return { name: `tweet ${p.tweet_id}`, status: p.approval_status, impressions: total(m.impressions), engagements: total(m.engagements), clicks: total(m.clicks), likes: total(m.likes), retweets: total(m.retweets), replies: total(m.replies) }
  })
  const withEr = (rows) => rows.map((r) => ({ ...r, engagementRate: r2(div(r.engagements, r.impressions) * 100) }))
  const sum = (k) => byCampaign.reduce((s, c) => s + c[k], 0)
  return {
    network: 'x', account: acc.name, currency: campaigns[0]?.currency ?? 'USD', period: { from: addDays(today, -7), to: addDays(today, -1) },
    flat: [
      { table: 'x_ads_daily', description: 'X Ads API stats/accounts/:id, entity CAMPAIGN, granularity DAY, last 7 days (sync limit), summed over campaigns.', rows: daily },
      { table: 'x_ads_campaigns', description: 'X Ads API stats entity CAMPAIGN, granularity TOTAL, metric groups ENGAGEMENT and BILLING (spend = billed_charge_local_micro / 1e6). engagementRate is derived by the app.', rows: withEr(byCampaign), derived: ['engagementRate'] },
      { table: 'x_ads_promoted_tweets', description: 'X Ads API stats entity PROMOTED_TWEET, granularity TOTAL. engagementRate is derived by the app.', rows: withEr(tweets), derived: ['engagementRate'] },
    ],
    totals: { spend: r2(sum('spend')), impressions: sum('impressions'), clicks: sum('clicks'), reach: null, engagements: sum('engagements') },
    notes: ['La API síncrona de stats admite máximo 7 días: la ventana es de 7 días.', 'La tasa de engagement se calcula aquí (derived): engagements / impressions.', 'Sin audiencia: la segmentación existe solo en jobs asíncronos y el mock no genera filas segmentadas (forma de `segment` no documentada).'],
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
