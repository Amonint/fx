import { buildDailyReport } from '../../lib/dailyReport.mjs'

export const prerender = false

export function GET() {
  return Response.json(buildDailyReport())
}
