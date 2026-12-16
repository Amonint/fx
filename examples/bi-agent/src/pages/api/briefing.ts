import { evaluateAlerts, listAlerts } from '../../lib/alerts.mjs'
import { overview } from '../../lib/crmSummary.mjs'
import { briefingParagraphs, buildDailyReport, writeBriefing } from '../../lib/dailyReport.mjs'
import { buildFacts } from '../../lib/facts.mjs'
import { listSources } from '../../lib/syncState.mjs'

export const prerender = false

export async function GET({ url }: { url: URL }) {
  const [periodo, since, until] = ['periodo', 'since', 'until'].map((k) => url.searchParams.get(k) ?? undefined)
  try {
    evaluateAlerts()
    const report = buildDailyReport({ periodo, since, until })
    const data = overview({ periodo, since, until })
    const { open } = listAlerts({ resolved: 0 })
    const packed = buildFacts({
      totals: data.totals, previous: data.previousTotals, pace: data.pace, alerts: open,
      sources: listSources(), byNetwork: data.byNetwork, labels: data.labels, closed: report.closed,
    })
    const briefing = await writeBriefing({ summary: report.summary, facts: packed.facts })
    return Response.json({
      date: report.date,
      briefing,
      paragraphs: briefingParagraphs(briefing),
      recommendations: report.recommendations,
      alertCount: report.alertCount,
    })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
