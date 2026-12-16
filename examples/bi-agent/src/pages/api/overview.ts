import type { APIRoute } from 'astro'
import { overview } from '../../lib/crmSummary.mjs'

export const GET: APIRoute = ({ url }) => {
  const [periodo, since, until, red] = ['periodo', 'since', 'until', 'red'].map((k) => url.searchParams.get(k) ?? undefined)
  try { return Response.json(overview({ periodo, since, until, red })) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
