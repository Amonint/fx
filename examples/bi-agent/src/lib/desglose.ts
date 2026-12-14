// Tipos de /api/desglose, /api/leads, /api/lead, /api/anuncio y /api/desglose-dimension (ver drilldown.mjs).
import type { AdNetwork } from './model.mjs'
import type { Period } from './period'

export type Level = 'cuenta' | 'campana' | 'conjunto' | 'anuncio' | 'lead'
export const LEVELS: [Level, string][] = [['cuenta', 'Cuentas'], ['campana', 'Campañas'], ['conjunto', 'Conjuntos'], ['anuncio', 'Anuncios'], ['lead', 'Leads']]
export const SIN = '_sin'

export type Tracking = { method: 'ad_id' | 'campaign_id' | 'utm_id' | 'nombre'; share: number; methods: Record<string, number> }
export type PautaMetrics = {
  spend: number; impressions: number; clicks: number; platformLeads: number | null; reach: number | null; frequency: number | null
  ctr: number | null; cpc: number | null; cpm: number | null; cpl: number | null
}
export type CrmMetrics = {
  leads: number; contacted: number; qualified: number; applied: number; admitted: number; enrolled: number; contactRate: number | null
  costPerLead: number | null; costPerQualified: number | null; costPerEnrolled: number | null; provisional: boolean; tracking: Tracking | null
}
export type Row = {
  key: string; label: string; unidentified: boolean; network: AdNetwork; account: string | null
  campaignId: string | null; adsetId: string | null; adId: string | null; pauta: PautaMetrics; crm: CrmMetrics
}
export type Crumb = { level: 'red' | 'cuenta' | 'campana' | 'conjunto' | 'anuncio'; value: string; label: string }
export type Breakdown = {
  level: Level; period: Period; base: 'cohorte' | 'evento'; filters: Record<string, string>; maturityDays: number
  rows: Row[]; total: { pauta: PautaMetrics; crm: CrmMetrics }; crumbs: Crumb[]
}

export type LeadRow = {
  id: number; code: string; date: string; network: AdNetwork; program: string | null; level: string | null; center: string | null; city: string | null
  stage: string; daysInStage: number; firstContactDays: number | null; method: string; mature: boolean
  adId: string | null; adsetId: string | null; campaignId: string | null
}
export type Leads = { period: Period; total: number; page: number; pageSize: number; rows: LeadRow[]; crumbs: Crumb[] }
export type LeadDetail = LeadRow & {
  origin: { network: AdNetwork | null; account: string | null; campaign: string; adset: string | null; ad: string | null; firstPaidCampaign: string | null }
  zone: number | null; timeline: { stage: string; date: string }[]
  advisor: string | null; form: string | null; lossReason: string | null; originalSource: string | null
  touches: { name: string; channel: string; date: string; delivered: number; opened: number; replied: number }[]
}
export type AdDetail = {
  period: Period; network: AdNetwork; adId: string; name: string
  series: { date: string; spend: number; impressions: number; clicks: number; platformLeads: number | null; crmLeads: number; ctr: number | null; frequency: number | null }[]
  creative: { title: string; body: string; cta: string } | null
  quality: { quality_ranking: string; engagement_rate_ranking: string; conversion_rate_ranking: string } | null
}
export type Dimension = {
  name: string; label: string; source: 'Meta' | 'CRM'; period: Period
  rows: { label: string; impressions?: number; clicks?: number; platformLeads?: number | null; leads?: number; qualified?: number; applied?: number; enrolled?: number; provisional?: boolean }[]
}

// Parámetros de la jerarquía que viajan en la URL del navegador y en las APIs.
export const PATH_KEYS = ['red', 'cuenta', 'campana', 'conjunto', 'anuncio'] as const
export type PathKey = (typeof PATH_KEYS)[number]

export function paramsOf(q: Record<string, string | undefined>, keys: readonly string[]) {
  const params = new URLSearchParams()
  for (const key of keys) if (q[key]) params.set(key, q[key]!)
  return params
}
