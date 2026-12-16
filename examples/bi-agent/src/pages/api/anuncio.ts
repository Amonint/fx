// Panel del anuncio: serie diaria, fatiga, creatividad y calidad. ?red=&anuncio=
import type { APIRoute } from 'astro'
import { adDetail } from '../../lib/drilldown.mjs'

export const GET: APIRoute = ({ url }) => {
  try { return Response.json(adDetail(Object.fromEntries(url.searchParams))) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
