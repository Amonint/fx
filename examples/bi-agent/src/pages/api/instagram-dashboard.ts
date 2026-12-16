import { getInstagramDashboard } from '../../lib/graph/instagramDashboard.mjs'
import { openDatabase } from '../../lib/database.mjs'
import { resolvePeriod } from '../../lib/period.mjs'

export async function GET({ url }: { url: URL }) {
  const [periodo, since, until] = ['periodo', 'since', 'until'].map((k) => url.searchParams.get(k) ?? undefined)
  let period
  try { period = resolvePeriod(periodo, { since, until }) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
  const db = openDatabase()
  try {
    return Response.json(getInstagramDashboard(db, period))
  } finally {
    db.close()
  }
}
