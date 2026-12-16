import { allows, currentAccess } from '../../lib/access.mjs'
import { dashboards } from '../../lib/graph/networkDashboards.mjs'
import { resolvePeriod } from '../../lib/period.mjs'

export async function GET({ url }: { url: URL }) {
  const [network, periodo, since, until] = ['network', 'periodo', 'since', 'until'].map((k) => url.searchParams.get(k) ?? undefined)
  const build = (dashboards as Record<string, (range: object) => unknown>)[network ?? '']
  if (!build) return Response.json({ error: 'network must be tiktok, linkedin or x' }, { status: 400 })
  let period
  try { period = resolvePeriod(periodo, { since, until }) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
  try {
    const data = build({ since: period.since, until: period.until }) as { network: string; account: string }
    if (!allows(currentAccess(), data.network, data.account)) return Response.json({ error: 'No tienes permiso para ver esta cuenta.' }, { status: 403 })
    return Response.json(data)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
