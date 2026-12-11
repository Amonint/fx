import type { Period, Range } from './period'

export type AreaId = 'panel' | 'campanas' | 'admisiones' | 'asistente' | 'datos' | 'ajustes'
export type Query = Record<string, string | undefined>
export type Route = { area: AreaId; section?: string; sub?: string; query: Query }
export const NETWORK_NAMES: Record<'meta' | 'instagram' | 'tiktok' | 'linkedin' | 'x', string>
export const AREAS: { id: AreaId; label: string }[]
export function canonicalHash(hash: string, keep?: Query): string
export function parseHash(hash: string): Route
export function periodQuery(query?: Query): string
export function blockedReason(user: { role: string; scopes: { network: string }[] } | null, route: Route): string | false

// ---- GET /api/overview?periodo=last_30d[&since&until][&red=meta,x] ----
export type Match = 'ambos' | 'solo_pauta' | 'solo_crm'
export type AdNetwork = 'meta' | 'tiktok' | 'linkedin' | 'x'
/** Los costos usan solo campañas que cruzan. platformLeads null: la red no reporta leads. */
export type Totals = { spend: number; platformLeads: number | null; crmLeads: number; enrolled: number; costPerCrmLead: number | null; costPerEnrollment: number | null }
export type AdMetrics = { spend: number; impressions: number; clicks: number; platformLeads: number | null; cpl: number | null }
export type Campaign = {
  /** null: solo existe en el CRM. */
  network: AdNetwork | 'varias' | null; networks: AdNetwork[]; name: string; match: Match
  spend: number | null; impressions: number | null; clicks: number | null; platformLeads: number | null; cpl: number | null
  crmLeads: number | null; enrolled: number | null; costPerCrmLead: number | null; costPerEnrollment: number | null
  adsets: (AdMetrics & { network: AdNetwork; name: string; ads: (AdMetrics & { name: string })[] })[]
}
export type Overview = {
  period: Period; previous: Range; demo: boolean
  totals: Totals; previousTotals: Totals
  funnel: { leads: number; contacted: number; registered: number; enrolled: number; discarded: number }
  coverage: { spendMatched: number; spendTotal: number; leadsMatched: number; leadsTotal: number }
  /** crmLeads y enrolled son null si ninguna campaña de la red cruza. */
  byNetwork: (Omit<Totals, 'crmLeads' | 'enrolled'> & { network: AdNetwork | 'varias'; name: string; spendMatched: number; crmLeads: number | null; enrolled: number | null; match: 'ambos' | 'solo_pauta' })[]
  campaigns: Campaign[]
  /** Por fecha del lead (cohorte); solo días con datos. */
  trend: { date: string; spend: number; platformLeads: number | null; crmLeads: number; enrolled: number }[]
}

// ---- GET /api/sources ----
export type Source = {
  id: 'meta' | 'tiktok' | 'linkedin' | 'x' | 'instagram' | 'crm' | 'whatsapp' | 'hubspot'
  name: string; kind: 'ads' | 'organic' | 'crm' | 'messaging'
  status: 'ok' | 'stale' | 'error' | 'not_connected'
  demo: boolean; dataThrough: string | null; error: string | null; usedIn: AreaId[]
}
