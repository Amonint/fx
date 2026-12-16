import type { APIRoute } from 'astro'
import { crmSummary } from '../../lib/crmSummary.mjs'

export const GET: APIRoute = ({ url }) => {
  const [preset, since, until] = ['preset', 'since', 'until'].map((k) => url.searchParams.get(k) ?? undefined)
  try { return Response.json(crmSummary({ preset, since, until })) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
