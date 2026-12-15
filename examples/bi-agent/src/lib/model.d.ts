import type { Period, Range } from './period'

export type AreaId = 'panel' | 'campanas' | 'organico' | 'asistente' | 'datos' | 'ajustes'
export type Query = Record<string, string | undefined>
export type Route = { area: AreaId; section?: string; sub?: string; query: Query }
export const NETWORK_NAMES: Record<'meta' | 'google' | 'instagram' | 'tiktok' | 'linkedin' | 'x', string>
export const AREAS: { id: AreaId; label: string }[]
export function canonicalHash(hash: string, keep?: Query): string
export function parseHash(hash: string): Route
export function periodQuery(query?: Query): string
export function blockedReason(user: { role: string; scopes: { network: string }[] } | null, route: Route): string | false

// ---- GET /api/overview?periodo=last_30d[&since&until][&red=meta,x] ----
export type Match = 'ambos' | 'solo_pauta' | 'solo_crm'
export type AdNetwork = 'meta' | 'google' | 'tiktok' | 'linkedin' | 'x'
/** Los costos usan solo campañas que cruzan. platformLeads null: la red no reporta leads. */
export type Totals = { spend: number; platformLeads: number | null; crmLeads: number; enrolled: number; qualified: number; applicants: number; costPerCrmLead: number | null; costPerQualified: number | null; costPerApplicant: number | null; costPerEnrollment: number | null }
export type AdMetrics = { spend: number; impressions: number; clicks: number; platformLeads: number | null; cpl: number | null }
export type Campaign = {
  /** null: solo existe en el CRM. */
  network: AdNetwork | 'varias' | null; networks: AdNetwork[]; name: string; match: Match
  /** Por qué no cruza (solo campañas sin pareja). */
  reason: string | null
  spend: number | null; impressions: number | null; clicks: number | null; platformLeads: number | null; cpl: number | null
  crmLeads: number | null; qualified: number | null; applicants: number | null; enrolled: number | null; costPerCrmLead: number | null; costPerQualified: number | null; costPerApplicant: number | null; costPerEnrollment: number | null
  adsets: (AdMetrics & { network: AdNetwork; name: string; ads: (AdMetrics & { id: string; name: string })[] })[]
}
export type Overview = {
  period: Period; previous: Range; demo: boolean
  totals: Totals; previousTotals: Totals
  /** Cohortes de `days` días o más. `totals` solo cubre `range`; fuera de él las matrículas son provisionales. */
  maturity: { days: number; cutoff: string; provisional: boolean; range: Range | null; totals: Totals | null }
  funnel: { leads: number; contacted: number; qualified: number; registered: number; enrolled: number; discarded: number }
  coverage: {
    spendMatched: number; spendTotal: number; leadsMatched: number; leadsTotal: number
    /** Personas cruzadas solo por nombre (cruce débil) y personas sin atribución, entre las del periodo. */
    leadsWeak: number; leadsUnattributed: number
    /** Gasto que no se puede seguir hasta una persona, por red y motivo. */
    untraceable: { network: string; reason: string; spend: number }[]
  }
  /** crmLeads y enrolled son null si ninguna campaña de la red cruza. */
  byNetwork: (Omit<Totals, 'crmLeads' | 'enrolled'> & { network: AdNetwork | 'varias'; name: string; spendMatched: number; crmLeads: number | null; enrolled: number | null; match: 'ambos' | 'solo_pauta' })[]
  /** Periodo académico en curso: meta y presupuesto contra lo real por semana. */
  pace: { periodo: string; apertura: string; cierre: string; through: string; goal: number; budget: number; spend: number; enrolled: number; budgetToDate: number; goalToDate: number
    weeks: { week: number; until: string; spend: number; enrolled: number; budgetToDate: number; goalToDate: number }[] } | null
  /** Metas de la métrica final por dimensión (dim_meta): el valor y su etiqueta salen de los datos. */
  goals: { dimension: string; label: string; valor: string; objetivo: number; actual: number; esperado: number }[]
  labels: { final: { plural: string; singular: string; perPerson: string }; stages: Record<string, string> }
  campaigns: Campaign[]
  /** Personas sin anuncio al que atribuirlas; no es una campaña. */
  unattributed: { crmLeads: number; qualified: number; applicants: number; enrolled: number } | null
  /** Por fecha del lead (cohorte); solo días con datos. */
  trend: { date: string; spend: number; platformLeads: number | null; crmLeads: number; enrolled: number }[]
}

// ---- GET /api/sources ----
export type Source = {
  id: 'meta' | 'google' | 'tiktok' | 'linkedin' | 'x' | 'instagram' | 'crm' | 'whatsapp'
  name: string; kind: 'ads' | 'organic' | 'crm' | 'messaging'
  status: 'ok' | 'stale' | 'error' | 'not_connected'
  demo: boolean; dataThrough: string | null; error: string | null; usedIn: AreaId[]
}
