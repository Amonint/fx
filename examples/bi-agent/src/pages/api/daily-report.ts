import { buildDailyReport } from '../../lib/dailyReport.mjs'

export const prerender = false

export function GET({ url }: { url: URL }) {
  const [periodo, since, until] = ['periodo', 'since', 'until'].map((k) => url.searchParams.get(k) ?? undefined)
  try { return Response.json(buildDailyReport({ periodo, since, until })) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
