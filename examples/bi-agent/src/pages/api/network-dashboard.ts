import { allows, currentAccess } from '../../lib/access.mjs'
import { dashboards } from '../../lib/graph/networkDashboards.mjs'

export async function GET({ url }: { url: URL }) {
  const build = (dashboards as Record<string, () => unknown>)[url.searchParams.get('network') ?? '']
  if (!build) return Response.json({ error: 'network must be tiktok, linkedin or x' }, { status: 400 })
  try {
    const data = build() as { network: string; account: string }
    if (!allows(currentAccess(), data.network, data.account)) return Response.json({ error: 'No tienes permiso para ver esta cuenta.' }, { status: 403 })
    return Response.json(data)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
