import { evaluateAlerts, listAlerts } from '../../lib/alerts.mjs'
import { overview } from '../../lib/crmSummary.mjs'
import { buildDailyReport } from '../../lib/dailyReport.mjs'
import { buildFacts } from '../../lib/facts.mjs'
import { listSources } from '../../lib/syncState.mjs'

export const prerender = false

export function GET({ url }: { url: URL }) {
  const [periodo, since, until] = ['periodo', 'since', 'until'].map((k) => url.searchParams.get(k) ?? undefined)
  try {
    evaluateAlerts()
    const data = overview({ periodo, since, until })
    const { open } = listAlerts({ resolved: 0 })
    const { closed } = buildDailyReport({ periodo, since, until })
    return Response.json(buildFacts({
      totals: data.totals, previous: data.previousTotals, pace: data.pace, alerts: open,
      sources: listSources(), byNetwork: data.byNetwork, labels: data.labels, closed,
    }))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
