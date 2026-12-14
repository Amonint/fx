// Mock determinista de LinkedIn Marketing API (Advertising + Reporting).
//
// API:        LinkedIn Marketing API, variante REST versionada (base https://api.linkedin.com/rest/)
// Versión:    Linkedin-Version 202611 (activas en el mock: 202601..202611, ver ACTIVE_VERSIONS)
// Fecha de consulta de la documentación oficial: 2026-11-22
// Fuente:     https://learn.microsoft.com/en-us/linkedin/marketing/ (vista li-lms-2026-11)
// Contrato:   docs/api-contracts/linkedin.md
//
// Endpoints modelados (todos GET; otro método responde 501 NOT_IMPLEMENTED):
//   /rest/adAccounts                                  q=search      (cursor pageSize/pageToken, max 1000)
//   /rest/adAccounts/{id}
//   /rest/adAccounts/{id}/adCampaignGroups            q=search | ids=List() | listado start/count
//   /rest/adAccounts/{id}/adCampaignGroups/{gid}
//   /rest/adAccounts/{id}/adCampaigns                 q=search      (cursor pageSize/pageToken, max 1000)
//   /rest/adAccounts/{id}/adCampaigns/{cid}
//   /rest/adAccounts/{id}/creatives                   q=criteria    (cursor pageSize/pageToken, max 100)
//   /rest/adAccounts/{id}/creatives/{urn codificado}
//   /rest/adAnalytics                                 q=analytics | q=statistics
//
// Jerarquía (la de LinkedIn, no la de Meta):
//   adAccount (urn:li:sponsoredAccount) > campaign group (urn:li:sponsoredCampaignGroup)
//   > campaign (urn:li:sponsoredCampaign) > creative (urn:li:sponsoredCreative)
//
// ORIGINAL (api) vs DERIVADO (derived):
//   - Todo lo que devuelve handleLinkedIn usa nombres y formas de la API (impressions,
//     costInLocalCurrency, pivotValues, dateRange, ...). BigDecimal se serializa como string.
//   - deriveLinkedInMetrics() calcula ctr, cpc y cpm: son DERIVED (los calcula la app, la API
//     no los devuelve). El mock nunca los emite en respuestas.
//
// Limitaciones (detalle e incertidumbres en el contrato):
//   - Solo lectura y solo datos sintéticos; sin credenciales ni red. Cualquier Bearer no vacío vale.
//   - Pivots documentados pero con formato de pivotValues no confirmado (SHARE, COMPANY, CONVERSION,
//     OBJECTIVE_TYPE, SERVING_LOCATION, MEMBER_INDUSTRY, ...) responden 501 en lugar de inventar valores.
//   - Métricas documentadas que el mock no genera se aceptan en `fields` y se omiten del elemento.
//   - q=attributedRevenueMetrics, creación/edición, batch create/update, targetingCriteria y campos
//     de proyección (`fields` en endpoints de entidades) no están modelados.
//   - Errores forzados: cabecera x-mock-force-error con 403, 429, 500 o 503.
import { mulberry32, allocate } from './prng.mjs'

export const DEFAULT_LINKEDIN_SEED = 202611
export const ACTIVE_VERSIONS = [
  '202601', '202602', '202603', '202604', '202605', '202606',
  '202607', '202608', '202609', '202610', '202611',
]
export const LATEST_VERSION = '202611'
export const MAX_FIELDS_PER_REQUEST = 20 // adAnalytics: "Request up to 20 metrics"
export const MAX_ANALYTICS_ELEMENTS = 15000
export const MAX_METRIC_VALUES_PER_WINDOW = 45_000_000 // 5 minutos
const MOCK_FX_EUR_USD = 1.08 // constante del mock; la API no documenta cómo calcula costInUsd

// "Hoy" fijo para que las respuestas sean reproducibles.
const DAY = 86400000
const dn = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / DAY)
const ymd = (n) => {
  const t = new Date(n * DAY)
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() }
}
const isoDay = (n) => new Date(n * DAY).toISOString().slice(0, 10)
const MOCK_TODAY = dn(2026, 11, 22)
const DATA_START = dn(2026, 9, 1)
const DATA_END = MOCK_TODAY

// ---------------------------------------------------------------------------------------------
// Catálogos oficiales (nombres técnicos tal cual aparecen en la documentación)
// ---------------------------------------------------------------------------------------------
const DOC_METRICS = `actionClicks adUnitClicks appointmentsScheduled approximateMemberReach averageDwellTime
averageEventWatchTime averageEventWatchTimeOver15Seconds averageEventWatchTimeOver2Minutes
averageEventWatchTimeOver30Seconds averageVideoWatchTime audiencePenetration cardClicks cardImpressions clicks
commentLikes comments companyPageClicks conversionValueInLocalCurrency costInLocalCurrency costInUsd
costPerEventView costPerEventViewOver15Seconds costPerEventViewOver2Minutes costPerEventViewOver30Seconds
costPerQualifiedLead dateRange documentCompletions documentFirstQuartileCompletions documentMidpointCompletions
documentThirdQuartileCompletions downloadClicks eventViews eventViewsOver15Seconds eventViewsOver2Minutes
eventViewsOver30Seconds eventWatchTime externalWebsiteConversions externalWebsitePostClickConversions
externalWebsitePostViewConversions follows fullScreenPlays headlineClicks headlineImpressions impressions
jobApplications jobApplyClicks landingPageClicks leadGenerationMailContactInfoShares
leadGenerationMailInterestedClicks likes memberFollows memberProfileClicks oneClickLeadFormOpens oneClickLeads
opens otherEngagements pivotValues postClickJobApplications postClickJobApplyClicks postClickRegistrations
postViewJobApplications postViewJobApplyClicks postViewRegistrations qualifiedLeads reactions registrations
revenueAttributionMetrics sends shares subscriptionClicks talentLeads textUrlClicks totalEngagements
validWorkEmailLeads videoCompletions videoFirstQuartileCompletions videoMidpointCompletions videoStarts
videoThirdQuartileCompletions videoViews videoWatchTime viralCardClicks viralCardImpressions viralClicks
viralCommentLikes viralComments viralCompanyPageClicks viralDocumentCompletions
viralDocumentFirstQuartileCompletions viralDocumentMidpointCompletions viralDocumentThirdQuartileCompletions
viralDownloadClicks viralExternalWebsiteConversions viralExternalWebsitePostClickConversions
viralExternalWebsitePostViewConversions viralFollows viralFullScreenPlays viralImpressions viralJobApplications
viralJobApplyClicks viralLandingPageClicks viralLikes viralOneClickLeadFormOpens viralOneClickLeads
viralOtherEngagements viralPostClickJobApplications viralPostClickJobApplyClicks viralPostClickRegistrations
viralPostViewJobApplications viralPostViewJobApplyClicks viralPostViewRegistrations viralReactions
viralRegistrations viralShares viralSubscriptionClicks viralTotalEngagements viralVideoCompletions
viralVideoFirstQuartileCompletions viralVideoMidpointCompletions viralVideoStarts
viralVideoThirdQuartileCompletions viralVideoViews`.split(/\s+/)
export const DOCUMENTED_METRICS = new Set(DOC_METRICS)

// Métricas documentadas con restricción de versión ("only supported from API version ...").
const METRIC_MIN_VERSION = {
  appointmentsScheduled: '202605',
  averageDwellTime: '202411',
  audiencePenetration: '202411',
  memberFollows: '202610',
  memberProfileClicks: '202610',
}
// "Non-demographic pivots only (i.e. not MEMBER_)".
const NON_DEMOGRAPHIC_ONLY = new Set([
  'conversionValueInLocalCurrency', 'cardImpressions', 'cardClicks',
  'viralCardImpressions', 'viralCardClicks', 'approximateMemberReach',
])
const BIGDECIMAL_METRICS = new Set(['costInLocalCurrency', 'costInUsd', 'conversionValueInLocalCurrency'])
// Métricas que el mock genera (todas long salvo BigDecimal).
export const MODELED_METRICS = [
  'impressions', 'clicks', 'landingPageClicks', 'costInLocalCurrency', 'costInUsd',
  'externalWebsiteConversions', 'externalWebsitePostClickConversions', 'externalWebsitePostViewConversions',
  'conversionValueInLocalCurrency', 'reactions', 'likes', 'comments', 'shares', 'follows',
  'otherEngagements', 'totalEngagements', 'companyPageClicks',
  'oneClickLeadFormOpens', 'oneClickLeads', 'videoStarts', 'videoViews', 'videoCompletions',
]
const MODELED = new Set(MODELED_METRICS)

const ANALYTICS_PIVOTS = new Set(`COMPANY ACCOUNT SHARE CAMPAIGN CREATIVE CAMPAIGN_GROUP CONVERSION CONVERSATION_NODE
CONVERSATION_NODE_OPTION_INDEX SERVING_LOCATION CARD_INDEX MEMBER_COMPANY_SIZE MEMBER_INDUSTRY MEMBER_SENIORITY
MEMBER_JOB_TITLE MEMBER_JOB_FUNCTION MEMBER_COUNTRY_V2 MEMBER_REGION_V2 MEMBER_COUNTY MEMBER_COMPANY
MEMBER_DESIGNATED_MARKET_AREA PLACEMENT_NAME IMPRESSION_DEVICE_TYPE EVENT_STAGE`.split(/\s+/))
const STATISTICS_PIVOTS = new Set(`COMPANY ACCOUNT SHARE CAMPAIGN CREATIVE CAMPAIGN_GROUP CONVERSION CONVERSATION_NODE
CONVERSATION_NODE_OPTION_INDEX SERVING_LOCATION OBJECTIVE_TYPE CARD_INDEX PLACEMENT_NAME IMPRESSION_DEVICE_TYPE
EVENT_STAGE`.split(/\s+/))
const PIVOT_MIN_VERSION = { MEMBER_DESIGNATED_MARKET_AREA: '202609' }
const ENTITY_PIVOTS = new Set(['ACCOUNT', 'CAMPAIGN_GROUP', 'CAMPAIGN', 'CREATIVE'])
const DEMOGRAPHIC_SEGMENTS = {
  MEMBER_COUNTRY_V2: ['urn:li:geo:101001', 'urn:li:geo:101002', 'urn:li:geo:101003', 'urn:li:geo:101004', 'urn:li:geo:101005', 'urn:li:geo:101006'],
  MEMBER_REGION_V2: ['urn:li:geo:102001', 'urn:li:geo:102002', 'urn:li:geo:102003', 'urn:li:geo:102004', 'urn:li:geo:102005', 'urn:li:geo:102006', 'urn:li:geo:102007'],
  MEMBER_COUNTY: ['urn:li:geo:103001', 'urn:li:geo:103002', 'urn:li:geo:103003', 'urn:li:geo:103004', 'urn:li:geo:103005'],
  MEMBER_COMPANY: ['urn:li:organization:910001', 'urn:li:organization:910002', 'urn:li:organization:910003', 'urn:li:organization:910004', 'urn:li:organization:910005', 'urn:li:organization:910006', 'urn:li:organization:910007'],
}
const GRANULARITIES = new Set(['ALL', 'DAILY', 'MONTHLY', 'YEARLY'])
const SORT_FIELDS = {
  COST_IN_LOCAL_CURRENCY: 'costInLocalCurrency', IMPRESSIONS: 'impressions', CLICKS: 'clicks',
  ONE_CLICK_LEADS: 'oneClickLeads', OPENS: 'opens', SENDS: 'sends',
  EXTERNAL_WEBSITE_CONVERSIONS: 'externalWebsiteConversions',
}
const CAMPAIGN_TYPES = ['TEXT_AD', 'SPONSORED_UPDATES', 'SPONSORED_INMAILS', 'DYNAMIC']

// ---------------------------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------------------------
function hashSeed(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
const fmtUnits = (u) => {
  const whole = Math.floor(u / 100000)
  let frac = String(u % 100000).padStart(5, '0').replace(/0+$/, '')
  if (!frac) frac = '0'
  return `${whole}.${frac}`
}
const safeDecode = (s) => { try { return decodeURIComponent(s) } catch { return s } }
const idOf = (u) => String(u).split(':').pop()

// Parser mínimo de la sintaxis Rest.li 2.0: (k:v,k:(..)) y List(a,b).
export function parseRestli(input) {
  const s = String(input)
  let i = 0
  function value() {
    if (s.startsWith('List(', i)) {
      i += 5
      const out = []
      if (s[i] === ')') { i++; return out }
      for (;;) {
        out.push(value())
        if (s[i] === ',') { i++; continue }
        if (s[i] === ')') { i++; return out }
        throw new Error('Rest.li: lista mal formada')
      }
    }
    if (s[i] === '(') {
      i++
      const obj = {}
      if (s[i] === ')') { i++; return obj }
      for (;;) {
        const c = s.indexOf(':', i)
        if (c < 0) throw new Error('Rest.li: objeto mal formado')
        const key = s.slice(i, c)
        i = c + 1
        obj[key] = value()
        if (s[i] === ',') { i++; continue }
        if (s[i] === ')') { i++; return obj }
        throw new Error('Rest.li: objeto mal formado')
      }
    }
    let j = i
    while (j < s.length && s[j] !== ',' && s[j] !== ')') j++
    const raw = s.slice(i, j)
    i = j
    return safeDecode(raw)
  }
  const v = value()
  if (i !== s.length) throw new Error('Rest.li: texto sobrante')
  return v
}

function listParam(raw) {
  if (raw === undefined || raw === null || raw === '') return []
  const v = parseRestli(raw)
  return Array.isArray(v) ? v : [v]
}

// ---------------------------------------------------------------------------------------------
// Generador determinista del dataset
// ---------------------------------------------------------------------------------------------
const ACCOUNT_SPECS = [
  { id: 508100101, name: 'Universidad Andina Demo · LinkedIn', currency: 'USD', status: 'ACTIVE', ref: 70010001, groups: 3 },
  { id: 508100202, name: 'Contoso Demo Ads', currency: 'EUR', status: 'ACTIVE', ref: 70010002, groups: 3 },
  { id: 508100303, name: 'Fabrikam Demo Draft', currency: 'USD', status: 'DRAFT', ref: 70010003, groups: 1 },
]
const OBJECTIVES = ['BRAND_AWARENESS', 'ENGAGEMENT', 'LEAD_GENERATION', 'WEBSITE_CONVERSIONS', 'WEBSITE_VISITS', 'VIDEO_VIEWS']
const GROUP_NAMES = ['Posgrados: profesionales en activo', 'Educación continua: empresas', 'Maestrías: perfil directivo']
const CAMPAIGN_NAMES = ['MAESTRIAS', 'EDUCACION CONTINUA', 'RETARGETING', 'WEBINAR', 'VIDEO MARCA', 'CASOS DE EXITO', 'EJECUTIVOS'].map((tema) => `MKT MEL 2026-1 ${tema}`)
const PAUSE_GROUP_DAY = dn(2026, 10, 15)
const PAUSE_CAMPAIGN_DAY = dn(2026, 10, 20)

export function buildLinkedInDataset(seed = DEFAULT_LINKEDIN_SEED) {
  const rng = mulberry32(seed)
  const ri = (a, b) => a + Math.floor(rng() * (b - a + 1))
  const pick = (arr) => arr[Math.floor(rng() * arr.length)]
  const baseTs = Date.UTC(2026, 6, 1)

  const accounts = []
  const campaignGroups = []
  const campaigns = []
  const creatives = []
  const facts = []
  const internal = { campaign: new Map(), account: new Map(), creative: new Map() }
  let gSeq = 600100001
  let cSeq = 700200001
  let crSeq = 800300001
  let shareSeq = 6900000000000000000n

  for (const spec of ACCOUNT_SPECS) {
    const createdTime = baseTs + ri(0, 20) * DAY
    accounts.push({
      test: false,
      changeAuditStamps: { created: { time: createdTime }, lastModified: { time: createdTime + ri(1, 40) * DAY } },
      currency: spec.currency,
      id: spec.id,
      name: spec.name,
      notifiedOnCampaignOptimization: true,
      notifiedOnCreativeApproval: true,
      notifiedOnCreativeRejection: true,
      notifiedOnEndOfCampaign: true,
      reference: `urn:li:organization:${spec.ref}`,
      servingStatuses: spec.status === 'ACTIVE' ? ['RUNNABLE'] : ['STOPPED'],
      status: spec.status,
      type: 'BUSINESS',
      version: { versionTag: String(ri(1, 12)) },
    })
    internal.account.set(spec.id, { currency: spec.currency, fx: spec.currency === 'EUR' ? MOCK_FX_EUR_USD : 1 })

    for (let g = 0; g < spec.groups; g++) {
      const gid = gSeq++
      const paused = spec.status === 'ACTIVE' && g === 2
      const status = spec.status !== 'ACTIVE' ? 'DRAFT' : paused ? 'PAUSED' : 'ACTIVE'
      const withBudget = g === 1
      const start = Date.UTC(2026, 7, 1 + g)
      const group = {
        account: `urn:li:sponsoredAccount:${spec.id}`,
        backfilled: false,
        changeAuditStamps: { created: { time: createdTime + DAY }, lastModified: { time: createdTime + 2 * DAY } },
        id: gid,
        name: GROUP_NAMES[g % GROUP_NAMES.length],
        runSchedule: withBudget ? { start, end: Date.UTC(2027, 2, 31) } : { start },
        servingStatuses: status === 'ACTIVE' ? ['RUNNABLE'] : status === 'PAUSED' ? ['STOPPED'] : ['CAMPAIGN_GROUP_START_DATE_HOLD'],
        status,
        test: false,
      }
      if (withBudget) group.totalBudget = { amount: String(ri(40, 90) * 1000), currencyCode: spec.currency }
      campaignGroups.push(group)
      if (spec.status !== 'ACTIVE') continue

      const nCamp = 2 + (g % 2)
      for (let c = 0; c < nCamp; c++) {
        const cid = cSeq++
        const type = pick(['SPONSORED_UPDATES', 'SPONSORED_UPDATES', 'TEXT_AD', 'SPONSORED_INMAILS'])
        const costType = type === 'SPONSORED_INMAILS' ? 'CPM' : type === 'TEXT_AD' ? pick(['CPC', 'CPM']) : pick(['CPC', 'CPM', 'CPV'])
        let objective = pick(OBJECTIVES)
        if (costType === 'CPV') objective = 'VIDEO_VIEWS'
        const groupPaused = status === 'PAUSED'
        const completed = !groupPaused && c === nCamp - 1 && g === 0
        const campPaused = !groupPaused && !completed && c === 1 && g === 1
        const cStatus = completed ? 'COMPLETED' : campPaused ? 'PAUSED' : 'ACTIVE'
        const cStart = Date.UTC(2026, 7, 20 + ri(0, 20))
        const cEnd = completed ? Date.UTC(2026, 9, 31) : c === 0 ? Date.UTC(2026, 11, 31) : undefined
        const dailyBudget = ri(5, 40) * 10
        const cpc = ri(250, 700) / 100
        const cpm = ri(20, 45)
        const cpv = ri(5, 20) / 100
        const unit = costType === 'CPC' ? cpc : costType === 'CPM' ? cpm : cpv
        const servingStatuses = cStatus === 'ACTIVE' && !groupPaused ? ['RUNNABLE']
          : groupPaused ? ['CAMPAIGN_GROUP_STATUS_HOLD']
            : completed ? ['CAMPAIGN_END_DATE_HOLD'] : ['STOPPED']
        const camp = {
          account: `urn:li:sponsoredAccount:${spec.id}`,
          audienceExpansionEnabled: false,
          campaignGroup: `urn:li:sponsoredCampaignGroup:${gid}`,
          changeAuditStamps: { created: { time: cStart - 5 * DAY }, lastModified: { time: cStart } },
          connectedTelevisionOnly: false,
          costType,
          creativeSelection: 'OPTIMIZED',
          dailyBudget: { amount: String(dailyBudget), currencyCode: spec.currency },
          id: cid,
          locale: { country: 'US', language: 'en' },
          name: `${CAMPAIGN_NAMES[(c + g * 2) % CAMPAIGN_NAMES.length]} ${cid % 100}`,
          objectiveType: objective,
          offsiteDeliveryEnabled: false,
          optimizationTargetType: 'NONE',
          runSchedule: cEnd ? { start: cStart, end: cEnd } : { start: cStart },
          servingStatuses,
          status: cStatus,
          test: false,
          type,
          unitCost: { amount: String(unit), currencyCode: spec.currency },
          version: { versionTag: String(ri(1, 9)) },
        }
        if (type === 'SPONSORED_UPDATES') camp.associatedEntity = `urn:li:organization:${spec.ref}`
        campaigns.push(camp)
        const stopDay = groupPaused ? PAUSE_GROUP_DAY : campPaused ? PAUSE_CAMPAIGN_DAY : DATA_END
        const spend = {
          ctr: type === 'SPONSORED_UPDATES' ? ri(40, 110) / 10000 : ri(15, 55) / 10000,
          lp: ri(70, 90) / 100,
          target: dailyBudget * (ri(50, 85) / 100),
        }
        internal.campaign.set(cid, { accountId: spec.id, groupId: gid, type, costType, objective, currency: spec.currency })

        const nCr = 2 + ((c + g) % 2)
        for (let k = 0; k < nCr; k++) {
          const crid = crSeq++
          const intendedStatus = k === nCr - 1 && c === 0 && g === 0 ? 'DRAFT' : k === 1 && c === 1 ? 'PAUSED' : 'ACTIVE'
          const campRunnable = servingStatuses[0] === 'RUNNABLE'
          const isServing = campRunnable && intendedStatus === 'ACTIVE'
          const creative = {
            account: `urn:li:sponsoredAccount:${spec.id}`,
            campaign: `urn:li:sponsoredCampaign:${cid}`,
            content: { reference: `urn:li:share:${shareSeq++}` },
            createdAt: cStart,
            createdBy: `urn:li:person:${hashSeed(`p${crid}`).toString(36)}`,
            id: `urn:li:sponsoredCreative:${crid}`,
            intendedStatus,
            isServing,
            isTest: false,
            lastModifiedAt: cStart + DAY,
            lastModifiedBy: `urn:li:person:${hashSeed(`p${crid}`).toString(36)}`,
            name: `Creative ${crid % 1000}`,
          }
          if (intendedStatus !== 'DRAFT') creative.review = { status: 'APPROVED' }
          if (!isServing) {
            const reasons = []
            if (intendedStatus !== 'ACTIVE') reasons.push('STOPPED')
            if (groupPaused) reasons.push('CAMPAIGN_GROUP_STATUS_HOLD')
            else if (completed) reasons.push('CAMPAIGN_END_DATE_HOLD')
            else if (!campRunnable) reasons.push('CAMPAIGN_STOPPED')
            creative.servingHoldReasons = reasons
          }
          creatives.push(creative)
          internal.creative.set(creative.id, { campaignId: cid, accountId: spec.id })
          if (intendedStatus === 'DRAFT') continue

          const share = 0.8 + 0.4 * (k / nCr) // reparto del gasto entre creatives
          const first = Math.max(DATA_START, Math.floor(cStart / DAY))
          const last = Math.min(stopDay, cEnd ? Math.floor(cEnd / DAY) - 1 : DATA_END)
          for (let day = first; day <= last; day++) {
            const dow = (day + 4) % 7
            const f = (dow === 0 || dow === 6 ? 0.55 : 1) * (0.8 + 0.4 * rng()) * share / nCr * 1.3
            facts.push(genFact(rng, camp, spend, f, internal.account.get(spec.id).fx, creative.id, cid, gid, spec.id, day, { cpc, cpm, cpv, costType, type, objective }))
          }
        }
      }
    }
  }
  return { seed, accounts, campaignGroups, campaigns, creatives, facts, internal }
}

function genFact(rng, camp, spend, f, fx, creativeId, campaignId, groupId, accountId, day, p) {
  const budget = spend.target * f
  const v = () => 0.9 + 0.2 * rng()
  let imp, clicks, views = 0, starts = 0
  if (p.costType === 'CPM') {
    imp = Math.round((budget / p.cpm) * 1000)
    clicks = Math.min(imp, Math.round(imp * spend.ctr * v()))
  } else if (p.costType === 'CPC') {
    clicks = Math.round(budget / p.cpc)
    imp = Math.max(clicks, Math.round((clicks / spend.ctr) * v()))
  } else {
    views = Math.round(budget / p.cpv)
    starts = Math.max(views, Math.round(views / 0.35))
    imp = Math.max(starts, Math.round(starts / 0.9))
    clicks = Math.min(imp, Math.round(imp * spend.ctr * v()))
  }
  if (p.costType !== 'CPV' && p.objective === 'VIDEO_VIEWS') {
    starts = Math.round(imp * 0.5)
    views = Math.round(starts * 0.35)
  }
  const landing = Math.min(clicks, Math.round(clicks * spend.lp))
  const sponsored = p.type === 'SPONSORED_UPDATES'
  const reactions = sponsored ? Math.round(imp * 0.002 * v()) : 0
  const likes = Math.min(reactions, Math.round(reactions * 0.8))
  const comments = sponsored ? Math.round(reactions * 0.08) : 0
  const shares = sponsored ? Math.round(reactions * 0.05) : 0
  const follows = sponsored ? Math.round(reactions * 0.04) : 0
  const otherEngagements = Math.round(imp * 0.0004 * v())
  const companyPageClicks = Math.min(clicks, Math.round(clicks * 0.08))
  const postClick = p.objective === 'WEBSITE_CONVERSIONS' ? Math.round(landing * 0.06) : 0
  const postView = p.objective === 'WEBSITE_CONVERSIONS' ? Math.round(imp * 0.0002) : 0
  const forms = p.objective === 'LEAD_GENERATION' ? Math.round(clicks * 0.4) : 0
  const leads = Math.round(forms * 0.35)
  const unitsPerCurrency = 100000
  const price = p.costType === 'CPC' ? p.cpc : p.costType === 'CPM' ? p.cpm : p.cpv
  let costLocal
  if (p.costType === 'CPC') costLocal = clicks * Math.round(price * unitsPerCurrency * v() * 0.97)
  else if (p.costType === 'CPM') costLocal = Math.round((imp / 1000) * price * unitsPerCurrency)
  else costLocal = views * Math.round(price * unitsPerCurrency)
  const conv = postClick + postView
  const m = {
    impressions: imp,
    clicks,
    landingPageClicks: landing,
    costInLocalCurrency: costLocal,
    costInUsd: Math.round(costLocal * fx),
    externalWebsiteConversions: conv,
    externalWebsitePostClickConversions: postClick,
    externalWebsitePostViewConversions: postView,
    conversionValueInLocalCurrency: conv * 4500000,
    reactions, likes, comments, shares, follows, otherEngagements,
    totalEngagements: 0,
    companyPageClicks,
    oneClickLeadFormOpens: forms,
    oneClickLeads: leads,
    videoStarts: starts,
    videoViews: views,
    videoCompletions: Math.round(views * 0.4),
  }
  m.totalEngagements = m.clicks + m.reactions + m.comments + m.shares + m.follows + m.otherEngagements
  return { creativeId, campaignId, groupId, accountId, day, m }
}

// ---------------------------------------------------------------------------------------------
// Métricas derivadas (DERIVED: las calcula la app, no las devuelve LinkedIn)
// ---------------------------------------------------------------------------------------------
export function deriveLinkedInMetrics(row) {
  const imp = Number(row.impressions ?? 0)
  const clicks = Number(row.clicks ?? 0)
  const cost = Number(row.costInLocalCurrency ?? 0)
  return {
    ctr: imp > 0 ? clicks / imp : null,
    cpc: clicks > 0 ? cost / clicks : null,
    cpm: imp > 0 ? (cost / imp) * 1000 : null,
  }
}

// ---------------------------------------------------------------------------------------------
// Errores
// ---------------------------------------------------------------------------------------------
const VALIDATION_CODES = new Set(['MISSING_FIELD', 'INVALID_VALUE_FOR_FIELD', 'FIELD_VALUE_TOO_HIGH', 'FIELD_VALUE_TOO_LOW', 'INVALID_VALUE_DUPLICATE_EXIST'])
function err(status, code, message, opts = {}) {
  const body = {}
  if (opts.serviceErrorCode ?? (opts.entity && VALIDATION_CODES.has(code))) body.serviceErrorCode = opts.serviceErrorCode ?? 10007
  body.message = message
  body.status = status
  if (code) body.code = code
  return { status, body }
}
class HttpError extends Error {
  constructor(res) { super(res.body.message); this.res = res }
}
const fail = (...a) => { throw new HttpError(err(...a)) }

// ---------------------------------------------------------------------------------------------
// Paginación
// ---------------------------------------------------------------------------------------------
function encodeToken(offset) {
  return Buffer.from(`lnk:${offset}`).toString('base64url')
}
function decodeToken(tok) {
  try {
    const s = Buffer.from(String(tok), 'base64url').toString()
    const m = /^lnk:(\d+)$/.exec(s)
    return m ? Number(m[1]) : null
  } catch { return null }
}
function cursorPage(list, query, { max, def }) {
  let size = def
  if (query.pageSize !== undefined) {
    if (!/^-?\d+$/.test(String(query.pageSize))) fail(400, 'INVALID_VALUE_FOR_FIELD', `pageSize can't be set to ${query.pageSize}`, { entity: true })
    size = Number(query.pageSize)
    if (size < 1) fail(400, 'FIELD_VALUE_TOO_LOW', `pageSize value ${size} can't be lower than 1`, { entity: true })
    if (size > max) fail(400, 'FIELD_VALUE_TOO_HIGH', `pageSize value ${size} can't be higher than ${max}`, { entity: true })
  }
  let offset = 0
  if (query.pageToken !== undefined && query.pageToken !== '') {
    offset = decodeToken(query.pageToken)
    if (offset === null || offset > list.length) fail(400, 'INVALID_VALUE_FOR_FIELD', `pageToken can't be set to ${query.pageToken}`, { entity: true })
  }
  const elements = list.slice(offset, offset + size)
  const metadata = {}
  if (offset + size < list.length) metadata.nextPageToken = encodeToken(offset + size)
  return { elements, metadata }
}

// ---------------------------------------------------------------------------------------------
// Finders de entidades
// ---------------------------------------------------------------------------------------------
function parseSearch(query) {
  const out = {}
  try {
    if (query.search !== undefined) {
      const o = parseRestli(query.search)
      if (Array.isArray(o) || typeof o !== 'object') throw new Error('search')
      for (const [k, v] of Object.entries(o)) {
        out[k] = v && typeof v === 'object' && !Array.isArray(v) ? (v.values ?? []) : v
      }
    }
  } catch {
    fail(400, 'INVALID_VALUE_FOR_FIELD', `search can't be set to ${query.search}`, { entity: true })
  }
  for (const [key, val] of Object.entries(query)) {
    let m = /^search\.([A-Za-z]+)\.values\[(\d+)\]$/.exec(key)
    if (m) { (out[m[1]] ??= [])[Number(m[2])] = val; continue }
    m = /^search\.test$/.exec(key)
    if (m) out.test = val
  }
  return out
}
const asList = (v) => (v === undefined ? undefined : Array.isArray(v) ? v : [v])
function testFlag(v) {
  if (v === undefined) return undefined
  if (v === true || v === 'true' || v === 'True') return true
  if (v === false || v === 'false' || v === 'False') return false
  fail(400, 'INVALID_VALUE_FOR_FIELD', `test can't be set to ${v}`, { entity: true })
}
function sortById(list, query, getId) {
  const order = query.sortOrder ?? 'ASCENDING'
  if (order !== 'ASCENDING' && order !== 'DESCENDING') fail(400, 'INVALID_VALUE_FOR_FIELD', `sortOrder can't be set to ${order}`, { entity: true })
  const sorted = [...list].sort((a, b) => getId(a) - getId(b))
  return order === 'DESCENDING' ? sorted.reverse() : sorted
}
function requireQ(query, expected) {
  if (query.q === undefined) fail(400, 'MISSING_FIELD', 'q is required but missing', { entity: true })
  if (query.q !== expected) fail(400, 'INVALID_VALUE_FOR_FIELD', `q can't be set to ${query.q}`, { entity: true })
}
const idMatch = (vals, id) => vals.some((v) => idOf(v) === String(id))

function listAccounts(ds, query) {
  requireQ(query, 'search')
  const s = parseSearch(query)
  let list = ds.accounts.filter((a) => {
    if (s.status && !asList(s.status).includes(a.status)) return false
    if (s.type && !asList(s.type).includes(a.type)) return false
    if (s.reference && !asList(s.reference).includes(a.reference)) return false
    if (s.name && !asList(s.name).includes(a.name)) return false
    if (s.id && !idMatch(asList(s.id), a.id)) return false
    const t = testFlag(s.test)
    if (t !== undefined && a.test !== t) return false
    return true
  })
  list = sortById(list, query, (a) => a.id)
  return { status: 200, body: cursorPage(list, query, { max: 1000, def: 100 }) }
}

function listGroups(ds, account, query) {
  const groups = ds.campaignGroups.filter((g) => g.account === `urn:li:sponsoredAccount:${account.id}`)
  if (query.ids !== undefined) {
    const ids = listParam(query.ids)
    const results = {}
    const errors = {}
    for (const id of ids) {
      const g = groups.find((x) => String(x.id) === idOf(id))
      if (g) results[g.id] = g
      else errors[idOf(id)] = { status: 404, code: 'NOT_FOUND', message: 'Not Found' }
    }
    return { status: 200, body: { errors, results, statuses: {} } }
  }
  if (query.q === undefined) {
    // Listado con start/count (no search). Ver incertidumbre U-7 en el contrato.
    const start = query.start === undefined ? 0 : Number(query.start)
    const hasCount = query.count !== undefined
    const count = hasCount ? Number(query.count) : 10
    if (!Number.isInteger(start) || start < 0 || !Number.isInteger(count) || count < 0) fail(400, 'INVALID_VALUE_FOR_FIELD', 'start and count must be non-negative integers', { entity: true })
    if (count > 1000 || (!hasCount && query.start === undefined && groups.length > 100)) fail(400, undefined, 'Specified count is larger than 1000', { entity: true, serviceErrorCode: 10007 })
    const sorted = sortById(groups, query, (g) => g.id)
    return { status: 200, body: { elements: sorted.slice(start, start + count), paging: { count, start, links: [] } } }
  }
  requireQ(query, 'search')
  const s = parseSearch(query)
  if (!Object.keys(s).length) fail(400, 'MISSING_FIELD', 'search is required but missing', { entity: true })
  let list = groups.filter((g) => {
    if (s.id && !idMatch(asList(s.id), g.id)) return false
    if (s.status && !asList(s.status).includes(g.status)) return false
    if (s.name && !asList(s.name).includes(g.name)) return false
    const t = testFlag(s.test)
    if (t !== undefined && g.test !== t) return false
    return true
  })
  list = sortById(list, query, (g) => g.id)
  return { status: 200, body: cursorPage(list, query, { max: 1000, def: 100 }) }
}

function listCampaigns(ds, account, query) {
  requireQ(query, 'search')
  const s = parseSearch(query)
  if (!Object.keys(s).length) fail(400, 'MISSING_FIELD', 'search is required but missing', { entity: true })
  let list = ds.campaigns.filter((c) => {
    if (c.account !== `urn:li:sponsoredAccount:${account.id}`) return false
    if (s.id && !idMatch(asList(s.id), c.id)) return false
    if (s.campaignGroup && !idMatch(asList(s.campaignGroup), idOf(c.campaignGroup))) return false
    if (s.associatedEntity && !asList(s.associatedEntity).includes(c.associatedEntity)) return false
    if (s.status && !asList(s.status).includes(c.status)) return false
    if (s.type && !asList(s.type).includes(c.type)) return false
    if (s.name && !asList(s.name).includes(c.name)) return false
    const t = testFlag(s.test)
    if (t !== undefined && c.test !== t) return false
    return true
  })
  list = sortById(list, query, (c) => c.id)
  return { status: 200, body: cursorPage(list, query, { max: 1000, def: 100 }) }
}

function listCreatives(ds, account, query) {
  requireQ(query, 'criteria')
  const campaigns = listParam(query.campaigns)
  const refs = listParam(query.contentReferences)
  const ids = listParam(query.creatives)
  const statuses = listParam(query.intendedStatuses)
  const cta = listParam(query.leadgenCreativeCallToActionDestinations)
  if (cta.length) fail(501, 'NOT_IMPLEMENTED', 'mock: leadgenCreativeCallToActionDestinations is documented but not modeled')
  const t = testFlag(query.isTestAccount)
  let list = ds.creatives.filter((c) => {
    if (c.account !== `urn:li:sponsoredAccount:${account.id}`) return false
    if (campaigns.length && !campaigns.includes(c.campaign)) return false
    if (refs.length && !refs.includes(c.content.reference)) return false
    if (ids.length && !ids.includes(c.id)) return false
    if (statuses.length && !statuses.includes(c.intendedStatus)) return false
    if (t !== undefined && c.isTest !== t) return false
    return true
  })
  list = sortById(list, query, (c) => Number(idOf(c.id)))
  return { status: 200, body: cursorPage(list, query, { max: 100, def: 100 }) }
}

// ---------------------------------------------------------------------------------------------
// adAnalytics
// ---------------------------------------------------------------------------------------------
function parseDateRange(raw) {
  if (raw === undefined) fail(400, 'MISSING_FIELD', 'dateRange.start is required but missing')
  let o
  try { o = parseRestli(raw) } catch { fail(400, 'INVALID_VALUE_FOR_FIELD', `dateRange can't be set to ${raw}`) }
  const toDay = (d, field) => {
    const y = Number(d?.year), m = Number(d?.month), dd = Number(d?.day)
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(dd) || m < 1 || m > 12 || dd < 1 || dd > 31) fail(400, 'INVALID_VALUE_FOR_FIELD', `${field} can't be set to ${JSON.stringify(d)}`)
    const n = dn(y, m, dd)
    const back = ymd(n)
    if (back.year !== y || back.month !== m || back.day !== dd) fail(400, 'INVALID_VALUE_FOR_FIELD', `${field} can't be set to ${JSON.stringify(d)}`)
    return n
  }
  if (!o || typeof o !== 'object' || !o.start) fail(400, 'MISSING_FIELD', 'dateRange.start is required but missing')
  const start = toDay(o.start, 'dateRange.start')
  const end = o.end ? toDay(o.end, 'dateRange.end') : MOCK_TODAY
  if (start > end) fail(400, 'START_DATE_AFTER_END_DATE', "Start date can't be set to a date after end date")
  return { start, end }
}
const q1 = (query, name) => query[name] ?? query[`${name}.value`]

function bucketOf(day, gran, range) {
  if (gran === 'ALL') return { key: 'ALL', start: range.start, end: range.end }
  if (gran === 'DAILY') return { key: String(day), start: day, end: day }
  const y = ymd(day)
  if (gran === 'MONTHLY') {
    const first = dn(y.year, y.month, 1)
    const last = dn(y.year, y.month + 1, 1) - 1
    return { key: `M${y.year}-${y.month}`, start: Math.max(first, range.start), end: Math.min(last, range.end) }
  }
  return { key: `Y${y.year}`, start: Math.max(dn(y.year, 1, 1), range.start), end: Math.min(dn(y.year, 12, 31), range.end) }
}

function facetList(query, name, kind) {
  const vals = listParam(query[name])
  const re = new RegExp(`^urn:li:${kind}:\\d+$`)
  for (const v of vals) if (!re.test(v)) fail(400, 'INVALID_VALUE_FOR_FIELD', `${name} can't be set to ${v}`)
  return vals
}

function runAnalytics(ds, version, query) {
  const q = query.q
  if (q === undefined) fail(400, 'MISSING_FIELD', 'q is required but missing')
  if (q === 'attributedRevenueMetrics') fail(501, 'NOT_IMPLEMENTED', 'mock: q=attributedRevenueMetrics is documented but not modeled')
  if (q !== 'analytics' && q !== 'statistics') fail(400, 'INVALID_VALUE_FOR_FIELD', `q can't be set to ${q}`)

  // pivots
  let pivots
  if (q === 'analytics') {
    const raw = q1(query, 'pivot')
    if (raw === undefined) fail(400, 'MISSING_FIELD', 'pivot is required but missing')
    const stripped = String(raw).replace(/^\((.*)\)$/, '$1')
    pivots = [stripped]
    if (stripped.includes(',')) fail(400, 'INVALID_VALUE_FOR_FIELD', 'pivot accepts a single value; use q=statistics for up to three pivots')
  } else {
    if (query.pivots === undefined && query['pivots.value'] === undefined) fail(400, 'MISSING_FIELD', 'pivots is required but missing')
    pivots = listParam(query.pivots ?? query['pivots.value'])
    if (!pivots.length) fail(400, 'MISSING_FIELD', 'pivots is required but missing')
    if (pivots.length > 3) fail(400, 'INVALID_VALUE_FOR_FIELD', 'pivots accepts up to 3 values')
    if (new Set(pivots).size !== pivots.length) fail(400, 'INVALID_VALUE_DUPLICATE_EXIST', `pivots value ${pivots.join(',')} includes duplicates`)
  }
  const allowed = q === 'analytics' ? ANALYTICS_PIVOTS : STATISTICS_PIVOTS
  for (const p of pivots) {
    if (!allowed.has(p)) fail(400, 'INVALID_VALUE_FOR_FIELD', `${q === 'analytics' ? 'pivot' : 'pivots'} can't be set to ${p}`)
    if (PIVOT_MIN_VERSION[p] && version < PIVOT_MIN_VERSION[p]) fail(400, 'INVALID_VALUE_FOR_FIELD', `pivot ${p} is only supported from API version ${PIVOT_MIN_VERSION[p]}`)
  }
  const demographic = pivots.some((p) => p.startsWith('MEMBER_'))
  for (const p of pivots) {
    if (!ENTITY_PIVOTS.has(p) && !DEMOGRAPHIC_SEGMENTS[p]) fail(501, 'NOT_IMPLEMENTED', `mock: pivot ${p} is documented but not modeled (pivotValues format not confirmed)`)
  }

  // granularity
  const gran = q1(query, 'timeGranularity')
  if (gran === undefined) fail(400, 'MISSING_FIELD', 'timeGranularity is required but missing')
  if (!GRANULARITIES.has(gran)) fail(400, 'INVALID_VALUE_FOR_FIELD', `timeGranularity can't be set to ${gran}`)

  // dateRange
  const range = parseDateRange(query.dateRange)
  const earliest = demographic ? MOCK_TODAY - 730 : MOCK_TODAY - 3652
  if (range.start < earliest) fail(400, 'DATE_TOO_EARLY', `dateRange.start value ${isoDay(range.start)} must be no earlier than ${isoDay(earliest)}`)

  // facets
  const accounts = facetList(query, 'accounts', 'sponsoredAccount')
  const campaignsF = facetList(query, 'campaigns', 'sponsoredCampaign')
  const groupsF = facetList(query, 'campaignGroups', 'sponsoredCampaignGroup')
  if (query.shares !== undefined || query.companies !== undefined) fail(501, 'NOT_IMPLEMENTED', 'mock: facets shares/companies are documented but not modeled')
  if (q1(query, 'objectiveType') !== undefined) fail(501, 'NOT_IMPLEMENTED', 'mock: objectiveType filter is documented but not modeled')
  if (!accounts.length && !campaignsF.length && !groupsF.length) fail(400, 'MISSING_FIELD', 'one of accounts, campaigns, campaignGroups, shares or companies is required but missing')
  const campaignType = q1(query, 'campaignType')
  if (campaignType !== undefined && !CAMPAIGN_TYPES.includes(campaignType)) fail(400, 'INVALID_VALUE_FOR_FIELD', `campaignType can't be set to ${campaignType}`)

  // fields
  let fields = ['impressions', 'clicks', 'dateRange', 'pivotValues']
  if (query.fields !== undefined) {
    fields = String(query.fields).split(',').map((f) => f.trim()).filter(Boolean)
    if (!fields.length) fail(400, 'MISSING_FIELD', 'fields is required but missing')
    if (fields.length > MAX_FIELDS_PER_REQUEST) fail(400, 'FIELD_VALUE_TOO_HIGH', `fields value ${fields.length} can't be higher than ${MAX_FIELDS_PER_REQUEST}`)
    for (const f of fields) {
      if (!DOCUMENTED_METRICS.has(f) || f === 'revenueAttributionMetrics') fail(400, 'INVALID_VALUE_FOR_FIELD', `fields can't be set to ${f}`)
      if (METRIC_MIN_VERSION[f] && version < METRIC_MIN_VERSION[f]) fail(400, 'INVALID_VALUE_FOR_FIELD', `field ${f} is only supported from API version ${METRIC_MIN_VERSION[f]}`)
    }
  }
  let sortField, sortOrder
  const sf = query['sortBy.field'], so = query['sortBy.order']
  if ((sf === undefined) !== (so === undefined)) fail(400, 'MISSING_FIELD', `${sf === undefined ? 'sortBy.field' : 'sortBy.order'} is required but missing`)
  if (sf !== undefined) {
    if (!SORT_FIELDS[sf]) fail(400, 'INVALID_VALUE_FOR_FIELD', `sortBy.field can't be set to ${sf}`)
    if (so !== 'ASCENDING' && so !== 'DESCENDING') fail(400, 'INVALID_VALUE_FOR_FIELD', `sortBy.order can't be set to ${so}`)
    sortField = SORT_FIELDS[sf]; sortOrder = so
  }

  // selección de hechos (facets en AND entre sí, OR dentro de cada una: ver incertidumbre U-5)
  const fx = ds.internal
  const selected = ds.facts.filter((f) => {
    if (f.day < range.start || f.day > range.end) return false
    if (accounts.length && !accounts.includes(`urn:li:sponsoredAccount:${f.accountId}`)) return false
    if (campaignsF.length && !campaignsF.includes(`urn:li:sponsoredCampaign:${f.campaignId}`)) return false
    if (groupsF.length && !groupsF.includes(`urn:li:sponsoredCampaignGroup:${f.groupId}`)) return false
    if (campaignType && fx.campaign.get(f.campaignId).type !== campaignType) return false
    return true
  })

  // agregación
  const entityValue = (p, f) => p === 'ACCOUNT' ? `urn:li:sponsoredAccount:${f.accountId}`
    : p === 'CAMPAIGN_GROUP' ? `urn:li:sponsoredCampaignGroup:${f.groupId}`
      : p === 'CAMPAIGN' ? `urn:li:sponsoredCampaign:${f.campaignId}` : f.creativeId
  const rows = new Map()
  const add = (b, pv, m) => {
    const key = `${b.key}|${pv.join('|')}`
    let r = rows.get(key)
    if (!r) { r = { bucket: b, pivotValues: pv, m: {} }; rows.set(key, r) }
    for (const [k, v] of Object.entries(m)) r.m[k] = (r.m[k] ?? 0) + v
  }
  for (const f of selected) {
    const b = bucketOf(f.day, gran, range)
    if (!demographic) {
      add(b, pivots.map((p) => entityValue(p, f)), f.m)
      continue
    }
    const kind = pivots[0]
    const segs = DEMOGRAPHIC_SEGMENTS[kind]
    const wr = mulberry32(hashSeed(`${f.creativeId}|${f.day}|${kind}`))
    const weights = segs.map(() => 1 + Math.floor(wr() * 100))
    const parts = {}
    for (const [k, total] of Object.entries(f.m)) parts[k] = allocate(total, weights)
    segs.forEach((seg, i) => {
      const m = {}
      for (const k of Object.keys(parts)) m[k] = parts[k][i]
      // Los valores demográficos son aproximados; se mantienen invariantes internas.
      m.clicks = Math.min(m.clicks, m.impressions)
      m.landingPageClicks = Math.min(m.landingPageClicks, m.clicks)
      m.likes = Math.min(m.likes, m.reactions)
      m.totalEngagements = m.clicks + m.reactions + m.comments + m.shares + m.follows + m.otherEngagements
      add(b, [seg], m)
    })
  }
  let list = [...rows.values()]
  if (demographic) list = list.filter((r) => r.m.impressions >= 3) // umbral mínimo de 3 eventos (aprox.)

  const orderDefault = (a, b) => a.bucket.start - b.bucket.start || a.pivotValues.join('|').localeCompare(b.pivotValues.join('|'))
  list.sort(sortField
    ? (a, b) => (sortOrder === 'ASCENDING' ? 1 : -1) * ((a.m[sortField] ?? 0) - (b.m[sortField] ?? 0)) || orderDefault(a, b)
    : orderDefault)
  if (list.length > MAX_ANALYTICS_ELEMENTS) list = list.slice(0, MAX_ANALYTICS_ELEMENTS)

  const cost = fields.length * list.length
  if (cost > MAX_METRIC_VALUES_PER_WINDOW) fail(429, 'TOO_MANY_REQUESTS', 'The data request limit has been exceeded. More than 45 million metric values were requested in a 5-minute window.')

  const elements = list.map((r) => {
    const el = {}
    for (const f of fields) {
      if (f === 'dateRange') el.dateRange = { start: ymd(r.bucket.start), end: ymd(r.bucket.end) }
      else if (f === 'pivotValues') el.pivotValues = r.pivotValues
      else if (!MODELED.has(f)) continue
      else if (demographic && NON_DEMOGRAPHIC_ONLY.has(f)) continue
      else el[f] = BIGDECIMAL_METRICS.has(f) ? fmtUnits(r.m[f] ?? 0) : (r.m[f] ?? 0)
    }
    return el
  })
  // Los ejemplos oficiales muestran paging {count:10,start:0,links:[]} aunque "pagination is not supported".
  return { status: 200, body: { elements, paging: { count: 10, links: [], start: 0 } } }
}

// ---------------------------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------------------------
const datasetCache = new Map()
function datasetFor(seed) {
  if (!datasetCache.has(seed)) datasetCache.set(seed, buildLinkedInDataset(seed))
  return datasetCache.get(seed)
}

const FORCED = {
  403: ['USER_NOT_AUTHORIZED', 'The user does not have access to the requested advertising data.'],
  429: ['TOO_MANY_REQUESTS', 'The data request limit has been exceeded.'],
  500: ['INTERNAL_ERROR', 'Internal Error'],
  503: ['UNDER_MAINTENANCE', 'Under Maintenance'],
}

export function handleLinkedIn({ method = 'GET', path = '', query = {}, headers = {} } = {}, options = {}) {
  try {
    const h = {}
    for (const [k, v] of Object.entries(headers ?? {})) h[k.toLowerCase()] = v
    const q = query ?? {}

    // Orden de validación decidido por el mock (la documentación no lo especifica): auth, versión, protocolo.
    const auth = String(h.authorization ?? '')
    if (!/^Bearer\s+\S+/.test(auth)) fail(401, 'EMPTY_ACCESS_TOKEN', 'Authentication failed. Ensure a valid, non-empty, non-expired OAuth2 access token is included in the Authorization header.')
    const version = h['linkedin-version']
    if (version === undefined || version === '') return err(400, 'VERSION_MISSING', 'A version must be present. Please specify a version by adding the Linkedin-Version header.')
    if (!ACTIVE_VERSIONS.includes(String(version))) return err(426, 'NONEXISTENT_VERSION', `Requested version ${version} is not active`)
    if (h['x-restli-protocol-version'] !== '2.0.0') fail(400, undefined, 'The X-Restli-Protocol-Version: 2.0.0 header is required')
    const forced = h['x-mock-force-error']
    if (forced !== undefined) {
      const f = FORCED[forced]
      if (!f) fail(400, 'INVALID_VALUE_FOR_FIELD', `x-mock-force-error can't be set to ${forced}`)
      return err(Number(forced), f[0], f[1])
    }
    if (String(method).toUpperCase() !== 'GET') fail(501, 'NOT_IMPLEMENTED', 'mock: only GET is modeled')

    const ds = datasetFor(options.seed ?? DEFAULT_LINKEDIN_SEED)
    const segs = String(path).split('?')[0].replace(/^\/rest(?=\/|$)/, '').split('/').filter(Boolean).map(safeDecode)
    if (segs[0] === 'adAnalytics' && segs.length === 1) return runAnalytics(ds, String(version), q)
    if (segs[0] !== 'adAccounts') fail(404, 'NOT_FOUND', 'Not Found')
    if (segs.length === 1) return listAccounts(ds, q)
    const account = ds.accounts.find((a) => String(a.id) === segs[1])
    if (!account) fail(404, 'NOT_FOUND', 'Not Found')
    if (segs.length === 2) return { status: 200, body: account }
    const acct = `urn:li:sponsoredAccount:${account.id}`
    const [, , coll, item] = segs
    if (segs.length > 4) fail(404, 'NOT_FOUND', 'Not Found')
    if (coll === 'adCampaignGroups') {
      if (!item) return listGroups(ds, account, q)
      const g = ds.campaignGroups.find((x) => String(x.id) === item && x.account === acct)
      if (!g) fail(404, 'NOT_FOUND', 'Not Found')
      return { status: 200, body: g }
    }
    if (coll === 'adCampaigns') {
      if (!item) return listCampaigns(ds, account, q)
      const c = ds.campaigns.find((x) => String(x.id) === item && x.account === acct)
      if (!c) fail(404, 'NOT_FOUND', 'Not Found')
      return { status: 200, body: c }
    }
    if (coll === 'creatives') {
      if (!item) return listCreatives(ds, account, q)
      const c = ds.creatives.find((x) => x.id === item && x.account === acct)
      if (!c) fail(404, 'NOT_FOUND', 'Not Found')
      return { status: 200, body: c }
    }
    fail(404, 'NOT_FOUND', 'Not Found')
  } catch (e) {
    if (e instanceof HttpError) return e.res
    throw e
  }
}
