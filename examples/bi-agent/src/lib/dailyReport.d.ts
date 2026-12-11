export type DailyReport = {
  date: string; today: string; summary: string[]; recommendations: { href: string; text: string }[]
  instagram: { reach: number; interactions: number } | null
  alertCount: number; lastSyncedAt: string | null
}
