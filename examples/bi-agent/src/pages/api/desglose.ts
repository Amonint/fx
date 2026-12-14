// Tabla por nivel de la pauta con las columnas de la red y del CRM. ?vista=cuenta|campana|conjunto|anuncio.
import type { APIRoute } from 'astro'
import { breakdown } from '../../lib/drilldown.mjs'

export const GET: APIRoute = ({ url }) => {
  const q = Object.fromEntries(url.searchParams)
  try { return Response.json(breakdown(q.vista ?? 'campana', q)) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
