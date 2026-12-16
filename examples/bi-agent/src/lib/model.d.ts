import type { Period, Range } from './period'

export type AreaId = 'inicio' | 'tablero' | 'campanas' | 'informes' | 'organico' | 'asistente' | 'datos' | 'configuracion'
export type Query = Record<string, string | undefined>
export type Route = { area: AreaId; section?: string; sub?: string; query: Query }
export const NETWORK_NAMES: Record<'meta' | 'google' | 'instagram' | 'tiktok' | 'linkedin' | 'x', string>
export const AREAS: { id: AreaId; label: string }[]
export const PRIMARY_AREAS: { id: AreaId; label: string }[]
export const INFORMES_SECTIONS: { id: string; href: string; label: string; admin?: boolean }[]
export const SETTINGS_TABS: { id: string; label: string }[]
export const SETTINGS_EXTRA: { id: string; label: string }[]
export function canonicalHash(hash: string, keep?: Query): string
export function parseHash(hash: string): Route
export function periodQuery(query?: Query): string
export function blockedReason(user: { role: string; scopes: { network: string }[] } | null, route: Route): string | false

export type Match = 'ambos' | 'solo_pauta' | 'solo_crm'
export type AdNetwork = 'meta' | 'google' | 'tiktok' | 'linkedin' | 'x'
export type Totals = { spend: number; platformLeads: number | null; crmLeads: number; enrolled: number; qualified: number; applicants: number; costPerCrmLead: number | null; costPerQualified: number | null; costPerApplicant: number | null; costPerEnrollment: number | null }
export type AdMetrics = { spend: number; impressions: number; clicks: number; platformLeads: number | null; cpl: number | null }
export type Campaign = {
  network: AdNetwork | 'varias' | null; networks: AdNetwork[]; name: string; match: Match
  reason: string | null
  spend: number | null; impressions: number | null; clicks: number | null; platformLeads: number | null; cpl: number | null
  crmLeads: number | null; qualified: number | null; applicants: number | null; enrolled: number | null; costPerCrmLead: number | null; costPerQualified: number | null; costPerApplicant: number | null; costPerEnrollment: number | null
  adsets: (AdMetrics & { network: AdNetwork; name: string; ads: (AdMetrics & { id: string; name: string })[] })[]
}
export type Overview = {
  period: Period; previous: Range; demo: boolean
  totals: Totals; previousTotals: Totals
  maturity: { days: number; cutoff: string; provisional: boolean; range: Range | null; totals: Totals | null }
  funnel: { leads: number; contacted: number; qualified: number; registered: number; enrolled: number; discarded: number }
  coverage: {
    spendMatched: number; spendTotal: number; leadsMatched: number; leadsTotal: number
    leadsWeak: number; leadsUnattributed: number
    untraceable: { network: string; reason: string; spend: number }[]
  }
  byNetwork: (Omit<Totals, 'crmLeads' | 'enrolled'> & { network: AdNetwork | 'varias'; name: string; spendMatched: number; crmLeads: number | null; enrolled: number | null; match: 'ambos' | 'solo_pauta' })[]
  pace: { periodo: string; apertura: string; cierre: string; through: string; goal: number; budget: number; spend: number; enrolled: number; budgetToDate: number; goalToDate: number
    weeks: { week: number; until: string; spend: number; enrolled: number; budgetToDate: number; goalToDate: number }[] } | null
  goals: { dimension: string; label: string; valor: string; objetivo: number; actual: number; esperado: number }[]
  labels: { final: { plural: string; singular: string; perPerson: string }; stages: Record<string, string> }
  campaigns: Campaign[]
  unattributed: { crmLeads: number; qualified: number; applicants: number; enrolled: number } | null
  trend: { date: string; spend: number; platformLeads: number | null; crmLeads: number; enrolled: number }[]
}

export type Source = {
  id: 'meta' | 'google' | 'tiktok' | 'linkedin' | 'x' | 'instagram' | 'crm' | 'whatsapp'
  name: string; kind: 'ads' | 'organic' | 'crm' | 'messaging'
  status: 'ok' | 'stale' | 'error' | 'not_connected'
  demo: boolean; dataThrough: string | null; error: string | null; usedIn: AreaId[]
}
