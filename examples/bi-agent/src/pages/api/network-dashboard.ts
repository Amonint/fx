import { dashboards } from '../../lib/graph/networkDashboards.mjs'

export async function GET({ url }: { url: URL }) {
  const build = (dashboards as Record<string, () => unknown>)[url.searchParams.get('network') ?? '']
  if (!build) return Response.json({ error: 'network must be tiktok, linkedin or x' }, { status: 400 })
  try {
    return Response.json(build())
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
