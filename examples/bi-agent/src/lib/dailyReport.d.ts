export type Totals = { spend: number | null; impressions: number | null; clicks: number | null; leads: number | null; cpl: number | null; ctr: number | null }
export type DailyReport = {
  date: string; today: string; summary: string[]; recommendations: { href: string; text: string }[]
  day: Totals; dayBefore: Totals; month: Totals; lastMonth: Totals
  networks: (Totals & { network: 'meta' | 'tiktok' | 'linkedin' | 'x'; name: string; spendChange: number | null; leadsChange: number | null; cplChange: number | null })[]
  instagram: { reach: number; interactions: number; reachChange: number | null; interactionsChange: number | null } | null
  campaigns: (Totals & { network: string; campaign_name: string })[]
  trend: { date: string; spend: number; leads: number | null }[]
  crm: { day: { leads: number; enrollments: number }; month: { leads: number; enrollments: number } }
  alerts: { id: number; severity: string; kind: string; network: string; message: string }[]; alertCount: number
  goals: { id: number; label: string; metric: string; actual: number | null; target: number; projection: number | null; status: string }[]
  demo: boolean; lastSyncedAt: string | null
}
