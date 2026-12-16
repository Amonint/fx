export type ClosedDay = {
  spend: number | null; leads: number; cpl: number | null; crmLeads: number; enrolled: number
  spendBefore: number | null; leadsBefore: number; cplBefore: number | null
  crmLeadsBefore: number; enrolledBefore: number
  spendDeltaPct: number | null; leadsDeltaPct: number | null; cplDeltaPct: number | null
  crmDeltaPct: number | null; enrolledDeltaPct: number | null
  monthSpend: number | null; monthLeads: number; monthEnrolled: number
  alerts: number; alertsHigh: number
}

export type DailyReport = {
  date: string; today: string; summary: string[]; briefing: string
  recommendations: { href: string; text: string }[]
  instagram: { reach: number; interactions: number } | null
  alertCount: number; lastSyncedAt: string | null; closed: ClosedDay
}

export function geminiKey(): string
export function composeBriefing(summary?: string[]): string
export function briefingParagraphs(text: string): string[]
export function writeBriefing(input: { summary?: string[]; facts?: { title?: string; query?: string; numbers?: Record<string, number | null> }[] }): Promise<string>
export function panelActions(input: object): { href: string; text: string }[]
export function buildDailyReport(input?: object): DailyReport
