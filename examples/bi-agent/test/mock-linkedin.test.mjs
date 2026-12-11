import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import {
  handleLinkedIn,
  buildLinkedInDataset,
  deriveLinkedInMetrics,
  parseRestli,
  DOCUMENTED_METRICS,
  MODELED_METRICS,
  ACTIVE_VERSIONS,
} from '../src/lib/mock/linkedin-ads.mjs'

const HEADERS = {
  Authorization: 'Bearer mock-token',
  'Linkedin-Version': '202611',
  'X-Restli-Protocol-Version': '2.0.0',
}
const A1 = 508100101
const A2 = 508100202
const call = (path, query = {}, headers = HEADERS, method = 'GET') => handleLinkedIn({ method, path, query, headers })
const ok = (path, query, headers) => {
  const r = call(path, query, headers)
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return r.body
}
const DR = '(start:(year:2026,month:10,day:1),end:(year:2026,month:10,day:31))'
const analytics = (over = {}, headers = HEADERS) => call('/rest/adAnalytics', {
  q: 'analytics', pivot: 'CAMPAIGN', timeGranularity: 'ALL', dateRange: DR,
  accounts: `List(urn%3Ali%3AsponsoredAccount%3A${A1})`, ...over,
}, headers)
const statistics = (over = {}) => call('/rest/adAnalytics', {
  q: 'statistics', pivots: 'List(CAMPAIGN)', timeGranularity: 'ALL', dateRange: DR,
  accounts: `List(urn:li:sponsoredAccount:${A1})`, ...over,
}, HEADERS)
const num = (s) => Number(s)
const sumBy = (els, f) => els.reduce((s, e) => s + num(e[f]), 0)
const allAccountPages = (path, query) => {
  const out = []
  let token
  do {
    const b = ok(path, { ...query, ...(token ? { pageToken: token } : {}) })
    out.push(...b.elements)
    token = b.metadata?.nextPageToken
  } while (token)
  return out
}

test('cabeceras: versión, protocolo y autenticación', () => {
  const noVersion = call('/rest/adAccounts', { q: 'search' }, { ...HEADERS, 'Linkedin-Version': undefined })
  assert.equal(noVersion.status, 400)
  assert.equal(noVersion.body.code, 'VERSION_MISSING')
  const old = call('/rest/adAccounts', { q: 'search' }, { ...HEADERS, 'Linkedin-Version': '202401' })
  assert.equal(old.status, 426)
  assert.equal(old.body.code, 'NONEXISTENT_VERSION')
  assert.match(old.body.message, /202401/)
  const noProto = call('/rest/adAccounts', { q: 'search' }, { Authorization: HEADERS.Authorization, 'Linkedin-Version': '202611' })
  assert.equal(noProto.status, 400)
  const noAuth = call('/rest/adAccounts', { q: 'search' }, { 'Linkedin-Version': '202611', 'X-Restli-Protocol-Version': '2.0.0' })
  assert.equal(noAuth.status, 401)
  assert.equal(noAuth.body.code, 'EMPTY_ACCESS_TOKEN')
  // cabeceras case-insensitive
  const lower = call('/rest/adAccounts', { q: 'search' }, { authorization: 'Bearer x', 'linkedin-version': '202601', 'x-restli-protocol-version': '2.0.0' })
  assert.equal(lower.status, 200)
  assert.ok(ACTIVE_VERSIONS.includes('202611'))
})

test('errores: 404, método no soportado y errores forzados (rate limit)', () => {
  assert.equal(call('/rest/adAccounts/999').status, 404)
  assert.equal(call('/rest/adAccounts/999').body.code, 'NOT_FOUND')
  assert.equal(call('/rest/noExiste').status, 404)
  assert.equal(call('/rest/adAccounts', { q: 'search' }, HEADERS, 'POST').status, 501)
  for (const [code, name] of [[403, 'USER_NOT_AUTHORIZED'], [429, 'TOO_MANY_REQUESTS'], [500, 'INTERNAL_ERROR'], [503, 'UNDER_MAINTENANCE']]) {
    const r = call('/rest/adAnalytics', {}, { ...HEADERS, 'x-mock-force-error': String(code) })
    assert.equal(r.status, code)
    assert.equal(r.body.status, code)
    assert.equal(r.body.code, name)
    assert.equal(typeof r.body.message, 'string')
  }
})

test('adAccounts: campos obligatorios, tipos y nulabilidad', () => {
  const b = ok('/rest/adAccounts', { q: 'search' })
  assert.equal(b.elements.length, 3)
  for (const a of b.elements) {
    assert.equal(typeof a.id, 'number')
    assert.equal(typeof a.name, 'string')
    assert.match(a.currency, /^[A-Z]{3}$/)
    assert.ok(['BUSINESS', 'ENTERPRISE'].includes(a.type))
    assert.ok(['ACTIVE', 'CANCELED', 'DRAFT', 'PENDING_DELETION', 'REMOVED'].includes(a.status))
    assert.equal(typeof a.test, 'boolean')
    assert.ok(Array.isArray(a.servingStatuses))
    assert.match(a.reference, /^urn:li:organization:\d+$/)
    for (const k of ['notifiedOnCampaignOptimization', 'notifiedOnCreativeApproval', 'notifiedOnCreativeRejection', 'notifiedOnEndOfCampaign']) assert.equal(typeof a[k], 'boolean')
    assert.equal(typeof a.changeAuditStamps.created.time, 'number')
    assert.equal(typeof a.version.versionTag, 'string')
    // campos opcionales solo para ENTERPRISE: ausentes (omitidos, no null)
    for (const k of ['billingReference', 'originatingCustomer', 'productType']) assert.ok(!(k in a))
  }
  const one = ok(`/rest/adAccounts/${A1}`)
  assert.equal(one.id, A1)
})

test('adAccounts: filtros search (sintaxis Rest.li y search.status.values[0])', () => {
  const s1 = ok('/rest/adAccounts', { q: 'search', search: '(type:(values:List(BUSINESS)),status:(values:List(DRAFT)))' })
  assert.deepEqual(s1.elements.map((a) => a.id), [508100303])
  const s2 = ok('/rest/adAccounts', { q: 'search', 'search.status.values[0]': 'ACTIVE', 'search.test': 'false', sortOrder: 'DESCENDING' })
  assert.deepEqual(s2.elements.map((a) => a.id), [A2, A1])
  assert.equal(ok('/rest/adAccounts', { q: 'search', 'search.test': 'true' }).elements.length, 0)
  assert.equal(call('/rest/adAccounts', { q: 'otro' }).status, 400)
  assert.equal(call('/rest/adAccounts', {}).status, 400)
  assert.deepEqual(parseRestli('(a:(values:List(x,y)),test:true)'), { a: { values: ['x', 'y'] }, test: 'true' })
})

test('paginación por cursor: pageSize/pageToken, sin duplicados, sin token en la última página', () => {
  const first = ok('/rest/adAccounts', { q: 'search', pageSize: '1' })
  assert.equal(first.elements.length, 1)
  assert.equal(typeof first.metadata.nextPageToken, 'string')
  const all = allAccountPages('/rest/adAccounts', { q: 'search', pageSize: '1' })
  assert.deepEqual(all.map((a) => a.id), [A1, A2, 508100303])
  const last = ok('/rest/adAccounts', { q: 'search', pageSize: '3' })
  assert.equal(last.elements.length, 3)
  assert.ok(!('nextPageToken' in last.metadata))
  assert.equal(call('/rest/adAccounts', { q: 'search', pageSize: '1001' }).body.code, 'FIELD_VALUE_TOO_HIGH')
  assert.equal(call('/rest/adAccounts', { q: 'search', pageSize: '0' }).body.code, 'FIELD_VALUE_TOO_LOW')
  assert.equal(call('/rest/adAccounts', { q: 'search', pageToken: 'zzz' }).body.code, 'INVALID_VALUE_FOR_FIELD')
  // creatives: máximo 100
  const bad = call(`/rest/adAccounts/${A1}/creatives`, { q: 'criteria', pageSize: '101' })
  assert.equal(bad.status, 400)
  assert.equal(bad.body.code, 'FIELD_VALUE_TOO_HIGH')
  const cr = allAccountPages(`/rest/adAccounts/${A1}/creatives`, { q: 'criteria', pageSize: '5' })
  const total = ok(`/rest/adAccounts/${A1}/creatives`, { q: 'criteria' }).elements
  assert.equal(cr.length, total.length)
  assert.equal(new Set(cr.map((c) => c.id)).size, cr.length)
})

test('paginación start/count en listado de campaign groups', () => {
  const b = ok(`/rest/adAccounts/${A1}/adCampaignGroups`, { start: '1', count: '1' })
  assert.equal(b.elements.length, 1)
  assert.deepEqual(b.paging, { count: 1, start: 1, links: [] })
  const r = call(`/rest/adAccounts/${A1}/adCampaignGroups`, { start: '0', count: '1001' })
  assert.equal(r.status, 400)
  assert.match(r.body.message, /1000/)
})

test('adCampaignGroups: campos, tipos, integridad con la cuenta y batch get', () => {
  const noSearch = call(`/rest/adAccounts/${A1}/adCampaignGroups`, { q: 'search' })
  assert.equal(noSearch.status, 400)
  assert.equal(noSearch.body.code, 'MISSING_FIELD')
  const b = ok(`/rest/adAccounts/${A1}/adCampaignGroups`, { q: 'search', search: '(status:(values:List(ACTIVE,PAUSED)))' })
  assert.ok(b.elements.length >= 2)
  const acct = ok(`/rest/adAccounts/${A1}`)
  for (const g of b.elements) {
    assert.equal(typeof g.id, 'number')
    assert.equal(g.account, `urn:li:sponsoredAccount:${A1}`)
    assert.equal(typeof g.name, 'string')
    assert.ok(Buffer.byteLength(g.name) <= 200)
    assert.equal(typeof g.runSchedule.start, 'number')
    assert.ok(['ACTIVE', 'ARCHIVED', 'CANCELLED', 'DRAFT', 'PAUSED', 'PENDING_DELETION', 'REMOVED'].includes(g.status))
    assert.equal(typeof g.backfilled, 'boolean')
    assert.equal(typeof g.test, 'boolean')
    if (g.totalBudget) {
      assert.equal(typeof g.totalBudget.amount, 'string') // BigDecimal como string
      assert.equal(g.totalBudget.currencyCode, acct.currency)
      assert.equal(typeof g.runSchedule.end, 'number') // "required if totalBudget is set"
    }
    if (g.runSchedule.end !== undefined) assert.ok(g.runSchedule.end > g.runSchedule.start)
    assert.ok(!('allowedCampaignTypes' in g)) // solo cuentas ENTERPRISE
    assert.ok(!('adset_id' in g))
  }
  const ids = b.elements.map((g) => g.id)
  const batch = ok(`/rest/adAccounts/${A1}/adCampaignGroups`, { ids: `List(${ids[0]},1)` })
  assert.ok(batch.results[ids[0]])
  assert.equal(batch.errors['1'].status, 404)
  // un grupo de otra cuenta no es accesible desde esta
  const other = ok(`/rest/adAccounts/${A2}/adCampaignGroups`, { q: 'search', search: '(status:(values:List(ACTIVE)))' }).elements[0]
  assert.equal(call(`/rest/adAccounts/${A1}/adCampaignGroups/${other.id}`).status, 404)
})

test('adCampaigns: campos, enums e integridad group/account', () => {
  const groups = ok(`/rest/adAccounts/${A1}/adCampaignGroups`, { q: 'search', search: '(status:(values:List(ACTIVE,PAUSED)))' }).elements
  const camps = allAccountPages(`/rest/adAccounts/${A1}/adCampaigns`, { q: 'search', search: '(test:false)', pageSize: '3' })
  assert.ok(camps.length >= 5)
  const groupUrns = new Set(groups.map((g) => `urn:li:sponsoredCampaignGroup:${g.id}`))
  for (const c of camps) {
    assert.equal(typeof c.id, 'number')
    assert.equal(c.account, `urn:li:sponsoredAccount:${A1}`)
    assert.ok(groupUrns.has(c.campaignGroup), 'campaignGroup existe y es de la misma cuenta')
    assert.ok(['TEXT_AD', 'SPONSORED_UPDATES', 'SPONSORED_INMAILS', 'DYNAMIC'].includes(c.type))
    assert.ok(['CPM', 'CPC', 'CPV'].includes(c.costType))
    assert.ok(['ACTIVE', 'PAUSED', 'ARCHIVED', 'COMPLETED', 'CANCELED', 'DRAFT', 'PENDING_DELETION', 'REMOVED'].includes(c.status))
    assert.ok(['BRAND_AWARENESS', 'ENGAGEMENT', 'JOB_APPLICANTS', 'LEAD_GENERATION', 'WEBSITE_CONVERSIONS', 'WEBSITE_VISITS', 'VIDEO_VIEWS'].includes(c.objectiveType))
    assert.equal(typeof c.dailyBudget.amount, 'string')
    assert.equal(c.dailyBudget.currencyCode, 'USD')
    assert.equal(c.unitCost.currencyCode, 'USD')
    assert.match(c.locale.country, /^[A-Z]{2}$/)
    assert.match(c.locale.language, /^[a-z]{2}$/)
    assert.equal(typeof c.runSchedule.start, 'number')
    assert.equal(typeof c.offsiteDeliveryEnabled, 'boolean')
    assert.equal(c.test, false)
    if (c.type === 'SPONSORED_UPDATES') assert.match(c.associatedEntity, /^urn:li:organization:\d+$/)
    else assert.ok(!('associatedEntity' in c))
    for (const k of ['adset_id', 'ad_id', 'campaign_id']) assert.ok(!(k in c))
  }
  const byGroup = ok(`/rest/adAccounts/${A1}/adCampaigns`, { q: 'search', search: `(campaignGroup:(values:List(urn:li:sponsoredCampaignGroup:${groups[0].id})))` })
  assert.ok(byGroup.elements.length > 0)
  assert.ok(byGroup.elements.every((c) => c.campaignGroup === `urn:li:sponsoredCampaignGroup:${groups[0].id}`))
  assert.equal(call(`/rest/adAccounts/${A1}/adCampaigns`, { q: 'search' }).body.code, 'MISSING_FIELD')
  assert.equal(ok(`/rest/adAccounts/${A1}/adCampaigns/${camps[0].id}`).id, camps[0].id)
})

test('creatives: campos, URN codificado en path e integridad con campaña', () => {
  const camps = ok(`/rest/adAccounts/${A1}/adCampaigns`, { q: 'search', search: '(test:false)' }).elements
  const campUrns = new Set(camps.map((c) => `urn:li:sponsoredCampaign:${c.id}`))
  const list = ok(`/rest/adAccounts/${A1}/creatives`, { q: 'criteria', sortOrder: 'DESCENDING' }).elements
  assert.ok(list.length > 5)
  for (const c of list) {
    assert.match(c.id, /^urn:li:sponsoredCreative:\d+$/)
    assert.ok(campUrns.has(c.campaign))
    assert.equal(c.account, `urn:li:sponsoredAccount:${A1}`)
    assert.ok(['ACTIVE', 'PAUSED', 'DRAFT', 'ARCHIVED', 'CANCELED', 'PENDING_DELETION', 'REMOVED'].includes(c.intendedStatus))
    assert.equal(typeof c.isServing, 'boolean')
    assert.equal(typeof c.isTest, 'boolean')
    assert.equal(typeof c.createdAt, 'number')
    assert.match(c.content.reference, /^urn:li:(share|ugcPost):\d+$/)
    if (c.isServing) assert.ok(!('servingHoldReasons' in c), 'servingHoldReasons ausente si se sirve')
    else assert.ok(c.servingHoldReasons.length > 0)
    if (c.intendedStatus === 'DRAFT') assert.ok(!('review' in c), 'review ausente en DRAFT')
    else assert.ok(['PENDING', 'APPROVED', 'REJECTED', 'NEEDS_REVIEW'].includes(c.review.status))
  }
  const ids = list.map((c) => Number(c.id.split(':').pop()))
  assert.deepEqual(ids, [...ids].sort((a, b) => b - a))
  const one = ok(`/rest/adAccounts/${A1}/creatives/${encodeURIComponent(list[0].id)}`)
  assert.equal(one.id, list[0].id)
  const filtered = ok(`/rest/adAccounts/${A1}/creatives`, { q: 'criteria', campaigns: `List(${list[0].campaign})`, intendedStatuses: 'List(ACTIVE)' }).elements
  assert.ok(filtered.every((c) => c.campaign === list[0].campaign && c.intendedStatus === 'ACTIVE'))
  assert.equal(call(`/rest/adAccounts/${A2}/creatives/${encodeURIComponent(list[0].id)}`).status, 404)
})

test('adAnalytics q=analytics: forma, tipos y fields por defecto', () => {
  const def = analytics()
  assert.equal(def.status, 200)
  const els = def.body.elements
  assert.ok(els.length >= 5)
  for (const e of els) {
    assert.deepEqual(Object.keys(e).sort(), ['clicks', 'dateRange', 'impressions', 'pivotValues'])
    assert.equal(typeof e.impressions, 'number')
    assert.ok(e.clicks <= e.impressions)
    assert.match(e.pivotValues[0], /^urn:li:sponsoredCampaign:\d+$/)
    assert.deepEqual(e.dateRange, { start: { year: 2026, month: 10, day: 1 }, end: { year: 2026, month: 10, day: 31 } })
  }
  assert.deepEqual(def.body.paging, { count: 10, links: [], start: 0 })
  const f = analytics({ fields: 'impressions,clicks,landingPageClicks,costInLocalCurrency,costInUsd,externalWebsiteConversions,reactions,dateRange,pivotValues' })
  for (const e of f.body.elements) {
    assert.deepEqual(Object.keys(e).sort(), ['clicks', 'costInLocalCurrency', 'costInUsd', 'dateRange', 'externalWebsiteConversions', 'impressions', 'landingPageClicks', 'pivotValues', 'reactions'])
    assert.equal(typeof e.costInLocalCurrency, 'string') // BigDecimal
    assert.match(e.costInLocalCurrency, /^\d+\.\d+$/)
    assert.equal(e.costInUsd, e.costInLocalCurrency) // cuenta USD
    assert.ok(e.landingPageClicks <= e.clicks)
  }
  // métrica documentada no modelada: aceptada y omitida
  const unmodeled = analytics({ fields: 'impressions,videoWatchTime,pivotValues' }).body.elements[0]
  assert.deepEqual(Object.keys(unmodeled).sort(), ['impressions', 'pivotValues'])
  assert.ok(DOCUMENTED_METRICS.has('videoWatchTime'))
  assert.ok(MODELED_METRICS.every((m) => DOCUMENTED_METRICS.has(m)))
})

test('adAnalytics: DAILY, MONTHLY y consistencia entre niveles y granularidades', () => {
  const fields = 'impressions,clicks,costInLocalCurrency,dateRange,pivotValues'
  const all = analytics({ fields, pivot: 'CAMPAIGN' }).body.elements
  const daily = analytics({ fields, pivot: 'CAMPAIGN', timeGranularity: 'DAILY' }).body.elements
  for (const e of daily) assert.deepEqual(e.dateRange.start, e.dateRange.end)
  const days = new Set(daily.map((e) => e.dateRange.start.day))
  assert.ok(days.size <= 31 && days.size > 20)
  assert.equal(sumBy(daily, 'impressions'), sumBy(all, 'impressions'))
  assert.equal(sumBy(daily, 'clicks'), sumBy(all, 'clicks'))
  assert.ok(Math.abs(sumBy(daily, 'costInLocalCurrency') - sumBy(all, 'costInLocalCurrency')) < 1e-6)
  const monthly = analytics({ fields, pivot: 'CAMPAIGN', timeGranularity: 'MONTHLY' }).body.elements
  assert.equal(monthly.length, all.length)
  const acc = analytics({ fields, pivot: 'ACCOUNT' }).body.elements
  const grp = analytics({ fields, pivot: 'CAMPAIGN_GROUP' }).body.elements
  const cre = analytics({ fields, pivot: 'CREATIVE' }).body.elements
  assert.equal(acc.length, 1)
  assert.equal(acc[0].pivotValues[0], `urn:li:sponsoredAccount:${A1}`)
  for (const lvl of [grp, all, cre]) {
    assert.equal(sumBy(lvl, 'impressions'), acc[0].impressions)
    assert.equal(sumBy(lvl, 'clicks'), acc[0].clicks)
    assert.ok(Math.abs(sumBy(lvl, 'costInLocalCurrency') - num(acc[0].costInLocalCurrency)) < 1e-6)
  }
  assert.ok(cre.every((e) => /^urn:li:sponsoredCreative:\d+$/.test(e.pivotValues[0])))
  // integridad: todos los pivotValues de campaña existen
  const campIds = new Set(ok(`/rest/adAccounts/${A1}/adCampaigns`, { q: 'search', search: '(test:false)' }).elements.map((c) => `urn:li:sponsoredCampaign:${c.id}`))
  assert.ok(all.every((e) => campIds.has(e.pivotValues[0])))
  // coste diario <= 150 % del dailyBudget de la campaña (documentado para pacing LIFETIME)
  const camps = new Map(ok(`/rest/adAccounts/${A1}/adCampaigns`, { q: 'search', search: '(test:false)' }).elements.map((c) => [`urn:li:sponsoredCampaign:${c.id}`, c]))
  for (const e of daily) assert.ok(num(e.costInLocalCurrency) <= 1.5 * num(camps.get(e.pivotValues[0]).dailyBudget.amount))
  // sortBy
  const sorted = analytics({ fields, 'sortBy.field': 'IMPRESSIONS', 'sortBy.order': 'DESCENDING' }).body.elements.map((e) => e.impressions)
  assert.deepEqual(sorted, [...sorted].sort((a, b) => b - a))
  assert.equal(analytics({ 'sortBy.field': 'IMPRESSIONS' }).status, 400)
})

test('adAnalytics: facetas, cuenta en otra moneda y respuesta vacía sin actividad', () => {
  const eur = analytics({ accounts: `List(urn:li:sponsoredAccount:${A2})`, fields: 'costInLocalCurrency,costInUsd,pivotValues' }).body.elements
  assert.ok(eur.length > 0)
  for (const e of eur) assert.ok(num(e.costInUsd) > num(e.costInLocalCurrency)) // mock: 1 EUR = 1.08 USD
  const none = analytics({ accounts: 'List(urn:li:sponsoredAccount:1)' })
  assert.equal(none.status, 200)
  assert.deepEqual(none.body.elements, [])
  const draft = analytics({ accounts: `List(urn:li:sponsoredAccount:508100303)` })
  assert.deepEqual(draft.body.elements, [])
  const noRange = analytics({ dateRange: '(start:(year:2025,month:1,day:1),end:(year:2025,month:1,day:31))' })
  assert.deepEqual(noRange.body.elements, [])
  const byType = analytics({ campaignType: 'TEXT_AD' }).body.elements
  const allEls = analytics().body.elements
  assert.ok(byType.length < allEls.length)
})

test('adAnalytics: límite de fields (20) y validación de nombres', () => {
  const twenty = MODELED_METRICS.slice(0, 20).join(',')
  assert.equal(analytics({ fields: twenty }).status, 200)
  const r = analytics({ fields: `${twenty},oneClickLeads` })
  assert.equal(r.status, 400)
  assert.equal(r.body.code, 'FIELD_VALUE_TOO_HIGH')
  const bad = analytics({ fields: 'impressions,metricaInventada' })
  assert.equal(bad.status, 400)
  assert.equal(bad.body.code, 'INVALID_VALUE_FOR_FIELD')
  assert.equal(analytics({ fields: 'impressions,revenueAttributionMetrics' }).status, 400)
  // métrica con versión mínima 202610: rechazada con 202601
  const gated = analytics({ fields: 'memberFollows' }, { ...HEADERS, 'Linkedin-Version': '202601' })
  assert.equal(gated.status, 400)
  assert.equal(analytics({ fields: 'memberFollows,pivotValues' }).status, 200)
})

test('adAnalytics: restricciones de pivots (analytics = 1, statistics <= 3, MEMBER_ solo en analytics)', () => {
  // analytics: un único pivot
  assert.equal(analytics({ pivot: 'List(CAMPAIGN,CREATIVE)' }).status, 400)
  assert.equal(analytics({ pivot: 'CAMPAIGN,CREATIVE' }).status, 400)
  assert.equal(analytics({ pivot: undefined }).body.code, 'MISSING_FIELD')
  assert.equal(analytics({ pivot: 'AD_SET' }).body.code, 'INVALID_VALUE_FOR_FIELD')
  // statistics: hasta tres, sin duplicados, sin MEMBER_
  const two = statistics({ pivots: 'List(CAMPAIGN_GROUP,CAMPAIGN)' })
  assert.equal(two.status, 200)
  for (const e of two.body.elements) {
    assert.equal(e.pivotValues.length, 2)
    assert.match(e.pivotValues[0], /^urn:li:sponsoredCampaignGroup:\d+$/)
    assert.match(e.pivotValues[1], /^urn:li:sponsoredCampaign:\d+$/)
  }
  const three = statistics({ pivots: 'List(ACCOUNT,CAMPAIGN_GROUP,CAMPAIGN)' })
  assert.equal(three.status, 200)
  assert.equal(three.body.elements[0].pivotValues.length, 3)
  assert.equal(statistics({ pivots: 'List(ACCOUNT,CAMPAIGN_GROUP,CAMPAIGN,CREATIVE)' }).status, 400)
  assert.equal(statistics({ pivots: 'List(CAMPAIGN,CAMPAIGN)' }).body.code, 'INVALID_VALUE_DUPLICATE_EXIST')
  assert.equal(statistics({ pivots: 'List(MEMBER_COUNTRY_V2)' }).status, 400)
  assert.equal(statistics({ pivots: undefined }).body.code, 'MISSING_FIELD')
  // pivots documentados pero sin formato de pivotValues confirmado: 501, no valores inventados
  for (const p of ['SHARE', 'COMPANY', 'CONVERSION', 'SERVING_LOCATION']) assert.equal(analytics({ pivot: p }).status, 501)
  assert.equal(analytics({ pivot: 'MEMBER_INDUSTRY' }).status, 501)
  assert.equal(statistics({ pivots: 'List(OBJECTIVE_TYPE)' }).status, 501)
  // pivot con versión mínima
  assert.equal(analytics({ pivot: 'MEMBER_DESIGNATED_MARKET_AREA' }, { ...HEADERS, 'Linkedin-Version': '202608' }).status, 400)
})

test('adAnalytics: pivots demográficos (geo/company) y campos no disponibles', () => {
  const fields = 'impressions,clicks,conversionValueInLocalCurrency,cardImpressions,approximateMemberReach,pivotValues'
  for (const [pivot, re] of [['MEMBER_COUNTRY_V2', /^urn:li:geo:\d+$/], ['MEMBER_REGION_V2', /^urn:li:geo:\d+$/], ['MEMBER_COUNTY', /^urn:li:geo:\d+$/], ['MEMBER_COMPANY', /^urn:li:organization:\d+$/]]) {
    const r = analytics({ pivot: `(${pivot})`, fields })
    assert.equal(r.status, 200, pivot)
    assert.ok(r.body.elements.length > 0)
    for (const e of r.body.elements) {
      assert.deepEqual(Object.keys(e).sort(), ['clicks', 'impressions', 'pivotValues'], 'campos solo no demográficos omitidos')
      assert.match(e.pivotValues[0], re)
      assert.ok(e.impressions >= 3, 'umbral mínimo de 3 eventos')
      assert.ok(e.clicks <= e.impressions)
    }
  }
  // en pivot no demográfico, conversionValueInLocalCurrency sí aparece
  const camp = analytics({ fields: 'conversionValueInLocalCurrency,pivotValues' }).body.elements[0]
  assert.equal(typeof camp.conversionValueInLocalCurrency, 'string')
  // retención: demográficos 2 años, rendimiento 10 años
  const tooEarlyDemo = analytics({ pivot: 'MEMBER_COUNTRY_V2', dateRange: '(start:(year:2020,month:1,day:1))' })
  assert.equal(tooEarlyDemo.status, 400)
  assert.equal(tooEarlyDemo.body.code, 'DATE_TOO_EARLY')
  assert.equal(analytics({ dateRange: '(start:(year:2020,month:1,day:1))' }).status, 200)
  assert.equal(analytics({ dateRange: '(start:(year:2010,month:1,day:1))' }).body.code, 'DATE_TOO_EARLY')
})

test('adAnalytics: validación de parámetros requeridos', () => {
  assert.equal(analytics({ q: undefined }).body.code, 'MISSING_FIELD')
  assert.equal(analytics({ q: 'otro' }).body.code, 'INVALID_VALUE_FOR_FIELD')
  assert.equal(analytics({ q: 'attributedRevenueMetrics' }).status, 501)
  assert.equal(analytics({ timeGranularity: undefined }).body.code, 'MISSING_FIELD')
  assert.equal(analytics({ timeGranularity: 'HOURLY' }).body.code, 'INVALID_VALUE_FOR_FIELD')
  assert.equal(analytics({ dateRange: undefined }).body.code, 'MISSING_FIELD')
  const swapped = analytics({ dateRange: '(start:(year:2026,month:10,day:31),end:(year:2026,month:10,day:1))' })
  assert.equal(swapped.body.code, 'START_DATE_AFTER_END_DATE')
  assert.equal(analytics({ dateRange: '(start:(year:2026,month:2,day:31))' }).body.code, 'INVALID_VALUE_FOR_FIELD')
  assert.equal(analytics({ accounts: undefined }).body.code, 'MISSING_FIELD')
  assert.equal(analytics({ accounts: 'List(urn:li:sponsoredCampaign:1)' }).body.code, 'INVALID_VALUE_FOR_FIELD')
  // dateRange.end omitido: por defecto hoy (fijo del mock)
  const open = analytics({ dateRange: '(start:(year:2026,month:11,day:1))', fields: 'dateRange,pivotValues' }).body.elements[0]
  assert.deepEqual(open.dateRange.end, { year: 2026, month: 11, day: 22 })
})

test('determinismo: mismo seed igual, distinto seed distinto', () => {
  const a = buildLinkedInDataset(7)
  const b = buildLinkedInDataset(7)
  assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)))
  const c = buildLinkedInDataset(8)
  assert.notDeepEqual(a.facts.slice(0, 20).map((f) => f.m.impressions), c.facts.slice(0, 20).map((f) => f.m.impressions))
  const r1 = analytics({ timeGranularity: 'DAILY' })
  const r2 = analytics({ timeGranularity: 'DAILY' })
  assert.equal(JSON.stringify(r1), JSON.stringify(r2))
  const custom = handleLinkedIn({ method: 'GET', path: '/rest/adAnalytics', query: { q: 'analytics', pivot: 'CAMPAIGN', timeGranularity: 'ALL', dateRange: DR, accounts: `List(urn:li:sponsoredAccount:${A1})` }, headers: HEADERS }, { seed: 7 })
  assert.equal(custom.status, 200)
})

test('invariantes de hechos: integridad entre entidades y métricas', () => {
  const ds = buildLinkedInDataset()
  const acc = new Set(ds.accounts.map((a) => a.id))
  const grp = new Map(ds.campaignGroups.map((g) => [`urn:li:sponsoredCampaignGroup:${g.id}`, g]))
  const cmp = new Map(ds.campaigns.map((c) => [c.id, c]))
  const cre = new Map(ds.creatives.map((c) => [c.id, c]))
  for (const c of ds.campaigns) {
    assert.ok(acc.has(Number(c.account.split(':').pop())))
    assert.equal(grp.get(c.campaignGroup).account, c.account)
  }
  for (const f of ds.facts) {
    const creative = cre.get(f.creativeId)
    assert.ok(creative, 'creative existe')
    assert.equal(creative.campaign, `urn:li:sponsoredCampaign:${f.campaignId}`)
    assert.equal(cmp.get(f.campaignId).campaignGroup, `urn:li:sponsoredCampaignGroup:${f.groupId}`)
    assert.notEqual(creative.intendedStatus, 'DRAFT')
    const m = f.m
    assert.ok(m.clicks <= m.impressions)
    assert.ok(m.landingPageClicks <= m.clicks)
    assert.ok(m.likes <= m.reactions)
    assert.ok(m.videoViews <= m.videoStarts)
    assert.ok(m.oneClickLeads <= m.oneClickLeadFormOpens)
    assert.ok(m.totalEngagements >= m.clicks)
    assert.equal(m.externalWebsiteConversions, m.externalWebsitePostClickConversions + m.externalWebsitePostViewConversions)
    for (const v of Object.values(m)) assert.ok(Number.isInteger(v) && v >= 0)
  }
})

test('derived: ctr, cpc y cpm los calcula la app, no la API', () => {
  const row = analytics({ fields: 'impressions,clicks,costInLocalCurrency,pivotValues', pivot: 'ACCOUNT' }).body.elements[0]
  for (const k of ['ctr', 'cpc', 'cpm']) assert.ok(!(k in row), `${k} no existe en la API`)
  const d = deriveLinkedInMetrics(row)
  assert.ok(Math.abs(d.ctr - row.clicks / row.impressions) < 1e-12)
  assert.ok(Math.abs(d.cpc - num(row.costInLocalCurrency) / row.clicks) < 1e-9)
  assert.ok(Math.abs(d.cpm - (num(row.costInLocalCurrency) / row.impressions) * 1000) < 1e-9)
  assert.deepEqual(deriveLinkedInMetrics({ impressions: 0, clicks: 0, costInLocalCurrency: '0.0' }), { ctr: null, cpc: null, cpm: null })
})

test('no aparecen campos ni identificadores de Meta en ninguna respuesta', () => {
  const bodies = [
    ok('/rest/adAccounts', { q: 'search' }),
    ok(`/rest/adAccounts/${A1}`),
    ok(`/rest/adAccounts/${A1}/adCampaignGroups`, { q: 'search', search: '(status:(values:List(ACTIVE)))' }),
    ok(`/rest/adAccounts/${A1}/adCampaigns`, { q: 'search', search: '(test:false)' }),
    ok(`/rest/adAccounts/${A1}/creatives`, { q: 'criteria' }),
    analytics({ timeGranularity: 'DAILY', fields: MODELED_METRICS.slice(0, 20).join(',') }).body,
    statistics({ pivots: 'List(ACCOUNT,CAMPAIGN_GROUP,CAMPAIGN)' }).body,
    analytics({ pivot: 'MEMBER_COUNTRY_V2' }).body,
    call('/rest/adAccounts/999').body,
    call('/rest/adAnalytics', {}, { ...HEADERS, 'x-mock-force-error': '429' }).body,
  ]
  const forbiddenKeys = new Set(['adset_id', 'adset', 'ad_id', 'campaign_id', 'actions', 'action_values', 'account_id', 'spend', 'reach', 'frequency'])
  const walk = (v) => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) { assert.ok(!forbiddenKeys.has(k), `clave de Meta: ${k}`); walk(x) }
    }
  }
  for (const b of bodies) {
    walk(b)
    const s = JSON.stringify(b)
    assert.ok(!s.includes('adset_id'))
    assert.ok(!s.includes('"actions"'))
    assert.ok(!/act_\d/.test(s), 'sin ids act_<n> de Meta')
  }
})

test('contrato documentado: existe y registra versión y fecha de consulta', () => {
  const p = new URL('../docs/api-contracts/linkedin.md', import.meta.url)
  assert.ok(existsSync(p))
  const md = readFileSync(p, 'utf8')
  assert.match(md, /202611/)
  assert.match(md, /2026-11-22/)
  assert.match(md, /Incertidumbres/)
  assert.match(md, /\| *derived *\|/)
})
