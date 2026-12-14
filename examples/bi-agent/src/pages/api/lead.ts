// Ficha de un lead por su seudónimo (L-00012).
import type { APIRoute } from 'astro'
import { leadDetail } from '../../lib/drilldown.mjs'

export const GET: APIRoute = ({ url }) => {
  try {
    const lead = leadDetail(url.searchParams.get('id'))
    return lead ? Response.json(lead) : Response.json({ error: 'No existe ese lead.' }, { status: 404 })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
